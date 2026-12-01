# 決策紀錄

這份文件記錄專案裡每一個「本來有別的選擇」的決定：當時有哪些選項、選了哪個、為什麼。之後回頭看，或想推翻某個決定時，可以知道當初的依據。

格式：每筆有編號（D-001⋯）、日期、決定者、依據。依據標「實驗 N」的，詳細過程見計畫書的「階段 0 實驗結果」。

名詞先說明：

- **hook**：在特定時間點自動執行的指令，例如「對話開始時」「AI 回答完時」。像門口的感應器，有人經過就觸發。
- **skill**：寫給 AI 看的 SOP 說明書，遇到符合的情境，AI 就照著做。
- **外掛（plugin）**：把 hook、skill 等打包在一起、可以一次安裝的套件。
- **context**：AI 一次能記住的對話量，像一張白板，寫滿就得擦掉（壓縮）重來。
- **信任（trust）**：Codex 的安全機制。hook 第一次執行前，要使用者審核並按下信任。

---

## D-001 以 oh-my-claude 為底稿，只向 oh-my-agy 借兩支腳本

- 日期：2026-11-27｜決定者：Claude（技術總監委任）
- 選項：(a) 以 oh-my-claude 為底稿；(b) 以 oh-my-agy 為底稿。
- 決定：(a)。
- 理由：oh-my-claude 的 hook 輸出格式（`hookSpecificOutput.additionalContext`、`decision: "block"`）跟 Codex 一模一樣；oh-my-agy 為了 Antigravity 改成了另一種格式，拿它當底稿反而要改回來。oh-my-agy 只借它已經解決、Codex 也有的兩個問題：自己管理專案記憶（`memory-dir.sh`）、檢查相依工具（`check-deps.sh`）。

## D-002 狀態列 server 用 Node.js 寫

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 2 項）
- 理由：狀態列 server 要一直開著、來回傳 JSON，bash 不適合。使用者電腦已有 Node.js v24。
- 備註：原本的理由是「用 npm 裝 Codex 就一定有 Node.js」，但使用者裝的是 Codex 桌面版，這個前提不成立；結論仍然成立。

## D-003 hook 與知識庫腳本維持 bash

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 1 項）
- 理由：跟原版一致，才能直接同步原版的修正。

## D-004 知識庫與 Claude Code 版共用 `~/knowledge`

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 3 項）

## D-005 授權採 MIT；LICENSE 只列使用者，上游聲明放 NOTICE

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 4 項；版權寫法 2026-11-27 補充）
- 使用者要求 LICENSE 只寫自己。MIT 的唯一條件是「複製主要部分時必須附上原版權聲明」，而知識庫外掛約 2,700 行來自 oh-my-claude，刪掉會違約。
- 折衷：根目錄 `LICENSE` 只列 DaiYunWu；上游的版權與授權全文放在 `NOTICE`，並註明用在哪些檔案。
- README 開頭照 oh-my-agy 的寫法，註明「這是 oh-my-claude 的 Codex 移植版」並附連結，結尾加致謝段（使用者 2026-11-27 指定）。
- 使用者擔心被誤會成完全照抄：README 另設「oh-my-codex 新增了什麼」一節列出原創部分；`NOTICE` 只列真正源自上游的檔案，POC 完成時依實際改動更新範圍；git 歷史第一個 commit 是原封不動的匯入，之後每個改動獨立成 commit，可用 `git diff` 驗證。

## D-006 先做知識庫，再做狀態列

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 5 項）

## D-007 外掛描述檔用 `.codex-plugin/plugin.json`

- 日期：2026-11-27｜決定者：Claude｜依據：實驗 1
- 選項：根目錄 `plugin.json`（官方文件推薦的新格式）、`.codex-plugin/plugin.json`（舊格式）、`.claude-plugin/plugin.json`（Claude Code 格式）。
- 決定：`.codex-plugin/plugin.json`。
- 理由：實驗 1 證實 Codex CLI 0.172.0 不會載入新格式外掛裡的 hook（`/hooks` 也看不到）；舊格式與 Claude 格式都會。選 Codex 自己的舊格式，而不是 Claude 格式，避免使用者誤以為這是 Claude Code 外掛。

## D-008 每個 hook 都寫 `commandWindows`，明確用 bash 執行

- 日期：2026-11-27｜決定者：Claude｜依據：實驗 2
- 理由：Windows 上 Codex 預設用 Windows PowerShell 5.1 執行 hook 指令，原版的 bash 語法會被誤解。`commandWindows` 有寫時會優先使用。
- 細節：PowerShell 預設不能執行 `.ps1` 腳本（執行原則），所以 hook 一律直接呼叫執行檔（`bash`、`node`），不依賴任何 `.ps1` 捷徑。

## D-009 自動交接改用 `PostModelRequest` 計算用量，不再依賴狀態列

