#!/bin/bash
# mark-handoff.sh <state dir> <session id>   (oh-my-codex: handoff skill, step 4)
# Writes the highest usage seen in this window (marker handoff-<sid> or usage
# ctx-<sid>; valid = 1-3 digits, at most 100; 0 if neither) into handoff-<sid>, so
# the automatic handoff stays quiet until usage grows again.
# Upstream has these lines in the skill itself. As one command line they do not
# survive Windows PowerShell 5.1, which drops double quotes inside an argument
# (decision D-041), so here they are a script.
# Exit: 0 written, or skipped without a session id | 1 cannot write | 2 usage.
set -u
[ "$#" -eq 2 ] || { echo "usage: mark-handoff.sh <state dir> <session id>" >&2; exit 2; }
d="$1"; sid="$2"
# An id or folder the agent did not fill in ("<session id>", "${...}").
case "$sid" in ''|*'{'*|*'<'*) echo "no session id; marker skipped"; exit 0 ;; esac
case "$d" in ''|*'{'*|*'<'*) echo "mark-handoff.sh: no state folder" >&2; exit 2 ;; esac
s="${sid//[^A-Za-z0-9_-]/_}"; best=0
for f in "handoff-$s" "ctx-$s"; do
  v=""; [ -f "$d/$f" ] && IFS= read -r v 2>/dev/null < "$d/$f"
  v="${v%$'\r'}"
  case "$f" in ctx-*) v="${v%% *}" ;; esac
  case "$v" in ''|*[!0-9]*|????*) continue ;; esac
  v=$((10#$v)); if [ "$v" -le 100 ] && [ "$v" -gt "$best" ]; then best=$v; fi
done
mkdir -p -- "$d" && printf '%s\n' "$best" > "$d/handoff-$s" || { echo "mark-handoff.sh: cannot write $d/handoff-$s" >&2; exit 1; }
echo "marker written: $best"
