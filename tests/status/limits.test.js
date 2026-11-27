'use strict';
// UI tree limit tests. Codex silently stops polling when a tree is invalid
// (64 KiB JSON, 256 non-null nodes, depth 16, 16 KiB text, valid colours and
// element shapes), so every theme x layout must stay inside them, also with
// hostile input.
//
// L1 every theme x layout renders a valid tree, normal and stress input
//   GOAL: 9 themes x 6 layouts, with the sample snapshot + git counts + the
//         hooks warning badge, and with a stress snapshot (10 000-character
//         model / cwd / branch, huge counts, 999% usage), all pass
//         validateTree (shape, colours, node count, depth, JSON and text size).
//   NEGATIVE CONTROL: (a) in snapshot.js make clip() return the string
//         unshortened -> text limit exceeded -> fails; (b) in themes.js change
//         dracula.primary to 'BD93F9' (no '#') -> bad colour -> fails.
//
// L2 the checker itself rejects each kind of violation
//   GOAL: L1 is only meaningful if validateTree really detects too many
//         nodes, too deep, too much text, bad colours, non-integer gap and a
//         badge with a non-string child.
//   NEGATIVE CONTROL: in tree.js validateTree delete the
//         `if (nodes > LIMITS.nodes)` line -> fails.
const test = require('node:test');
const assert = require('node:assert');
const { server, clone } = require('./helpers');

const { THEME_NAMES } = server('themes.js');
const { LAYOUT_NAMES } = server('layouts.js');
const { DEFAULTS } = server('conf.js');
const { buildTree } = server('render.js');
const { validateTree, LIMITS } = server('tree.js');
const { WARNING } = server('heartbeat.js');
const { SAMPLE, SAMPLE_GIT } = server('preview.js');

const NOW = 1795776000;
const big = 'x'.repeat(10000);
const STRESS = clone(SAMPLE);
STRESS.thread.model = { display_name: big, reasoning_level: big, provider: 'p' };
STRESS.thread.workspace.cwd = `C:\\${big}`;
STRESS.thread.usage.context.used_percentage = 999.4;
STRESS.account.rate_limits = [{ limit_id: 'codex', limit_name: null, primary_limit: { used_percent: 999, window_minutes: 300, resets_at: NOW + 1e9 }, secondary_limit: { used_percent: 120, window_minutes: 10080, resets_at: NOW - 50 } }];
const STRESS_GIT = { branch: big, counts: { add: 1e9, mod: 1e9, del: 1e9, ahead: 1e9, behind: 1e9 } };

test('L1 every theme x layout stays within the Codex UI limits', () => {
  let checked = 0;
  for (const theme of THEME_NAMES) {
    for (const layout of LAYOUT_NAMES) {
      for (const [name, state, git] of [['sample', SAMPLE, SAMPLE_GIT], ['stress', STRESS, STRESS_GIT]]) {
        const { tree } = buildTree(state, { ...DEFAULTS, THEME: theme, LAYOUT: layout }, { git, warning: WARNING, nowSec: NOW });
        const r = validateTree(tree);
        assert.ok(r.ok, `${theme} x ${layout} (${name}): ${r.errors.join('; ')}`);
        assert.ok(r.nodes <= LIMITS.nodes && r.depth <= LIMITS.depth && r.jsonBytes <= LIMITS.jsonBytes && r.textBytes <= LIMITS.textBytes);
        checked += 1;
      }
    }
  }
  assert.strictEqual(checked, 9 * 6 * 2);
});

test('L2 validateTree rejects each kind of violation', () => {
  const t = (children) => ({ type: 'text', children });
  const ok = (tree) => validateTree(tree).ok;
  assert.ok(ok(t(['a'])), 'a minimal tree is valid');
  assert.ok(!ok(t(Array.from({ length: 300 }, () => 'a'))), 'too many nodes');
  let deep = 'a';
  for (let i = 0; i < 17; i++) deep = t([deep]);
  assert.ok(!ok(deep), 'too deep');
  assert.ok(!ok(t(['a'.repeat(17 * 1024)])), 'too much text');
  assert.ok(!ok({ type: 'text', props: { color: 'C_PRIMARY' }, children: ['a'] }), 'bad colour name');
  assert.ok(!ok({ type: 'text', props: { color: '#12345' }, children: ['a'] }), 'bad hex colour');
  assert.ok(!ok({ type: 'row', props: { gap: 1.5 }, children: [] }), 'non-integer gap');
  assert.ok(!ok({ type: 'col', children: [] }), 'col without gap');
  assert.ok(!ok({ type: 'badge', props: { color: 'warning' }, children: [t(['a'])] }), 'badge child must be a string');
  assert.ok(!ok({ type: 'blink', children: [] }), 'unknown element type');
});
