# 上游來源紀錄（UPSTREAM）

「上游」（upstream）指的是這個專案拿程式碼來的原始專案。記錄下來，之後原版有修正時，才知道要從哪個版本開始比對、同步。

| 上游 | 版本 | 拿了什麼 | 怎麼拿的 |
| --- | --- | --- | --- |
| [sw-willie-wu/oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude) | `v2.2.0-2-g34cf84e`（commit `34cf84e`，2026-11-25） | `plugins/oh-my-knowledge/` 全部、`tests/knowledge/`、`tests/test-helpers.sh`、`.gitattributes` | `git archive 34cf84e`，保留原始位元組 |
| [ChangChunCheng/oh-my-agy](https://github.com/ChangChunCheng/oh-my-agy) | `1.0.0-rc.2`（commit `d49897f`，2026-11-26） | `plugins/oh-my-knowledge/scripts/memory-dir.sh`、`plugins/oh-my-knowledge/scripts/check-deps.sh` | `git archive d49897f`，換行改回 LF |

## 第一個 commit 是原封不動的匯入

這個 repo 的第一個 commit 只放上游的原始檔案，沒有任何修改。之後每一個為了 Codex 做的改動，都是獨立的 commit。所以想知道「我們到底改了原版什麼」，執行：

```bash
git diff <第一個 commit> HEAD -- plugins/oh-my-knowledge
```

## 同步上游修正的步驟

1. 在上游 repo 找出 `34cf84e` 之後的變更：`git log 34cf84e..origin/main -- plugins/oh-my-knowledge`。
2. 逐一套用到這裡。衝突通常只會出現在「轉接層」檔案（見 `docs/decisions.md` 的 D-015）。
3. 更新上表的版本號。
