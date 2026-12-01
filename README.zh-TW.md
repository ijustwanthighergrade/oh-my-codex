<h1 align="center">oh-my-codex</h1>

<p align="center">
  <strong>看得見現況，留得住經驗。</strong><br>
  OpenAI Codex CLI 的可換主題狀態列與本機知識庫。
</p>

<p align="center"><a href="README.md">English</a> | 繁體中文</p>

<p align="center">版本 <strong>0.2.2</strong>（<a href="https://github.com/ijustwanthighergrade/oh-my-codex/releases/tag/v0.2.2">發佈說明</a>）・在 Codex CLI 0.172.0 驗證</p>

---

## 這是什麼？

用 Codex 寫程式時，常遇到兩個困擾：

| 困擾 | 這裡的解法 |
| --- | --- |
| 不知道額度還剩多少、AI 的記憶快滿了沒 | **oh-my-status**：在畫面最下面顯示一列資訊，像汽車儀表板 |
| 上次踩過的雷，換一個對話 AI 就忘了 | **oh-my-knowledge**：把經驗存在你自己的電腦，下次自動提醒 AI 先查 |

兩個都是 Codex 的**外掛**（plugin，裝進 Codex 的擴充套件，像瀏覽器的擴充功能），可以只裝其中一個。

![Codex 畫面下方的 oh-my-status 狀態列：模型、使用者、資料夾、分支，以及 ctx、5h、7d 三條用量](docs/images/statusline.png)

*實際畫面：`default` 版型。還沒提問時，`ctx` 顯示 `?`。*

> 說明中會用到的詞：
> - **hook**：在特定時間點自動執行的指令，像門口的感應器。例如對話一開始就自動告訴 AI 知識庫在哪裡。
> - **skill**：寫給 AI 看的 SOP。你用說的，AI 就照著做。
> - **context**：AI 一次能記住的對話量，像一張白板，寫滿了就要擦掉一些。
> - **沙箱**（sandbox）：限制 AI 能動哪些檔案的保護機制，像小孩玩沙的沙坑。

## 安裝

### 第 1 步：準備工具

需要 Codex CLI 0.172 以上，以及下面的工具：

