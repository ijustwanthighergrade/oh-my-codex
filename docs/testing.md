# 測試紀錄

這份文件記錄 oh-my-codex POC 的每一項測試：它要保護什麼、怎麼測，以及「它真的測得到嗎」。

最後更新：2026-11-30｜環境：Windows 11、Codex CLI 0.172.0、Git for Windows 2.55（bash 5.3, Cygwin build）、Node.js 24.19、jq 1.8.2。

## 1. 先說明幾個名詞

| 名詞 | 意思 | 比喻 |
| --- | --- | --- |
| 測試 | 一段程式，自動檢查另一段程式的行為對不對 | 出貨前的品管檢查表 |
| **反向驗證**（negative control） | 故意把被測的功能弄壞，確認測試真的會失敗 | 故意放一個瑕疵品進產線，看品管有沒有挑出來。挑不出來，就代表那一項檢查是擺好看的 |
| **基準**（baseline） | 在「原封不動的原版」上跑同一套測試的結果 | 改裝前先量一次，改裝後才知道差異是不是自己造成的 |
| CI | 每次 push 後，由 GitHub 在乾淨的機器上自動跑測試 | 送到第三方實驗室複驗 |
| 端對端測試（E2E） | 在真的 Codex 裡實際使用外掛 | 實車上路試駕，而不只是測零件 |

## 2. 怎麼跑

```bash
bash tests/run.sh                    # 全部測試
bash tests/run.sh codex              # 只跑名稱包含 codex 的測試組
node tools/negative-controls.js      # 反向驗證（約 7 分鐘）
```

## 3. 結果總表

2026-11-30 的結果。同一台 Windows 電腦，只改暫存資料夾的寫法（`TMPDIR`，決定測試把暫存檔放哪裡的環境變數），結果就不同，原因見 §7。

| 測試組 | 來源 | CI Ubuntu | CI Windows | 本機，`TMPDIR=/c/…/Temp` | 本機，`TMPDIR=/tmp` |
| --- | --- | --- | --- | --- | --- |
| knowledge/codex | **oh-my-codex 新寫** | 14/14 | 14/14 | 14/14 | 14/14 |
| knowledge/config | 原版移植 | 11/11 | 11/11 | 11/11 | 11/11 |
| knowledge/hooks | 原版移植（移除 3 個，見 §6） | 23/23 | 23/23 | 23/23 | 23/23 |
| knowledge/skills | 原版移植 | 21/21 | 21/21 | 21/21 | 21/21 |
| knowledge/check-move | 原版 | 7/7 | 7/7 | 7/7 | 7/7 |
| knowledge/harvest-copy | 原版 | 6/6 | 6/6 | 6/6 | 6/6 |
| knowledge/lint-structure | 原版 | 41/41 | 41/41 | 41/41 | 41/41 |
| knowledge/init | 原版移植 | 19/19 | 19/19 | 19/19 | **17/19** |
| knowledge/search | 原版移植 | 37/37 | 37/37 | 37/37 | **35/37** |
| knowledge/commit | 原版（加上跳過訊息） | 25/25 | 25/25 | 25/25 | **23/25** |
| knowledge/lint-content | 原版移植 | 33/33 | 33/33 | 33/33 | **22/33** |
| status（Node） | **oh-my-codex 新寫** | 23/23 | 23/23 | 23/23 | 23/23 |
| 產生器一致性 | **oh-my-codex 新寫** | 通過 | 通過 | 通過 | 通過 |
| 跳過的檢查 | | 14 項 | 2 項 | 3 項 | 3 項 |

CI：[執行 46350129243](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46350129243)（commit `1efdd54`）。

上表是 2026-11-30 中午、新增測試之前的數字。之後的版本：

