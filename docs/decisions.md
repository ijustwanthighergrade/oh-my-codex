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

## D-011 外掛升級後 hook 要重新信任：採方案 A（心跳檔）

- 日期：2026-11-27｜決定者：使用者（計畫書決策第 6 項）｜依據：實驗 5
- 實驗 5：外掛資料夾裡任何檔案變動，外掛的 hook 就失效，而且只顯示「Failed」。
- 方案 A：hook 跟著外掛安裝；每個 hook 執行時寫心跳檔記下版本，狀態列與 `$kb-doctor` 發現「已安裝版本比心跳新」就提醒使用者到 `/hooks` 重新信任。
- 沒選的方案 B：把 hook 寫進使用者的 `hooks.json` 指向固定入口腳本，升級就不用重新信任，但等於繞過 Codex「程式改了要重新審核」的保護。

## D-012 實驗環境用獨立的 `CODEX_HOME`，放在 `C:\Users\gill\.codex-lab`

- 日期：2026-11-27｜決定者：Claude
- 理由：實驗會反覆新增、修改 hook 與外掛，不能動到使用者平常用的 Codex。原本想放在系統暫存資料夾，但 Codex 拒絕在 Temp 底下建立輔助程式，所以改放在使用者家目錄。

## D-013 匯入上游檔案用 `git archive`，保持原始位元組

- 日期：2026-11-27｜決定者：Claude
- 理由：Windows 上的 git 預設會把換行轉成 CRLF，bash 腳本遇到 CRLF 會壞掉。`git archive` 直接從 git 紀錄匯出，原版因為有 `.gitattributes` 設定，匯出的就是 LF。oh-my-agy 沒有這個設定，借來的兩支腳本手動轉回 LF。

## D-014 分支策略：只 push 功能分支，不建立 `main`

- 日期：2026-11-27｜決定者：Claude（依使用者的授權範圍）
- 背景：GitHub 上的 repo 原本是空的，沒有 `main`。使用者授權 commit 與 push，但規則是不在 `main` 上直接 commit。
- 決定：所有工作放在 `feat/...` 分支。
- 待使用者決定：GitHub 開 PR 需要一個目標分支。要開 PR，得先由使用者決定怎麼建立 `main`（例如從第一個「原封不動匯入」的 commit 建立）。
