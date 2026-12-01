#!/bin/bash
# Tests for what oh-my-codex adds or changes in oh-my-knowledge (the Codex port).
# Each test states its GOAL (the behaviour or risk it protects) and its NEGATIVE
# CONTROL (the deliberate bug that must make it fail). The negative controls were
# run by hand; results are in docs/testing.md.
set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(dirname "$(dirname "$SCRIPT_DIR")")"
# shellcheck source=../test-helpers.sh
. "$REPO_ROOT/tests/test-helpers.sh"

PLUG="$REPO_ROOT/plugins/oh-my-knowledge"
HOOKS="$PLUG/hooks"
SCRIPTS="$PLUG/scripts"

for v in $(compgen -e | grep -E '^(OMK_|OMX_|CODEX_HOME$|PLUGIN_ROOT$)'); do unset "$v"; done
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
export HOME="$T/home"; mkdir -p "$HOME"
export CODEX_HOME="$T/codex"
export OMC_STATE_DIR="$T/state"
export PLUGIN_ROOT="$PLUG"
CONF="$CODEX_HOME/oh-my-codex/knowledge.conf"
KB="$T/kb"
WS="$T/ws"; mkdir -p "$WS"

jqn() { MSYS2_ARG_CONV_EXCL='*' jq "$@"; }
fail() { printf '    FAIL: %s\n' "$1" >&2; TEST_FAILED=1; }
reset_conf() { rm -rf "$CODEX_HOME/oh-my-codex"; mkdir -p "$CODEX_HOME/oh-my-codex"; printf 'KNOWLEDGE_DIR="%s"\n' "$KB" > "$CONF"; }
make_kb() {
  rm -rf "$KB"
  OMK_KNOWLEDGE_DIR="$KB" bash "$SCRIPTS/init.sh" >/dev/null 2>&1 || fail "init.sh failed"
  git -C "$KB" config user.name t; git -C "$KB" config user.email t@example.invalid
  git -C "$KB" add -A >/dev/null 2>&1; git -C "$KB" commit -qm init >/dev/null 2>&1
}
memdir() { bash "$SCRIPTS/memory-dir.sh" --create "$WS"; }
# models cache with one model: 500000 tokens, 95% usable -> window 475000
make_models() { printf '%s\n' '{"models":[{"slug":"test-model","context_window":500000,"effective_context_window_percent":95}]}' > "$T/models.json"; export OMK_MODELS_CACHE="$T/models.json"; }
post_model() { # <input_tokens> [extra jq fields] -> runs usage.sh
  jqn -nc --argjson n "$1" "{session_id:\"s1\",hook_event_name:\"PostModelRequest\",kind:\"sampling\",status:\"completed\",model:\"test-model\",token_usage:{input_tokens:\$n}} ${2:-}" | bash "$HOOKS/usage.sh"
}
stop_hook() { jqn -nc '{session_id:"s1",hook_event_name:"Stop",stop_hook_active:false}' | bash "$HOOKS/auto-handoff.sh"; }
prompt_hook() { jqn -nc --arg p "$1" --arg c "$WS" '{session_id:"s1",hook_event_name:"UserPromptSubmit",prompt:$p,cwd:$c}' | bash "$HOOKS/lookup-reminder.sh"; }
session_start() { jqn -nc --arg c "$WS" --arg s "${1:-startup}" '{session_id:"s1",hook_event_name:"SessionStart",source:$s,cwd:$c}' | bash "$HOOKS/session-start.sh"; }
ctx_of() { jqn -r '.hookSpecificOutput.additionalContext // ""' <<< "$1"; }

echo "oh-my-codex: Codex adaptations of oh-my-knowledge"
make_kb