- 日期：2026-11-27｜決定者：Claude｜依據：實驗 4、加碼實驗
- 原版做法：狀態列把 context 用量寫成檔案，`Stop` hook 讀它。沒裝狀態列就不會自動交接，也沒有提示。
- 原計畫：用 `PreCompact` 在壓縮前交接。實驗 4 證實 `PreCompact` 不能叫 AI 做事，放棄。
- 新做法：`PostModelRequest` hook 每次記下 `token_usage.input_tokens`，除以 `models_cache.json` 裡該模型的 `context_window × effective_context_window_percent`，得到用量百分比；`Stop` hook 讀它決定要不要交接。

## D-010 壓縮後由 `PostCompact` 留標記、下一次 `UserPromptSubmit` 補注入

- 日期：2026-11-27｜決定者：Claude｜依據：實驗 4
- 理由：原版靠「壓縮後的 `SessionStart`」重新告訴 AI 專案進度。實驗 4 發現 Codex 手動壓縮後不會觸發 `SessionStart`，`PostCompact` 又不能把文字送進 AI。
- 2026-11-30 更正：實驗 4 在壓縮後沒有再送出訊息就結束，所以沒看到。Codex 會在下一次請求模型前觸發 `SessionStart`（`source: compact`）。見 D-038。

## D-011 外掛升級後 hook 要重新信任：採方案 A（心跳檔）

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 6 項）｜依據：實驗 5
- 實驗 5：外掛資料夾裡任何檔案變動，外掛的 hook 就失效，而且只顯示「Failed」。
- 方案 A：hook 跟著外掛安裝；每個 hook 執行時寫心跳檔記下版本，狀態列與 `$kb-doctor` 發現「已安裝版本比心跳新」就提醒使用者到 `/hooks` 重新信任。
- 沒選的方案 B：把 hook 寫進使用者的 `hooks.json` 指向固定入口腳本，升級就不用重新信任，但等於繞過 Codex「程式改了要重新審核」的保護。

## D-012 實驗環境用獨立的 `CODEX_HOME`，放在 `%USERPROFILE%\.codex-lab`

- 日期：2026-11-27｜決定者：Claude
- 理由：實驗會反覆新增、修改 hook 與外掛，不能動到使用者平常用的 Codex。原本想放在系統暫存資料夾，但 Codex 拒絕在 Temp 底下建立輔助程式，所以改放在使用者家目錄。

## D-013 匯入上游檔案用 `git archive`，保持原始位元組

- 日期：2026-11-27｜決定者：Claude
- 理由：Windows 上的 git 預設會把換行轉成 CRLF，bash 腳本遇到 CRLF 會壞掉。`git archive` 直接從 git 紀錄匯出，原版因為有 `.gitattributes` 設定，匯出的就是 LF。oh-my-agy 沒有這個設定，借來的兩支腳本手動轉回 LF。

## D-014 分支策略：只 push 功能分支，不建立 `main`

- 日期：2026-11-27｜決定者：Claude（依使用者的授權範圍）
- 背景：GitHub 上的 repo 原本是空的，沒有 `main`。使用者授權 commit 與 push，但規則是不在 `main` 上直接 commit。
- 決定：所有工作放在 `feat/...` 分支。
- 當時待使用者決定：GitHub 開 PR 需要一個目標分支。要開 PR，得先由使用者決定怎麼建立 `main`（例如從第一個「原封不動匯入」的 commit 建立）。
- 2026-12-01 後續（每一步都由使用者同意）：
  1. 從 `0851197` 建立 `main`。沒有用第一個 commit `18f69ce`，因為它沒有 `LICENSE` 與 `NOTICE`，而內容是別人以 MIT 授權的程式，要保留版權聲明。兩者的上游程式完全相同。
  2. 用 merge commit 合併 PR #1（`8e96c95`），保留每個 commit，文件裡記的編號才找得到。
  3. 合併之後才把預設分支改成 `main`（使用者操作）。太早改，別人會先看到沒有 README、還沒改過的上游程式。
  4. 合併 PR #2（`28feece`），建立 Release `v0.2.2`。
- 之後的改動：從 `main` 開新分支，走 PR。依使用者要求，PR、Release 與之後的 commit 不放工具署名；已推送的 commit 不改寫。

## D-015 轉接層：設定改讀 `knowledge.conf`，沿用原版變數名稱

- 日期：2026-11-27｜決定者：Claude
- 背景：原版從 Claude Code 的外掛設定（環境變數 `CLAUDE_PLUGIN_OPTION_*`）讀設定，Codex 沒有這種外掛設定介面。
- 決定：設定的優先順序改為「環境變數 `OMK_<KEY>` → `knowledge.conf` → 預設值」。設定檔解析器借自 oh-my-agy。所有路徑跟著 `CODEX_HOME` 走（預設 `~/.codex`），外掛自己的資料放在 `<CODEX_HOME>/oh-my-codex/`。
- 沒選的做法：oh-my-agy 把 `OMK_CLAUDE_MD`、`OMC_STATE_DIR` 等變數改了名，結果十幾個檔案都要跟著改。我們沿用原名、只改預設值，改動集中在 `scripts/lib/common.sh` 一個檔案，日後同步原版的衝突最少。
- 設定改由新腳本 `scripts/conf.sh` 讀寫：先驗證每個值，全部合法才寫入，並保留一份備份。

