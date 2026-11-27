#!/bin/bash
# Run every test of oh-my-codex and print one summary.
#   bash tests/run.sh            all groups
#   bash tests/run.sh codex hooks   only groups whose name contains a filter
# Groups: the knowledge-base shell tests (tests/knowledge/test-*.sh, ported from
# oh-my-claude plus test-codex.sh), the statusline Node tests (tests/status/),
# and the generator checks. Exit 0 only when every group passed.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 2
LOG="$(mktemp -d)"
trap 'rm -rf "$LOG"' EXIT
fails=0
summary=()

want() { # <group name>
  [ $# -gt 0 ] || return 0
  local f
  for f in "${FILTERS[@]}"; do case "$1" in *"$f"*) return 0 ;; esac; done
  return 1
}
FILTERS=("$@")
run_group() { # <name> <cmd...>
  local name="$1"; shift
  if [ "${#FILTERS[@]}" -gt 0 ] && ! want "$name"; then return 0; fi
  local start=$SECONDS rc log="$LOG/${name//[^A-Za-z0-9_-]/_}.log"
  "$@" > "$log" 2>&1; rc=$?
  local last; last="$(grep -E 'run, .* passed|^ℹ (tests|pass|fail) ' "$log" | tr '\n' ' ')"
  summary+=("$(printf '%-24s %-6s %4ss  %s' "$name" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "$((SECONDS - start))" "$last")")
  if [ "$rc" != 0 ]; then
    fails=$((fails + 1))
    echo "---- $name failed:"; grep -E '✗|FAIL|not ok' "$log" | head -30
  fi
}

for t in tests/knowledge/test-*.sh; do
  n="$(basename "$t" .sh)"
  run_group "knowledge/${n#test-}" bash "$t"
done
if command -v node >/dev/null 2>&1; then
  run_group "status (node --test)" node --test "tests/status/*.test.js"
  run_group "generators in sync" bash -c 'node tools/gen-hooks.js --check && node tools/port-skills.js --check'
else
  summary+=("node not found: statusline tests and generator checks skipped")
fi

echo
printf '%s\n' "${summary[@]}"
echo
[ "$fails" = 0 ] && echo "ALL GROUPS PASSED" || echo "$fails GROUP(S) FAILED"
[ "$fails" = 0 ]