# GOAL: settings reach the scripts through knowledge.conf (Codex has no plugin
# settings UI, D-015), with env > file > default, and every path follows CODEX_HOME.
# NEGATIVE CONTROL: remove the _omk_conf_load call in omk_config -> the file value is ignored.
start_test "config: knowledge.conf beats the default, env beats the file, paths follow CODEX_HOME"
reset_conf; printf 'AUTO_HANDOFF_THRESHOLD=55\n' >> "$CONF"
out="$(bash -c '. "$1"; omk_config; printf "%s|%s|%s|%s" "$OMK_KNOWLEDGE_DIR" "$OMK_AUTO_HANDOFF_THRESHOLD" "$OMC_STATE_DIR" "$OMK_CLAUDE_MD"' _ "$SCRIPTS/lib/common.sh")"
IFS='|' read -r kb thr st md <<< "$out"
assert_eq "$(bash -c '. "$1"; omk_resolve_dir "$2"' _ "$SCRIPTS/lib/common.sh" "$KB")" "$kb" "KNOWLEDGE_DIR from the file"
assert_eq 55 "$thr" "threshold from the file"
assert_eq "$T/state" "$st" "OMC_STATE_DIR env still wins"
assert_eq "$CODEX_HOME/AGENTS.md" "$md" "global instruction file is Codex's AGENTS.md"
thr="$(OMK_AUTO_HANDOFF_THRESHOLD=80 bash -c '. "$1"; omk_config; printf %s "$OMK_AUTO_HANDOFF_THRESHOLD"' _ "$SCRIPTS/lib/common.sh")"
assert_eq 80 "$thr" "env beats the file"
st="$(env -u OMC_STATE_DIR bash -c '. "$1"; omk_config; printf %s "$OMC_STATE_DIR"' _ "$SCRIPTS/lib/common.sh")"
assert_eq "$CODEX_HOME/oh-my-codex/state" "$st" "state dir under CODEX_HOME by default"
end_test

# GOAL: usage.sh turns a PostModelRequest into the "<pct> <window>" usage file
# that auto-handoff reads, counting only completed main-agent sampling (a
# subagent has its own context) (D-009).
# NEGATIVE CONTROL: drop the `-z "$agent"` condition -> the subagent request writes the file.
start_test "usage: PostModelRequest writes '<percent> <window>' for main-agent requests only"
reset_conf; make_models
post_model 237500
assert_eq "50 475000" "$(cat "$OMC_STATE_DIR/ctx-s1" 2>/dev/null)" "50% of a 475000 window"
rm -f "$OMC_STATE_DIR/ctx-s1"
post_model 400000 '+ {agent_id:"sub-1"}'; [ ! -f "$OMC_STATE_DIR/ctx-s1" ] || fail "a subagent request must not count"
post_model 400000 '+ {status:"failed"}'; [ ! -f "$OMC_STATE_DIR/ctx-s1" ] || fail "a failed request must not count"
post_model 400000 '+ {kind:"compaction"}'; [ ! -f "$OMC_STATE_DIR/ctx-s1" ] || fail "a compaction request must not count"
post_model 400000 '+ {model:"unknown-model"}'; [ ! -f "$OMC_STATE_DIR/ctx-s1" ] || fail "an unknown model must write nothing (no invented window)"
post_model 999999; assert_eq "100 475000" "$(cat "$OMC_STATE_DIR/ctx-s1" 2>/dev/null)" "capped at 100"
end_test

# GOAL: automatic handoff works with no statusline installed: usage.sh feeds the
# Stop hook, which blocks once at the threshold and not again at the same usage (D-009).
# NEGATIVE CONTROL: make usage.sh write only the window ("475000") -> the Stop hook stays silent.
start_test "auto handoff end to end without a statusline: usage.sh -> Stop blocks once at 70%"
reset_conf; make_models
post_model 380000   # 80%
out="$(stop_hook)"
assert_eq block "$(jqn -r '.decision // ""' <<< "$out")" "Stop must ask for a handoff at 80%"
case "$(jqn -r '.reason // ""' <<< "$out")" in *oh-my-knowledge:handoff*) ;; *) fail "reason must name the handoff skill: $out" ;; esac
assert_eq '{}' "$(stop_hook)" "the same usage must not ask twice"
end_test

# GOAL: Codex requires JSON from a Stop hook that exits 0; every silent path must
# print {} (D-023).
# NEGATIVE CONTROL: delete the EXIT trap in auto-handoff.sh -> empty output.
start_test "Stop answers {} on every silent path"
reset_conf
assert_eq '{}' "$(stop_hook)" "no usage file"
make_models; post_model 100000
assert_eq '{}' "$(stop_hook)" "below the threshold"
printf 'AUTO_HANDOFF=false\n' >> "$CONF"; post_model 400000
assert_eq '{}' "$(stop_hook)" "automatic handoff switched off"
reset_conf
assert_eq '{}' "$(jqn -nc '{session_id:"s1",stop_hook_active:true}' | bash "$HOOKS/auto-handoff.sh")" "already continued by Stop"
end_test

