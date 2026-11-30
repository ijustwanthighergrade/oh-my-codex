'use strict';
// status.conf: shell-style KEY=value lines. Re-read when its mtime or size
// changes, so edits apply on the next read without a restart. Invalid values
// fall back to the defaults (one bad line never breaks the statusline).
const fs = require('fs');
const paths = require('./paths');
const { THEMES } = require('./themes');
const { LAYOUTS } = require('./layouts');

const DEFAULTS = Object.freeze({
  THEME: 'catppuccin',
  LAYOUT: 'default',
  SHOW_QUOTA: true,
  SHOW_GIT: true,
  SHOW_USER: true,
  USER_NAME: '',
  SHOW_ICONS: false,
  QUOTA_WARN_PERCENT: 80,
});

const DEFAULT_TEXT = `# oh-my-status settings (read by the oh-my-status statusline provider).
# Changes apply on the next refresh; no restart needed.
# Themes: ${Object.keys(THEMES).join(', ')}
# Layouts: ${Object.keys(LAYOUTS).join(', ')}
THEME=${DEFAULTS.THEME}
LAYOUT=${DEFAULTS.LAYOUT}
# Show the 5-hour and weekly quota meters.
SHOW_QUOTA=true
# Show git branch and file counts.
SHOW_GIT=true
# Show your name after the model. Empty USER_NAME = the account Codex is logged
# in with (the part of the email before @), else this computer's login name.
SHOW_USER=true
USER_NAME=""
# Nerd Font icons. Without such a font in the terminal they show as boxes.
SHOW_ICONS=false
# Show the quota reset countdown once a window is used above this percent.
QUOTA_WARN_PERCENT=80
`;

function unquote(v) {
  v = v.trim();
  const m = /^"([^"]*)"|^'([^']*)'/.exec(v);
  if (m) return m[1] !== undefined ? m[1] : m[2];
  return v.replace(/\s+#.*$/, '').trim();
}

function parseBool(v) {
  const s = v.toLowerCase();
  if (s === 'true') return true;
  if (s === 'false') return false;
  return undefined;
}

// Parse text -> settings object (always complete, always valid).
function parseConf(text) {
  const raw = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=(.*)$/.exec(line);
    if (m) raw[m[1]] = unquote(m[2]);
  }
  const out = { ...DEFAULTS };
  if (raw.THEME !== undefined && Object.prototype.hasOwnProperty.call(THEMES, raw.THEME)) out.THEME = raw.THEME;
  if (raw.LAYOUT !== undefined && Object.prototype.hasOwnProperty.call(LAYOUTS, raw.LAYOUT)) out.LAYOUT = raw.LAYOUT;
  if (raw.USER_NAME !== undefined) out.USER_NAME = raw.USER_NAME;
  for (const k of ['SHOW_QUOTA', 'SHOW_GIT', 'SHOW_USER', 'SHOW_ICONS']) {
    if (raw[k] !== undefined) {
      const b = parseBool(raw[k]);
      if (b !== undefined) out[k] = b;
    }
  }
  if (raw.QUOTA_WARN_PERCENT !== undefined && /^\d{1,3}$/.test(raw.QUOTA_WARN_PERCENT)) {
    const n = Number(raw.QUOTA_WARN_PERCENT);
    if (n <= 100) out.QUOTA_WARN_PERCENT = n;
  }
  return out;
}

let cache = { key: null, file: null, value: DEFAULTS };

// Current settings; stat()s the file each call, re-parses only on change.
function loadConf() {
  const file = paths.confPath();
  let st;
  try { st = fs.statSync(file); } catch { return DEFAULTS; }
  const key = `${st.mtimeMs}:${st.size}`;
  if (cache.file === file && cache.key === key) return cache.value;
  let value = DEFAULTS;
  try { value = parseConf(fs.readFileSync(file, 'utf8')); } catch { value = DEFAULTS; }
  cache = { key, file, value };
  return value;
}

module.exports = { DEFAULTS, DEFAULT_TEXT, parseConf, loadConf };
