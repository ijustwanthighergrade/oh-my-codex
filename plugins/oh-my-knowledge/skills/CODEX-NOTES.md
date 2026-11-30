# oh-my-knowledge in Codex: read before running a skill's commands

The oh-my-knowledge skills come from oh-my-claude, written for Claude Code. oh-my-codex keeps their text and maps the Claude Code parts here (one copy for all skills, so each skill stays small):

- `<scripts>` is the folder named in the oh-my-knowledge session-start note. Every command in the skills is a bash command line; that note says how to run one on this machine (on Windows: through Git Bash, never a bare `bash` in PowerShell, which is WSL; Git Bash cannot start inside the Windows `mxc` sandbox, so ask to run the line outside the sandbox on the first attempt, and stop if the user refuses). No note in this session means the plugin's hooks did not run: tell the user to open `/hooks` and trust the oh-my-knowledge hooks (the oh-my-knowledge:doctor skill checks this); meanwhile `<scripts>` is the `scripts` folder next to this file's folder.
- `<session id>` and `<state dir>` (used by the handoff skill) are this session's id and the oh-my-knowledge state folder, both named in the session-start note.
- "Auto memory", "auto-memory dir" and "MEMORY.md" mean this project's memory folder, named "Project memory" in the session-start note. Codex has none of its own, so oh-my-codex keeps one per repository; `bash "<scripts>/memory-dir.sh" --create` prints (and creates) it.
- "CLAUDE.md" means Codex's global instruction file `AGENTS.md` in the Codex home folder (`~/.codex/AGENTS.md` unless `CODEX_HOME` is set). The knowledge base's rules are injected by the session-start hook; nothing needs adding to `AGENTS.md`.
- Settings live in `~/.codex/oh-my-codex/knowledge.conf` (`KEY=value`; the oh-my-knowledge:setup skill changes them through `conf.sh`). The scripts read it themselves, so commands need no settings in front of them.
- Page `evidence`: `tested` only for what was run or measured in this session; what the user tells you is `documented`; a conclusion nobody checked is `inferred`.
- Other skills of this plugin are named `oh-my-knowledge:<name>` (for example oh-my-knowledge:distill).
- `commit.sh` exit 5 = the staged lines look like secrets (tokens, keys, passwords); nothing was committed. Show the user the lines it printed. Prefer removing the secret from the page; commit as is only if the user explicitly confirms, by putting `OMK_SECRET_SCAN_CONFIRMED=1` in front of the same command.
