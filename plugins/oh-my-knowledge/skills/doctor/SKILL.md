---
name: doctor
description: Use when oh-my-knowledge seems not to work in Codex — no knowledge-base note at session start, lookups or handoffs never happen, after upgrading the plugin, or when the statusline warns that hooks need trusting. Checks tools, settings, the knowledge base, whether the hooks still run, and this project's memory. 知識庫沒反應 / hook 沒跑 / 升級後 / doctor / 健康檢查.
---

# oh-my-knowledge doctor

`<scripts>` is the folder named in the oh-my-knowledge session-start note; when this session has no such note (a common symptom), it is the `scripts` folder two levels above this file. The command is a bash command line: on Windows run it through Git Bash (`& '<Git folder>/bin/bash.exe' '<scripts>/doctor.sh' '<working directory>'`), never a bare `bash` in PowerShell, which starts WSL. Git Bash cannot start inside the Windows `mxc` sandbox: if commands are sandboxed, run this line by itself and ask to run it outside the sandbox on the first attempt; if the user refuses, stop and say so.

```bash
bash "<scripts>/doctor.sh" "<this session's working directory>"
```

It prints one line per check: `ok`, `warn` or `fail`, the check, and a detail. Read-only.

Report every `fail` and `warn` to the user with what to do, in their language:

- `tools` fail → show the install command it names; the user runs it.
- `settings` fail → run the oh-my-knowledge:setup skill to fix `KNOWLEDGE_DIR`.
- `knowledge-base` fail → run the oh-my-knowledge:setup skill.
- `hooks` fail → Codex stopped running the plugin's hooks, usually because the plugin was installed or upgraded and its hooks were not trusted yet. The user opens `/hooks`, selects each oh-my-knowledge hook (SessionStart, UserPromptSubmit, PostModelRequest, PostCompact, Stop), trusts it, then starts a new session. Explain why: Codex asks again whenever a plugin's files change, so that changed code never runs unreviewed.
- `project-memory` warn → normal before the first handoff in this repository.

All `ok` → say so in one line.
