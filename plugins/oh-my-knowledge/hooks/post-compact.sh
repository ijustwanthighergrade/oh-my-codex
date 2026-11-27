#!/bin/bash
# PostCompact hook (oh-my-codex): after Codex compacts the chat, drop the handoff
# marker and the stale usage reading (upstream did this in SessionStart, which
# Codex does not fire after a manual compaction), and leave a compact-<sid>
# marker. PostCompact cannot add context for the model, so the next
# UserPromptSubmit (lookup-reminder.sh) sees the marker and re-injects the
# knowledge-base note, project memory and rules (decision D-010).
# Never breaks the session: any problem -> exit 0 silently. bash 3.2.
case "${BASH_SOURCE[0]}" in */*) HOOK_DIR="${BASH_SOURCE[0]%/*}" ;; *) HOOK_DIR=. ;; esac
# shellcheck source=../scripts/lib/common.sh
. "$HOOK_DIR/../scripts/lib/common.sh" 2>/dev/null || exit 0
omk_config 2>/dev/null || exit 0

sid="$("$OMK_JQ" -r '.session_id // ""' 2>/dev/null)" || exit 0
sid="${sid%$'\r'}"
[ -n "$sid" ] || exit 0
san="${sid//[^A-Za-z0-9_-]/_}"
mkdir -p "$OMC_STATE_DIR" 2>/dev/null || exit 0
rm -f "$OMC_STATE_DIR/handoff-$san" "$OMC_STATE_DIR/ctx-$san" 2>/dev/null
: > "$OMC_STATE_DIR/compact-$san" 2>/dev/null
exit 0
