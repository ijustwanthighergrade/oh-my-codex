#!/usr/bin/env node
'use strict';
// Print oh-my-status themes x layouts as ANSI truecolor text, from a sample
// snapshot, so you can choose without Codex.
// Ported in spirit from oh-my-claude plugins/oh-my-status/preview.sh
// (https://github.com/sw-willie-wu/oh-my-claude, MIT License,
// Copyright (c) 2026 sw-willie-wu and oh-my-claude contributors).
//
// Usage: node preview.js [theme|all] [layout|all] [--warn]
//   one name that is only a layout previews that layout in every theme.
const { THEMES, THEME_NAMES } = require('./themes');
const { LAYOUT_NAMES } = require('./layouts');
const { loadConf } = require('./conf');
const { buildTree } = require('./render');
const { toAnsi } = require('./tree');
const { WARNING } = require('./heartbeat');

const NOW = 1795776000;
const SAMPLE = {
  account: { rate_limits: [{
    limit_id: 'codex', limit_name: 'codex',
    primary_limit: { used_percent: 86, window_minutes: 300, resets_at: NOW + 2 * 3600 + 53 * 60 },
    secondary_limit: { used_percent: 18, window_minutes: 10080, resets_at: NOW + 5 * 86400 },
  }] },
  app: { cli_version: '0.172.0', display_mode: 'standard' },
  config: { statusline_items: [] },
  thread: {
    id: 'preview', name: 'Preview', agent: { state: 'ready' },
    model: { display_name: 'GPT-6.2-Sol', provider: 'openai', reasoning_level: 'high' },
    workspace: { cwd: 'C:\\Users\\me\\projects\\my-app' },
    usage: { context: { used_percentage: 42 } },
  },
};
const SAMPLE_GIT = { branch: 'feat/auth', counts: { add: 3, mod: 5, del: 1, ahead: 2, behind: 0 } };

function pick(arg, names) {
  if (!arg || arg === 'all') return names;
  return names.includes(arg) ? [arg] : null;
}

function main(argv) {
  const warn = argv.includes('--warn');
  const args = argv.filter((a) => !a.startsWith('--'));
  let themes = pick(args[0], THEME_NAMES);
  let layouts = pick(args[1], LAYOUT_NAMES);
  if (args.length === 1 && !themes && LAYOUT_NAMES.includes(args[0])) { themes = THEME_NAMES; layouts = [args[0]]; }
  if (!themes || !layouts) {
    process.stderr.write(`Unknown name. Themes: ${THEME_NAMES.join(', ')}\nLayouts: ${LAYOUT_NAMES.join(', ')}\n`);
    return 2;
  }
  const cur = loadConf();
  const out = [];
  for (const theme of themes) {
    for (const layout of layouts) {
      const settings = { ...cur, THEME: theme, LAYOUT: layout, SHOW_QUOTA: true, SHOW_GIT: true };
      const { lines } = buildTree(SAMPLE, settings, { git: SAMPLE_GIT, nowSec: NOW, warning: warn ? WARNING : null });
      const mark = theme === cur.THEME && layout === cur.LAYOUT ? '  \x1b[2m(current)\x1b[0m' : '';
      out.push(`\x1b[1m${theme} \u00d7 ${layout}\x1b[0m  \x1b[2m${THEMES[theme].label}\x1b[0m${mark}`);
      out.push(toAnsi(lines, THEMES[theme], warn ? WARNING : null).split('\n').map((l) => `  ${l}`).join('\n'));
      out.push('');
    }
  }
  out.push('Switch with: node configure.js set-theme <theme> [layout]   (skill: $status-theme)');
  process.stdout.write(`${out.join('\n')}\n`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, SAMPLE, SAMPLE_GIT };