# GOAL: after a compaction the next prompt gets the start-of-session context back
# (project memory, re-read instruction), exactly once; the marker and the stale
# usage are cleared (the fallback for when Codex runs no SessionStart; D-010, D-038).
# NEGATIVE CONTROL: in lookup-reminder.sh skip the re-injection block -> no memory text.
start_test "after /compact the next prompt re-injects project memory once"
reset_conf; make_models
m="$(memdir)"; printf '## ⚡ 現況（2026-11-27）\n- 目標：壓縮後要記得\n' > "$m/MEMORY.md"
post_model 380000; printf '80\n' > "$OMC_STATE_DIR/handoff-s1"
jqn -nc '{session_id:"s1",hook_event_name:"PostCompact",trigger:"manual"}' | bash "$HOOKS/post-compact.sh"
[ ! -f "$OMC_STATE_DIR/ctx-s1" ] && [ ! -f "$OMC_STATE_DIR/handoff-s1" ] || fail "post-compact must clear usage and handoff marker"
[ -f "$OMC_STATE_DIR/compact-s1" ] || fail "post-compact must leave the compact marker"
c="$(ctx_of "$(prompt_hook 'ok, continue')")"
case "$c" in *"目標：壓縮後要記得"*) ;; *) fail "memory not re-injected: $c" ;; esac
case "$c" in *"re-read the current-status section"*) ;; *) fail "re-read sentence missing" ;; esac
[ ! -f "$OMC_STATE_DIR/compact-s1" ] || fail "marker must be consumed"
assert_eq "" "$(prompt_hook 'ok, continue')" "second prompt: nothing to re-inject"
end_test

# GOAL: Codex 0.172 runs SessionStart (source compact) before the next model
# request, so the prompt after a compaction must not inject the same text again
# (seen twice in a real request; D-038). A SessionStart for startup or another
# session must not cancel the fallback.
# NEGATIVE CONTROL: do not clear the marker in session-start.sh -> injected twice;
# clear it for every source -> the startup check fails.
start_test "after /compact a SessionStart(compact) is not repeated by the next prompt"
reset_conf; make_kb
m="$(memdir)"; printf -- '- phase 7 in progress\n' > "$m/MEMORY.md"
compacted() { jqn -nc '{session_id:"s1",hook_event_name:"PostCompact",trigger:"manual"}' | bash "$HOOKS/post-compact.sh"; }
compacted
case "$(ctx_of "$(session_start compact)")" in *"phase 7 in progress"*) ;; *) fail "SessionStart(compact) must inject" ;; esac
case "$(ctx_of "$(prompt_hook 'hello there')")" in *"phase 7"*) fail "injected twice" ;; esac
compacted
session_start startup >/dev/null
[ -f "$OMC_STATE_DIR/compact-s1" ] || fail "SessionStart(startup) must leave the marker"
case "$(ctx_of "$(prompt_hook 'hello there')")" in *"phase 7 in progress"*) ;; *) fail "fallback must still inject" ;; esac
end_test

# GOAL: SessionStart gives Codex what Claude Code loads on its own: the scripts
# path and how to run bash, this project's memory (UTF-8 intact), the KB rules
# (frontmatter stripped); and it writes the heartbeat with the plugin version (D-011, D-017, D-018).
# NEGATIVE CONTROL: remove the omk_codex_rules call in session-start.sh -> rule text missing.
start_test "session start injects scripts path, project memory, rules and writes the heartbeat"
reset_conf
m="$(memdir)"; printf -- '- 下一步：寫測試\n' > "$m/MEMORY.md"
printf '@r1.md\n' >> "$KB/rules/INDEX.md"
printf -- '---\nname: r1\n---\nAlways answer in 繁體中文.\n' > "$KB/rules/r1.md"
c="$(ctx_of "$(session_start)")"
case "$c" in *"oh-my-knowledge scripts (<scripts>): "*"/scripts"*) ;; *) fail "scripts path missing: $c" ;; esac
case "$c" in *"This session's id (<session id>): s1."*) ;; *) fail "session id missing (handoff needs it for its marker)" ;; esac
case "$c" in *"State folder (<state dir>): "*) ;; *) fail "state folder missing" ;; esac
case "$c" in *"下一步：寫測試"*) ;; *) fail "project memory missing" ;; esac
case "$c" in *"Always answer in 繁體中文."*) ;; *) fail "rule body missing" ;; esac
case "$c" in *"name: r1"*) fail "rule frontmatter must be stripped" ;; esac
# File arguments go through plain jq: jqn disables MSYS path conversion, and a
# native Windows jq cannot open /c/... paths (an empty result would make the
# comparison below pass vacuously, so the expected value is checked first).
want="$(jq -r .version "$PLUG/.codex-plugin/plugin.json" | tr -d '\r')"
case "$want" in [0-9]*.[0-9]*) ;; *) fail "could not read the plugin version (got '$want')" ;; esac
assert_eq "$want" "$(jq -r .version "$OMC_STATE_DIR/heartbeat-oh-my-knowledge.json" 2>/dev/null | tr -d '\r')" "heartbeat carries the plugin version"
end_test

