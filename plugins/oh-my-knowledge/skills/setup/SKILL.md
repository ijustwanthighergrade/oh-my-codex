---
name: setup
description: Use to set up or reconfigure oh-my-knowledge — create the knowledge base or point to an existing one (for example copied from another machine), show and change plugin settings, move the knowledge base, check prerequisites and trust the hooks. 設定知識庫 / 初始化知識庫 / 換位置 / 改設定 / setup knowledge base.
---

<!-- oh-my-codex preamble -->
> **Codex:** first read [../CODEX-NOTES.md](../CODEX-NOTES.md) once per session (`<scripts>`, bash on Windows, "auto memory", "CLAUDE.md", `commit.sh` exit 5).

# Set up oh-my-knowledge

The knowledge base (KB) is a local folder with version history. Its maintenance contract is `<knowledge_dir>/SCHEMA.md` (the plugin's default; the user may replace it, for example with a version in their own language) — it is the authority for every writing rule. Settings live in `knowledge.conf`; change them only through `conf.sh`, never by editing the file yourself.

## 1. Prerequisites

```bash
bash "<scripts>/check-deps.sh"
```

Exit 0 → continue. Exit 2 → show the user the missing tools and the exact install command it printed, ask them to run it, and stop.

## 2. Show the settings

```bash
bash "<scripts>/conf.sh" path
bash "<scripts>/conf.sh" show
```

`show` prints one line per setting: key, effective value, and where it comes from (`file`, `env` for an `OMK_<KEY>` environment variable, or `default`). List them for the user. Note the current `KNOWLEDGE_DIR`. Check it: after turning `\` into `/` it must start with `/`, `X:/` or `~/`, or be `~` or `X:`. If it does not (the hooks and scripts report a configuration error for it), tell the user and go straight to step 3 for a corrected value. Keys and defaults:

| key | default | meaning |
|---|---|---|
| `KNOWLEDGE_DIR` | `~/knowledge` | KB folder |
| `LOOKUP_REMINDER` | `true` | remind to look things up on problem-like prompts |
| `LOOKUP_REMINDER_WORDS` | (empty) | extra trigger words for that reminder, comma-separated, matched literally |
| `AUTO_HANDOFF` | `true` | ask for a handoff when context reaches the threshold |
| `AUTO_HANDOFF_THRESHOLD` | `70` (30–90) | context % for the automatic handoff |
| `AUTO_HANDOFF_REPEAT` | `20` (10–60) | points usage must grow before it asks again |
| `LINT_STALE_DAYS` | `90` | stale after this many days |
| `LINT_FLAG_DAYS` | `14` | an UNVERIFIED flag older than this is reported |
| `LINT_REMIND_AFTER_DISTILLS` | `10` | remind to lint after this many distills |
| `MAX_FILE_KB` | `8` | page size limit |
| `MAX_INDEX_LINE_CHARS` | `200` | index line limit (characters) |
| `SECRET_SCAN` | `true` | refuse to commit KB pages that look like they contain secrets |

Tell the user they can ask you to change any of them.

## 3. Change settings (on request)

```bash
bash "<scripts>/conf.sh" set KNOWLEDGE_DIR='<new dir>' LINT_STALE_DAYS=60
```

- `conf.sh` validates every value first (absolute path or `~/…` for `KNOWLEDGE_DIR`, no `'` in it, number ranges, true/false) and writes nothing if any value is invalid; it keeps the other lines and leaves a `knowledge.conf.bak`. Prefer forward slashes in paths.
- Pointing at a KB the user moved or copied (step 7): run its check **before** writing the setting.
- On exit 2, show the message and ask for a valid value. The hooks read the file at every event, so no restart is needed for them; a skill already running keeps the values it started with.

## 4. Initialize or check the KB

"Changed in this run" = you wrote a `knowledge_dir` in step 3 that differs from `inputs.knowledge_dir` of step 2.

Not changed in this run:

```bash
bash "<scripts>/init.sh"
```

Changed in this run — pass the new value explicitly (the scripts would otherwise still read the old value):

```bash
OMK_KNOWLEDGE_DIR='<new knowledge_dir>' bash "<scripts>/init.sh"
```

- `initialized <dir>`: a new KB (folders `rules/ global/ projects/ lint/ _retired/`, `SCHEMA.md`, `index.md`, `log.md`, `inbox.md`, `rules/INDEX.md`, `.gitattributes`, version history; a repo-local identity only when none exists — global settings are never touched).
- `already initialized <dir>`: an existing KB, for example copied from another machine. Nothing is overwritten; only missing skeleton parts are added. `rules/` and `global/` work right away; project knowledge reconnects per repo later (distill offers "attach <p>").
- Relocation (step 7) must print `already initialized` — or `initialized` when the user chose to continue a `no-history` copy; anything else → stop and tell the user (folder not moved yet, or wrong path).
- Non-zero exit: show stderr and stop.

## 5. Commit what init created

`init.sh` never commits. Commit the skeleton files with the same `OMK_KNOWLEDGE_DIR` value as step 4:

```bash
OMK_KNOWLEDGE_DIR='<same value as step 4>' bash "<scripts>/commit.sh" 'setup: knowledge base skeleton' SCHEMA.md index.md log.md inbox.md rules/INDEX.md .gitattributes
```

If init printed `initialized` but `rules/`, `global/`, `projects/`, `_retired/` or `lint/` already hold files (for example a `no-history` copy, step 7), list them and offer to commit them too (folders are accepted as paths; an empty folder is skipped):

```bash
OMK_KNOWLEDGE_DIR='<same value as step 4>' bash "<scripts>/commit.sh" 'setup: existing pages' rules global projects index.md _retired lint
```

Exit 0 committed; 3 nothing new to commit = success; 4 lock held → retry later; 1 or 2 → show stderr.

## 6. Hooks and rules

The hooks are what make the KB work without being asked: at session start they tell you where the KB, the scripts and this project's memory are and inject the KB's rules (`rules/INDEX.md` and the files it lists — Codex's `AGENTS.md` has no `@`-import, so nothing needs to be added there); on problem-like prompts they remind you to look things up; they hand off automatically when the context fills up.

Codex runs a plugin's hooks only after the user trusts them, and again after every plugin upgrade. If this session has no oh-my-knowledge session-start note, tell the user: open `/hooks`, select each oh-my-knowledge hook (SessionStart, UserPromptSubmit, PostModelRequest, PostCompact, Stop) and trust it, then start a new session. The oh-my-knowledge:doctor skill checks this.

## 7. Moving the KB

The user moves the whole folder (including its hidden version-history folder) themselves; you never move it. Then:

1. Check the new place (a leading `~/` or `~\` is expanded like init.sh does):

```bash
d='<new knowledge_dir>'; case "$d" in '~/'*|'~\'*) d="$HOME/${d#??}" ;; esac
if [ -f "$d/SCHEMA.md" ] && [ -e "$d/.git" ]; then echo ok; elif [ -f "$d/SCHEMA.md" ]; then echo no-history; else echo missing; fi
```

   - `ok` → continue; init.sh must print `already initialized`.
   - `no-history` → explain: the KB was copied without its hidden version-history folder (`.git`). Offer to continue: init.sh then starts a new history (prints `initialized`) and step 5 commits the existing pages. Stop if the user declines.
   - `missing` → stop: the folder is not moved yet, or the path is wrong.
2. Change `knowledge_dir` (step 3), run `init.sh` with the new value passed explicitly (step 4).
3. Remind the user to start a new session so the hooks pick up the new folder.

Links (`[[g:…]]`, `[[k:…]]`) and the relative imports in `rules/INDEX.md` need no rewrite. Do not put the KB in a cloud-synced folder: syncing a version-history folder can corrupt it.
