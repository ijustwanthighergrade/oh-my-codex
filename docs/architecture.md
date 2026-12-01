# 系統流程圖

這份文件用圖說明 oh-my-codex 怎麼運作，給要看懂或修改程式的人。每個決定的理由在 [decisions.md](decisions.md)，測試在 [testing.md](testing.md)。

> 圖是用 Mermaid（用文字描述、由 GitHub 畫成圖的格式）寫的。在 GitHub 上看會直接顯示成圖。

## 名詞

| 名詞 | 意思 | 比喻 |
| --- | --- | --- |
| **hook** | 在特定時間點自動執行的指令 | 門口的感應器 |
| **skill** | 寫給 AI 看的 SOP，AI 照著做 | 工作手冊 |
| **MCP server** | 讓 Codex 呼叫的小程式 | 櫃台後面的服務窗口 |
| **沙箱**（sandbox） | 限制 AI 的指令能碰哪些檔案 | 沙坑，只能在裡面玩 |
| **context** | AI 一次能記住的對話量 | 白板，寫滿就要擦 |
| **心跳檔**（heartbeat） | hook 每次執行留下的紀錄 | 打卡紀錄 |

## 1. 全貌：有哪些東西，誰跟誰說話

最重要的一件事：**有三條不同的路**。

| 路 | 誰啟動 | 經過沙箱嗎 | 做什麼 |
| --- | --- | --- | --- |
| ① hook | Codex，在固定的時間點 | 信任後可以在沙箱外執行（Codex 的信任畫面這樣寫） | 補充內容給 AI、記錄用量 |
| ② 狀態列 | Codex，約每秒一次 | 官方文件沒有寫 | 畫出最下面那幾行 |
| ③ AI 的指令 | AI 讀了 skill（SOP）之後要求 | **要經過**；做不到時由使用者同意在沙箱外執行 | 查詢、寫入知識庫 |

```mermaid
flowchart TB
  U([使用者]) <-->|提問、同意| C[Codex CLI] <-->|對話| M([AI 模型])

  C -->|① 固定的時間點| H
  C -->|② 約每秒一次| V
  C -->|③ AI 要求的指令| B

  subgraph P1[oh-my-knowledge]
    H[5 個 hook]
    X[腳本：search、commit、lint…]
  end
  subgraph P2[oh-my-status]
    V[狀態列程式]
  end
  B{沙箱}

  B -->|沙箱內做得到| W[(工作資料夾)]
  B -->|使用者同意<br/>在沙箱外執行| X

  X <--> KB[(知識庫<br/>~/knowledge)]
  H --> KB
  H <--> ST[(狀態檔與設定)]
  V --> ST
```

| 放在哪裡 | 內容 |
| --- | --- |
| `~/knowledge` | 知識庫：`global/`、`projects/`、`rules/`、`index.md`、`log.md` |
| `~/.codex/oh-my-codex/knowledge.conf`、`status.conf` | 設定 |
| `~/.codex/oh-my-codex/projects/<repo>/memory/MEMORY.md` | 專案進度（每個 repo 一份） |
| `~/.codex/oh-my-codex/state/` | 狀態檔，見下一節 |
| `~/.codex/plugins/cache/oh-my-codex/` | 安裝好的外掛 |

有設定 `CODEX_HOME` 時，上面的 `~/.codex` 都換成那個資料夾。

## 2. 一次對話：hook 在什麼時候做什麼

```mermaid
sequenceDiagram
  autonumber
  actor U as 使用者
  participant C as Codex
  participant H as hook
  participant F as 狀態檔
  participant M as AI 模型

  U->>C: 開始對話、送出第一句
  C->>H: SessionStart（session-start.sh）
  H->>F: 寫心跳檔（版本、時間）
  H-->>C: 知識庫位置、腳本位置與執行方式、專案進度、規則
  U->>C: 提問
  C->>H: UserPromptSubmit（lookup-reminder.sh）
  alt 像問題，或含自訂觸發詞
    H-->>C: 提醒先用 lookup 查知識庫
  else 一般訊息
    H-->>C: 沒有補充
  end
  C->>M: 對話內容＋補充內容
  M-->>C: 回答
  C->>H: PostModelRequest（usage.sh，背景執行）
  H->>F: 寫 ctx-對話編號（用了幾 %）
  C->>H: Stop（auto-handoff.sh）
  H->>F: 讀 ctx- 與 handoff-
  alt 到門檻（預設 70%）且還沒要求過
    H->>F: 寫 handoff-（記下這次的 %）
    H-->>C: 先不要停，請執行 handoff
    C->>M: 請執行 handoff
  else 還沒到
    H-->>C: 正常結束
  end
```

