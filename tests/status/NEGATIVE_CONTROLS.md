# oh-my-status 測試的 negative control 紀錄

## 為什麼要做這件事

測試「通過」不代表它有在保護東西。有些測試不管程式寫對寫錯都會通過，這種測試只是「為了測試而測試」，留著反而讓人誤以為很安全。

## negative control 是什麼

negative control（反向對照）：**故意把程式弄壞，確認測試真的會失敗**。比喻：裝好煙霧偵測器後，真的點一根煙去試，看它會不會叫。不會叫的偵測器就拆掉換掉。

## 怎麼做的

每一列都照同一個流程：

1. 在 `plugins/oh-my-status/server/` 的某個檔案，用「字串取代」把一小段程式改成錯的版本（下表「故意弄壞的方式」欄）。改之前先確認那段字串在檔案裡剛好只出現一次，避免改錯地方。
2. 只跑那一個測試：
   `node --test --test-name-pattern="^<測試代號> " tests/status/<檔名>.test.js`
   （`node --test` 是 Node.js 內建的測試執行器；`--test-name-pattern` 只挑名字符合的測試來跑。）
3. 把檔案還原成原本內容，再跑一次同一個指令，確認又通過。
4. 全部做完後，用 `diff -r` 比對整個 `server/` 資料夾和事前的備份，結果完全相同（輸出 `RESTORED-IDENTICAL`）。

日期：2026-11-27，Node.js v24.19.0，Windows 11。「弄壞後的結果」欄是測試實際印出的失敗訊息（節錄）；「pass 1 / fail 0」表示 1 個通過、0 個失敗。

## 結果

