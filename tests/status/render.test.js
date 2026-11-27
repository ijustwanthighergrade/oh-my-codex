'use strict';
// Rendering tests: snapshot -> UI tree text.
//
// R1 real snapshot renders the real values
//   GOAL: with the snapshot captured from Codex 0.172.0 the footer shows the
//         model, the cwd basename, ctx 2%, 5h 28% and 7d 62%, passes the UI
//         tree checker, and shows no reset countdown (both windows < 80%).
//   NEGATIVE CONTROL: in snapshot.js findWindow, compare window_minutes with
//         `minutes * 60` -> the quota meters vanish -> fails.
//
// R2 missing or empty usage.context shows "?", never a made-up number
//   GOAL: before the first model call Codex sends usage.context = {}; we must
//         show "?" and not "0%" in every layout.
//   NEGATIVE CONTROL: in snapshot.js toView, map a missing used_percentage to
//         0 -> fails.
//
// R3 null / missing rate limits do not crash and hide the quota meters
//   GOAL: primary_limit / secondary_limit may be null, rate_limits may be
//         empty or absent, limit_name may be null, resets_at may be null.
//   NEGATIVE CONTROL: in snapshot.js findWindow, drop the `isObj(w) &&` guard
//         -> TypeError -> fails.
//
// R4 reset countdown only above QUOTA_WARN_PERCENT
//   GOAL: countdown appears for 81% (default threshold 80), not for 80%, and
//         follows a configured threshold of 50.
//   NEGATIVE CONTROL: in snapshot.js quota(), use `pct >= 0` instead of
//         `pct > warnPercent` -> fails.
//
// R5 an exception inside render becomes a short string, not an error
//   GOAL: any internal exception must still give Codex a valid answer (an
//         error reply stops polling until the user reselects the provider).
//   NEGATIVE CONTROL: (a) remove the try/catch in render.js renderSafe -> R5a
//         fails; (b) remove the try/catch around render() in statusline.js
//         readFooter -> R5b fails.
const test = require('node:test');
const assert = require('node:assert');
const { server, REAL_SNAPSHOT, clone, treeText, readRequest } = require('./helpers');

const { buildTree, renderSafe } = server('render.js');
const { DEFAULTS } = server('conf.js');
const { LAYOUT_NAMES } = server('layouts.js');
const { validateTree } = server('tree.js');
const { createServer } = server('statusline.js');

const NOW = 1795776000;
const text = (state, settings = {}, extras = {}) => treeText(buildTree(state, { ...DEFAULTS, ...settings }, { nowSec: NOW, ...extras }).tree);

test('R1 real snapshot renders model, dir, ctx and both quota windows', () => {
  const s = createServer({ git: { get: () => null }, heartbeat: () => null, conf: () => ({ ...DEFAULTS, LAYOUT: 'pure' }), nowSec: NOW });
  const reply = s.handle(readRequest(1, REAL_SNAPSHOT));
  const tree = JSON.parse(reply.result.contents[0].text);
  assert.ok(validateTree(tree).ok, JSON.stringify(validateTree(tree).errors));
  const t = treeText(tree);
  for (const want of ['GPT-6.2-Sol', 'ws', 'ctx:2%', '5h:28%', '7d:62%']) assert.ok(t.includes(want), `missing ${want} in: ${t}`);
  assert.ok(!/\(\d/.test(t), `no countdown expected: ${t}`);
});

test('R2 missing or empty usage.context shows "?" in every layout', () => {
  const variants = [
    (s) => { s.thread.usage.context = {}; },
    (s) => { delete s.thread.usage; },
    (s) => { s.thread.usage.context = { used_percentage: null }; },
  ];
  for (const change of variants) {
    const state = clone(REAL_SNAPSHOT);
    change(state);
    for (const layout of LAYOUT_NAMES) {
      const t = text(state, { LAYOUT: layout });
      assert.ok(t.includes('?'), `${layout}: expected "?" in ${t}`);
      assert.ok(!t.includes('0%'), `${layout}: must not invent 0%: ${t}`);
    }
  }
});

test('R3 null or missing rate limits render without quota meters', () => {
  const variants = [
    (s) => { s.account.rate_limits[0].primary_limit = null; s.account.rate_limits[0].secondary_limit = null; },
    (s) => { s.account.rate_limits = []; },
    (s) => { delete s.account; },
    (s) => { s.account.rate_limits = [null, { limit_id: 'x', limit_name: null, primary_limit: null, secondary_limit: null }]; },
  ];
  for (const change of variants) {
    const state = clone(REAL_SNAPSHOT);
    change(state);
    const t = text(state, { LAYOUT: 'pure' });
    assert.ok(t.includes('ctx:2%'), t);
    assert.ok(!t.includes('5h') && !t.includes('7d'), `no quota meters expected: ${t}`);
  }
  // A window above the threshold without resets_at: meter yes, countdown no.
  const state = clone(REAL_SNAPSHOT);
  state.account.rate_limits[0].limit_name = null;
  state.account.rate_limits[0].primary_limit = { used_percent: 95, window_minutes: 300, resets_at: null };
  const t = text(state, { LAYOUT: 'pure' });
  assert.ok(t.includes('5h:95%') && !t.includes('5h:95% ('), t);
});

test('R4 reset countdown appears only above the threshold', () => {
  const at = (pct, settings) => {
    const state = clone(REAL_SNAPSHOT);
    state.account.rate_limits[0].primary_limit = { used_percent: pct, window_minutes: 300, resets_at: NOW + 3600 };
    return text(state, { LAYOUT: 'pure', ...settings });
  };
  assert.ok(at(81).includes('5h:81% (1h0m)'), at(81));
  assert.ok(!at(80).includes('('), at(80));
  assert.ok(!at(28).includes('('), at(28));
  assert.ok(at(62, { QUOTA_WARN_PERCENT: 50 }).includes('5h:62% (1h0m)'), at(62, { QUOTA_WARN_PERCENT: 50 }));
  // Weekly window uses its own resets_at.
  const state = clone(REAL_SNAPSHOT);
  state.account.rate_limits[0].secondary_limit = { used_percent: 90, window_minutes: 10080, resets_at: NOW + 2 * 86400 + 3 * 3600 };
  assert.ok(text(state, { LAYOUT: 'pure' }).includes('7d:90% (2d3h)'));
});

test('R5a exception inside render returns a short string', () => {
  const evil = { get thread() { throw new Error('boom'); } };
  const out = renderSafe(evil, DEFAULTS, {});
  assert.strictEqual(typeof out, 'string');
  assert.match(out, /^oh-my-status: .*boom/);
  assert.ok(out.length < 100);
});

test('R5b server answers a read with a string even when render throws', () => {
  const s = createServer({ git: { get: () => null }, heartbeat: () => null, render: () => { throw new Error('kaput'); } });
  const reply = s.handle(readRequest(9, REAL_SNAPSHOT));
  assert.strictEqual(reply.error, undefined, 'must not be a JSON-RPC error');
  const tree = JSON.parse(reply.result.contents[0].text);
  assert.strictEqual(typeof tree, 'string');
  assert.match(tree, /kaput/);
});