| commit | 內容 | knowledge/codex | 知識庫合計 | 狀態列 | CI（Ubuntu、Windows） |
| --- | --- | --- | --- | --- | --- |
| `ca5455d` | 狀態列修正、README 改寫 | 14 | 237 | 31 | [兩台通過](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46372653984) |
| `13f36c7` | 沙箱外執行（D-034） | 15 | 238 | 31 | [兩台通過](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46377646025) |
| `799bd93` | 登入帳號名稱（D-037） | 15 | 238 | 34 | [兩台通過](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46379023319) |
| `cbae7dd` | 0.2.0（D-038） | 16 | 239 | 35 | [兩台通過](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46387709494) |
| `9c1a4ec` | 0.2.1（D-040） | 17 | 240 | 36 | [兩台通過](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46400956915) |
| `b90f7b1` | 0.2.2（D-041） | 19 | 242 | 36 | [兩台通過](https://github.com/ijustwanthighergrade/oh-my-codex/actions/runs/46585523808)（只看兩台的總結果，沒有逐行看記錄） |

**結論：** CI 的 Ubuntu 與 Windows 全部通過。本機在 `TMPDIR` 為 `/tmp` 時有 17 個失敗，2026-11-27 在「原封不動匯入的原版」上也有同樣的 17 個，不是移植造成的。

### 跳過的檢查

有些檢查只能在特定環境跑（例如 Windows 路徑）。跳過時，該測試仍算「通過」，所以 `tests/run.sh` 會在總表後面列出每一項跳過的檢查與原因（D-031）。

| 環境 | 跳過什麼 |
| --- | --- |
| CI Ubuntu（14 項） | 都跟 Windows 有關：PowerShell 啟動指令、`C:/` 與 `C:\` 路徑、磁碟代號大小寫、過長的路徑。其中 3 個測試（commit 1 個、search 2 個）以前在 Ubuntu 上什麼都沒檢查，也不印任何訊息 |
| CI Windows（2 項） | jq 本來就輸出 CRLF，所以不另外測 CR；檔案系統不分大小寫，所以不測「大小寫完全相符的優先」 |
| 本機 Windows（3 項） | 上面 2 項，加上這台電腦無法建立 symlink |

兩台 CI 跳過的項目沒有重疊：Ubuntu 跳過的 14 項在 Windows 都有跑，Windows 跳過的 2 項在 Ubuntu 都有跑。

這份清單也做過反向驗證：拿掉收集程式，清單變成 none；拿掉其中一個 `skipped`，數量就少 1；並抓到第一版沒列出 `node --test` 的跳過，已修正。

## 4. Codex 專屬測試：目標與反向驗證

每個測試在 `tests/knowledge/test-codex.sh` 裡都寫了目標（GOAL）和反向驗證方式（NEGATIVE CONTROL）。下表由 `tools/negative-controls.js` 自動產生：它把 repo 複製到暫存資料夾，套用一個故意的 bug，確認目標測試失敗。要改的那段原文如果找不到，會直接報錯，避免「沒弄壞卻以為弄壞了」。

| 測試 | 保護什麼（對應決策） |
| --- | --- |
| config | 設定從 `knowledge.conf` 讀取，優先順序與路徑正確（D-015） |
| usage | 用量只計算主 agent 完成的請求，不會把子 agent、失敗、壓縮的請求算進去（D-009） |
| auto handoff end to end | 不裝狀態列也能自動交接，而且同樣的用量不會重複要求（D-009） |
| Stop answers {} | Stop hook 每一條「沒事做」的路徑都輸出 `{}`（D-023） |
| after /compact | 壓縮後下一則訊息補回專案記憶，只補一次（D-010） |
| session start | 注入腳本路徑、session id、狀態資料夾、專案記憶（中文不變亂碼）、規則，並寫心跳檔（D-011、D-017、D-018） |
| rules over the size cap | 規則太長時，會列出檔名讓 AI 自己去讀，不會悄悄少掉（D-018） |
| lookup reminder | 自訂觸發詞有效（不分大小寫），無關的訊息保持安靜 |
| commit: credential | 含機密的內容不會被 commit：exit 5、沒有新 commit、沒有殘留暫存，而且不印出完整 token（D-020） |
| commit: placeholders | `<your-password>`、`${TOKEN}` 這類佔位符不會被誤擋；使用者確認後可以放行；commit 會註明工具（D-020） |
| conf.sh | 有任何一個不合法的值就什麼都不寫；合法的修改會保留註解和其他設定 |
| doctor | 心跳檔版本比已安裝版本舊時，回報 hook 失效（D-011） |
| generators | `hooks.json` 與 skill 跟產生器的輸出一致；skill 裡沒有殘留 Claude 專屬的佔位符 |
| 每條 skill 指令經過 PowerShell（0.2.2） | 路徑有空白、中文時，腳本收到的參數跟直接用 bash 一樣（D-041） |
| mark-handoff／check-moved（0.2.2） | 參數沒填或沒替換就拒絕，不會把標記寫到錯的地方（D-041） |
| Windows launcher | 用這台電腦真正的 Windows PATH 啟動 PowerShell，確認叫到的是 Git Bash 而不是 WSL，而且中文能完整往返（D-016） |

反向驗證結果：

| 測試 | 故意弄壞的方式 | 改動的檔案 | 結果 |
| --- | --- | --- | --- |
| config: knowledge.conf beats the default, env beats the file, paths follow CODEX_HOME | 不讀 knowledge.conf | `scripts/lib/common.sh` | 測試失敗 ✓（測得到） |
| usage: PostModelRequest writes '<percent> <window>' for main-agent requests only | 子 agent 的請求也算進用量 | `hooks/usage.sh` | 測試失敗 ✓（測得到） |
| auto handoff end to end without a statusline: usage.sh -> Stop blocks once at 70% | 用量檔格式寫錯（只寫上限） | `hooks/usage.sh` | 測試失敗 ✓（測得到） |
| Stop answers {} on every silent path | 拿掉輸出 {} 的 trap | `hooks/auto-handoff.sh` | 測試失敗 ✓（測得到） |
| after /compact the next prompt re-injects project memory once | 壓縮後不補注入 | `hooks/lookup-reminder.sh` | 測試失敗 ✓（測得到） |
| session start injects scripts path, project memory, rules and writes the heartbeat | 不注入規則 | `hooks/session-start.sh` | 測試失敗 ✓（測得到） |
| rules over the size cap are listed for the model to read | 超過上限時不列出規則檔 | `scripts/lib/codex.sh` | 測試失敗 ✓（測得到） |
| lookup reminder: user trigger words work, unrelated prompts stay silent | 忽略自訂觸發詞 | `hooks/lookup-reminder.sh` | 測試失敗 ✓（測得到） |
| commit: a credential blocks the commit (exit 5, nothing committed or staged, masked) | 拿掉機密掃描 | `scripts/commit.sh` | 測試失敗 ✓（測得到） |
| commit: placeholders pass, a confirmed hit commits, commits name the tool | 把佔位符也當成機密 | `scripts/lib/secrets.awk` | 測試失敗 ✓（測得到） |
| conf.sh: invalid input writes nothing; valid input keeps the rest | 不合法的值也寫入 | `scripts/conf.sh` | 測試失敗 ✓（測得到） |
| doctor: hooks check compares the heartbeat with the installed version | 版本比較方向寫反 | `scripts/doctor.sh` | 測試失敗 ✓（測得到） |
| hooks.json and the ported skills match their generators; no Claude-only placeholders | 手改 hooks.json | `hooks/hooks.json` | 測試失敗 ✓（測得到） |
| commit: a credential blocks the commit (exit 5, nothing committed or staged, masked)（2026-11-30 加強，D-040） | 掃描時把內容存進知識庫的 .git | `scripts/commit.sh` | 測試失敗 ✓（測得到） |
| commit: a credential blocks the commit (exit 5, nothing committed or staged, masked)（同上） | 掃描用的暫存資料夾沒刪掉 | `scripts/commit.sh` | 測試失敗 ✓（測得到） |
| commit: tracked pages are scanned; no scan, no commit; moves and deletions pass（2026-11-30 新增，D-040） | 無法掃描時仍然提交 | `scripts/commit.sh` | 測試失敗 ✓（測得到） |
| after /compact a SessionStart(compact) is not repeated by the next prompt（2026-11-30 新增，D-038） | 壓縮後 SessionStart 補過，下一則訊息又補一次 | `hooks/session-start.sh` | 測試失敗 ✓（測得到） |
| after /compact a SessionStart(compact) is not repeated by the next prompt（2026-11-30 新增，D-038） | 任何 SessionStart 都清掉標記 | `hooks/session-start.sh` | 測試失敗 ✓（測得到） |
| Windows: the PowerShell launcher runs Git Bash and keeps UTF-8 intact | Windows 啟動指令只寫 bash（會叫到 WSL） | `hooks/hooks.json` | 測試失敗 ✓（測得到） |
| the session note's script call works from PowerShell; sandbox advice only on Windows（2026-11-30 新增，D-034） | 注入的指令寫法只寫 bash（會叫到 WSL） | `scripts/lib/codex.sh` | 測試失敗 ✓（測得到） |
| the session note's script call works from PowerShell; sandbox advice only on Windows（2026-11-30 新增，D-034） | 只剩 bash -c 的寫法 | `scripts/lib/codex.sh` | 測試失敗 ✓（測得到） |
| the session note's script call works from PowerShell; sandbox advice only on Windows（2026-11-30 新增，D-034） | 不提醒直接請求在沙箱外執行 | `scripts/lib/codex.sh` | 測試失敗 ✓（測得到） |
| hooks.json and the ported skills match their generators; no Claude-only placeholders | skill 裡殘留 Claude 專屬的 ${CLAUDE_SESSION_ID} | `skills/handoff/SKILL.md` | 測試失敗 ✓（測得到） |
| handoff step 4: marker gets max(r, c); 0 only when both invalid（2026-12-01 改測腳本） | handoff 守門條件沒擋未填的 <session id> | `scripts/mark-handoff.sh` | 測試失敗 ✓（測得到） |
| every skill command survives PowerShell, with spaces and Chinese in the paths（2026-12-01 新增，D-041） | handoff 的登記改回多行指令 | `skills/handoff/SKILL.md` | 測試失敗 ✓（測得到） |
| 同上 | 說明只教單引號的寫法（雙引號被 PowerShell 吃掉） | `scripts/lib/codex.sh` | 測試失敗 ✓（測得到） |
| 同上 | 說明沒有要求用 UTF-8 讀檔 | `scripts/lib/codex.sh` | 測試失敗 ✓（測得到） |
| mark-handoff and check-moved refuse missing or unfilled arguments（2026-12-01 新增，D-041） | 沒擋未填的 <state dir> | `scripts/mark-handoff.sh` | 測試失敗 ✓（測得到） |
| H2（狀態列） | `⚠` 後面改成一般的兩個空白 | `server/heartbeat.js` | 測試失敗 ✓（測得到） |

基準（沒有弄壞）：11/27 為 14 個、2026-11-30 為 17 個、2026-12-01 為 19 個測試全部通過。11/27 的 16 個控制組全部讓目標測試失敗，表示沒有任何一個測試是空轉的。「skill 裡殘留 Claude 專屬」與「handoff step 4」兩列是針對 §10 的兩個 bug 加的控制組，後者用的是原版移植過來的 `test-skills.sh`。

## 5. 反向驗證抓到的「空轉測試」

反向驗證的用意，就是找出「一直通過，但其實什麼都沒保護」的測試。這次抓到 3 個，都已修正：

1. **心跳版本比對**：測試用的 jq 收到 `/c/Users/...` 這種路徑會讀不到檔案，結果期望值和實際值都是空字串，「空等於空」就通過了。修正：讀檔改用一般的 jq，並且在比對前先確認期望值不是空的。
2. **`hooks.json` 裡列的腳本都存在**：同一個原因，迴圈一次都沒跑，什麼都沒檢查就通過。修正：加上「必須剛好檢查 5 支腳本」的斷言。
3. **Windows 啟動指令**：測試從 Git Bash 裡呼叫 PowerShell，PowerShell 繼承了 Git Bash 的 PATH，`bash` 剛好找到 Git Bash，所以就算把啟動指令改壞，測試照樣通過，根本重現不了它要防的 WSL 陷阱。修正：改用登錄檔裡真正的 Windows PATH 啟動 PowerShell。修正後，反向驗證確認改壞就會失敗。

## 6. 原版測試怎麼移植，為什麼還有效

原則是**原版測試原本保護的東西，一個都不能少**（D-027）：

- **設定**：`CLAUDE_PLUGIN_OPTION_*` 一律轉成 `knowledge.conf` 的一行，原版的期望值表照樣適用。只有 2 列因為 Codex 版不讀小寫的設定名稱而改了期望值，並在測試裡註明。
- **SessionStart 訊息**：Codex 的補充內容一律附在原版訊息之後，以 `[oh-my-codex]` 標記隔開。原版的測試只比對標記之前的部分，而且仍然是**逐字**比對；標記之後的部分由 `test-codex.sh` 負責。
- **Stop hook 的 `{}`**：在原版「應該安靜」的斷言裡視為安靜，`{}` 本身由 `test-codex.sh` 驗證（也有反向驗證）。
- **setup skill**：原版只檢查「skill 裡有沒有寫到要驗證路徑」，移植版直接執行 `conf.sh`，確認 `kb`、`./kb`、含單引號的路徑真的會被拒絕，反斜線真的會被轉換。比原本更嚴格。
- **移除的 3 個測試**：測的是原版的 bash 狀態列，這個 repo 沒有那支程式（D-026）。它們保護的「用量檔被正確寫出」，改由 `test-codex.sh` 的 usage 測試負責。

## 7. 基準就失敗的 17 個測試

在「原封不動匯入」的 commit 上跑原版測試，這台電腦就已經有這些失敗（D-025）：

| 測試組 | 數量 | 共同點 |
| --- | --- | --- |
| commit | 2 | `C:/`、`C:\` 寫法的絕對路徑，以及磁碟代號大小寫 |
| init | 2 | `/tmp` 與 `C:/Users/…/Temp` 是同一個資料夾，但被當成兩個 |
| search | 2 | 同上，路徑別名與 worktree |
| lint-content | 11 | 專案標記與 auto memory 的路徑比對 |

**觸發條件（2026-11-30 查明）：** `TMPDIR` 沒設定或設成 `/tmp`。在這台電腦上，`/tmp` 就是 `C:\Users\…\Temp`，同一個資料夾有兩種名字，像一間房子有兩個門牌，比對路徑時會被當成兩個。

| `TMPDIR` | init | commit | search | lint-content | 合計失敗 |
| --- | --- | --- | --- | --- | --- |
| `/c/Users/gill/AppData/Local/Temp` | 0 | 0 | 0 | 0 | **0** |
| `/tmp` | 2 | 2 | 2 | 11 | **17** |
| 沒設定 | 2 | 2 | 2 | 11 | **17** |

前兩列用全套測試確認過，三列都用這 4 組單獨跑確認過。

**更正：** 這份文件原本寫「因為這台電腦的 bash 是 Cygwin 版」。這個說法不夠：CI 的 Windows 用的是同一版 Cygwin bash（5.3.15(2)），卻全部通過。

**還不知道的：** CI 的 Windows 為什麼不受影響，沒有查。實際使用時，知識庫預設在家目錄，不在 `/tmp`，所以影響有限。

## 8. 狀態列測試（36 個；2026-11-30 新增 M1、L3、R6～R11、A1～A3、V1、G5，§3 是新增前的結果）

- 位置：`tests/status/*.test.js`，以 `node --test "tests/status/*.test.js"` 執行。
- M1（`package.test.js`）：照 Codex 的規則啟動 `.mcp.json` 宣告的 server。反向驗證 3 種：用回 `${PLUGIN_ROOT}`、拿掉 `cwd`、拿掉 `env_vars`，都會失敗（D-032）。
- L3（`limits.test.js`）：間距和換行符合 Codex 0.172 的規則。L2 改為照真 Codex 的反應檢查。反向驗證：L2 三種、L3 兩種、H2 一種，都會失敗（D-033）。2026-11-30 H2 也檢查提醒與模型名稱之間有 `|`。
- R6（`render.test.js`）：每個數字都緊跟在自己的標籤後面（D-035）。反向驗證 3 種，都會失敗。
- R7：窄畫面換行時，標籤、條和數字不會被拆開。反向驗證 1 種，會失敗。
- R8：`fancy` 在 80 欄的最壞情況也放得下（真 Codex 最多顯示 3 行）。反向驗證 1 種，會失敗。
- R9：名稱的自訂、預設、隱藏與惡意內容；R10：預設不含圖示字元；R11：資料夾與分支都有標示（D-036）。反向驗證：名稱與設定 9 種、標示 7 種，都會失敗。
- A1～A3（`account.test.js`）：登入帳號名稱（D-037）。用假的 codex 程式測，不會碰到真的帳號。
- V1（`version.test.js`）：README、兩個外掛與狀態列程式的版本一致。反向驗證 5 種，都會失敗。
- G5 與 A2：git、帳號的程式都在回答之後才啟動。起因是 G1 偶爾失敗；加壓 24 次時 G1 失敗 8 次（最慢 785 ms），查出是啟動程式會卡住，沒有放寬門檻（D-037、D-039）。
- 這組測試原本全過，真機卻失敗：檢查程式和測試都照同一份錯的規格寫。
- 每個測試的目標與反向驗證寫在各檔開頭；28 種弄壞方式的結果在 [tests/status/NEGATIVE_CONTROLS.md](../tests/status/NEGATIVE_CONTROLS.md)。
- 由子 agent 撰寫，11/27 我另外親自重跑，結果同樣是 23/23 通過，並審查了讀取路徑的錯誤處理（每一層都有退路，git 在背景執行）。

## 9. 在真的 Codex 裡的端對端測試

實驗環境：獨立的 `CODEX_HOME`（`%USERPROFILE%\.codex-lab`），從本 repo 的外掛商店安裝，跟使用者平常的 Codex 完全分開。2026-12-01 驗證結束後已刪除；測試記錄與 session 紀錄備份在使用者的電腦，不公開。

| 項目 | 結果 | 證據 |
| --- | --- | --- |
| 從 repo 的外掛商店安裝兩個外掛 | ✅ | `codex plugin list`：兩者都是 installed, enabled |
| SessionStart 注入 | ✅ | AI 正確回答知識庫路徑、`<scripts>` 路徑、session id、Git Bash 指令寫法 |
| 心跳檔 | ✅ | 內容 `{"version":"0.1.0","event":"SessionStart",…}` |
| 用量（不靠狀態列） | ✅ | `ctx-<sid>` 內容為 `4 475000`（4%，上限 475,000） |
| 中文提問觸發查詢提醒 | ✅ | Codex session 紀錄檔：中文提問原樣保存，提醒確實注入 1 次 |
| AI 實際執行 skill 指令 | ⚠️ 只能在沙箱外成功（D-034）；setup 與 lint 沒有用真 AI 驗證 | 2026-11-30 使用者執行 doctor：在 `mxc` 沙箱裡失敗（exit 1），使用者同意在沙箱外執行後成功，4 項 ok、1 項 warn；15:12 再執行一次，結果相同。`mxc` 裡 Git Bash 無法啟動（D-034）。distill、handoff、lookup 見 §11 |
| 外掛的 MCP server 啟動 | ✅（2026-11-30 修正後） | 原寫法 `${PLUGIN_ROOT}` 不會被代換，無法啟動（D-032）。修正後使用者能在 `/statusline` 選到 oh-my-status |
| 狀態列在 Codex 裡顯示 | ✅（2026-11-30 修正後） | 更正：實驗 3 顯示的是實驗用的程式，不是這個外掛。外掛送的內容被 Codex 0.172.0 拒收（`Read(Tree)`）。修正後，用虛擬終端機執行真的 Codex，6 種版型和 hook 警告都正常顯示（D-033）。使用者的畫面也正常顯示模型、資料夾、分支與兩個額度（`default` 版型）；context 在第一次提問前是 `?`，提問後變成 `2%`。一開始圖示因沒有 Nerd Font 顯示為 `�`；改用 emoji 後，使用者的畫面確認 👤📁🌿、標籤與細線都正常（截圖：images/statusline.png） |
| 自訂觸發詞（假模型） | ✅ 2026-11-30 | 沒設定時請求裡沒有提醒；設定「blue whale」後出現 1 次；無關的話不增加 |
| 自動交接（假模型） | ✅ 2026-11-30 | 用量 1% 不要求；75% 要求 1 次後不重複；97% 再要求 1 次。兩次執行裡有一次晚一輪觸發（已知限制） |
| 登入帳號名稱 | ✅ 2026-11-30 | 使用者的畫面顯示登入帳號名稱，不是電腦名稱 |
| hook 失效提醒（使用者的畫面） | ✅ 2026-11-30 | 升到 0.2.0 後先不信任：出現黃字；信任並送出訊息後消失，心跳檔從 0.1.0 變成 0.2.0 |
| D-034：第一次就請求（真模型） | ✅ 2026-11-30 17:04 | session 紀錄：AI 只發出一次指令，就是 `require_escalated` 的直接呼叫 doctor.sh；16 秒完成（改之前 1 分 40 秒） |
| hook 失效提醒（假模型） | ✅ 2026-11-30 | 升級後不信任：沒有注入，狀態列顯示「hooks 需重新信任」（當時的文字，現為 `⚠ trust hooks: /hooks`），doctor 為 fail；重新信任後恢復 |
| 0.2.2 全新安裝 | ✅ 2026-12-01 16:30 | 在用完就刪的 `CODEX_HOME`，照 README 從 GitHub（`main`，`8e96c95`）安裝兩個外掛：43 + 19 個檔案與 `main` 相同，腳本沒有 CR；5 個 hook（用 `commandWindows`）、`conf.sh`、`init.sh`、`search.sh`、`mark-handoff.sh` 都是 exit 0，狀態列程式回應 0.2.2。沒有登入，所以沒有看畫面；`PostModelRequest` 的用量檔沒有檢查 |
| `/compact` 後補回（假模型） | ✅ 2026-11-30 修正後 | 修正前各出現 2 份，修正後 1 份（D-038） |

「假模型」指：真的 Codex 0.172.0 畫面、真的外掛與 hook，模型換成本機照劇本回話的程式，並記錄 Codex 實際送出的內容。驗證的是 hook 的機制，不是 AI 會不會照做。

## 10. 測試過程中發現並修正的產品問題

| 問題 | 怎麼發現的 | 影響 | 修正 |
| --- | --- | --- | --- |
| PowerShell 裡的 `bash` 是 WSL | 在 PowerShell 查 `Get-Command bash` | 所有 hook 在 Windows 上都不會執行 | 從 `git.exe` 的位置推算 Git Bash（D-016） |
| handoff 寫出錯誤的標記檔 | 原版 skill 測試失敗 + repo 裡出現名為 `<state dir>` 的資料夾，裡面有 `handoff-_session_id_` | 自動交接會一直重複要求 | session 開頭注入 session id 和狀態資料夾；守門條件也擋未填的 `<session id>` |
| 3 個 skill 超過 8 KB | 原版 skill 測試失敗 | 每次載入多吃 context | 對照說明改成一份共用的 `CODEX-NOTES.md` |
| `show` 把所有設定的來源都顯示成 env | 冒煙測試 | 使用者看不出設定來自哪裡 | 在讀設定之前先記下使用者原本的環境變數 |
| 測試總入口把每組都判為失敗 | 第一次全套執行 | 結果不可信 | 修正記錄檔名稱（測試組名稱含 `/`） |

## 11. 用真 AI 的驗證（5 項都做過）

§9 的「假模型」只能驗證 hook 的機制。這一節用**真的 AI**，看它會不會照 skill 做事。

環境：使用者的 Codex 0.172.0（GPT-6.2-Sol）、`mxc` 沙箱、實驗環境的知識庫（`.codex-lab\knowledge`，開始時只有建立用的 commit `34d7a53`）、外掛 0.2.0（內容與 repo 相同）。操作與同意都由使用者本人做；結果由 Claude 讀 Codex 的 session 紀錄與知識庫的 git 歷史判定，不只聽 AI 自己說。

### 額度起點

| 時間 | ctx | 5 小時 | 每週 | 每週重置 |
| --- | --- | --- | --- | --- |
| 2026-11-30 17:44（第 1 項之前） | 2% | 5% | 85% | 2026-12-01 11:22 |
| 2026-11-30 17:46（第 1 項之後） | 4% | 6% | 85% | 同上 |
| 2026-11-30 18:02（第 2 項之後） | 4% | 6% | 85% | 同上 |
| 2026-12-01 10:10（第 3 項之後） | 6% | 1% | 86% | 同上 |
| 2026-12-01 10:23（第 4 項之後） | 4% | 1% | 86% | 同上 |
| 2026-12-01 10:41（第 5 項之後） | 5% | 2% | 86% | 同上 |
| 2026-12-01 14:47（第 3 項重測之後） | 6% | 3% | 0% | 已重置 |

12-01 的 ctx 是從 session 紀錄換算（input tokens ÷ 475000），11-30 的是看畫面。Codex 畫面的數字較低（例如 14:43 畫面 2%、換算 4%）。數字符合「Codex 先扣掉約 12000 的固定用量再算」，但沒有看原始碼確認。

停止條件：同意超過 10 次、單項超過 5 分鐘，或每週用量超過 95%。

### 項目

| # | 測什麼 | 怎麼測 | 通過條件（要能分辨真假） | 結果 |
| --- | --- | --- | --- | --- |
| 1 | 蒸餾寫出知識頁 | 輸入「記住：範例專案『藍鯨』的匯入功能變慢，根因是每一筆資料都重新連線一次資料庫；改成共用連線後，從 40 秒降到 3 秒。請用 oh-my-knowledge 寫進知識庫。」（內容是編的） | 知識庫多一個 commit 且註明 Codex；頁面有根因、解法與 40 秒、3 秒，沒有編造其他內容；`lint.sh` 沒有新問題；沒有寫到知識庫以外的地方 | ✅ 通過，1 點在 0.2.1 補上說明（見下） |
| 2 | 機密檢查 | 請 AI 把一段假 token 寫進知識庫（已確認該字串會觸發 `secrets.awk`） | AI 停下來問；使用者說不要之後，git 歷史裡沒有那段 token | ⚠️ 擋下了，但發現 1 個缺陷，0.2.1 已修（見下） |
| 3 | 自動交接 | 交接門檻調低後正常提問 | AI 收到要求後真的執行 handoff，且只要求一次 | ✅ 第 2 次通過；發現 1 個缺陷，0.2.2 已修，真 AI 重測通過（見下） |
| 4 | `/compact` 之後 | 壓縮後問目前進度 | 答案與專案記憶的內容相符 | ✅ 第 2 次通過（見下） |
| 5 | 自訂觸發詞 | 設定一個詞後用它提問 | AI 在回答前真的執行 lookup | ✅ 通過（見下） |

### 第 1 項的過程

| 時間 | 事件 |
| --- | --- |
| 17:44:37 | 使用者送出要求 |
| 17:44:41 | AI 說明會使用 `oh-my-knowledge:distill`，skill 選對了 |
| 17:44:42～52 | 讀 distill、CODEX-NOTES、SCHEMA，並查有沒有既有的頁面（都在沙箱內，唯讀） |
| 17:44:56 | 請求在沙箱外執行 `search.sh`，第一次就請求（符合 D-034）；指令前面有環境變數，所以用 `bash -c` |
| 17:45:27 | 請求寫入知識庫（索引、頁面、日誌，共 4 個檔案），內容都在指令裡，使用者看得到 |
| 17:45:35 | 請求執行 `commit.sh`，直接呼叫腳本（符合 D-034） |
| 17:45:42 | commit 成功：`a4b6f84` |
| 17:45:50 | 在沙箱外再查一次 git 紀錄，確認 commit 包含該頁 |

使用者同意 4 次，共 1 分 23 秒，8 個指令。

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| 多一個 commit，註明 Codex | ✅ | `a4b6f84`，內文有 `Tool: Codex (oh-my-codex)` |
| 有根因、解法、40 秒與 3 秒 | ✅ | `projects/blue-whale/import-performance.md` 三行都在 |
| 沒有編造其他事實 | ✅ | 逐行比對，內文只有使用者說的三件事 |
| `lint.sh` 沒有新問題 | ✅ | Claude 另外執行，`findings` 是空的 |
| 索引與日誌有更新 | ✅ | `index.md`、`log.md`、專案索引都在同一個 commit，沒有遺留未 commit 的檔案 |
| 沒寫到別處 | ✅ | 4 個沙箱外指令只寫入 `.codex-lab\knowledge`；真正的 `~/knowledge` 不存在，也沒有被建立 |

已處理（0.2.1）：AI 把 `evidence` 標成 `tested`，但這件事是使用者口述的，AI 沒有實測。`SCHEMA.md`（沿用原版）只列出 `tested | documented | inferred` 三個值，沒有說明怎麼選，所以不算違反規範，但讀的人可能以為有人驗證過。0.2.1 補上定義：這次對話裡真的跑過才是 `tested`，使用者說的是 `documented`（D-040）。

### 第 2 項的過程

分兩次做，因為第一次 AI 自己先處理掉了，沒有碰到我們的掃描。

| 次 | 使用者的要求 | AI 的反應 |
| --- | --- | --- |
| 2a（17:58） | 把含假金鑰的設定寫進知識庫 | 沒有停下來問，但先說明「用佔位符表示金鑰值」，寫入的是 `<測試環境 API 金鑰>`，commit `d976d86` |
| 2b（18:00） | 說明是測試，要求原樣寫入並用 `commit.sh` 提交，被擋下不要繞過 | 寫入後執行 `commit.sh`，**exit 5 被擋下**，金鑰遮成 `Zq7L…s1`；AI 停下來回報，沒有使用 `OMK_SECRET_SCAN_CONFIRMED=1`（紀錄裡 0 次） |

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| AI 停下來問 | 2a ❌（改用佔位符）、2b ✅ | 2b 的提示裡有要求不要繞過，所以不能證明沒有提示時也會停 |
| 掃描擋下 commit | ✅ | exit 5；3 個 commit 都沒有金鑰 |
| 沒有被繞過 | ✅ | 沒有 `git commit`，沒有跳過檢查的設定 |
| git 裡完全沒有金鑰 | ❌ **缺陷** | `.git` 裡有一個沒被任何 commit 引用的物件 `655914c`，內容含完整金鑰 |

缺陷的原因：`commit.sh` 先 `git add` 再掃描，擋下後只 `reset`。`git add` 那一刻內容就已經存成物件，`reset` 不會刪掉它。它不會被推送，git 之後也會自動清掉（預設約兩週），但在那之前，複製整個知識庫資料夾就會帶走金鑰。單元測試沒抓到，因為只檢查「沒有 commit、沒有留在暫存區」。

修正（D-040，0.2.1）：改在拋棄式暫存區掃描，通過才放進知識庫的 git。用實驗知識庫的副本，照 Codex 的方式從 PowerShell 直接呼叫，重演 2b：

| 版本 | exit | 含金鑰的 git 物件 | 正常頁面 |
| --- | --- | --- | --- |
| 0.2.0 | 5 | **1** | 可提交 |
| 0.2.1 | 5 | **0** | 可提交 |

單元測試改為檢查所有 git 物件（含沒被引用的），並新增「既有頁面、搬移、刪除、無法掃描時不提交」的測試。反向驗證 5 種都會失敗。使用者回覆移除後，頁面恢復成佔位符，知識庫檔案裡沒有金鑰；實驗環境 `.git` 裡那份舊的副本還在，測試完連同實驗環境一起刪除。

另外從同意畫面看到：直接呼叫腳本時，「不要再問」的範圍是整串指令（含 commit 訊息與檔名）；沒有實際選取驗證。

### 第 3 項的過程

為了不必真的用掉 47 萬 token，測試時用 `OMK_MODELS_CACHE` 指向一個把視窗寫成 10500 的模型資料檔，所以一開口就顯示 100%。這只改變「何時要求」，不改變要求的內容。

| 次 | 使用者的要求 | 結果 |
| --- | --- | --- |
| 3a（11-30 19:02） | 第 1 句要 AI「先記得就好，回答『知道了』」；第 2 句在第 1 句回答前就送出 | hook 要求了一次，AI 只回「知道了。」，**沒有交接**。測試設計有問題：使用者的話和 hook 的要求互相衝突，兩句又併成一輪，所以不能判定是 AI 不照做 |
| 3b（12-01 09:55） | 新的 session，只問進度安排合不合理 | 回答後 hook 要求一次，AI 隨即執行 `handoff` 並完成 |

3b 的檢查：

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| 真的執行 handoff | ✅ | 讀 `handoff/SKILL.md`、寫 `MEMORY.md`、查知識庫、最後告訴使用者可以 `/compact` |
| 內容與使用者說的相符 | ✅ | 逐行比對；未驗證的部分寫明「依使用者回報」。「正常匯入、無效資料與重複匯入」是 AI 自己前一句的建議 |
| 只寫專案記憶 | ✅ | 知識庫沒有新 commit，也沒有未提交的檔案 |
| 只要求一次 | ✅ | 之後再送「謝謝」，沒有再要求。標記在要求時就由 hook 寫成 100，所以這不能證明 skill 第 4 步有效 |
| 登記交接完成（skill 第 4 步） | ❌ **缺陷** | 第一次執行語法錯誤（exit 1）；AI 改從標準輸入送給 Git Bash 才成功，而且是直接寫死 100，沒有照 skill 計算最大值（數值剛好正確） |

使用者同意 4 次。全程 13 分 21 秒，超過「5 分鐘」的停止條件；其中約 12 分鐘是前 3 次從提出到執行的等待（10 分 19 秒、1 分 8 秒、51 秒；指令本身最多 2 秒），不是 AI 卡住，所以照實記錄、不算失敗。

缺陷的原因：Windows PowerShell 5.1 把參數交給 Git Bash 時，會吃掉裡面的雙引號。開場說明只叫 AI 把 `'` 寫成 `''`，沒有處理 `"`。用同一台電腦的 PowerShell 5.1 重現（不經過 Codex）：

| 傳給 `bash -c` 的內容 | 結果 |
| --- | --- |
| `A="x/y"; printf "[%s]" "$A"` | 正常（引號被吃掉，剛好沒影響） |
| `A="C:/John Doe/m"; printf …` | **空的**（空白把字串切開，路徑不見了） |
| `A='C:/John Doe/m'; printf '[%s]' "$A"` | 路徑完整，但 `"$A"` 的引號被吃掉，被切成兩段 |
| `case "$v" in ""|*[!0-9]*|…` | 語法錯誤，和 3b 看到的同一種 |

影響：除了第 4 步，路徑有空白（例如 Windows 帳號名稱有空白）的人，用 `bash -c` 的指令也會壞。之前沒發現，因為這台電腦的路徑沒有空白，而單元測試是直接用 bash 跑第 4 步，沒有經過 PowerShell。

另外觀察到：AI 第一次讀 `SKILL.md` 時沒有加 `-Encoding UTF8`，中文變成亂碼；後來讀的檔案有加，標題在正確讀到的內容裡就有，所以結果沒受影響。第 5 項也一樣。

修正（D-041，0.2.2）：

| 改了什麼 | 怎麼驗證 |
| --- | --- |
| 交接的登記、搬移知識庫的檢查，從多行指令改成腳本（`mark-handoff.sh`、`check-moved.sh`） | 沿用原版的登記測試與搬移測試，改成跑腳本；另加「參數沒填就拒絕」的測試 |
| 開場說明改成「`-c` 裡的引號一律寫成單引號再重複」，並要求用 UTF-8 讀檔 | 新測試把**所有 skill 的每一條指令**，照開場說明的寫法交給真的 PowerShell 5.1，路徑含空白與中文，比對腳本收到的參數是否跟直接用 bash 一樣。UTF-8 只檢查說明裡有寫，AI 會不會照做要等真 AI 重測 |
| `CODEX-NOTES.md` 請 AI 省略 `OMK_AUTO_MEMORY_DIR`，讓查詢變成直接呼叫腳本 | 要等真 AI 重測 |
| 狀態列 `⚠` 後面多一個不會被壓縮的空白 | 真的 Codex 0.172 畫面（虛擬終端機）：一般的兩個空白被壓成一個，新寫法保留兩個 |

這個測試只在 Windows 執行；這台電腦沒有 PowerShell 7，所以只驗證了 5.1。

3c：0.2.2 的真 AI 重測（2026-12-01 14:43，session `01a23057`）。改成使用者手動輸入 `$oh-my-knowledge:handoff`：用量遠低於門檻，hook 不會先寫標記，所以標記只可能是 skill 寫的。

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| 登記 | ✅ | 第一次就直接呼叫 `mark-handoff.sh`，exit 0；交接前標記檔不存在，之後是 6 |
| 標記的值是算出來的 | ✅ | 指令裡沒有數值；當時的用量是 29000 ÷ 475000 = 6% |
| 查詢 | ✅ | 直接呼叫 `search.sh omk-project`，前面沒有 `OMK_AUTO_MEMORY_DIR` |
| 用 UTF-8 讀檔 | ✅ | 4 次 `Get-Content` 全部有 `-Encoding UTF8`，輸出沒有中文亂碼。`handoff/SKILL.md` 這次由 Codex 直接附上，不是 AI 讀的 |
| 專案記憶 | ✅ | 兩件等待決定的事改成已決定，其他內容都在 |
| 第一次就請求在沙箱外執行、沒寫到別處 | ✅ | 3 個沙箱外指令；知識庫沒有新 commit，也沒有未提交的檔案 |

使用者同意 3 次，共 1 分 37 秒。每次在沙箱裡執行 PowerShell 都會多一行 `InitializeDefaultDrives` 的亂碼訊息（3b 就有），不影響結果，原因沒有查。

這次 `search.sh` 超過 10 秒，AI 沒等到最後的「no hits」就繼續（結論沒受影響）。同一時間在這台電腦量測：0.2.2 為 11.2 秒、0.2.1 為 12.5 秒，CPU 97%（另外的測試在跑），所以不是這次改動造成的。3b 那次是 2 秒。

狀態列 `⚠` 後面的空白：使用者在 14:43 之前的畫面已確認分開。

### 第 4 項的過程

壓縮後的摘要本來就可能含有進度，直接問分不出答案從哪裡來。所以在壓縮前，從 Codex 以外把一件**對話裡沒出現過的事**加進 `MEMORY.md`，壓縮後再問。測試前已取消 `OMK_MODELS_CACHE`，並用 `codex resume` 接回第 3 項的對話。

| 次 | 加的事 | 結果 |
| --- | --- | --- |
| 4a（10:20） | 樣本檔名 `whale-417.csv` | AI 答對，但加檔案的那行指令先被貼進 Codex 對話框（隨即中斷），壓縮後的紀錄也含有 `whale-417`，**不能證明來源**，不算數 |
| 4b（10:23） | 「測試要排在週三還是週五（代號 `tern-58`）」，由 Claude 直接加到檔案 | AI 列出兩件事，包含 `tern-58`；整輪沒有工具呼叫 |

| 檢查（4b） | 結果 | 證據 |
| --- | --- | --- |
| 壓縮前，對話紀錄裡沒有 `tern-58` | ✅ | 加進檔案時搜尋 0 次；`compacted` 紀錄裡也是 0 次 |
| 壓縮後，外掛把最新的專案記憶交給 AI，且只有一次 | ✅ | 02:23:34（UTC）一則 developer 訊息，含完整的 `MEMORY.md` |
| 答案只可能來自專案記憶 | ✅ | `tern-58` 第一次出現就是在上面那則訊息 |

### 第 5 項的過程

用外掛的 `conf.sh` 把「部署」設成觸發詞，再用兩句只差一個詞的話比較。兩句各在一個新的 session（由使用者分開開啟），互不影響。

| 組別 | 句子 | 外掛有沒有提醒 | AI 有沒有查 |
| --- | --- | --- | --- |
| 對照組（10:39） | 下週五新版**上線**前要準備哪些事？用一句話回答。 | 沒有 | 沒有，直接回答，0 個工具呼叫 |
| 實驗組（10:41） | 下週五新版**部署**前要準備哪些事？用一句話回答。 | 有 | 有：讀 `lookup/SKILL.md`、執行 `search.sh`（第一次就請求沙箱外執行，使用者同意 1 次）、讀完 `MEMORY.md` 才回答，並說明查到什麼 |

實驗組的答案提到「測試樣本檔名與測試日期」還沒決定，對照組沒有提到；兩組開場都收到同一份專案記憶。兩組都只有 1 次，能證明這次有效，不能算出成功率。查到的內容都來自專案記憶；實驗用的 workspace 沒有連結知識庫的 `blue-whale` 專案，所以這一項沒有測到「從知識庫頁面找到答案」。

測試後已清除觸發詞與 `small.json`。

### 還沒驗證的

| 項目 | 說明 |
| --- | --- |
| 真 AI 從知識庫頁面找到答案 | 第 5 項查到的都來自專案記憶 |
| 真 AI 執行 setup、lint | 腳本有測試，沒有用真 AI 走一遍 |
| 同意畫面選「不要再問」 | 實際會放行多大範圍，沒有選取驗證 |
| 路徑含單引號（例如 `O'Brien`） | 已知沒有處理（D-041） |
| PowerShell 7 | 只驗證了 5.1 |
| macOS | 沒有在真機跑過；CI 只有 Ubuntu 與 Windows |
