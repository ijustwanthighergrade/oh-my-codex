#!/bin/bash
# PostModelRequest hook (oh-my-codex): record this session's context usage as
# "<percent> <window>" in $OMC_STATE_DIR/ctx-<sid>, the file the Stop hook
# (auto-handoff.sh) reads. Upstream got this file from the statusline, so
# automatic handoff silently did nothing without it; Codex reports the prompt
# size of every model request, so the hook computes it itself (decision D-009).
#   percent = input_tokens * 100 / (context_window * effective_context_window_percent / 100)
# context_window comes from $CODEX_HOME/models_cache.json for the request's model.
# Only completed main-agent sampling requests count (a subagent has its own
# context). Never breaks the session: any problem -> exit 0 silently. bash 3.2.
case "${BASH_SOURCE[0]}" in */*) HOOK_DIR="${BASH_SOURCE[0]%/*}" ;; *) HOOK_DIR=. ;; esac
# shellcheck source=../scripts/lib/common.sh
. "$HOOK_DIR/../scripts/lib/common.sh" 2>/dev/null || exit 0
omk_config 2>/dev/null || exit 0
[ -z "${OMK_CONFIG_ERROR:-}" ] || exit 0
[ "$OMK_AUTO_HANDOFF" = true ] || exit 0

# One jq call, one value per line (empty fields survive, unlike read with IFS=tab).
l="$("$OMK_JQ" -r '(.session_id // ""), (.model // ""), (.status // ""), (.kind // "sampling"), (.agent_id // ""), (.token_usage.input_tokens // "" | tostring)' 2>/dev/null)" || exit 0
sid=""; model=""; status=""; kind=""; agent=""; used=""
{ IFS= read -r sid; IFS= read -r model; IFS= read -r status; IFS= read -r kind; IFS= read -r agent; IFS= read -r used; } <<< "$l"
sid="${sid%$'\r'}"; model="${model%$'\r'}"; status="${status%$'\r'}"; kind="${kind%$'\r'}"; agent="${agent%$'\r'}"; used="${used%$'\r'}"
[ -n "$sid" ] && [ -n "$model" ] || exit 0
[ "$status" = completed ] && [ "$kind" = sampling ] && [ -z "$agent" ] || exit 0
case "$used" in ''|*[!0-9]*) exit 0 ;; esac

cache="${OMK_MODELS_CACHE:-}"
if [ -z "$cache" ]; then cache="${CODEX_HOME:-$HOME/.codex}"; cache="${cache//\\//}/models_cache.json"; fi
[ -f "$cache" ] || exit 0
window="$("$OMK_JQ" -r --arg m "$model" 'first(.models[]? | select(.slug == $m)) | ((.context_window // 0) * (.effective_context_window_percent // 100) / 100 | floor)' "$cache" 2>/dev/null)"
window="${window%$'\r'}"
case "$window" in ''|*[!0-9]*|0) exit 0 ;; esac

pct=$(( 10#$used * 100 / 10#$window ))
[ "$pct" -le 100 ] || pct=100
san="${sid//[^A-Za-z0-9_-]/_}"
mkdir -p "$OMC_STATE_DIR" 2>/dev/null || exit 0
f="$OMC_STATE_DIR/ctx-$san"
printf '%s %s\n' "$pct" "$window" > "$f.tmp.$$" 2>/dev/null && mv -f "$f.tmp.$$" "$f" 2>/dev/null
rm -f "$f.tmp.$$" 2>/dev/null
exit 0
