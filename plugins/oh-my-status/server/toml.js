'use strict';
// Minimal, careful editing of `[tui] status_line = [...]` in Codex's
// config.toml. Not a TOML parser: it finds table headers line by line
// (skipping multi-line strings), finds the status_line key inside [tui], and
// edits only those lines. Everything else is kept byte for byte.

const OUR_ITEMS = ['model-with-reasoning', 'current-dir', 'git-branch', 'context-used', 'five-hour-limit', 'weekly-limit'];
const OUR_LINE = `status_line = [${OUR_ITEMS.map((s) => JSON.stringify(s)).join(', ')}]`;

function splitLines(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const endsWithEol = lines.length > 1 && lines[lines.length - 1] === '';
  if (endsWithEol) lines.pop();
  if (text === '') lines.length = 0;
  return { lines, eol, endsWithEol };
}

function joinLines({ lines, eol }) {
  return lines.length ? lines.join(eol) + eol : '';
}

// Table header name of a line, or null. `[tui]`, `[ "tui" ]`, `[[x]]` -> 'x'.
function headerName(line) {
  const m = /^\s*\[\[?\s*([^\[\]#]+?)\s*\]\]?\s*(?:#.*)?$/.exec(line);
  if (!m) return null;
  return m[1].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
}

// Which lines start inside a multi-line string ("""...""" or '''...''').
function multilineMask(lines) {
  const mask = [];
  let open = null;
  for (const line of lines) {
    mask.push(open !== null);
    for (let i = 0; i < line.length; i++) {
      if (open === null && line[i] === '#') break;
      const three = line.slice(i, i + 3);
      if (open === null && (three === '"""' || three === "'''")) { open = three; i += 2; }
      else if (open !== null && three === open) { open = null; i += 2; }
      else if (open === '"""' && line[i] === '\\') i += 1;
    }
  }
  return mask;
}

// Scan a value starting at lines[start] after '=' -> { end, strings, ok }.
function scanValue(lines, start, col) {
  const strings = [];
  let depth = 0;
  let seenBracket = false;
  for (let li = start; li < lines.length; li++) {
    const s = lines[li];
    for (let i = li === start ? col : 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '#') break;
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        let val = '';
        while (j < s.length && s[j] !== ch) {
          if (ch === '"' && s[j] === '\\' && j + 1 < s.length) { val += s[j + 1]; j += 2; continue; }
          val += s[j]; j += 1;
        }
        strings.push(val);
        i = j;
        continue;
      }
      if (ch === '[') { depth += 1; seenBracket = true; }
      if (ch === ']') depth -= 1;
    }
    if (!seenBracket || depth <= 0) return { end: li, strings, ok: seenBracket ? depth === 0 : true };
  }
  return { end: lines.length - 1, strings, ok: false };
}

// -> { state: 'none'|'ours'|'other'|'unsupported', ... }
function inspect(text) {
  const parsed = splitLines(text);
  const { lines } = parsed;
  const mask = multilineMask(lines);
  let section = '';
  let tuiHeader = -1;
  let tuiEnd = lines.length;   // first line after the [tui] section
  let key = null;
  for (let i = 0; i < lines.length; i++) {
    if (mask[i]) continue;
    const name = headerName(lines[i]);
    if (name !== null) {
      if (section === 'tui' && tuiEnd === lines.length) tuiEnd = i;
      section = name.trim();
      if (section === 'tui') {
        if (tuiHeader !== -1) return { state: 'unsupported', reason: 'duplicate [tui] table', parsed };
        tuiHeader = i;
      }
      continue;
    }
    if (section === '' && /^\s*("?)tui\1\s*(\.|=)/.test(lines[i])) {
      return { state: 'unsupported', reason: 'tui settings are written as dotted keys or an inline table', parsed };
    }
    const kv = /^(\s*)([A-Za-z0-9_\-.]+|"[^"]*"|'[^']*')\s*=/.exec(lines[i]);
    if (!kv) continue;
    // Scan every value so lines inside a multi-line array are never taken
    // for table headers.
    const v = scanValue(lines, i, kv[0].length);
    if (section === 'tui' && key === null && kv[2].replace(/^["']|["']$/g, '') === 'status_line') {
      if (!v.ok) return { state: 'unsupported', reason: 'cannot read the status_line value', parsed };
      key = { start: i, end: v.end, indent: kv[1], items: v.strings };
    }
    if (v.ok && v.end > i) i = v.end;
  }
  if (section === 'tui' && tuiEnd === lines.length) tuiEnd = lines.length;
  const base = { parsed, tuiHeader, tuiEnd, key };
  if (!key) return { state: 'none', ...base };
  const ours = key.items.length === OUR_ITEMS.length && key.items.every((s, i) => s === OUR_ITEMS[i]);
  return { state: ours ? 'ours' : 'other', ...base };
}

// -> { text, changed, state, error? }
function install(text, { force = false } = {}) {
  const r = inspect(text);
  if (r.state === 'unsupported') return { text, changed: false, state: r.state, error: r.reason };
  if (r.state === 'ours') return { text, changed: false, state: r.state };
  if (r.state === 'other' && !force) return { text, changed: false, state: r.state, error: 'another status_line is set (use --force to replace it)' };
  const { parsed } = r;
  const lines = parsed.lines.slice();
  if (r.state === 'other') {
    lines.splice(r.key.start, r.key.end - r.key.start + 1, r.key.indent + OUR_LINE);
  } else if (r.tuiHeader !== -1) {
    lines.splice(r.tuiHeader + 1, 0, OUR_LINE);
  } else {
    if (lines.length) lines.push('');
    lines.push('[tui]', OUR_LINE);
  }
  return { text: joinLines({ ...parsed, lines }), changed: true, state: r.state };
}

function uninstall(text, { force = false } = {}) {
  const r = inspect(text);
  if (r.state === 'unsupported') return { text, changed: false, state: r.state, error: r.reason };
  if (r.state === 'none') return { text, changed: false, state: r.state };
  if (r.state === 'other' && !force) return { text, changed: false, state: r.state, error: 'status_line is not the one oh-my-status added (use --force to remove it)' };
  const { parsed } = r;
  const lines = parsed.lines.slice();
  lines.splice(r.key.start, r.key.end - r.key.start + 1);
  // Drop the [tui] header too if nothing but blank lines is left in it.
  const end = r.tuiEnd - (r.key.end - r.key.start + 1);
  const body = lines.slice(r.tuiHeader + 1, end);
  if (body.every((l) => l.trim() === '') && /^\s*\[\s*"?tui"?\s*\]\s*$/.test(lines[r.tuiHeader])) {
    lines.splice(r.tuiHeader, end - r.tuiHeader);
    if (r.tuiHeader > 0 && r.tuiHeader === lines.length && lines[r.tuiHeader - 1].trim() === '') lines.pop();
  }
  return { text: joinLines({ ...parsed, lines }), changed: true, state: r.state };
}

module.exports = { OUR_ITEMS, OUR_LINE, inspect, install, uninstall };
