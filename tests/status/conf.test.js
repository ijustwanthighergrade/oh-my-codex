'use strict';
// C1 invalid values fall back to defaults; valid ones are used
//   GOAL: a typo such as THEME=dracla or QUOTA_WARN_PERCENT=lots must not break
//         the footer; each bad key falls back alone, good keys still apply.
//   NEGATIVE CONTROL: in conf.js parseConf accept any THEME string
//         (drop the hasOwnProperty check) -> fails (and render would then fall
//         back silently, hiding the typo).
//
// C2 status.conf is re-read when it changes, without restarting
//   GOAL: $status-theme edits the file; the running server must pick it up.
//   NEGATIVE CONTROL: in conf.js loadConf return the cached value whenever
//         cache.file === file (ignore the mtime/size key) -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { server } = require('./helpers');

const { parseConf, loadConf, DEFAULTS } = server('conf.js');

test('C1 invalid values fall back to defaults', () => {
  const c = parseConf('THEME=dracla\nLAYOUT="powerline"\nSHOW_QUOTA=maybe\nSHOW_GIT=false\nQUOTA_WARN_PERCENT=lots\n');
  assert.strictEqual(c.THEME, DEFAULTS.THEME);
  assert.strictEqual(c.LAYOUT, 'powerline');
  assert.strictEqual(c.SHOW_QUOTA, true);
  assert.strictEqual(c.SHOW_GIT, false);
  assert.strictEqual(c.QUOTA_WARN_PERCENT, 80);
  assert.strictEqual(parseConf('QUOTA_WARN_PERCENT=150').QUOTA_WARN_PERCENT, 80);
  assert.strictEqual(parseConf("THEME='nord' # my pick\r\nQUOTA_WARN_PERCENT=90").THEME, 'nord');
  assert.strictEqual(parseConf('THEME=__proto__').THEME, DEFAULTS.THEME);
  assert.deepStrictEqual(parseConf(''), { ...DEFAULTS });
  const u = parseConf('SHOW_USER=false\nUSER_NAME="Ann Lee"\nSHOW_ICONS=true\n');
  assert.deepStrictEqual([u.SHOW_USER, u.USER_NAME, u.SHOW_ICONS], [false, 'Ann Lee', true]);
});

test('C2 status.conf changes apply without restart', () => {
  const file = path.join(process.env.OMX_HOME, 'status.conf');
  fs.rmSync(file, { force: true });
  assert.strictEqual(loadConf().THEME, 'catppuccin', 'missing file -> defaults');
  fs.writeFileSync(file, 'THEME=nord\n');
  assert.strictEqual(loadConf().THEME, 'nord');
  fs.writeFileSync(file, 'THEME=dracula\n');
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(file, later, later);   // guarantee a new mtime even on coarse clocks
  assert.strictEqual(loadConf().THEME, 'dracula');
  fs.rmSync(file, { force: true });
});
