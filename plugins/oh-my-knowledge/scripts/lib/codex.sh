#!/bin/bash
# oh-my-codex: Codex-specific helpers for the oh-my-knowledge hooks.
# Upstream (oh-my-claude) relies on Claude Code features that Codex lacks:
# auto memory loaded at start, @-imports in CLAUDE.md, ${CLAUDE_PLUGIN_ROOT}
# substitution inside skills, and a statusline that reports context usage.
# Each function here fills one of those gaps; the upstream hooks call them with
# a few added lines so the upstream diff stays small. Source after common.sh and
# project.sh; call omk_config first. Functions only, bash 3.2, never fatal.

# _omk_plugin_root_into <outvar>: the installed plugin root (Codex exports
# PLUGIN_ROOT to plugin hooks; fall back to the directory above hooks/).
_omk_plugin_root_into() {
  local _r="${PLUGIN_ROOT:-}"
  if [ -z "$_r" ]; then
    case "${BASH_SOURCE[0]}" in */*) _r="${BASH_SOURCE[0]%/*}/../.." ;; *) _r="../.." ;; esac
  fi
  _omk_resolve_into _r "$_r"
  printf -v "$1" '%s' "$_r"
}

# _omk_bash_cmd_into <outvar>: how the agent must start bash to run our scripts.
# On Windows the agent's shell is PowerShell, where a bare `bash` is usually the
# WSL launcher, so we name Git Bash's own launcher (<git root>/bin/bash.exe sets
# up PATH for gawk, find, ...). Decision D-017. Plain script calls skip `-c`, so a
# user can allow one script without allowing every bash command; and Git Bash
# cannot start inside the mxc sandbox, so the agent asks once instead of failing
# several ways first. Decision D-034. Windows PowerShell 5.1 drops double quotes
# inside a native command's argument and reads UTF-8 files as ANSI. Decision D-041.
_omk_bash_cmd_into() {
  local _g
  case "${OSTYPE:-}" in
    msys*|cygwin*)
      if _g="$(cygpath -m / 2>/dev/null)" && _g="${_g%/}" && [ -n "$_g" ] && [ -f "$_g/bin/bash.exe" ]; then
        printf -v "$1" "run each one through Git Bash, never a bare bash (on Windows that is WSL). A line that is only a script call, bash \"<scripts>/X.sh\" and its arguments: & '%s/bin/bash.exe' '<scripts>/X.sh' <arguments>. Any other line: & '%s/bin/bash.exe' -c '<command>' (inside it write every quote as a single quote, then double each one: ''). Never put a double quote inside such a line or argument: Windows PowerShell drops it. Read text files with Get-Content -Encoding UTF8, or Chinese comes out garbled. Git Bash cannot start inside Codex's Windows mxc sandbox: if commands are sandboxed, run the line by itself and ask to run it outside the sandbox on the first attempt; if that is refused, tell the user and stop, do not try another shell" "$_g" "$_g"
        return 0
      fi ;;
  esac
  printf -v "$1" '%s' "run them as they are in the shell"
}

# omk_codex_note <outvar> <session id>: where the scripts are, how to run them,
# this session's id and the state folder. Skills refer to "<scripts>",
# "<session id>" and "<state dir>" from this note (Codex does not substitute
# ${CLAUDE_PLUGIN_ROOT} or ${CLAUDE_SESSION_ID} in SKILL.md).
omk_codex_note() {
  local _root _b
  _omk_plugin_root_into _root
  _omk_bash_cmd_into _b
  printf -v "$1" '%s' "oh-my-knowledge scripts (<scripts>): $(omk_native_path "$_root")/scripts. The commands in the oh-my-knowledge skills are bash command lines; ${_b}. This session's id (<session id>): ${2:-unknown}. State folder (<state dir>): $(omk_native_path "$OMC_STATE_DIR")."
}

# omk_codex_memory <outvar> <cwd>: this project's memory (Codex has no per-project
# memory): its path, then the first 200 lines / 20000 characters of MEMORY.md.
omk_codex_memory() {
  local _mem _body="" _line _n=0 _total=0 _cut=0
  printf -v "$1" '%s' ""
  _omk_memory_path_into _mem "${2:-.}"
  [ -n "$_mem" ] || return 0
  _mem="$(omk_native_path "$_mem")"
  if [ -s "$_mem/MEMORY.md" ]; then
    while IFS= read -r _line || [ -n "$_line" ]; do
      _line="${_line%$'\r'}"
      _n=$((_n + 1)); [ "$_n" -le 200 ] || { _cut=1; break; }
      _total=$((_total + ${#_line} + 1)); [ "$_total" -le 20000 ] || { _cut=1; break; }
      _body="${_body:+$_body$'\n'}$_line"
    done < "$_mem/MEMORY.md"
    [ "$_cut" = 0 ] || _body="$_body"$'\n'"(truncated; read the rest of the file)"
    printf -v "$1" '%s' "Project memory (this project's progress): ${_mem}/MEMORY.md. Current content:"$'\n'"$_body"
  else
    printf -v "$1" '%s' "Project memory (this project's progress): ${_mem}/MEMORY.md (empty or not created yet; the oh-my-knowledge:handoff skill writes it)."
  fi
}

# omk_codex_rules <outvar>: the knowledge base's always-applied rules. Upstream
# loads rules/INDEX.md through an @-import in CLAUDE.md; Codex's AGENTS.md has no
# @-import, so the hook injects them (decision D-018). INDEX.md lines of the form
# "@<file>" name rule files relative to rules/. Above OMK_RULES_MAX_CHARS (default
# 12000) only the list of rule files is injected, with a pointer to read them.
omk_codex_rules() {
  local _dir="$OMK_KNOWLEDGE_DIR/rules" _line _f _body="" _list="" _max="${OMK_RULES_MAX_CHARS:-12000}" _over=0 _rl _t _fm _first
  printf -v "$1" '%s' ""
  [ -f "$_dir/INDEX.md" ] || return 0
  case "$_max" in ''|*[!0-9]*) _max=12000 ;; esac
  while IFS= read -r _line || [ -n "$_line" ]; do
    _line="${_line%$'\r'}"
    case "$_line" in @*) ;; *) continue ;; esac
    _f="${_line#@}"; _f="${_f%"${_f##*[![:space:]]}"}"
    case "$_f" in ''|/*|*..*) continue ;; esac
    [ -f "$_dir/$_f" ] || continue
    _list="${_list:+$_list, }rules/$_f"
    [ "$_over" = 0 ] || continue
    _t=""; _fm=0; _first=1
    while IFS= read -r _rl || [ -n "$_rl" ]; do
      _rl="${_rl%$'\r'}"
      if [ "$_first" = 1 ]; then _first=0; [ "$_rl" = "---" ] && { _fm=1; continue; }; fi
      if [ "$_fm" = 1 ]; then [ "$_rl" = "---" ] && _fm=0; continue; fi
      _t="${_t:+$_t$'\n'}$_rl"
    done < "$_dir/$_f"
    if [ $(( ${#_body} + ${#_t} )) -gt "$_max" ]; then _over=1; continue; fi
    _body="${_body:+$_body$'\n\n'}$_t"
  done < "$_dir/INDEX.md"
  [ -n "$_list" ] || return 0
  if [ "$_over" = 1 ]; then
    printf -v "$1" '%s' "Knowledge-base rules (follow them without being asked). Too long to inject in full; read these files now: ${_list}."$'\n\n'"$_body"
  else
    printf -v "$1" '%s' "Knowledge-base rules (follow them without being asked):"$'\n\n'"$_body"
  fi
}

# omk_heartbeat <event>: record that the plugin's hooks ran, with the plugin
# version, so the statusline and the doctor skill can tell when Codex stopped
# running them after an upgrade (hooks need re-trust; decision D-011).
omk_heartbeat() {
  local _root _v="" _f
  _omk_plugin_root_into _root
  if [ -f "$_root/.codex-plugin/plugin.json" ]; then
    _v="$("$OMK_JQ" -r '.version // ""' "$_root/.codex-plugin/plugin.json" 2>/dev/null)"
    _v="${_v%$'\r'}"
  fi
  mkdir -p "$OMC_STATE_DIR" 2>/dev/null || return 0
  _f="$OMC_STATE_DIR/heartbeat-oh-my-knowledge.json"
  "$OMK_JQ" -cn --arg v "$_v" --arg e "$1" --arg t "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    '{version:$v,event:$e,at:$t}' > "$_f.tmp.$$" 2>/dev/null && mv -f "$_f.tmp.$$" "$_f" 2>/dev/null
  rm -f "$_f.tmp.$$" 2>/dev/null
  return 0
}