| 測試 | 目標 | 故意弄壞的方式 | 弄壞後的結果 | 恢復後的結果 |
|---|---|---|---|---|
| T1（mcp） | tools/list 剛好宣告一個 statusline 入口，resources/read 回傳一個 JSON UI tree | `statusline.js`：entrypoint 的 `type: 'statusline'` 改成 `'footer'` | fail：`exactly one statusline entrypoint` | pass 1 / fail 0 |
| T2（mcp） | 未知方法回 JSON-RPC 錯誤、notification 不回覆、亂碼回 parse error，程序都不會掛 | `statusline.js`：`respond()` 的 default 分支改成 `process.exit(1)` | fail：`server exited (code 1) on an unknown method` | pass 1 / fail 0 |
| M1（package，2026-11-30） | 照 Codex 的規則，`.mcp.json` 宣告的 server 能啟動，而且收得到 `CODEX_HOME` | `.mcp.json`：(1) args 用 `${PLUGIN_ROOT}/server/statusline.js`；(2) 拿掉 `cwd`；(3) 拿掉 `env_vars` | (1)(2) fail：`Cannot find module`；(3) fail：`CODEX_HOME status.conf hides quota` | pass 1 / fail 0 |
| R1（render） | 用本機實測的真實快照，畫出模型、資料夾、ctx 2%、5h 28%、7d 62%，沒有倒數 | `snapshot.js`：`w.window_minutes === minutes` 改成 `=== minutes * 60` | fail：`missing 5h:28% in: GPT-6.2-Sol ws ctx:2%` | pass 1 / fail 0 |
| R2（render） | `usage.context` 是空的或不存在時顯示 `?`，不能自己編出 0% | `snapshot.js`：缺值時 `ctx` 改成 `0` | fail：`default: expected "?" in GPT-6.2-Sol  ws ░░░…░ 0% …` | pass 1 / fail 0 |
| R3（render） | rate limit 是 null、空陣列、不存在、`limit_name` 是 null、`resets_at` 是 null 都不會壞 | `snapshot.js`：`findWindow` 拿掉 `isObj(w) &&` 檢查 | fail：`TypeError: Cannot read properties of null (reading 'window_minutes')` | pass 1 / fail 0 |
| R4（render） | 重置倒數只在用量超過門檻（預設 80%）時出現，也會跟著設定的門檻走 | `snapshot.js`：`pct > warnPercent` 改成 `pct >= 0` | fail：`… 5h:80% (1h0m) 7d:62% (3d16h)`（80% 不該有倒數） | pass 1 / fail 0 |
| R5a（render） | render 內部丟例外時，回傳一段短字串而不是丟出去 | `render.js`：`renderSafe` 的 catch 改成 `throw e` | fail：`Error: boom` | pass 1 / fail 0 |
| R5b（render） | 伺服器層：render 整個壞掉時，resources/read 仍回成功結果（字串），不回錯誤 | `statusline.js`：`readFooter` 的 catch 改成 `throw e` | fail：`must not be a JSON-RPC error` | pass 1 / fail 0 |
| L1（limits） | 9 個主題 × 6 個版面，正常資料與惡意資料（1 萬字元名稱、超大數字、999%）都在 Codex UI 限制內 | (a) `snapshot.js`：`clip()` 不截斷<br>(b) `themes.js`：dracula 的 primary 改成 `'BD93F9'`（少了 `#`） | (a) fail：`catppuccin x default (stress): text too large: 40276`<br>(b) fail：`dracula x default (sample): … bad color BD93F9` | (a)(b) 都是 pass 1 / fail 0 |
| L2（limits） | 檢查器本身真的抓得到每一種違規（節點太多、太深、文字太大、顏色錯、gap 不是整數、badge 子節點不是字串） | `tree.js`：刪掉 `if (nodes > LIMITS.nodes)` 那一行 | fail：`too many nodes` | pass 1 / fail 0 |
| G1（git） | 假 git 要 1.5 秒時，每次讀取仍在 250 ms 內回覆，之後的讀取看得到 git 結果 | `git.js`：`execFile` 改成同步的 `execFileSync`（讀取時等 git 跑完） | fail：`read took 1606 ms` | pass 1 / fail 0 |
| G2（git） | 分支名稱直接讀 `.git/HEAD`；worktree 的 `.git` 檔案會跟到真正的 gitdir；detached HEAD 顯示 7 碼 | `git.js`：`findRepo` 的 `st.isFile()` 分支改成 `false` | fail：worktree 那一行 `strictly deep-equal` 不符 | pass 1 / fail 0 |
| G3（git） | 同一個 repo 5 秒內只跑一次 git；`.git/index` 改變時立刻隱藏舊數字並馬上重跑 | (a) `git.js`：條件改成 `if (!entry.running)`（沒有 5 秒限制）<br>(b) 拿掉 `changed \|\|` | (a) fail：`no new run within 5 s`<br>(b) fail：`index change triggers a run without waiting` | (a)(b) 都是 pass 1 / fail 0 |
| G4（git） | `git status --porcelain=v2` 的新增、修改、刪除、ahead/behind 計數正確 | `git.js`：`? ` 開頭（未追蹤檔）改成 `c.add += 0` | fail：`strictly deep-equal` 不符 | pass 1 / fail 0 |
| H1（heartbeat） | 已安裝版本比心跳新 → 警告；相同 → 不警告；沒安裝 → 不警告；取所有 marketplace 中最高的 semver | (a) `heartbeat.js`：`< 0` 改成 `<= 0`<br>(b) `installedVersion` 改成只取第一個資料夾 | (a) fail：`equal -> nothing`<br>(b) fail：`strictly equal` 不符（得到 0.9.0，應為 0.10.0） | (a)(b) 都是 pass 1 / fail 0 |
| H2（heartbeat） | 警告真的有接到 resources/read 的輸出（badge 元素） | `statusline.js`：傳給 render 的 `warning` 改成 `null` | fail：`badge element expected` | pass 1 / fail 0 |
| P1（paths） | OMX_HOME 的決定順序：env `OMX_HOME` → `<CODEX_HOME>/oh-my-codex` → `%USERPROFILE%/.codex/oh-my-codex` | `paths.js`：`omxHome()` 不看 CODEX_HOME，直接用 `userHome()/.codex/oh-my-codex` | fail：`strictly equal` 不符 | pass 1 / fail 0 |
| C1（conf） | status.conf 的錯誤值（例如 `THEME=dracla`）各自退回預設值，其他正確的設定照用 | `conf.js`：THEME 不檢查名稱就接受 | fail：`strictly equal` 不符 | pass 1 / fail 0 |
| C2（conf） | status.conf 改了之後，不用重開就會重新讀 | `conf.js`：只要是同一個檔案就用快取（不看 mtime／大小） | fail：`strictly equal` 不符 | pass 1 / fail 0 |
| K1（configure） | install-builtin 跑兩次結果一樣、其他每一行原封不動、寫入前先備份、uninstall 能完全還原 | (a) `toml.js`：刪掉「已經是我們的就不改」那行<br>(b) `configure.js`：不做備份<br>(c) `toml.js`：刪掉「跳過多行字串」那行 | (a) fail：`second run changes nothing`<br>(b) fail：`one backup`<br>(c) fail：`duplicate [tui] table`（把多行字串裡的 `[tui]` 當成表頭） | (a)(b)(c) 都是 pass 1 / fail 0 |
| K2（configure） | 沒有 `[tui]` 表會補上、沒有檔案會建立、CRLF 換行會保留 | `toml.js`：換行一律用 `\n` | fail：`strictly equal` 不符 | pass 1 / fail 0 |
| K3（configure） | 使用者自己設的 status_line，沒有 `--force` 不會被換掉 | `toml.js`：拿掉 `&& !force` | fail：`strictly equal` 不符（exit code 應為 1） | pass 1 / fail 0 |
| K4（configure） | set-theme 驗證名稱，只改 THEME／LAYOUT 兩行 | `configure.js`：不驗證就把參數當主題 | fail：`strictly equal` 不符（exit code 應為 2） | pass 1 / fail 0 |

## 結論

23 個測試全部在對應的程式被弄壞時失敗、還原後通過，沒有需要刪掉的測試。