# GOAL: rules that do not fit the injection budget are named, never silently
# dropped (the model must know to read them) (D-018).
# NEGATIVE CONTROL: in omk_codex_rules return "" when over the cap -> rule names missing.
start_test "rules over the size cap are listed for the model to read"
reset_conf
printf '@a.md\n@b.md\n' > "$KB/rules/INDEX.md"
printf 'Rule A: %s\n' "$(printf 'x%.0s' $(seq 1 40))" > "$KB/rules/a.md"
printf 'Rule B: %s\n' "$(printf 'y%.0s' $(seq 1 40))" > "$KB/rules/b.md"
c="$(ctx_of "$(OMK_RULES_MAX_CHARS=60 session_start)")"
case "$c" in *"Too long to inject in full"*"rules/a.md, rules/b.md"*) ;; *) fail "over-cap rules must be listed: $c" ;; esac
end_test

# GOAL: LOOKUP_REMINDER_WORDS adds the user's own trigger words (literal,
# case-insensitive) without making unrelated prompts trigger.
# NEGATIVE CONTROL: delete the user-words loop in lookup-reminder.sh -> 'K8S' prompt is silent.
start_test "lookup reminder: user trigger words work, unrelated prompts stay silent"
reset_conf; printf 'LOOKUP_REMINDER_WORDS="部署, k8s"\n' >> "$CONF"
case "$(ctx_of "$(prompt_hook '請看一下 K8S 的設定')")" in *"run oh-my-knowledge:lookup"*) ;; *) fail "user word (other case) must trigger" ;; esac
case "$(ctx_of "$(prompt_hook '今天要部署')")" in *"run oh-my-knowledge:lookup"*) ;; *) fail "user word must trigger" ;; esac
assert_eq "" "$(prompt_hook '謝謝，收到')" "unrelated prompt must stay silent"
end_test

# GOAL: a page that contains a credential is not committed into the KB history
# (hard to scrub later): exit 5, no commit, nothing left staged, the token is
# shown masked (D-020), and no git object holds it, not even an unreachable one
# (git add stores content that reset does not remove; D-040). The temporary scan
# folder is gone afterwards.
# NEGATIVE CONTROL: delete the scan block in commit.sh -> exit 0 and a new commit;
# scan after git add in the real repository -> an object holds the key; keep the
# scan folder -> left over.
start_test "commit: a credential blocks the commit (exit 5, nothing committed or staged, masked)"
reset_conf
before="$(git -C "$KB" rev-list --count HEAD)"
key="AKIA""QWERTYUIOPASDFGH"   # fake; split so secret scanners do not flag this file
printf 'deploy notes\naws key %s\n' "$key" > "$KB/global/leak.md"
git -C "$KB" commit -q --allow-empty -m base
before="$(git -C "$KB" rev-list --count HEAD)"
mkdir -p "$T/tmp"
holds_key() { # prints the git objects (reachable or not) whose content has the key
  local o t
  git -C "$KB" cat-file --batch-all-objects --batch-check='%(objectname) %(objecttype)' | tr -d '\r' | while read -r o t; do
    [ "$t" = blob ] && git -C "$KB" cat-file -p "$o" | grep -qF "$key" && printf '%s ' "$o"
  done
}
mkdir -p "$KB/global/sub"; printf 'also %s\n' "$key" > "$KB/global/sub/deep.md"
TMPDIR="$T/tmp" bash "$SCRIPTS/commit.sh" 'add leak dir' global/sub >/dev/null 2>&1; rc=$?
assert_eq 5 "$rc" "a directory is scanned too"
rm -rf "$KB/global/sub"
TMPDIR="$T/tmp" bash "$SCRIPTS/commit.sh" 'add leak' global/leak.md >/dev/null 2>"$T/err"; rc=$?
assert_eq 5 "$rc" "exit code"
assert_eq "" "$(holds_key)" "no git object may hold the key"
assert_eq "" "$(ls -A "$T/tmp")" "the scan folder is removed"
assert_eq "$before" "$(git -C "$KB" rev-list --count HEAD)" "no new commit"
git -C "$KB" diff --cached --quiet || fail "nothing may stay staged"
assert_file_contains "$T/err" "AWS access key" "the kind is reported"
assert_file_not_contains "$T/err" "$key" "the full token must not be printed"
end_test

