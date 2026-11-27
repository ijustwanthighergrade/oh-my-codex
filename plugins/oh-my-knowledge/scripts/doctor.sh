#!/bin/bash
# doctor.sh (oh-my-codex): check that oh-my-knowledge can work on this machine.
#   doctor.sh [<cwd>]
# One line per check: "ok|warn|fail<TAB>check<TAB>detail". Exit 0 when nothing
# failed, 1 otherwise. Read-only.
#
# The hooks check exists because Codex silently stops running a plugin's hooks
# after an upgrade until the user trusts them again in /hooks (experiment 5,
# decision D-011). session-start.sh writes a heartbeat with the plugin version;
# a heartbeat older than the installed version means the hooks are not running.
set -u
case "${BASH_SOURCE[0]}" in */*) HERE="${BASH_SOURCE[0]%/*}" ;; *) HERE=. ;; esac
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"
# shellcheck source=lib/project.sh
. "$HERE/lib/project.sh"
omk_config
cwd="${1:-$PWD}"
failed=0
say() { printf '%s\t%s\t%s\n' "$1" "$2" "$3"; [ "$1" != fail ] || failed=1; }

# 1. Tools
if out="$(bash "$HERE/check-deps.sh" 2>&1)"; then say ok tools "git, jq, gawk, GNU find found"
else say fail tools "$(printf '%s' "$out" | tr '\n' ' ')"; fi

# 2. Settings
if [ -n "${OMK_CONFIG_ERROR:-}" ]; then say fail settings "$OMK_CONFIG_ERROR"
elif [ -f "$OMK_CONF" ]; then say ok settings "$(omk_native_path "$OMK_CONF")"
else say warn settings "no $(omk_native_path "$OMK_CONF") yet: defaults in use (run the oh-my-knowledge:setup skill to choose)"; fi

# 3. Knowledge base
kb="$(omk_native_path "$OMK_KNOWLEDGE_DIR")"
if [ ! -f "$OMK_KNOWLEDGE_DIR/SCHEMA.md" ]; then say fail knowledge-base "$kb is not set up (run the oh-my-knowledge:setup skill)"
elif [ ! -e "$OMK_KNOWLEDGE_DIR/.git" ]; then say warn knowledge-base "$kb has no version history (.git)"
else say ok knowledge-base "$kb"; fi

# 4. Hooks running? Installed version = highest version folder in the plugin cache.
ch="${CODEX_HOME:-$HOME/.codex}"; ch="${ch//\\//}"
installed=""
for d in "$ch"/plugins/cache/*/oh-my-knowledge/*/; do
  [ -d "$d" ] || continue
  v="${d%/}"; v="${v##*/}"
  if [ -z "$installed" ] || [ "$(printf '%s\n%s\n' "$installed" "$v" | sort -V | tail -1)" = "$v" ]; then installed="$v"; fi
done
hb="$OMC_STATE_DIR/heartbeat-oh-my-knowledge.json"
hv=""; ha=""
if [ -f "$hb" ]; then
  hv="$("$OMK_JQ" -r '.version // ""' "$hb" 2>/dev/null)"; hv="${hv%$'\r'}"
  ha="$("$OMK_JQ" -r '.at // ""' "$hb" 2>/dev/null)"; ha="${ha%$'\r'}"
fi
if [ -z "$installed" ]; then
  say warn hooks "oh-my-knowledge is not installed as a Codex plugin under $ch/plugins (running from a checkout?)"
elif [ -z "$hv" ]; then
  say fail hooks "no heartbeat: the hooks of oh-my-knowledge $installed have never run. Open /hooks in Codex, trust the oh-my-knowledge hooks, start a new session"
elif [ "$(printf '%s\n%s\n' "$hv" "$installed" | sort -V | tail -1)" != "$hv" ]; then
  say fail hooks "hooks last ran as $hv, installed is $installed: after an upgrade Codex needs them trusted again. Open /hooks, trust the oh-my-knowledge hooks, start a new session"
else
  say ok hooks "version $hv, last ran $ha"
fi

# 5. This project's memory
mem="$(omk_memory_dir_for_cwd "$cwd")"
if [ -z "$mem" ]; then say warn project-memory "no location (OMK_AUTO_MEMORY_GLOB has no '*')"
elif [ -s "$mem/MEMORY.md" ]; then say ok project-memory "$(omk_native_path "$mem")/MEMORY.md"
else say warn project-memory "$(omk_native_path "$mem")/MEMORY.md is empty or missing (the handoff skill creates it)"; fi

exit "$failed"