## D-016 Windows 上的 hook 透過 `git.exe` 的位置找出 Git Bash

- 日期：2026-11-27｜決定者：Claude
- 發現：在使用者的 PowerShell 裡，`bash` 指向 `WindowsApps\bash.exe`，也就是 **WSL 的啟動程式**；Git Bash 不在 PowerShell 的 PATH 上。只寫 `bash x.sh` 的話，hook 會跑進 WSL，完全不會執行。
- 決定：`commandWindows` 依序找 `$env:OMK_BASH` → `git.exe` 旁邊的 `..\bin\bash.exe` → `%ProgramFiles%\Git\bin\bash.exe`。用 `bin\bash.exe`（Git 的啟動器），而不是 `usr\bin\bash.exe`，因為前者會把 gawk、find 加進 PATH。找不到時輸出 `{}`。
- 實測：在 PowerShell 5.1 底下跑過整條路徑，輸出是合法 JSON，中文沒有變亂碼。

## D-017 AI 在 Windows 上執行 skill 指令也要經過 Git Bash

- 日期：2026-11-27｜決定者：Claude
- 背景：Codex 在 Windows 上給 AI 用的 shell 也是 PowerShell。skill 裡的指令是 bash 語法（例如 `VAR=x bash ...`），AI 照抄會失敗，或跑進 WSL。
- 決定：session-start 注入的說明寫出這台電腦 Git Bash 的完整路徑，要求 AI 用 `& '<Git>/bin/bash.exe' -c '<指令>'` 執行每一行（2026-11-30 起只呼叫腳本的指令改用直接呼叫，D-034）。每個 skill 開頭的對照說明也重述這條規則。

## D-018 知識庫規則改由 SessionStart hook 注入

- 日期：2026-11-27｜決定者：Claude｜依據：計畫書加強項目 5
- 背景：原版在 `CLAUDE.md` 加一行 `@~/knowledge/rules/INDEX.md` 載入規則。Codex 的 `AGENTS.md` 不支援 `@` 引用。
- 決定：hook 讀 `rules/INDEX.md` 裡列出的規則檔，直接放進對話。總長度超過 12,000 字元時，只注入能放下的部分，再附上完整清單並要求 AI 去讀。`setup` 不再改動使用者的 `AGENTS.md`。

## D-019 skill：機械式改寫加上對照說明，不重寫原文

- 日期：2026-11-27｜決定者：Claude
- 決定：只改寫 AI 會逐字照抄的部分（指令、路徑、設定前綴），由 `tools/port-skills.js` 依規則執行，下次同步原版時可以直接重跑。概念性的用詞（例如出現 58 次的「auto memory」）保留原文，在每個 skill 開頭加一段 Codex 對照說明。只有 `setup` 的流程本身不同，所以第 1～3、6 步改寫。
- skill 名稱沿用原版（`setup`、`lookup`⋯）。oh-my-agy 改名為 `kb-*` 是為了避免撞名；Codex 會自動加上外掛名前綴（`oh-my-knowledge:setup`，實驗 6 觀察到），不會撞名。

## D-020 commit 進知識庫之前掃描機密；commit 標記寫入工具

- 日期：2026-11-27｜決定者：Claude｜依據：計畫書加強項目 6、3
- 決定：`commit.sh` 在 `git add` 之後、`git commit` 之前，掃描這次新增的內容（`scripts/lib/secrets.awk`）：私鑰、AWS／GitHub／GitLab／Slack／Google 金鑰、`sk-` 開頭的 API key、JWT，以及「password = 值」這類寫法（略過 `<…>`、`${…}`、`your-…` 等佔位符）。命中就撤回暫存、印出遮蔽後的片段，以 exit 5 結束，什麼都不 commit。使用者明確確認後，加上 `OMK_SECRET_SCAN_CONFIRMED=1` 才會放行。設定 `SECRET_SCAN=false` 可整個關閉。
- 每個 commit 加上 `Tool: Codex (oh-my-codex)` 標記，共用知識庫時用 `git log` 就能分辨是哪個工具寫的。

## D-021 知識庫骨架（`templates/`）維持與原版完全相同

- 日期：2026-11-27｜決定者：Claude
- 理由：知識庫跟 Claude Code 版共用（D-004），`SCHEMA.md` 是兩邊共同遵守的寫作規則，不能出現兩個版本。

## D-022 `hooks.json` 由產生器輸出；`PostModelRequest` 用背景執行