`usage.sh` 在背景執行，所以 `Stop` 偶爾讀到上一次的數字，交接可能晚一輪觸發。

### 壓縮之後（`/compact`）

```mermaid
sequenceDiagram
  actor U as 使用者
  participant C as Codex
  participant H as hook
  participant F as 狀態檔

  U->>C: /compact
  C->>H: PostCompact（post-compact.sh）
  H->>F: 刪 ctx-、handoff-，放 compact- 標記
  U->>C: 下一句話
  C->>H: SessionStart（source: compact）
  H->>F: 刪 compact- 標記
  H-->>C: 補回知識庫說明、專案進度、規則
  C->>H: UserPromptSubmit
  H->>F: compact- 標記還在嗎？
  Note over H,F: 不在：不重複補<br/>還在（SessionStart 沒觸發）：由這裡補，當備援
```

### 狀態檔

| 檔案 | 誰寫 | 誰讀 | 用途 |
| --- | --- | --- | --- |
| `ctx-<對話>` | `usage.sh` | `auto-handoff.sh`、handoff skill | 用了多少 context |
| `handoff-<對話>` | `auto-handoff.sh`、handoff skill | `auto-handoff.sh` | 上次要求交接時的 %，避免重複要求 |
| `compact-<對話>` | `post-compact.sh` | `lookup-reminder.sh` | 壓縮過，還沒補回 |
| `heartbeat-oh-my-knowledge.json` | `session-start.sh` | 狀態列、`doctor.sh` | hook 有沒有在執行 |

## 3. 蒸餾：一件事怎麼寫進知識庫

```mermaid
flowchart TD
  A([使用者：記住這件事]) --> B[AI 讀 distill skill 與 SCHEMA]
  B --> C[search.sh：<br/>這個 repo 屬於哪個專案、有沒有舊頁面]
  C --> D{屬於哪一層}
  D -->|別的專案也用得到| G[global/]
  D -->|只有這個專案| P[projects/專案/]
  D -->|不用提醒也要遵守| R[rules/]
  G & P & R --> E[寫頁面、更新索引、log.md]
  E --> F[commit.sh]
  F --> S1[在拋棄式暫存區放一份]
  S1 --> S2{掃描像不像機密}
  S2 -->|掃不了| N1[不提交，exit 1]
  S2 -->|像| N2[不提交，exit 5<br/>金鑰遮住，.git 裡也沒有]
  N2 --> Q{使用者決定}
  Q -->|移除| E
  Q -->|確認可以留| OK
  S2 -->|不像| OK[git add、git commit<br/>註明 Tool: Codex]
  OK --> Z([AI 回報寫了哪一頁])
```

**在 Windows 的 `mxc` 沙箱**，寫知識庫和執行腳本都要使用者同意在沙箱外執行，原因有兩個：

```mermaid
flowchart LR
  A[AI 要執行知識庫腳本] --> B{在 mxc 沙箱裡？}
  B -->|否| R[直接執行]
  B -->|是| C[Git Bash 無法啟動：<br/>沙箱不准建立系統物件]
  B -->|是| D[知識庫在工作資料夾外：<br/>不能寫入]
  C & D --> E[第一次就請求在沙箱外執行]
  E --> F{使用者}
  F -->|同意這一次| R2[用完整路徑直接呼叫腳本]
  F -->|拒絕| X[說明要 AI 停下來，<br/>不換別的 shell 再試]
```

## 4. 狀態列：一秒內要回答

Codex 的規則很嚴：每次要在 1 秒內回答，內容不合規格或出錯就停止更新。所以順序是**先回答，再去做慢的事**。

```mermaid
sequenceDiagram
  autonumber
  participant C as Codex
  participant V as statusline.js
  participant G as git
  participant A as codex app-server

  loop 約每秒一次
    C->>V: resources/read（模型、資料夾、用量）
    V->>V: 讀 status.conf、心跳檔<br/>用上次的 git 與帳號結果
    V->>V: 排版、檢查合不合 Codex 的規格
    alt 合規格
      V-->>C: 要畫的內容
    else 不合，或程式出錯
      V-->>C: 純文字（不回傳錯誤）
    end
    opt 回答之後，git 結果過期
      V->>G: git status（背景）
      G-->>V: 分支、檔案數，下次顯示
    end
    opt 回答之後，帳號超過 10 分鐘沒更新
      V->>A: account/read（背景，不含憑證）
      A-->>V: email，只取 @ 前面，下次顯示
    end
  end
```

