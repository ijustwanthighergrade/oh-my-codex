#!/bin/bash
# conf.sh (oh-my-codex): show or change oh-my-knowledge settings in knowledge.conf.
# Codex has no per-plugin settings UI (Claude Code's `claude plugin configure`),
# so the setup skill calls this script instead of editing the file by hand.
#
#   conf.sh path                 print the settings file path
#   conf.sh show                 one line per key: KEY<TAB>effective value<TAB>source (env|file|default)
#   conf.sh set KEY=value ...    validate every pair first, then write them all
#
# set keeps every other line (comments included), replaces an existing KEY line
# in place or appends it, writes atomically and keeps one backup (knowledge.conf.bak).
# Exit: 0 ok | 2 usage or validation error (nothing written) | 1 write error.
set -u
case "${BASH_SOURCE[0]}" in */*) HERE="${BASH_SOURCE[0]%/*}" ;; *) HERE=. ;; esac
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"
# Snapshot the caller's OMK_* overrides before omk_config exports every setting.
for _k in $_OMK_CONF_KEYS; do _ev="OMK_$_k"; printf -v "_USER_ENV_$_k" '%s' "${!_ev:-}"; done
omk_config

# key|kind|default|min|max   kind: path, bool, int, words
SPEC='KNOWLEDGE_DIR|path|~/knowledge||
LOOKUP_REMINDER|bool|true||
LOOKUP_REMINDER_WORDS|words|||
AUTO_HANDOFF|bool|true||
AUTO_HANDOFF_THRESHOLD|int|70|30|90
AUTO_HANDOFF_REPEAT|int|20|10|60
LINT_STALE_DAYS|int|90|1|3650
LINT_FLAG_DAYS|int|14|1|3650
LINT_REMIND_AFTER_DISTILLS|int|10|1|1000
MAX_FILE_KB|int|8|1|64
MAX_INDEX_LINE_CHARS|int|200|80|1000
SECRET_SCAN|bool|true||'

usage() { sed -n '5,8p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2; exit 2; }

spec_of() { # <key> -> "kind|default|min|max" or fail
  local l
  while IFS= read -r l; do
    case "$l" in "$1|"*) printf '%s' "${l#*|}"; return 0 ;; esac
  done <<< "$SPEC"
  return 1
}

validate() { # <key> <value> -> prints the normalised value or an error (exit 2)
  local k="$1" v="$2" s kind min max
  s="$(spec_of "$k")" || { echo "unknown setting: $k" >&2; return 2; }
  kind="${s%%|*}"; s="${s#*|}"; s="${s#*|}"; min="${s%%|*}"; max="${s#*|}"
  case "$kind" in
    path)
      v="${v//\\//}"
      case "$v" in *"'"*) echo "$k must not contain a single quote" >&2; return 2 ;; esac
      case "$v" in /*|"~"|"~/"*|[A-Za-z]:|[A-Za-z]:/*) ;; *) echo "$k must be an absolute path or start with ~/ (got: $2)" >&2; return 2 ;; esac ;;
    bool)
      case "$v" in
        [Tt][Rr][Uu][Ee]|1|[Yy][Ee][Ss]|[Oo][Nn]|[Yy]) v=true ;;
        [Ff][Aa][Ll][Ss][Ee]|0|[Nn][Oo]|[Oo][Ff][Ff]|[Nn]) v=false ;;
        *) echo "$k must be true or false (got: $2)" >&2; return 2 ;;
      esac ;;
    int)
      case "$v" in ''|*[!0-9]*) echo "$k must be a whole number (got: $2)" >&2; return 2 ;; esac
      v=$((10#$v))
      if [ "$v" -lt "$min" ] || [ "$v" -gt "$max" ]; then echo "$k must be between $min and $max (got: $2)" >&2; return 2; fi ;;
    words)
      case "$v" in *'"'*|*"'"*|*'#'*) echo "$k must not contain quotes or #" >&2; return 2 ;; esac ;;
  esac
  printf '%s' "$v"
}

cmd="${1:-}"; [ $# -gt 0 ] && shift
case "$cmd" in
  path) printf '%s\n' "$OMK_CONF" ;;
  show)
    while IFS='|' read -r k kind def _min _max; do
      ev="_USER_ENV_$k"; cv="_OMK_C_$k"
      if [ -n "${!ev:-}" ] && ! _omk_unset "${!ev}"; then src=env; val="${!ev}"
      elif [ -n "${!cv:-}" ]; then src=file; val="${!cv}"
      else src=default; val="$def"; fi
      printf '%s\t%s\t%s\n' "$k" "$val" "$src"
    done <<< "$SPEC" ;;
  set)
    [ $# -gt 0 ] || usage
    keys=(); vals=()
    for pair in "$@"; do
      case "$pair" in *=*) ;; *) echo "expected KEY=value, got: $pair" >&2; exit 2 ;; esac
      k="${pair%%=*}"; v="${pair#*=}"
      nv="$(validate "$k" "$v")" || exit 2
      keys+=("$k"); vals+=("$nv")
    done
    dir="${OMK_CONF%/*}"
    mkdir -p "$dir" 2>/dev/null || { echo "cannot create $dir" >&2; exit 1; }
    tmp="$OMK_CONF.tmp.$$"
    : > "$tmp" || { echo "cannot write $tmp" >&2; exit 1; }
    done_keys=" "
    if [ -f "$OMK_CONF" ]; then
      cp -p "$OMK_CONF" "$OMK_CONF.bak" 2>/dev/null
      while IFS= read -r line || [ -n "$line" ]; do
        line="${line%$'\r'}"
        t="${line#"${line%%[![:space:]]*}"}"; t="${t#export }"; lk="${t%%=*}"; lk="${lk%"${lk##*[![:space:]]}"}"
        replaced=0
        for i in "${!keys[@]}"; do
          if [ "$lk" = "${keys[$i]}" ] && [ "$t" != "$lk" ]; then
            case "$done_keys" in *" $lk "*) replaced=2 ;; *) printf '%s="%s"\n' "$lk" "${vals[$i]}" >> "$tmp"; done_keys="$done_keys$lk "; replaced=1 ;; esac
            break
          fi
        done
        [ "$replaced" = 0 ] && printf '%s\n' "$line" >> "$tmp"
      done < "$OMK_CONF"
    else
      printf '%s\n' "# oh-my-knowledge settings (oh-my-codex). KEY=\"value\"; see the setup skill for the keys." >> "$tmp"
    fi
    for i in "${!keys[@]}"; do
      case "$done_keys" in *" ${keys[$i]} "*) ;; *) printf '%s="%s"\n' "${keys[$i]}" "${vals[$i]}" >> "$tmp"; done_keys="$done_keys${keys[$i]} " ;; esac
    done
    mv -f "$tmp" "$OMK_CONF" || { rm -f "$tmp"; echo "cannot write $OMK_CONF" >&2; exit 1; }
    for i in "${!keys[@]}"; do printf 'set %s=%s\n' "${keys[$i]}" "${vals[$i]}"; done ;;
  *) usage ;;
esac
exit 0