- 日期：2026-11-27｜決定者：Claude
- 理由：5 個 hook 都要附上同一段很長的 Windows 啟動指令，手寫容易改漏一份。`tools/gen-hooks.js --check` 會由測試檢查 `hooks.json` 是否跟產生器的輸出一致。
- `usage.sh` 每次呼叫模型都會觸發，PowerShell 啟動約要半秒，所以設成 `async: true`（背景執行），不拖慢對話。代價是 Stop hook 偶爾會讀到上一次的用量，最多慢一輪才觸發交接。

## D-023 Stop hook 沒事做時也輸出 `{}`

- 日期：2026-11-27｜決定者：Claude
- 理由：Codex 文件規定 Stop hook 以 exit 0 結束時，必須輸出 JSON。原版在沒事做時什麼都不印。用 `trap` 補上 `{}`，判斷邏輯完全不動。

## D-024 狀態列外掛的設計（由子 agent 實作，Claude 審查）

- 日期：2026-11-27｜決定者：Claude
- 中間格式：版型先產生「每行一串上色文字」，再由 `server/tree.js` 一處轉成 Codex 的 UI tree，或轉成終端機的 ANSI 色碼（給 `preview.js` 用）。如果 Codex 的畫法跟預期不同，只要改一個檔案。
- 每次送出前都檢查 UI tree 合不合規（節點最多 256 個、深度最多 16 層、內容最多 64 KiB）。不合規就退回純文字，因為 Codex 收到不合規的內容會默默停止更新。
- git 資訊以 repo 為單位快取，在背景用 `git status --no-optional-locks` 更新，讀取時一律立即回應。分支名稱直接讀 `.git/HEAD`，不必等 git 指令。
- 跟原版的差異：Codex 給的快照裡沒有帳號資訊和改動行數，所以拿掉這兩段；分支後面加上 ↑ahead／↓behind（比遠端多幾個、少幾個 commit）；6 種版型都會在額度用超過 80% 時顯示重置倒數（加強項目 9）。
- 知識庫外掛的 hook 失效時，狀態列第一行最前面會顯示「hooks 需重新信任」（D-011）。2026-11-30 改為 `⚠ trust hooks: /hooks`，並用 `|` 跟模型名稱隔開（使用者同意；原本黏在一起，而且其他標示都是英文）。

## D-025 測試方法：先建立「原版在這台電腦的基準」，再比對

- 日期：2026-11-27｜決定者：Claude
- 背景：原封不動的原版，在這台電腦上就有 22 個測試失敗（這台電腦的 bash 是 Cygwin 版，同一個資料夾有 `/tmp` 和 `C:/Users/…/Temp` 兩種寫法）。
- 決定：用 git worktree 在「原封不動匯入」那個 commit 上跑同一套測試，當作基準。移植的目標是「失敗清單跟基準完全一樣，不多一個」。最後的結果：移植版只剩基準裡就有的 17 個失敗（另外 3 個測的是原版的 bash 狀態列，已隨 D-026 移除）。這些失敗在乾淨環境是否消失，交給 CI（Ubuntu、Windows）確認。
- 2026-11-30 更正：CI 兩台都全部通過。17 個失敗的觸發條件是 `TMPDIR` 沒設定或為 `/tmp`，不是「bash 是 Cygwin 版」：CI 的 Windows 用同一版 Cygwin bash 也通過。證據見 docs/testing.md §7。

## D-026 移除原版測 bash 狀態列的 3 個測試

- 日期：2026-11-27｜決定者：Claude
- 理由：這個 repo 沒有原版的 bash 狀態列。用量檔改由 `hooks/usage.sh` 寫入，已在 `test-codex.sh` 驗證；Node.js 版狀態列有自己的測試（`tests/status/`）。被移除的位置留了註解說明。

## D-027 原版測試的移植原則：保住原本保護的東西

- 日期：2026-11-27｜決定者：Claude
- 設定來源：`CLAUDE_PLUGIN_OPTION_*` 一律轉成 `knowledge.conf` 的一行，原版的期望值表照樣適用。只有 2 列因為 Codex 版不讀小寫的設定名稱而改了期望值，並註明原因。
- SessionStart：Codex 的補充內容一律附在原版訊息之後，以 `[oh-my-codex]` 標記隔開，標記之前的內容跟原版一字不差。原版的測試只比對標記之前的部分，而且仍然是逐字比對；標記之後的部分由 `test-codex.sh` 負責。
- Stop hook 的 `{}`：在原版「應該安靜」的測試裡視為安靜，`{}` 本身則由 `test-codex.sh` 驗證。
- 原版只檢查「skill 有沒有寫到要驗證路徑」的地方，移植版直接執行 `conf.sh` 驗證，比原本更嚴格。

## D-028 Codex 端對端測試的範圍與限制