| 檔案 | 負責 |
| --- | --- |
| `statusline.js` | 跟 Codex 溝通 |
| `snapshot.js` | 把 Codex 給的資料整理好，沒有的就留空，不編數字 |
| `layouts.js`、`themes.js` | 6 種版型、9 種配色 |
| `tree.js` | 轉成 Codex 接受的格式並檢查 |
| `git.js`、`account.js` | 背景查 git 與登入帳號 |
| `heartbeat.js` | 判斷 hook 有沒有在執行 |
| `conf.js` | 讀設定，改了不用重開 |

## 5. 安裝、升級與信任 hook

外掛的任何檔案改變，Codex 就停用它的 hook，直到使用者重新信任。這很安全，但很容易沒發現，所以用**版本號＋心跳檔**提醒。

```mermaid
stateDiagram-v2
  direction LR
  [*] --> 已安裝: codex plugin add
  已安裝 --> 執行中: 使用者在 /hooks 信任，開始對話
  執行中 --> 執行中: SessionStart 寫心跳檔（目前版本）
  執行中 --> 待信任: 升級（版本變大）
  待信任 --> 執行中: 重新信任，送出訊息
  待信任 --> 待信任: 狀態列顯示 ⚠ trust hooks，doctor 回報 fail
```

判斷方式：**安裝的版本 > 心跳檔的版本** 就提醒。所以只要動到知識庫外掛，就要升版；版本沒變就偵測不到。兩個外掛與兩份 README 的版本由測試 V1 保持一致。

## 6. 開發流程

```mermaid
flowchart TD
  UP[(上游 oh-my-claude)] -->|第一個 commit 原封不動匯入| I[plugins/oh-my-knowledge]
  I --> E[修改轉接層：<br/>lib/codex.sh、common.sh、hook]
  GEN[tools/gen-hooks.js] -->|產生| HJ[hooks.json]
  PORT[tools/port-skills.js] -->|機械式改寫| SK[SKILL.md]
  E --> T[tests/run.sh]
  HJ --> T
  SK --> T
  T --> T1[知識庫測試<br/>原版移植＋Codex 專屬]
  T --> T2[狀態列測試<br/>node --test]
  T --> T3[產生器一致性]
  T --> T4[列出跳過的檢查]
  T1 & T2 --> NC[反向驗證：<br/>故意弄壞，測試要失敗]
  NC --> R{畫面或 AI 行為有改嗎}
  R -->|有| RC[真 Codex 驗證：<br/>虛擬終端機、假模型、使用者的畫面]
  R -->|沒有| CM
  RC --> CM[commit、push]
  CM --> CI[GitHub CI：<br/>Ubuntu 與 Windows 跑全部測試]
```

為什麼要有「真 Codex 驗證」：狀態列的測試曾經全部通過，真機卻是壞的，因為程式和測試照同一份錯的規格寫（D-033）。

## 想改東西，從哪裡看起

| 想改 | 看這裡 | 記得 |
| --- | --- | --- |
| 對話開頭告訴 AI 什麼 | `scripts/lib/codex.sh`、`hooks/session-start.sh` | 標記 `[oh-my-codex]` 之前的內容要跟原版一樣 |
| 什麼時候提醒查知識庫 | `hooks/lookup-reminder.sh` | |
| 自動交接的條件 | `hooks/usage.sh`、`hooks/auto-handoff.sh` | |
| skill 裡的指令 | `tools/port-skills.js`、`scripts/` | 每一行要能單獨執行，並通過 PowerShell（D-041） |
| 什麼算機密 | `scripts/lib/secrets.awk` | 測試要檢查所有 git 物件（D-040） |
| 新增 hook | `tools/gen-hooks.js`，再重新產生 `hooks.json` | 不要手改 `hooks.json` |
| 狀態列長相 | `server/layouts.js` | 最多 3 行；要在真 Codex 看過 |
| skill 內容 | 原版的：`tools/port-skills.js`；Codex 專屬的：`skills/CODEX-NOTES.md` | 每個 skill 不超過 8 KB |
