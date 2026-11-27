# secrets.awk (oh-my-codex): flag lines that look like credentials in the
# added lines of `git diff --cached -U0` output. Distill writes what was learned
# in a session into a git history that is hard to scrub later, so commit.sh
# refuses such a commit until the user confirms (decision D-020).
# Prints "file:line<TAB>kind<TAB>masked excerpt" per hit; exit 1 when anything
# was found. High-signal token formats plus one generic "password = value" rule
# that skips obvious placeholders. Run with gawk.
function mask(s) { return length(s) <= 8 ? "****" : substr(s, 1, 4) "…" substr(s, length(s) - 1) }
function hit(kind, tok) { printf "%s:%d\t%s\t%s\n", file, ln, kind, mask(tok); found = 1 }
function placeholder(v,   l) {
  l = tolower(v)
  return l ~ /^(<.*>|\$\{.*\}|\$[a-z_]+|\*+|x+|\.\.\.|…|null|none|true|false|changeme|redacted)$/ \
    || l ~ /(your|example|placeholder|dummy|sample|xxxx|<|>)/
}
/^\+\+\+ b\// { file = substr($0, 7); next }
/^@@/ {
  # @@ -a,b +c,d @@ : new-file line numbers start at c
  match($0, /\+[0-9]+/); ln = substr($0, RSTART + 1, RLENGTH - 1) - 1; next
}
/^\+/ {
  ln++
  s = substr($0, 2)
  if (match(s, /-----BEGIN [A-Z ]*PRIVATE KEY-----/)) hit("private key", substr(s, RSTART, RLENGTH))
  if (match(s, /AKIA[0-9A-Z]{16}/)) hit("AWS access key", substr(s, RSTART, RLENGTH))
  if (match(s, /(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/)) hit("GitHub token", substr(s, RSTART, RLENGTH))
  if (match(s, /glpat-[A-Za-z0-9_-]{20,}/)) hit("GitLab token", substr(s, RSTART, RLENGTH))
  if (match(s, /sk-(ant-|proj-)?[A-Za-z0-9_-]{20,}/)) hit("API key (sk-…)", substr(s, RSTART, RLENGTH))
  if (match(s, /xox[baprs]-[A-Za-z0-9-]{10,}/)) hit("Slack token", substr(s, RSTART, RLENGTH))
  if (match(s, /AIza[0-9A-Za-z_-]{35}/)) hit("Google API key", substr(s, RSTART, RLENGTH))
  if (match(s, /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/)) hit("JWT", substr(s, RSTART, RLENGTH))
  low = tolower(s)
  if (match(low, /(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)["']?[ \t]*[:=][ \t]*["']?[^ \t"'`,;]{8,}/)) {
    m = substr(s, RSTART, RLENGTH)
    v = m; sub(/^[^:=]*[:=][ \t]*["']?/, "", v)
    if (!placeholder(v)) hit("password/secret assignment", v)
  }
}
END { exit found ? 1 : 0 }