- 日期：2026-11-27｜決定者：Claude
- 已在真的 Codex（0.172.0、原生 Windows、隔離的實驗環境）驗證：從本 repo 的外掛商店安裝兩個外掛；SessionStart 注入（知識庫路徑、腳本路徑、session id、Git Bash 指令寫法）；心跳檔；`usage.sh` 寫出實際用量（`4 475000`）；中文提問經過 PowerShell 後觸發查詢提醒（從 Codex 的 session 紀錄檔確認）。
- 沒能驗證的部分：
  1. AI 實際執行 skill 指令：這台電腦 Codex 的 Windows 沙箱需要系統管理員核准一次（elevated 模式），headless 執行做不到；改用 unelevated 模式時，指令會卡住。關掉沙箱執行，則被 Claude Code 的安全機制以「削弱監督」為由擋下，所以沒有繞過。
  2. 外掛的 `.mcp.json` 裡 `${PLUGIN_ROOT}` 會不會被代換：`codex exec` 模式不會啟動 MCP server（用絕對路徑註冊的對照組也一樣不會啟動），只有互動畫面會。
- 2026-11-30 第 2 點的結果：不會被代換，狀態列外掛因此無法啟動，已修正（D-032）。
- 2026-11-30 更正第 1 點：原因不是「缺系統管理員核准」。實驗環境的沙箱記錄顯示 elevated 設定在 2026-11-27 18:37 就完成了；失敗的是啟動輔助程式，錯誤是「系統找不到指定的路徑」。那個檔案存在，完整路徑 273 個字元，超過 Windows 預設約 260 的上限，且這台電腦沒開啟長路徑支援。這是最可能的原因，但沒有換成短路徑證實。另外，官方推薦的 `mxc` 模式不需要系統管理員，在這台電腦上用 `codex -c windows.sandbox=mxc sandbox` 執行簡單指令通過；完整的 skill 還沒用它驗證。
- 因應：兩項都列入回顧裡「需要使用者花幾分鐘驗證」的清單。狀態列另外提供已驗證可行的備援方式（用絕對路徑註冊），寫在 `status-setup` skill 裡。

## D-029 狀態列外掛的描述檔與 MCP 設定

- 日期：2026-11-27｜決定者：Claude
- `.codex-plugin/plugin.json` 加上 `skills`、`mcpServers` 兩個欄位，`.mcp.json` 用 `${PLUGIN_ROOT}` 指向 server。實驗環境的安裝結果：Codex 接受這份描述檔，`codex mcp list` 也列出 `oh-my-status`。啟動情況見 D-028。
- 2026-11-30 更正：這個寫法無法啟動，已改掉（D-032）。

## D-030 CI 設定檔暫時只留在本機

- 日期：2026-11-27｜決定者：Claude
- 背景：第一次 push 被 GitHub 擋下：`gh` 登入時取得的權限只有 `repo`、`gist`、`read:org`，而新增 `.github/workflows/` 底下的檔案需要額外的 `workflow` 權限（workflow 可以在 GitHub 的機器上執行程式，所以 GitHub 要求另外授權）。
- 決定：這些 commit 都還沒推送過，所以只改寫本機的歷史，把 CI 設定拿出來，先推送其他內容；CI 設定另存成一個只在本機的 commit。使用者用 `gh auth refresh -h github.com -s workflow` 補上權限後，再推送那個 commit，CI 就會開始跑。
- 沒選的做法：等使用者回來才推送全部。缺點是在那之前，GitHub 上什麼都沒有。
- 2026-11-30 結果：使用者補上 `workflow` 權限後已推送（`f6014e5`），CI 在 Ubuntu 與 Windows 都通過。

## D-031 測試總表之後列出跳過的檢查；CI 的 actions 升到 v7

- 日期：2026-11-30｜決定者：使用者（同意做），Claude（做法）
- 背景：跳過檢查的測試仍算「通過」，而 CI 的記錄只有總數，分不出來。另有 9 個 Windows 專用的區塊和 1 個 symlink 檢查，跳過時什麼都不印；其中 3 個測試在 Ubuntu 上一項檢查都沒做。
- 決定：`tests/run.sh` 列出每一項跳過的檢查、所屬測試與原因，包含 `node --test` 的跳過；不出聲的區塊補上 `skipped`。跳過不算失敗，因為 Windows 專用的檢查在 Ubuntu 上本來就不能跑。
- 沒選的做法：統一改寫原版既有的跳過訊息。會增加跟上游的差異，日後難同步，所以只認它們的格式。
- `actions/checkout`、`actions/setup-node` 從 v4 升到 v7：v4 用的 Node.js 20 已被 GitHub 淘汰。v5 到 v7 的不相容變更（自動快取、`pull_request_target` 的限制）都不影響這個 repo。

## D-032 狀態列外掛改用 `cwd` 找到 server；README 改成使用者說明

