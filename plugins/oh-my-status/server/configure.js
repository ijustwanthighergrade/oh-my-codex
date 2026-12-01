#!/usr/bin/env node
'use strict';
// oh-my-status setup helper (used by the status-setup / status-theme skills).
//
//   node configure.js status                      built-in statusline state + current theme
//   node configure.js install-builtin [--force]   add [tui] status_line to <CODEX_HOME>/config.toml
//   node configure.js uninstall-builtin [--force] remove it again
//   node configure.js init-conf                   write the default status.conf if missing
//   node configure.js set-theme <theme> [layout]  change THEME / LAYOUT in status.conf
//   node configure.js list                        themes, layouts and current choice
//
// config.toml edits are idempotent, keep every other line, and save the old
// file as config.toml.bak-<timestamp> before writing. Exit 0 ok, 1 refused /
// failed, 2 usage error.
const fs = require('fs');
const path = require('path');
const paths = require('./paths');
const toml = require('./toml');
const { THEMES, THEME_NAMES } = require('./themes');
const { LAYOUTS, LAYOUT_NAMES } = require('./layouts');
const { DEFAULT_TEXT, parseConf } = require('./conf');

function readOr(file, fallback) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function backup(file) {
  if (!fs.existsSync(file)) return null;
  let bak = `${file}.bak-${stamp()}`;
  for (let n = 1; fs.existsSync(bak); n++) bak = `${file}.bak-${stamp()}-${n}`;
  fs.copyFileSync(file, bak);
  return bak;
}

function editConfig(fn, opts, out) {
  const file = paths.codexConfigPath();
  const before = readOr(file, null);
  const r = fn(before === null ? '' : before, opts);
  if (r.error) { out.err(`${r.error}\n${file}`); return 1; }
  if (!r.changed) { out.log(`unchanged (${r.state}): ${file}`); return 0; }
  const bak = backup(file);
  writeAtomic(file, r.text);
  out.log(`updated: ${file}${bak ? `\nbackup: ${bak}` : ''}`);
  return 0;
}

function initConf(out) {
  const file = paths.confPath();
  if (fs.existsSync(file)) { out.log(`exists: ${file}`); return 0; }
  writeAtomic(file, DEFAULT_TEXT);
  out.log(`created: ${file}`);
  return 0;
}

function setKey(text, key, value) {
  const re = new RegExp(`^(\\s*(?:export\\s+)?${key}\\s*=).*$`, 'm');
  if (re.test(text)) return text.replace(re, `${key}=${value}`);
  return `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${key}=${value}\n`;
}

function setTheme(args, out) {
  let theme = null;
  let layout = null;
  if (args.length === 1) {
    const a = args[0];
    if (THEME_NAMES.includes(a)) theme = a;
    if (LAYOUT_NAMES.includes(a)) layout = a;   // "mygo" is both
  } else if (args.length === 2) {
    if (THEME_NAMES.includes(args[0])) theme = args[0];
    if (LAYOUT_NAMES.includes(args[1])) layout = args[1];
    if (!theme || !layout) { theme = null; layout = null; }
  }
  if (!theme && !layout) {
    out.err(`unknown name: ${args.join(' ') || '(none)'}\nthemes: ${THEME_NAMES.join(', ')}\nlayouts: ${LAYOUT_NAMES.join(', ')}`);
    return 2;
  }
  const file = paths.confPath();
  let text = readOr(file, DEFAULT_TEXT);
  if (theme) text = setKey(text, 'THEME', theme);
  if (layout) text = setKey(text, 'LAYOUT', layout);
  writeAtomic(file, text);
  const now = parseConf(text);
  out.log(`THEME=${now.THEME}\nLAYOUT=${now.LAYOUT}\n(${file}; applies on the next refresh)`);
  return 0;
}

function list(out) {
  const cur = parseConf(readOr(paths.confPath(), ''));
  out.log(`current: THEME=${cur.THEME} LAYOUT=${cur.LAYOUT}`);
  out.log(`themes: ${THEME_NAMES.map((t) => `${t} (${THEMES[t].label})`).join(', ')}`);
  out.log(`layouts: ${LAYOUT_NAMES.map((l) => `${l} (${LAYOUTS[l].describe})`).join(', ')}`);
  return 0;
}

function status(out) {
  const file = paths.codexConfigPath();
  const r = toml.inspect(readOr(file, ''));
  out.log(r.state);
  out.log(r.key ? `status_line = ${JSON.stringify(r.key.items)}` : 'status_line not set');
  out.log(`config: ${file}`);
  const conf = paths.confPath();
  const cur = parseConf(readOr(conf, ''));
  out.log(`status.conf: ${fs.existsSync(conf) ? conf : `${conf} (missing)`} THEME=${cur.THEME} LAYOUT=${cur.LAYOUT}`);
  return 0;
}

function main(argv, out = { log: (s) => process.stdout.write(`${s}\n`), err: (s) => process.stderr.write(`${s}\n`) }) {
  const [cmd, ...rest] = argv;
  const force = rest.includes('--force');
  const args = rest.filter((a) => a !== '--force');
  try {
    switch (cmd) {
      case 'status': return status(out);
      case 'install-builtin': return editConfig(toml.install, { force }, out);
      case 'uninstall-builtin': return editConfig(toml.uninstall, { force }, out);
      case 'init-conf': return initConf(out);
      case 'set-theme': return setTheme(args, out);
      case 'list': return list(out);
      default:
        out.err('usage: configure.js status|install-builtin|uninstall-builtin|init-conf|set-theme <theme> [layout]|list');
        return 2;
    }
  } catch (e) {
    out.err(`error: ${e.message}`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main };
