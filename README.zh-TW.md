<h1 align="center">oh-my-codex</h1>

<p align="center">
  <strong>看得見現況，留得住經驗。</strong><br>
  OpenAI Codex CLI 的可換主題狀態列與本機知識庫。
</p>

<p align="center"><a href="README.md">English</a> | 繁體中文</p>

---

這個 repo 提供兩個 [Codex CLI](https://github.com/openai/codex) 外掛：**oh-my-knowledge** 與 **oh-my-status**。它是 [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude)（Claude Code 外掛）的 Codex 移植版，並針對 Codex 做了下面「oh-my-codex 新增了什麼」一節列出的工作。

> 名詞先說明：
> - **外掛（plugin）**：裝進 Codex 的擴充套件，像瀏覽器的擴充功能。
> - **hook**：在特定時間點自動執行的指令，例如「對話開始時」「AI 回答完時」，像門口的感應器。
> - **skill**：寫給 AI 看的 SOP，遇到符合的情境，AI 就照著做。用法是在對話裡打 `$` 加上 skill 名稱，或直接用口語請 AI 做。
> - **context**：AI 一次能記住的對話量，像一張白板，寫滿就得壓縮（`/compact`）重來。

## oh-my-knowledge：本機知識庫

放在你自己電腦上、用 git 記錄每一次修改的知識庫。長期知識（決策與原因、踩過的雷、慣例、根因）集中放在一個資料夾；各個 repo 的工作進度則放在各自的「專案記憶」裡。

| skill | 做什麼 |
| --- | --- |
| **lookup** | 回答「為什麼壞了／為什麼慢」這類問題之前，先查知識庫與這個專案的記憶 |
| **distill** | 把這次對話學到的東西寫成知識頁 |
| **handoff** | 對話結束或 context 快滿時，更新專案進度，再執行 distill |
| **lint** | 找出壞掉的連結、過期或互相矛盾的頁面 |
| **doctor** | 檢查一切是否正常，包含 Codex 有沒有在執行這個外掛的 hook |

## oh-my-status：可換主題的狀態列

狀態列是畫面最下面那一列，像汽車儀表板。9 種配色 × 6 種版型，顯示模型、目錄、git 分支與變更數、context 用量，以及 5 小時與每週額度（用量高時顯示多久後重置）。

## oh-my-codex 新增了什麼

Codex 跟 Claude Code 不一樣，原版有些部分必須重做，順便補強了原版的幾個弱點：

- **不靠狀態列也能自動交接**：原版要靠狀態列算出 context 用量。這裡改由 hook 直接讀 Codex 回報的 token 數，只裝知識庫外掛也能自動交接。
- **原生 Windows**：Codex 在 Windows 上用 PowerShell 執行 hook，而 PowerShell 裡的 `bash` 通常是 WSL（Windows 裡的 Linux 子系統，跟 Git Bash 是兩回事）。每個 hook 都會自己找到 Git Bash，中文也不會變亂碼。
- **`/compact` 之後補回 context**：Codex 手動壓縮後不會觸發「對話開始」事件，所以下一則訊息會補回知識庫說明、專案記憶與規則。
- **hook 失效會被發現**：Codex 每次升級外掛後，都要你重新信任它的 hook，否則只顯示「Failed」。「心跳檔」讓狀態列和 `doctor` 能提醒你。
- **commit 前掃描機密**：知識頁裡看起來像 token、金鑰、密碼的內容，要你確認後才會寫進 git。
- **Claude Code 與 Codex 共用一份知識庫**：資料格式完全不變，而且每個 commit 都會註明是哪個工具寫的。
- **不會卡住的狀態列**：git 在背景執行，每次回應前都先檢查是否符合 Codex 的限制，出錯時退回純文字。只要回應失敗一次，Codex 就會停止更新狀態列。

每個改動背後的決策與理由，記錄在 [docs/decisions.md](docs/decisions.md)。

## 系統需求

- Codex CLI 0.172 以上。
- `bash`、`git`（2.31 以上）、`jq`、`gawk`、GNU `find`；狀態列另外需要 Node.js。
  - Windows：[Git for Windows](https://gitforwindows.org/) 已內建 bash、gawk、find；jq 用 `winget install jqlang.jq` 安裝。
  - macOS：`brew install gawk findutils jq`。
  - Debian／Ubuntu：`sudo apt install gawk findutils jq`。
- Windows 上要先完成一次 Codex 自己的沙箱設定（Codex 會請你用系統管理員身分核准）。沙箱是限制 AI 能動哪些檔案的保護機制，沒設定好的話，Codex 無法執行 skill 裡的指令。

## 安裝

```
codex plugin marketplace add ijustwanthighergrade/oh-my-codex
```

接著在 Codex 裡打 `/plugins`，安裝 **oh-my-knowledge** 和 **oh-my-status**。如果在 Windows PowerShell 打 `codex` 被「執行原則」擋下，改打 `codex.cmd`。

## 第一次使用

1. **信任 hook**：打 `/hooks`，信任 oh-my-knowledge 的 5 個 hook（SessionStart、UserPromptSubmit、PostModelRequest、PostCompact、Stop）。之後每次升級外掛都要再做一次。
2. **設定知識庫**：請 Codex 執行 `$oh-my-knowledge:setup`，或直接說「設定知識庫」。它會檢查需要的工具、建立 `~/knowledge`（或沿用已經存在的，例如 Claude Code 版 oh-my-knowledge 用的那份），並列出所有設定。
3. **設定狀態列**：請 Codex 執行 `$oh-my-status:status-setup`。它可以先幫你設定 Codex 內建的狀態列當備援，並說明怎麼開啟有主題的版本（`/experimental` → Custom status line，再到 `/statusline` 選擇）。
4. 開一個新的對話。執行 `$oh-my-knowledge:doctor` 可以確認一切正常。

## 設定檔

| 檔案 | 內容 | 修改方式 |
| --- | --- | --- |
| `~/.codex/oh-my-codex/knowledge.conf` | 知識庫位置、提醒、交接門檻、lint 上限、機密掃描 | `$oh-my-knowledge:setup` |
| `~/.codex/oh-my-codex/status.conf` | 主題、版型、要顯示的區塊 | `$oh-my-status:status-theme` |

有設定 `CODEX_HOME` 環境變數時，兩者都會跟著它換位置。

## 測試

```
bash tests/run.sh
```

會跑移植自原版的測試、Codex 專屬測試，以及狀態列測試。每個測試都寫明了目標，也都做過反向驗證：故意把被測的功能弄壞，確認測試真的會失敗（`node tools/negative-controls.js`）。詳見 [docs/testing.md](docs/testing.md)。

## 致謝

oh-my-codex 移植自 sw-willie-wu 與貢獻者的 [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude)，並借用了 ChangChunCheng 的 [oh-my-agy](https://github.com/ChangChunCheng/oh-my-agy) 中的兩支腳本。兩者都採用 MIT 授權，版權聲明見 [NOTICE](NOTICE)，使用的版本記錄在 [UPSTREAM.md](UPSTREAM.md)。

## 授權

[MIT](LICENSE)