- 日期：2026-11-30｜決定者：使用者（回報問題、要求 README 以使用者為主），Claude（做法）
- 背景：使用者在 `/statusline` 看不到 oh-my-status。Codex 的記錄是 `Cannot find module '…\ws\${PLUGIN_ROOT}\server\statusline.js'`：`.mcp.json` 裡的 `${PLUGIN_ROOT}` 原樣傳給了 node。
- 在獨立的 `CODEX_HOME` 用真的 Codex 0.172.0 比較（`app-server` 的 `mcpServerStatus/list`）：

| 寫法 | 有啟動嗎 | 程式收到的 `CODEX_HOME` |
| --- | --- | --- |
| args 用 `${PLUGIN_ROOT}/server/…`（原寫法） | 沒有 | – |
| args 用 `./server/…`，沒有 `cwd` | 沒有 | – |
| args 用 `./server/…`，`cwd` 為 `.` | 有，`cwd` 是外掛資料夾 | 沒有收到 |
| 同上，加上 `env_vars` | 有 | 有收到 |

- 決定：採用最後一種。第三種雖然會啟動，但設了 `CODEX_HOME` 的人會讀到 `~/.codex` 的設定。
- 測試：新增 `tests/status/package.test.js`（M1），照上面的規則啟動 server。它是模仿 Codex，不是執行 Codex；三種寫錯的方式都會讓它失敗。
- 為什麼之前沒抓到：測試直接指定 server 的路徑，沒有經過 `.mcp.json`；端對端只用絕對路徑註冊過。
- README：改成安裝、使用、常見問題的順序，並更正 Windows 沙箱的說法（不需要系統管理員，用 `mxc`）。實際截圖等驗證時補上，不用模擬圖代替。

## D-033 狀態列改用 Codex 0.172 真的接受的寫法

- 日期：2026-11-30｜決定者：Claude（修正錯誤）
- 背景：D-032 修好啟動之後，Codex 仍停用狀態列，記錄是 `failure=Read(Tree)`。原因：我參考的 `statusline.d.ts` 比 0.172.0 新。0.172.0 自己附的那份（`skills/.system/create-statusline`）沒有 `col`、`badge`、`preserveWhitespace`。
- 用虛擬終端機執行真的 Codex 0.172.0（獨立的 `CODEX_HOME`、假模型），對照組是已知可用的 `row`：

| 內容 | 結果 |
| --- | --- |
| `row` + `text`（對照組） | 顯示 |
| `col`、`badge`、`preserveWhitespace`（各別測） | `Status line failed` |
| 文字裡的換行 | 顯示成多行 |
| 連續空白 | 縮成一個 |
| 連續空白改用 U+00A0 | 保留 |

- 決定：整個狀態列是一個 `text`，用換行分行，重複的空白改用 U+00A0；警告改成粗體黃字。`validateTree` 只接受 0.172 的元素與屬性。
- 沒選的做法：偵測版本，新版用 `col`。換行的寫法新舊規格都允許，不需要兩套。

## D-034 `mxc` 沙箱裡無法啟動 Git Bash：第一次就請求在沙箱外執行

- 日期：2026-11-30｜決定者：使用者（選 D），Claude（調查與做法）
- 證據：在 `mxc` 沙箱（`:workspace`）直接執行，`git.exe`、`node`、`jq` 成功；Git for Windows 的 `bash`、`gawk`、`true`、`uname`、`cygpath` 都是 exit 127、沒有輸出；在沙箱外 `true` 成功。失敗的都使用 `msys-2.0.dll`。
- 原因：在沙箱裡用 node 啟動，真正的錯誤碼是 `0xC0000142`（DLL 初始化失敗）。核心檔讀得到，工作與暫存資料夾可寫，所以不是檔案權限。用小程式在 `\BaseNamedObjects` 與 `\Sessions\1\BaseNamedObjects` 建立物件資料夾：沙箱外成功，沙箱內 `0xC0000022`（拒絕存取）。Cygwin／MSYS 啟動時要建立這種物件，所以這是最可能的原因；沒有追蹤到它失敗的那一行。這不是我們能修的。
- 2026-11-30 15:10 使用者再執行 doctor，Codex 在沙箱裡也試了直接用 bash：指定 Git Bash 時沒有輸出；另一次找到的是 `WindowsApps\bash.exe`（WSL），沙箱拒絕啟動（packaged app，`WIN32_ERROR(5)`）。
- 影響：知識庫的 skill 腳本是 bash，Codex 會要求在沙箱外執行，每次都要使用者同意。hook 不受影響（SessionStart 有寫出心跳檔）。
- 更正：D-028 寫「`mxc` 可用」，只用 `cmd` 的 echo 驗證過，不足以代表 skill 可用。
- 沙箱內用 node 測：知識庫讀得到、**寫不進去**（EPERM），因為它在工作資料夾外面。所以就算改寫成 Node.js，蒸餾、交接等要寫入的動作預設還是得在沙箱外執行。
- 決定：(1) 注入的說明與 skill 寫明第一次就請求在沙箱外執行，被拒絕就停下來，不要換別的 shell 再試；(2) 只呼叫腳本的指令改成 `& '<Git>/bin/bash.exe' '<scripts>/X.sh' <參數>`，不再包一層 `-c`，這樣使用者有機會只放行一支腳本，而不是任何 bash 指令；有環境變數或多行的指令仍用 `-c`；(3) README 提醒不要對 `bash.exe -c` 選一律允許。
- 沒選的做法：改寫成 Node.js（約 2,300 行，只有只讀的動作受惠，且難跟上原版）；維持現狀（實測試三次、1 分 40 秒才成功）；替使用者寫好放行規則（授權應該由使用者自己決定）。
- 2026-11-30 17:04 使用者驗證：AI 第一次就請求在沙箱外執行，只發出一次指令，16 秒完成（改之前失敗多次、1 分 40 秒）。「一律允許」實際會放行多大範圍，沒有測過。