| 系統 | 要做的事 |
| --- | --- |
| Windows | 安裝 [Git for Windows](https://gitforwindows.org/) 和 [Node.js](https://nodejs.org/)，再執行 `winget install jqlang.jq` |
| macOS | `brew install git gawk findutils jq node` |
| Debian／Ubuntu | `sudo apt install git gawk findutils jq nodejs` |

Git 需要 2.31 以上。Node.js 只有狀態列需要。

### 第 2 步：安裝外掛

在終端機（輸入指令的視窗）執行：

```
codex plugin marketplace add ijustwanthighergrade/oh-my-codex
codex plugin add oh-my-knowledge@oh-my-codex
codex plugin add oh-my-status@oh-my-codex
```

> Windows PowerShell 如果說 `codex` 被「執行原則」擋下，把 `codex` 改打成 `codex.cmd`。

### 第 3 步：信任 hook

啟動 Codex。第一次會看到「Hooks need review」，選 **Review hooks**；沒看到就輸入 `/hooks`。

oh-my-knowledge 有 5 個 hook：SessionStart、UserPromptSubmit、PostModelRequest、PostCompact、Stop。在清單選一個，按 `Enter` 看它會執行什麼，確認 `Source` 是 `oh-my-knowledge@oh-my-codex`，再按 `t` 信任。5 個都要做。

> hook 被信任後可以在沙箱外執行，所以先看內容再信任。清單頁的 `t` 是「全部信任」，會連其他外掛的 hook 一起信任。

Codex 不會執行你沒信任的 hook，所以**這一步沒做，知識庫就不會運作**。之後每次升級外掛都要再做一次。

![/hooks 的清單，已信任的事件 Active 是 1](docs/images/hooks.png)

*信任之後的 `/hooks`：有 hook 的事件 `Active` 是 1。往下捲還有 PostModelRequest 和 Stop。*

### 第 4 步：建立知識庫

在 Codex 裡輸入：

```
$oh-my-knowledge:setup
```

AI 會檢查工具、建立 `~/knowledge` 資料夾，並列出所有設定。如果你已經在用 Claude Code 版的 oh-my-knowledge，可以共用同一個資料夾。

### 第 5 步：打開狀態列

1. 輸入 `/experimental`，打開 **Custom status line**。
2. 離開 Codex 再重新啟動。
3. 輸入 `/statusline`，選 **Choose a status line provider**，再選 **oh-my-status**。

![輸入 /statusline 後的畫面，游標在 Choose a status line provider](docs/images/statusline-menu.png)

![選擇狀態列的畫面，第 1 項是 oh-my-status](docs/images/statusline-picker.png)

### 第 6 步：確認

開一個新的對話，輸入 `$oh-my-knowledge:doctor`。它會檢查工具、設定、知識庫和 hook，並告訴你哪裡要處理。

![doctor 的結果：沒有失敗，只提醒專案記憶是空的](docs/images/doctor.png)

*在 Windows 的 `mxc` 沙箱裡，Codex 會先問能不能在沙箱外執行（原因見[常見問題](#常見問題)），同意之後就會看到這個結果。第一次交接前，`project-memory` 的提醒是正常的。*

## 使用知識庫

平常不用記指令，直接用說的就可以：

| 你想做什麼 | 在 Codex 裡說 | 會發生什麼 |
| --- | --- | --- |
| 查以前的經驗 | 「這個為什麼又壞了？」 | hook 會提醒 AI 先查知識庫，再回答 |
| 記下這次學到的 | 「蒸餾」或 `$oh-my-knowledge:distill` | 把決策、原因、踩過的雷寫成知識頁，並用 git 留下紀錄 |
| 今天先做到這裡 | 「交接」或 `$oh-my-knowledge:handoff` | 更新專案進度，再做一次蒸餾 |
| 整理知識庫 | 「檢查知識庫」或 `$oh-my-knowledge:lint` | 找出壞掉的連結、過期或互相矛盾的頁面 |
| 改設定 | `$oh-my-knowledge:setup` | 檢查新設定合不合法，再寫入 |
| 好像沒在運作 | `$oh-my-knowledge:doctor` | 健康檢查 |

另外有三件事會自動做：

- **自動交接**：context 用到 70% 時，請 AI 先做交接。
- **壓縮後補回**：你用 `/compact` 壓縮對話後，下一則訊息會補回知識庫說明與專案進度。
- **機密檢查**：知識頁裡看起來像密碼、金鑰的內容，要你確認後才會存進 git。

## 使用狀態列

有 9 種配色和 6 種版型，可以任意搭配。

配色：`catppuccin`、`dracula`、`gruvbox`、`mygo`、`nord`、`onedark`、`rosepine`、`solarized`、`tokyonight`

| 版型 | 樣子 |
| --- | --- |
| `default` | 兩行，有進度條 |
| `fancy` | 三行，最詳細 |
| `minimal` | 一行，最精簡 |
| `mygo` | 樂團風，用音符當進度條 |
| `powerline` | 箭頭分隔 |
| `pure` | 一行純文字 |

預設不需要特殊字型。如果你的終端機使用 [Nerd Font](https://www.nerdfonts.com/)（一種內含圖示的字型），可以在設定檔 `status.conf` 寫 `SHOW_ICONS=true`，把 📁 和 🌿 換成圖示字型的圖案。

| 你想做什麼 | 在 Codex 裡輸入 |
| --- | --- |
| 先看看樣子 | `$oh-my-status:status-themes` |
| 換配色和版型 | `$oh-my-status:status-theme dracula pure` |
| 重新設定 | `$oh-my-status:status-setup` |

每一項都有標籤：`ctx` 是 context、`5h` 是 5 小時額度、`7d` 是每週額度。以 `pure` 為例：

```
GPT-6.2-Sol high  user:amy  dir:my-app  git:feat/auth +3 ~5 -1 ↑2  ctx:42%  5h:86% (2h53m)  7d:18%
```

| 內容 | 意思 |
| --- | --- |
| `GPT-6.2-Sol high` | 使用的模型和思考強度 |
| `user:amy` | 你的名稱（其他版型顯示為 `👤 amy`），預設是 Codex 登入帳號 email `@` 前面那段；沒登入或用 API key 時，改用這台電腦的登入名稱。`status.conf` 的 `USER_NAME="…"` 可以改，`SHOW_USER=false` 可以隱藏 |
| `dir:my-app` | 目前的資料夾（其他版型顯示為 `📁 my-app`） |
| `git:feat/auth +3 ~5 -1 ↑2` | git 分支（其他版型顯示為 `🌿 feat/auth`）；新增 3 個、修改 5 個、刪除 1 個檔案；有 2 個 commit 還沒推送 |
| `ctx:42%` | context 用了 42%（還沒提問時顯示 `?`） |
| `5h:86% (2h53m)` | 5 小時額度用了 86%，2 小時 53 分後重置 |
| `7d:18%` | 每週額度用了 18% |

## 設定檔

| 檔案 | 內容 |
| --- | --- |
| `~/.codex/oh-my-codex/knowledge.conf` | 知識庫位置、提醒、自動交接門檻、機密檢查 |
| `~/.codex/oh-my-codex/status.conf` | 配色、版型、名稱、圖示、要顯示的內容 |

建議請 AI 用上面的 skill 修改，它會先檢查內容合不合法。如果你設定了環境變數 `CODEX_HOME`，兩個檔案會放在那個資料夾的 `oh-my-codex` 底下。

## 常見問題

| 狀況 | 怎麼處理 |
| --- | --- |
| `/statusline` 裡沒有 oh-my-status | 確認 `codex plugin list` 顯示 `installed, enabled`，且 `node --version` 有印出版本，再**重新啟動** Codex。還是沒有，就執行 `$oh-my-status:status-setup`，裡面有備用做法 |
| 選單顯示 `Unavailable` | 那個狀態列目前無法使用。改選 **oh-my-status**，或選 **Default status line** 回到內建狀態列 |
| 狀態列顯示 `⚠ trust hooks: /hooks`，知識庫沒反應，或升級後顯示 `Failed` | 輸入 `/hooks` 重新信任，再開新對話執行 `$oh-my-knowledge:doctor` |
| Windows：出現 `windows sandbox failed` | 改用 Windows 內建的隔離功能啟動：`codex.cmd -c windows.sandbox=mxc`。不需要系統管理員，但要 Windows 11 24H2／25H2 的較新版本，見[官方說明](https://learn.chatgpt.com/docs/windows/windows-sandbox) |
| Windows：執行知識庫 skill 時，Codex 問能不能在沙箱外執行 | 目前的限制：`mxc` 沙箱裡無法啟動 Git Bash，而知識庫的腳本要靠它。看清楚指令是 `oh-my-knowledge` 的腳本再同意；不同意的話，那個動作就不會執行。**不要對 `bash.exe -c` 開頭的指令選「一律允許」**，那等於允許任何指令 |
| Windows：`codex` 被執行原則擋下 | 改打 `codex.cmd` |
| 圖示變成 `�` 或方塊 | 終端機沒有使用 Nerd Font。把 `status.conf` 的 `SHOW_ICONS` 改成 `false` |

## 移除

```
codex plugin remove oh-my-status@oh-my-codex
codex plugin remove oh-my-knowledge@oh-my-codex
```

你的知識庫資料夾（預設 `~/knowledge`）不在外掛裡。

## 跟原版有什麼不同

這是 [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude)（Claude Code 外掛）的 Codex 移植版。Codex 跟 Claude Code 不一樣，有些部分必須重做，也順便補強：

- **不靠狀態列也能自動交接**：直接讀 Codex 回報的 token 數，只裝知識庫也能用。
- **原生 Windows**：每個 hook 會自己找到 Git Bash，中文不會變亂碼。
- **`/compact` 之後補回內容**：壓縮後會再提供一次知識庫說明與專案進度。
- **hook 失效會被發現**：靠「心跳檔」讓狀態列和 doctor 提醒你。
- **commit 前檢查機密**。
- **Claude Code 與 Codex 共用一份知識庫**：每個 commit 會註明是哪個工具寫的。
- **不會卡住的狀態列**：git 在背景執行，出錯時退回純文字。

## 給開發者

- 執行測試：`bash tests/run.sh`
- [系統流程圖](docs/architecture.md)：8 張圖，以及想改東西要從哪裡看起
- [測試紀錄](docs/testing.md)：每個測試的目標、結果，以及還沒在真 Codex 驗證的項目
- [決策紀錄](docs/decisions.md)：每個改動的理由

## 致謝與授權

oh-my-codex 移植自 sw-willie-wu 與貢獻者的 [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude)，並借用了 ChangChunCheng 的 [oh-my-agy](https://github.com/ChangChunCheng/oh-my-agy) 中的兩支腳本。兩者都採用 MIT 授權，版權聲明見 [NOTICE](NOTICE)，使用的版本記錄在 [UPSTREAM.md](UPSTREAM.md)。

本專案採用 [MIT](LICENSE) 授權。