# GOAL: the scan sees a key added to a tracked page, a page that cannot be scanned
# is not committed, and deletions and moves still commit through the scan.
# NEGATIVE CONTROL: let commit.sh go on when the scan folder cannot be made -> a commit.
start_test "commit: tracked pages are scanned; no scan, no commit; moves and deletions pass"
reset_conf
printf 'first line\n' > "$KB/global/page.md"
bash "$SCRIPTS/commit.sh" 'add page' global/page.md >/dev/null 2>&1; assert_eq 0 "$?" "a clean page commits"
key="AKIA""ZXCVBNMASDFGHJKL"
printf 'first line\nkey %s\n' "$key" > "$KB/global/page.md"
bash "$SCRIPTS/commit.sh" 'edit page' global/page.md >/dev/null 2>&1; assert_eq 5 "$?" "a key added to a tracked page"
assert_eq "" "$(holds_key)" "no git object may hold the key"
printf 'second line\n' > "$KB/global/page.md"
before="$(git -C "$KB" rev-list --count HEAD)"
mkdir -p "$T/stub"; printf '#!/bin/bash\ncase "$*" in *-d*) exit 1;; esac\nexec /usr/bin/mktemp "$@"\n' > "$T/stub/mktemp"; chmod +x "$T/stub/mktemp"
PATH="$T/stub:$PATH" bash "$SCRIPTS/commit.sh" 'edit page' global/page.md >/dev/null 2>"$T/err"; rc=$?
assert_eq 1 "$rc" "no scan folder"
assert_eq "$before" "$(git -C "$KB" rev-list --count HEAD)" "not scanned, not committed"
assert_file_contains "$T/err" "could not scan for secrets" "says why"
mv "$KB/global/page.md" "$KB/global/moved.md"
bash "$SCRIPTS/commit.sh" 'move page' global/page.md global/moved.md >/dev/null 2>&1; assert_eq 0 "$?" "a move commits"
rm "$KB/global/moved.md"
bash "$SCRIPTS/commit.sh" 'delete page' global/moved.md >/dev/null 2>&1; assert_eq 0 "$?" "a deletion commits"
end_test

# GOAL: the scan does not block ordinary notes about passwords (placeholders),
# the user can confirm a real hit, and Codex commits carry the tool trailer.
# NEGATIVE CONTROL: make placeholder() always false -> the first commit gets exit 5.
start_test "commit: placeholders pass, a confirmed hit commits, commits name the tool"
reset_conf
printf 'login with password: <your-password>\ntoken = ${GITLAB_TOKEN}\napi_key: your-api-key-here\n' > "$KB/global/howto.md"
bash "$SCRIPTS/commit.sh" 'add howto' global/howto.md >/dev/null 2>"$T/err"; rc=$?
assert_eq 0 "$rc" "placeholders must not block ($(cat "$T/err"))"
case "$(git -C "$KB" log -1 --format=%B)" in *"Tool: Codex (oh-my-codex)"*) ;; *) fail "trailer missing" ;; esac
OMK_SECRET_SCAN_CONFIRMED=1 bash "$SCRIPTS/commit.sh" 'keep leak' global/leak.md >/dev/null 2>&1; rc=$?
assert_eq 0 "$rc" "confirmed hit commits"
end_test

# GOAL: conf.sh never leaves a half-written or invalid settings file: an invalid
# value writes nothing; a valid change keeps comments and unrelated keys.
# NEGATIVE CONTROL: in conf.sh write each pair before validating the next -> the file changes on an invalid call.
start_test "conf.sh: invalid input writes nothing; valid input keeps the rest"
reset_conf; printf '# my comment\nMAX_FILE_KB="12"\n' >> "$CONF"
cp "$CONF" "$T/conf.before"
bash "$SCRIPTS/conf.sh" set AUTO_HANDOFF_THRESHOLD=50 MAX_FILE_KB=999 >/dev/null 2>&1; rc=$?
assert_eq 2 "$rc" "invalid value"
cmp -s "$CONF" "$T/conf.before" || fail "an invalid call must not change the file"
bash "$SCRIPTS/conf.sh" set AUTO_HANDOFF_THRESHOLD=50 >/dev/null 2>&1
assert_file_contains "$CONF" "# my comment" "comment kept"
assert_file_contains "$CONF" 'MAX_FILE_KB="12"' "other key kept"
assert_file_contains "$CONF" 'AUTO_HANDOFF_THRESHOLD="50"' "new value written"
assert_eq "50" "$(bash "$SCRIPTS/conf.sh" show | awk -F'\t' '$1=="AUTO_HANDOFF_THRESHOLD"{print $2}')" "show reads it back"
end_test