## D-035 狀態列的每一條都加上標籤

- 日期：2026-11-30｜決定者：使用者（指出看不出三條是什麼），Claude（做法）
- 背景：`default` 與 `minimal` 沿用原版，只畫進度條或百分比，沒有說明是哪一項。
- 決定：每個版型都用 3 個字以內的標籤 `ctx`、`5h`、`7d`（使用者要求，第一版的 `context`、`5h limit`、`weekly` 太佔空間）。`default` 的條從實心方塊 `█░` 改成細線 `━─`，上下高度變小（使用者要求）。測試 R6 檢查每個數字都緊跟在自己的標籤後面。
- 沒選的做法：用中文標籤。畫面其他文字是英文，而且 repo 也給英文使用者用。
- 真 Codex 最多顯示 3 行，其餘截成 `…`。`fancy` 已經用滿 3 行，所以第 3 行在 80 欄內最壞情況也要放得下（測試 R8）。每組「標籤＋條＋數字」用 U+00A0 黏住，換行時不會拆開（測試 R7）。

## D-036 圖示預設關閉；狀態列顯示使用者名稱

- 日期：2026-11-30｜決定者：使用者（同意預設關閉圖示、要求可以顯示人的名稱），Claude（做法）
- 圖示：沒有 Nerd Font 的終端機會顯示 `�`（使用者的畫面就是這樣），所以 `SHOW_ICONS` 預設 `false`；`powerline` 的箭頭改用 `>`。沒有圖示後，`default` 第一行改用 ` | ` 分隔每一段。
- 名稱：原版在模型後面有帳號一段，移植時因為 Codex 的資料沒有帳號而拿掉。現在放回同一個位置，內容是 `USER_NAME`，沒設定就用電腦的登入名稱；`SHOW_USER=false` 可以隱藏。名稱前面放 👤，`pure` 寫 `user:`（使用者指出只有名字看不出是什麼）。資料夾與分支同理加上 📁、🌿，`pure` 寫 `dir:`、`git:`；`SHOW_ICONS=true` 時換成 Nerd Font 圖示。名稱只畫在自己的畫面上，不會寫進檔案或送出去。
- 沒選的做法：讀 Codex 的登入資料（`auth.json`）取得帳號。那個檔案有登入憑證，狀態列不該讀它。

## D-037 名稱預設為 Codex 的登入帳號

- 日期：2026-11-30｜決定者：使用者（要求預設為登入帳號名稱），Claude（做法）
- 決定：順序是 `USER_NAME` → Codex 登入帳號 email `@` 前面那段 → 電腦登入名稱（沒登入、用 API key 或問不到時）。只取前段：比較短，截圖也不會露出整個 email。
- 做法：在背景執行 `codex app-server`，問官方的 `account/read`（`refreshToken: false`）。它回 email 與方案，不回憑證，也沒有顯示名稱。實測約 2 秒，關掉輸入後會自己結束，不會再啟動一份狀態列。答案只放在記憶體，每 10 分鐘更新；還沒回答時不顯示名稱。
- 沒選的做法：讀 `auth.json`（有登入憑證）；顯示整個 email。
- 取代 D-036 的「沒設定就用電腦的登入名稱」。
- 2026-11-30 修正：測試 G1 偶爾失敗（9 次有 1 次，讀取花了 360 ms，上限 250）。量測：問帳號讓第一次讀取的中位數從 17 ms 變成 43 ms，因為啟動程式會卡住主程式。改成先回答、再去問，沒有放寬測試門檻。

## D-038 壓縮後不再重複補注入；README 寫版本

