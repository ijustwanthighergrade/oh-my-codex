<h1 align="center">oh-my-codex</h1>

<p align="center">
  <strong>See where you are. Keep what you learned.</strong><br>
  A themeable statusline and a local knowledge base for the OpenAI Codex CLI.
</p>

<p align="center">English | <a href="README.zh-TW.md">繁體中文</a></p>

<p align="center">Version <strong>0.2.2</strong> (<a href="https://github.com/ijustwanthighergrade/oh-my-codex/releases/tag/v0.2.2">release notes</a>) · verified with Codex CLI 0.172.0</p>

---

## What is this?

| The problem | What you get |
| --- | --- |
| You cannot see how much quota or context is left | **oh-my-status**: a footer that works like a dashboard |
| A new session forgets what the last one learned | **oh-my-knowledge**: lessons stay on your computer, and Codex is reminded to look them up |

Both are Codex plugins. You can install just one.

![The oh-my-status footer in Codex: model, user, folder, branch, and the ctx, 5h and 7d meters](docs/images/statusline.png)

*A real screen, `default` layout. `ctx` shows `?` until the first prompt.*

## Install

### 1. Get the tools

You need Codex CLI 0.172 or newer, git 2.31 or newer, and:

| System | Do this |
| --- | --- |
| Windows | Install [Git for Windows](https://gitforwindows.org/) and [Node.js](https://nodejs.org/), then `winget install jqlang.jq` |
| macOS | `brew install git gawk findutils jq node` |
| Debian/Ubuntu | `sudo apt install git gawk findutils jq nodejs` |

Only the statusline needs Node.js.

### 2. Install the plugins

```
codex plugin marketplace add ijustwanthighergrade/oh-my-codex
codex plugin add oh-my-knowledge@oh-my-codex
codex plugin add oh-my-status@oh-my-codex
```

> If Windows PowerShell blocks `codex` with an execution policy error, type `codex.cmd`.

### 3. Trust the hooks

Start Codex. The first time it says "Hooks need review": choose **Review hooks**. If you do not see that, type `/hooks`.

oh-my-knowledge has five hooks: SessionStart, UserPromptSubmit, PostModelRequest, PostCompact, Stop. Select each one, press `Enter` to see what it runs, check that `Source` is `oh-my-knowledge@oh-my-codex`, and press `t` to trust it.

> A trusted hook can run outside the sandbox, so look first. `t` on the list page means "trust all", including other plugins' hooks.

Codex never runs a hook you have not trusted, so **the knowledge base does nothing until you do this**. Do it again after every upgrade.

![The /hooks list; trusted events show Active 1](docs/images/hooks.png)

*`/hooks` after trusting: events with a hook show `Active` 1. PostModelRequest and Stop are further down.*

### 4. Create the knowledge base

Type `$oh-my-knowledge:setup`. It checks the tools, creates `~/knowledge` and shows the settings. If you already use oh-my-knowledge with Claude Code, both can share one folder.

### 5. Turn on the statusline

1. Type `/experimental` and enable **Custom status line**.
2. Quit Codex and start it again.
3. Type `/statusline`, choose **Choose a status line provider**, then **oh-my-status**.

![The /statusline screen with Choose a status line provider selected](docs/images/statusline-menu.png)

![The provider list; oh-my-status is the first entry](docs/images/statusline-picker.png)

### 6. Check

Start a new session and type `$oh-my-knowledge:doctor`. It checks the tools, settings, knowledge base and hooks.

![doctor found no failures and one warning about empty project memory](docs/images/doctor.png)

*In the Windows `mxc` sandbox Codex first asks to run outside it (see [Troubleshooting](#troubleshooting)); this is the result after approving. The `project-memory` warning is normal before the first handoff.*

## Using the knowledge base

Plain language works; you do not need to remember commands.

| You want to | Say | What happens |
| --- | --- | --- |
| Use past lessons | "Why is this broken again?" | A hook reminds Codex to search the knowledge base first |
| Save what you learned | "distill" or `$oh-my-knowledge:distill` | Decisions, reasons and pitfalls become pages, kept in git |
| Stop for today | `$oh-my-knowledge:handoff` | Updates the project's progress, then distills |
| Tidy up | `$oh-my-knowledge:lint` | Finds broken links and stale or contradicting pages |
| Change settings | `$oh-my-knowledge:setup` | Checks the new value, then saves it |
| Find out why nothing happens | `$oh-my-knowledge:doctor` | Health check |

Three things happen on their own:

- **Automatic handoff** when context use reaches 70%.
- **Restored context**: after `/compact`, the next prompt gets the knowledge-base note and project progress back.
- **Secret check**: pages that look like they contain passwords or keys are not committed until you confirm.

## Using the statusline

Nine themes (`catppuccin`, `dracula`, `gruvbox`, `mygo`, `nord`, `onedark`, `rosepine`, `solarized`, `tokyonight`) combine with six layouts:

| Layout | Look |
| --- | --- |
| `default` | Two lines with progress bars |
| `fancy` | Three lines, most detail |
| `minimal` | One compact line |
| `mygo` | Band-inspired, musical notes |
| `powerline` | Arrow separators |
| `pure` | One plain-text line |

No special font is needed. If your terminal uses a [Nerd Font](https://www.nerdfonts.com/), write `SHOW_ICONS=true` in `status.conf` to replace 📁 and 🌿 with its icons.

| You want to | Type |
| --- | --- |
| Preview | `$oh-my-status:status-themes` |
| Switch | `$oh-my-status:status-theme dracula pure` |
| Set up again | `$oh-my-status:status-setup` |

Every value is labelled: `ctx` is context, `5h` the 5-hour quota, `7d` the weekly quota. For example, `pure`:

```
GPT-6.2-Sol high  user:amy  dir:my-app  git:feat/auth +3 ~5 -1 ↑2  ctx:42%  5h:86% (2h53m)  7d:18%
```

| Part | Meaning |
| --- | --- |
| `GPT-6.2-Sol high` | Model and reasoning level |
| `user:amy` | Your name (`👤 amy` in the other layouts); by default the part before `@` of the email Codex is logged in with, or this computer's login name when there is none. Change it with `USER_NAME="..."` in `status.conf`, hide it with `SHOW_USER=false` |
| `dir:my-app` | Current folder (`📁 my-app` in the other layouts) |
| `git:feat/auth +3 ~5 -1 ↑2` | Git branch (`🌿 feat/auth` in the other layouts); 3 added, 5 modified, 1 deleted; 2 commits not pushed |
| `ctx:42%` | Context used (`?` before the first prompt) |
| `5h:86% (2h53m)` | 5-hour quota used, time until it resets |
| `7d:18%` | Weekly quota used |

## Settings

| File | What |
| --- | --- |
| `~/.codex/oh-my-codex/knowledge.conf` | Knowledge base folder, reminders, handoff threshold, secret check |
| `~/.codex/oh-my-codex/status.conf` | Theme, layout, name, icons, segments |

Change them through the skills above, which check the values first. Both follow `CODEX_HOME` when it is set.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| oh-my-status is not in `/statusline` | Check that `codex plugin list` says `installed, enabled` and that `node --version` works, then **restart** Codex. If it is still missing, `$oh-my-status:status-setup` has a fallback |
| The menu says `Unavailable` | That provider cannot be used right now. Choose **oh-my-status**, or **Default status line** for the built-in one |
| The statusline says `⚠ trust hooks: /hooks`, the knowledge base does nothing, or `Failed` after an upgrade | Trust the hooks again in `/hooks`, then run `$oh-my-knowledge:doctor` in a new session |
| Windows: `windows sandbox failed` | Start with Windows' own isolation: `codex.cmd -c windows.sandbox=mxc`. No administrator needed; requires a recent Windows 11 24H2/25H2 build, see the [official page](https://learn.chatgpt.com/docs/windows/windows-sandbox) |
| Windows: a knowledge base skill asks to run outside the sandbox | Current limit: Git Bash cannot start inside the `mxc` sandbox, and the knowledge base scripts need it. Check that the command is an `oh-my-knowledge` script before you approve; if you decline, that action does not run. **Never choose "always allow" for a command that starts with `bash.exe -c`**: that allows any command |
| Windows: `codex` is blocked by the execution policy | Type `codex.cmd` |
| Icons show as `�` or boxes | Your terminal is not using a Nerd Font. Set `SHOW_ICONS` to `false` in `status.conf` |

## Uninstall

```
codex plugin remove oh-my-status@oh-my-codex
codex plugin remove oh-my-knowledge@oh-my-codex
```

Your knowledge base folder (`~/knowledge` by default) is not part of the plugins.

## What differs from the original

This is a Codex port of [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude) (Claude Code plugins). Parts had to be rebuilt, and some weak spots were fixed:

- **Automatic handoff without a statusline**: a hook reads Codex's own token counts.
- **Native Windows**: every hook finds Git Bash itself, and UTF-8 survives.
- **Context restored after `/compact`**: the knowledge-base note and project progress are given again.
- **Hooks that stop are noticed**: a heartbeat lets the statusline and doctor tell you.
- **Secret check before committing.**
- **One knowledge base for Claude Code and Codex**: each commit names the tool that wrote it.
- **A statusline that never stalls**: git runs in the background, and errors fall back to plain text.

## For developers

- Run the tests: `bash tests/run.sh`
- [How it works](docs/architecture.md) (Chinese): 8 diagrams, and where to start when you want to change something
- [Test record](docs/testing.md) (Chinese): goals, results, and what is not yet verified in real Codex
- [Decisions](docs/decisions.md) (Chinese): the reason behind each change

## Acknowledgements and license

oh-my-codex is ported from [oh-my-claude](https://github.com/sw-willie-wu/oh-my-claude) by sw-willie-wu and contributors, and borrows two scripts from [oh-my-agy](https://github.com/ChangChunCheng/oh-my-agy) by ChangChunCheng. Both are MIT-licensed; their notices are in [NOTICE](NOTICE), and [UPSTREAM.md](UPSTREAM.md) records the versions used.

Licensed under [MIT](LICENSE).