# GOAL: doctor reports hooks that stopped running after an upgrade (Codex shows
# only "Failed"; experiment 5, D-011): heartbeat older than installed -> fail.
# NEGATIVE CONTROL: compare the versions the wrong way round -> 0.1.0 vs 0.2.0 reports ok.
start_test "doctor: hooks check compares the heartbeat with the installed version"
reset_conf; mkdir -p "$CODEX_HOME/plugins/cache/mkt/oh-my-knowledge/0.2.0"
rm -f "$OMC_STATE_DIR/heartbeat-oh-my-knowledge.json"
line() { bash "$SCRIPTS/doctor.sh" "$WS" 2>/dev/null | awk -F'\t' '$2=="hooks"{print $1}'; }
assert_eq fail "$(line)" "no heartbeat"
printf '{"version":"0.1.0","event":"SessionStart","at":"x"}' > "$OMC_STATE_DIR/heartbeat-oh-my-knowledge.json"
assert_eq fail "$(line)" "heartbeat older than installed"
printf '{"version":"0.2.0","event":"SessionStart","at":"x"}' > "$OMC_STATE_DIR/heartbeat-oh-my-knowledge.json"
assert_eq ok "$(line)" "heartbeat matches installed"
end_test

# GOAL: generated and ported files cannot drift from their generators, and no
# Claude-only placeholder survives in a skill (an agent copies commands verbatim).
# NEGATIVE CONTROL: hand-edit hooks.json (or put ${CLAUDE_PLUGIN_ROOT} back in a skill) -> fails.
start_test "hooks.json and the ported skills match their generators; no Claude-only placeholders"
if command -v node >/dev/null 2>&1; then
  (cd "$REPO_ROOT" && node tools/gen-hooks.js --check >/dev/null 2>&1) || fail "hooks.json out of date"
  (cd "$REPO_ROOT" && node tools/port-skills.js --check >/dev/null 2>&1) || fail "skills not ported"
else
  printf '    (node not found: generator checks skipped)\n'
fi
if grep -rnE '\$\{CLAUDE_[A-Z_]+\}|\$\{user_config\.|\.claude/' "$PLUG/skills" > "$T/hits"; then fail "Claude-only placeholder or path left in skills: $(head -3 "$T/hits")"; fi
n=0
for s in $(jq -r '.. | .command? // empty' "$HOOKS/hooks.json" | tr -d '\r' | sed -E 's#.*/hooks/([^"]+)".*#\1#'); do
  n=$((n + 1))
  [ -f "$HOOKS/$s" ] || fail "hooks.json names a missing script: $s"
done
assert_eq 5 "$n" "hooks.json must name 5 hook scripts (an empty list would check nothing)"
end_test

# GOAL (Windows only): the commandWindows launcher in hooks.json starts Git Bash
# (not the WSL bash.exe that PowerShell finds first) and UTF-8 survives Windows
# PowerShell 5.1 (D-016).
# NEGATIVE CONTROL: replace the launcher with `bash '<script>'` -> PowerShell starts WSL; no valid JSON.
start_test "Windows: the PowerShell launcher runs Git Bash and keeps UTF-8 intact"
case "${OSTYPE:-}" in
  msys*|cygwin*)
    if command -v powershell.exe >/dev/null 2>&1 && command -v node >/dev/null 2>&1; then
      reset_conf
      m="$(memdir)"; printf -- '- 中文進度：測試 PowerShell\n' > "$m/MEMORY.md"
      root_w="$(cygpath -w "$PLUG")"
      cmd="$(node -e 'const j=require(process.argv[1]);process.stdout.write(j.hooks.SessionStart[0].hooks[0].commandWindows.split("${PLUGIN_ROOT}").join(process.argv[2]))' "$(cygpath -w "$HOOKS/hooks.json")" "$root_w")"
      # Run PowerShell with the machine's real Windows PATH (registry: Machine + User),
      # the PATH Codex inherits from a terminal. Inheriting this test's Git Bash PATH
      # would put Git's bash first and hide the WSL trap this test exists for.
      ps="$(command -v powershell.exe)"
      winpath="$("$ps" -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')" | tr -d '\r')"
      upath="$(cygpath -p -u "$winpath" 2>/dev/null)"
      [ -n "$upath" ] || fail "could not read the Windows PATH"
      out="$(jqn -nc --arg c "$(cygpath -m "$WS")" '{session_id:"s1",hook_event_name:"SessionStart",source:"startup",cwd:$c}' \
        | PATH="$upath" PLUGIN_ROOT="$root_w" "$ps" -NoProfile -Command "$cmd" 2>/dev/null)"
      c="$(ctx_of "$out")"
      case "$c" in *"中文進度：測試 PowerShell"*) ;; *) fail "launcher output not valid UTF-8 JSON with the memory: $out" ;; esac
    else
      printf '    (powershell.exe or node not found: skipped)\n'
    fi ;;
  *) printf '    (not Windows: skipped)\n' ;;
