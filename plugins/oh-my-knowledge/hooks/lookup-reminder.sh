#!/bin/bash
# UserPromptSubmit hook: remind Claude to consult the knowledge base before
# answering a problem/diagnostic-style question. Never breaks the session:
# any internal error or missing jq -> exit 0 silently. bash 3.2 compatible.
# oh-my-codex additions: (1) after a compaction (compact-<sid> marker left by
# post-compact.sh) re-inject what session-start.sh injects, unless Codex already ran
# SessionStart for the compaction, which clears the marker (D-010, D-038); (2) extra trigger
# words from LOOKUP_REMINDER_WORDS in knowledge.conf (comma-separated, literal).
case "${BASH_SOURCE[0]}" in */*) HOOK_DIR="${BASH_SOURCE[0]%/*}" ;; *) HOOK_DIR=. ;; esac
# shellcheck source=../scripts/lib/common.sh
. "$HOOK_DIR/../scripts/lib/common.sh" 2>/dev/null || exit 0
omk_config 2>/dev/null || exit 0
[ -z "${OMK_CONFIG_ERROR:-}" ] || exit 0
# Not set up yet (no SCHEMA.md in the knowledge base): stay silent.
[ -f "$OMK_KNOWLEDGE_DIR/SCHEMA.md" ] || exit 0

input="$(cat)"
l="$(printf '%s' "$input" | "$OMK_JQ" -r '(.session_id // ""), (.cwd // "")' 2>/dev/null)" || exit 0
sid=""; cwd=""
{ IFS= read -r sid; IFS= read -r cwd; } <<< "$l"
sid="${sid%$'\r'}"; cwd="${cwd%$'\r'}"

# (1) Re-inject after a compaction. session-start.sh with source=compact yields
# exactly the start-of-session context plus the "re-read the status" sentence.
extra=""
if [ -n "$sid" ]; then
  san="${sid//[^A-Za-z0-9_-]/_}"
  if [ -f "$OMC_STATE_DIR/compact-$san" ]; then
    rm -f "$OMC_STATE_DIR/compact-$san" 2>/dev/null
    extra="$("$OMK_JQ" -cn --arg s "$sid" --arg c "$cwd" '{source:"compact",session_id:$s,cwd:$c}' 2>/dev/null \
      | bash "$HOOK_DIR/session-start.sh" 2>/dev/null \
      | "$OMK_JQ" -r '.hookSpecificOutput.additionalContext // ""' 2>/dev/null)"
    extra="${extra%$'\r'}"
  fi
fi

ctx=""
if [ "$OMK_LOOKUP_REMINDER" = true ]; then
  prompt="$(printf '%s' "$input" | "$OMK_JQ" -r '.prompt // ""' 2>/dev/null)" || prompt=""
  trimmed="${prompt#"${prompt%%[![:space:]]*}"}"
  skip=0
  [ -n "$prompt" ] || skip=1
  # Slash commands are not questions.
  case "$trimmed" in /*) skip=1 ;; esac
  # Harness relays (peer sessions, subagent hand-backs, notifications) are not
  # user questions. Starts-with only: a prompt merely quoting them is still checked.
  case "$trimmed" in
    "Another Claude session sent a message"*|"<agent-message "*|"<task-notification>"*|"[SYSTEM NOTIFICATION"*) skip=1 ;;
  esac

  hit=0
  if [ "$skip" = 0 ]; then
    zh='為什麼|為何|怎麼|怎樣|如何|怎辦|是不是|會不會|要不要|慢|錯|壞|失敗|卡住|卡在|不行|不能|沒反應|跑不|掛了|爆了|異常|問題|影響'
    en='why|how come|error|errors|fail(s|ed|ing|ure)?|slow|broken|crash(es|ed)?|hang(s|ing)?|stuck|timeout|timed out|flaky|not working'
    if [[ "$prompt" =~ $zh ]]; then
      hit=1
    else
      en_re="(^|[^a-z])($en)([^a-z]|\$)"
      shopt -s nocasematch
      [[ "$prompt" =~ $en_re ]] && hit=1
      shopt -u nocasematch
    fi
    # oh-my-codex: user words, matched literally and case-insensitively.
    if [ "$hit" = 0 ] && [ -n "${OMK_LOOKUP_REMINDER_WORDS:-}" ]; then
      shopt -s nocasematch
      rest="$OMK_LOOKUP_REMINDER_WORDS"
      while [ -n "$rest" ]; do
        w="${rest%%,*}"
        case "$rest" in *,*) rest="${rest#*,}" ;; *) rest="" ;; esac
        w="${w#"${w%%[![:space:]]*}"}"; w="${w%"${w##*[![:space:]]}"}"
        [ -n "$w" ] || continue
        case "$prompt" in *"$w"*) hit=1; break ;; esac
      done
      shopt -u nocasematch
    fi
  fi
  if [ "$hit" = 1 ]; then
    ctx='[oh-my-knowledge hook] This message looks like a problem/diagnostic question (這則訊息像問題／診斷型提問). Before replying, run oh-my-knowledge:lookup first with 3-6 keywords (error fragments, tool names, symptoms, zh/en synonyms), read the 1-2 best-matching topic files in full, then answer and say in one sentence what the lookup found (or that the knowledge base has nothing). If the message is merely a command or a confirmation, skip it.'
  fi
fi

[ -n "$extra" ] || [ -n "$ctx" ] || exit 0
out="$extra"
[ -z "$ctx" ] || out="${out:+$out$'\n\n'}$ctx"
"$OMK_JQ" -cn --arg c "$out" '{hookSpecificOutput:{hookEventName:"UserPromptSubmit",additionalContext:$c}}' 2>/dev/null
exit 0