- 日期：2026-11-30｜決定者：Claude（修正錯誤）；README 寫版本由使用者要求
- 怎麼發現的：在拋棄式環境開真的 Codex 0.172.0，模型換成照劇本回話的本機假模型，記錄 Codex 實際送出的內容。`/compact` 之後的第一個請求裡，知識庫說明、專案記憶與規則各出現 2 份。
- 對照組：請求前刪掉我們的 `compact-<sid>` 標記，仍有 1 份，證明是 Codex 自己觸發的 `SessionStart`；官方文件也這樣寫。
- 決定：`SessionStart`（compact、clear）執行時清掉標記，下一則訊息就不再補。標記與補注入保留，當作沒有觸發時的備援。
- 沒選的做法：拿掉 `PostCompact` hook。要重新信任，而且少了備援。
- 版本：兩份 README 標示版本，測試 V1 確認它跟兩個外掛與狀態列程式一致。
- 升到 0.2.0（使用者決定）：從第一次推送到現在一直是 0.1.0，而心跳檔靠版本號判斷「升級後 hook 沒有重新信任」，**版本號不變就偵測不到**。之後每次更新 hook 都要升版。
- 已經在用 0.1.0 的人：升級後要重新信任 hook，狀態列會提醒。

## D-039 狀態列先回答，再啟動 git 與帳號查詢

- 日期：2026-11-30｜決定者：Claude（修正錯誤）
- 證據：同時跑 4 份測試、共 24 次，G1（每次讀取要在 250 ms 內）失敗次數與最慢的讀取：

| 版本 | 失敗 | 最慢 |
| --- | --- | --- |
| 有帳號查詢，直接啟動 | 8 | 785 ms |
| 帳號查詢改成回答後才啟動 | 2 | 306 ms |
| 完全沒有帳號查詢 | 2 | 360 ms |

- 判斷：Windows 上啟動程式的那一刻會卡住主程式，Codex 的上限是 1 秒，超過就停止更新。帳號查詢讓它變糟，git 原本也有同樣問題。
- 決定：兩者都改成先排程，回答送出後才啟動。沒有放寬測試門檻。

## D-040 先掃描機密，再放進 git；補上 evidence 的定義；0.2.1

- 日期：2026-11-30｜決定者：使用者（同意修改），Claude（做法）
- 怎麼發現的：用真 AI 驗證機密掃描（docs/testing.md §11）。commit 有被擋下，但 `.git` 裡留了一個沒被引用的物件，內容含完整金鑰：`git add` 會先把內容存成物件，`git reset` 不會刪它。
- 決定：掃描改在拋棄式的 index 與物件資料夾裡做（`GIT_INDEX_FILE`、`GIT_OBJECT_DIRECTORY`，用 `GIT_ALTERNATE_OBJECT_DIRECTORIES` 讀知識庫既有的物件），掃完整個刪掉，通過才真的 `git add`。**沒辦法掃描就不提交**。
- 沒選的做法：擋下後再清物件（`git prune` 會連其他沒被引用的物件一起刪）；自己比對檔案內容（要重做 git 對目錄、搬移、換行的處理）。
- 已知限制：暫存資料夾在系統的暫存區，內容會短暫存在，結束時刪除；程式被強制中斷時可能留下。已經被舊版寫進 `.git` 的物件不會自動清掉。
- `evidence`：原版 `SCHEMA.md` 只列 `tested | documented | inferred`，AI 兩次標得不一樣。範本補上定義，`CODEX-NOTES.md` 也寫一份，因為既有知識庫的 `SCHEMA.md` 不會自動更新。

## D-041 指令要能通過 PowerShell 5.1；0.2.2

- 日期：2026-12-01｜決定者：使用者（同意修改），Claude（做法）
- 怎麼發現的：用真 AI 驗證自動交接（docs/testing.md §11 第 3 項）。交接完成了，但最後登記標記的多行指令語法錯誤。
- 原因：Windows PowerShell 5.1 呼叫外部程式時，會吃掉參數裡的雙引號。重現後發現影響不只這一步：路徑有空白的使用者，用 `bash -c` 的指令可能讀錯路徑。
- 決定：
  1. skill 裡的多行指令改成腳本（`mark-handoff.sh`、`check-moved.sh`），由 `port-skills.js` 轉換，跟上游同步時會自動套用。
  2. 開場說明改成：`-c` 裡的引號一律寫成單引號再重複，不要出現雙引號；讀文字檔要指定 UTF-8。
  3. `CODEX-NOTES.md` 請 AI 省略 `OMK_AUTO_MEMORY_DIR`：腳本會從目前資料夾自己找，指令就變成直接呼叫腳本（D-034 要的形式）。
  4. 加測試：所有 skill 的每一條指令都經過真的 PowerShell 5.1，路徑含空白與中文。
- 沒選的做法：把 `"` 寫成 `\"`（PowerShell 7.3 之後傳參數的規則不同，同一種寫法可能在另一版壞掉）；改用標準輸入餵給 bash（不能只放行單一腳本）。
- 已知限制：路徑含單引號（例如 `O'Brien`）沒有處理；只驗證了 PowerShell 5.1。