esac
end_test

# GOAL: the session note's command form works as written. On Windows an agent in
# PowerShell must reach Git Bash (not WSL) with UTF-8 arguments intact, by calling
# the script directly (so one script can be allowed, not all of bash), and is told
# to ask for running outside the sandbox at once (D-034). Elsewhere the note says
# nothing about sandboxes.
# NEGATIVE CONTROL: name a bare bash in the note -> PowerShell starts WSL; put the
# direct form back to -c -> no direct form; drop the "outside the sandbox" text.
start_test "the session note's script call works from PowerShell; sandbox advice only on Windows"
reset_conf; make_kb
mkdir -p "$KB/global"; printf '# 甲乙丙測試頁\n\n關鍵詞：甲乙丙 丁戊\n' > "$KB/global/zh-page.md"
c="$(ctx_of "$(session_start)")"
case "${OSTYPE:-}" in
  msys*|cygwin*)
    case "$c" in *"outside the sandbox on the first attempt"*) ;; *) fail "no sandbox advice: $c" ;; esac
    form="$(printf '%s' "$c" | grep -oE "& '[^']+' '<scripts>/X\.sh'" | head -1)"
    [ -n "$form" ] || fail "no direct script form in the note: $c"
    if [ -n "$form" ] && command -v powershell.exe >/dev/null 2>&1; then
      scripts="$(printf '%s' "$c" | grep -oE '\(<scripts>\): [^ ]+/scripts' | head -1)"; scripts="${scripts#*: }"
      cmd="${form//<scripts>/$scripts}"; cmd="${cmd/X.sh/search.sh} '甲乙丙 丁戊'"
      ps="$(command -v powershell.exe)"
      winpath="$("$ps" -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')" | tr -d '\r')"
      upath="$(cygpath -p -u "$winpath" 2>/dev/null)"; [ -n "$upath" ] || fail "could not read the Windows PATH"
      out="$(PATH="$upath" "$ps" -NoProfile -Command "$cmd" 2>&1)"
      case "$out" in *zh-page.md*) ;; *) fail "PowerShell: $cmd -> $out" ;; esac
    else
      skipped 'powershell.exe not found: running the form'
    fi ;;
  *)
    case "$c" in *sandbox*) fail "sandbox advice outside Windows: $c" ;; esac
    case "$c" in *"run them as they are in the shell"*) ;; *) fail "command form missing: $c" ;; esac
    skipped 'not Windows: the Git Bash form' ;;
esac
end_test

