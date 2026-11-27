<h1 align="center">oh-my-codex</h1>

<p align="center">
  <strong>See where you are. Keep what you learned.</strong><br>
  A themeable statusline and a local knowledge base for the OpenAI Codex CLI.
</p>

<p align="center">English | <a href="README.zh-TW.md">繁體中文</a></p>

---

This repository ships two plugins for the [Codex CLI](https://github.com/openai/codex): **oh-my-knowledge** and **oh-my-status**. It is a port of the Claude Code plugins in [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude), with the Codex-specific work described below.

## oh-my-knowledge

A local, git-versioned knowledge base. Durable knowledge (decisions and their reasons, pitfalls, conventions, root causes) lives in one folder you own; each repository's progress lives in its own project memory.

- **lookup** — before answering a problem-style question, search the knowledge base and this project's memory.
- **distill** — write what this session learned into knowledge pages.
- **handoff** — at the end of a session (or when the context fills up), update the project's progress, then distill.
- **lint** — find broken links, stale or contradicting pages, leftovers.
- **doctor** — check that everything works, including whether Codex still runs the plugin's hooks.

## oh-my-status

A themeable statusline: 9 colour themes × 6 layouts, model, directory, git branch and counts, context meter, 5-hour and weekly quota meters with a reset countdown.

## What oh-my-codex adds

Codex is not Claude Code, so parts of the original had to be rebuilt, and some weak spots were fixed on the way:

- **Automatic handoff without a statusline.** The original needed its statusline to measure context usage; here a hook reads Codex's own token counts, so handoff works with oh-my-knowledge alone.
- **Native Windows.** Codex runs hooks with Windows PowerShell, where `bash` is usually WSL. Every hook finds Git Bash itself, and UTF-8 (Chinese prompts and notes) survives the trip.
- **Context restored after `/compact`.** Codex fires no session-start event after a manual compaction; the next prompt gets the knowledge-base note, project memory and rules back.
- **Hooks that stop silently are noticed.** Codex asks you to trust a plugin's hooks again after every upgrade and otherwise only shows "Failed". A heartbeat lets the statusline and `doctor` tell you.
- **Secret scan before committing.** Knowledge pages that look like they contain tokens, keys or passwords are not committed until you confirm.
- **One knowledge base for Claude Code and Codex.** The folder format is unchanged, and each commit names the tool that wrote it.
- **A Codex statusline that never stalls.** Git runs in the background, every answer is checked against Codex's limits, and errors fall back to plain text (one failed answer makes Codex stop updating).

The decisions behind each change are in [docs/decisions.md](docs/decisions.md).

## Requirements

- Codex CLI 0.172 or newer.
- `bash`, `git` (2.31+), `jq`, `gawk`, GNU `find`; Node.js for the statusline.
  - Windows: [Git for Windows](https://gitforwindows.org/) provides bash, gawk and find; `winget install jqlang.jq`.
  - macOS: `brew install gawk findutils jq`.
  - Debian/Ubuntu: `sudo apt install gawk findutils jq`.
- On Windows, finish Codex's own sandbox setup once (Codex asks for administrator approval); without it Codex cannot run the skills' commands.

## Install

```
codex plugin marketplace add ijustwanthighergrade/oh-my-codex
```

Then in Codex open `/plugins` and install **oh-my-knowledge** and **oh-my-status**. (In Windows PowerShell type `codex.cmd` if `codex` is blocked by the execution policy.)

## First use

1. **Trust the hooks.** Open `/hooks` and trust the oh-my-knowledge hooks (SessionStart, UserPromptSubmit, PostModelRequest, PostCompact, Stop). Do this again after every plugin upgrade.
2. **Set up the knowledge base.** Ask Codex to run `$oh-my-knowledge:setup` (or say "set up the knowledge base"). It checks the tools, creates `~/knowledge` (or uses an existing one, for example the one Claude Code's oh-my-knowledge already uses) and shows the settings.
3. **Set up the statusline.** Ask for `$oh-my-status:status-setup`. It can add Codex's built-in footer items as a fallback and explains how to turn on the themed provider (`/experimental` → Custom status line, then `/statusline`).
4. Start a new session. `$oh-my-knowledge:doctor` checks that everything works.

## Settings

| File | What | Change it with |
| --- | --- | --- |
| `~/.codex/oh-my-codex/knowledge.conf` | knowledge base folder, reminders, handoff threshold, lint limits, secret scan | `$oh-my-knowledge:setup` |
| `~/.codex/oh-my-codex/status.conf` | theme, layout, segments | `$oh-my-status:status-theme` |

Both follow `CODEX_HOME` when it is set.

## Tests

```
bash tests/run.sh
```

Runs the ported upstream tests, the Codex-specific tests and the statusline tests. Every test states its goal and was checked to fail when its target is broken (`node tools/negative-controls.js`); see [docs/testing.md](docs/testing.md).

## Acknowledgements

oh-my-codex is ported from [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude) by sw-willie-wu and contributors, and borrows two scripts from [oh-my-agy](https://github.com/ChangChunCheng/oh-my-agy) by ChangChunCheng. Both are MIT-licensed; their notices are in [NOTICE](NOTICE), and [UPSTREAM.md](UPSTREAM.md) records the versions used.

## License

[MIT](LICENSE)