# GOAL: every command in the skills, written for PowerShell the way the session note
# says, hands the scripts the same arguments and settings as bash does, also when a
# folder name has a space (Windows account "John Doe"). Windows PowerShell 5.1 drops
# double quotes inside an argument, which broke handoff step 4 in a real session
# (D-041). Each line of a skill's bash block must therefore work by itself.
# NEGATIVE CONTROL: put step 4 back inline -> its lines are no plain commands; say
# "write each ' as ''" again in the note -> the double quotes stay in and get lost.
start_test "every skill command survives PowerShell, with spaces and Chinese in the paths"
reset_conf; make_kb
c="$(ctx_of "$(session_start)")"
case "${OSTYPE:-}" in
  msys*|cygwin*)
    direct="$(printf '%s' "$c" | grep -oE "& '[^']+' '<scripts>/X\.sh' <arguments>" | head -1)"
    other="$(printf '%s' "$c" | grep -oE "& '[^']+' -c '<command>'" | head -1)"
    [ -n "$direct" ] && [ -n "$other" ] || fail "the note lacks a command form: $c"
    # What the note tells the agent to do with quotes decides how this test writes -c.
    case "$c" in *"write every quote as a single quote, then double each one"*) dq="'" ;; *) dq='"' ;; esac
    case "$c" in *"Get-Content -Encoding UTF8"*) ;; *) fail "the note does not say to read files as UTF-8" ;; esac
    if [ -n "$direct" ] && [ -n "$other" ] && command -v powershell.exe >/dev/null 2>&1; then
      sp="$T/John Doe"; rm -rf "$sp"; mkdir -p "$sp/scripts" "$sp/資料"
      spw="$(cygpath -m "$sp")"
      for s in "$SCRIPTS"/*.sh; do
        # a stand-in that records what it was given
        printf '%s\n' '#!/bin/bash' '{ printf "%s " "$OMK_T_N" "${0##*/}"; printf "[%s]" "${OMK_AUTO_MEMORY_DIR:-}" "${OMK_KNOWLEDGE_DIR:-}" "$@"; echo; } >> "${0%/*}/../log"' > "$sp/scripts/${s##*/}"
      done
      awk 'FNR==1{p=0} /^[[:space:]]*```bash/{p=1; next} /^[[:space:]]*```/{p=0} p{sub(/^[[:space:]]+/, ""); print}' \
        "$PLUG"/skills/*/*.md > "$T/cmds"
      n=0; : > "$sp/want.sh"; printf '\357\273\277' > "$sp/got.ps1"
      while IFS= read -r line; do
        [ -n "$line" ] || continue
        n=$((n + 1))
        line="${line//<scripts>/$spw/scripts}"
        line="$(printf '%s\n' "$line" | sed -E "s#<(auto-memory dir|new dir|new knowledge_dir|same value as step 4|state dir|scratch|backup path|KB page|this session's working directory)>#$spw/資料#g; s#<[^<>]*>#值x#g")"
        printf 'export OMK_T_N=%s\n%s\n' "$n" "$line" >> "$sp/want.sh"
        sq="'"
        if [[ "$line" =~ ^bash\ \"([^\"]+)\"(.*)$ ]] && [[ "${BASH_REMATCH[2]}" != *[\|\>\;\&]* ]]; then
          ps_line="${direct/<scripts>\/X.sh/${BASH_REMATCH[1]}}"; args="${BASH_REMATCH[2]//\"/$sq}"
          ps_line="${ps_line/ <arguments>/$args}"
        else
          cmd="${line//\"/$dq}"; cmd="${cmd//$sq/$sq$sq}"
          ps_line="${other/<command>/$cmd}"
        fi
        printf '$env:OMK_T_N=%s%s%s\r\n%s\r\n' "$sq" "$n" "$sq" "$ps_line" >> "$sp/got.ps1"
      done < "$T/cmds"
      [ "$n" -ge 15 ] || fail "only $n commands found in the skills"
      rm -f "$sp/log"; bash "$sp/want.sh" >/dev/null 2>"$T/err"; mv "$sp/log" "$sp/log.want"
      [ "$(wc -l < "$sp/log.want" | tr -d ' ')" = "$n" ] || fail "in bash, $n commands made $(wc -l < "$sp/log.want") script calls: $(head -3 "$T/err")"
      ps="$(command -v powershell.exe)"
      winpath="$("$ps" -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')" | tr -d '\r')"
      upath="$(cygpath -p -u "$winpath" 2>/dev/null)"; [ -n "$upath" ] || fail "could not read the Windows PATH"
      PATH="$upath" "$ps" -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$sp/got.ps1")" >"$T/psout" 2>&1
      diff "$sp/log.want" "$sp/log" > "$T/d" 2>&1 || fail "PowerShell differs from bash (< bash, > PowerShell): $(head -8 "$T/d"); $(head -3 "$T/psout")"
    else
      skipped 'powershell.exe not found: running the commands'
    fi ;;
  *) skipped 'not Windows: the PowerShell forms' ;;
esac
end_test

# GOAL: the scripts that replaced inline skill lines refuse bad input instead of
# writing a marker in the wrong place (D-041).
# NEGATIVE CONTROL: drop the folder check -> a marker lands in a folder named "<state dir>".
start_test "mark-handoff and check-moved refuse missing or unfilled arguments"
(cd "$T" && bash "$SCRIPTS/mark-handoff.sh" '<state dir>' s1 >/dev/null 2>&1); assert_eq 2 "$?" "unfilled state folder"
[ ! -e "$T/<state dir>" ] || fail "marker written to a folder named <state dir>"
bash "$SCRIPTS/mark-handoff.sh" "$T/state" >/dev/null 2>&1; assert_eq 2 "$?" "session id missing"
: > "$T/plainfile"; bash "$SCRIPTS/mark-handoff.sh" "$T/plainfile" s1 >/dev/null 2>&1; assert_eq 1 "$?" "state folder cannot be created"
bash "$SCRIPTS/check-moved.sh" >/dev/null 2>&1; assert_eq 2 "$?" "check-moved without a folder"
end_test

print_summary
