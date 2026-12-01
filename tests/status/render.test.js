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

// R6 every meter has a label in every layout
//   GOAL: a bar or a bare percentage does not say whether it is context or
//         quota (a user could not tell the three bars apart), so each value
//         must directly follow its own label.
//   NEGATIVE CONTROL: in layouts.js remove the label part from layoutDefault
//         -> fails; remove it from layoutMinimal -> fails; swap the 5h and 7d
//         labels in meters() -> fails.
test('R6 every meter has its label in every layout', () => {
  const state = clone(REAL_SNAPSHOT);
  state.thread.usage.context.used_percentage = 42;
  for (const layout of LAYOUT_NAMES) {
    const t = text(state, { LAYOUT: layout });
    for (const [label, value] of [['ctx', 42], ['5h', 28], ['7d', 62]]) {
      assert.match(t, new RegExp(`${label}(:| [^\\w%]+ )${value}%`), `${layout}: ${t}`);
    }
  }
});

// R7 a narrow terminal does not separate a label from its bar and value
//   GOAL: Codex wraps at ASCII spaces; inside one meter of a multi-line layout
//         there must be none (seen on the real TUI at 80 columns).
//   NEGATIVE CONTROL: in layouts.js make glue() return t unchanged -> fails.
test('R7 a meter never wraps between its label, bar and value', () => {
  const raw = (el) => (typeof el === 'string' ? el : (el.children || []).map(raw).join(''));
  const state = clone(REAL_SNAPSHOT);
  state.account.rate_limits[0].primary_limit = { used_percent: 86, window_minutes: 300, resets_at: NOW + 3600 };
  for (const layout of ['default', 'fancy', 'mygo']) {
    const last = raw(buildTree(state, { ...DEFAULTS, LAYOUT: layout }, { nowSec: NOW }).tree).split('\n').pop();
    assert.strictEqual(last.split(/ /).filter((x) => /\d%/.test(x)).length, 3, layout);
    for (const want of [/ctx\u00a0.*2%/, /5h\u00a0.*86%\u00a0\(1h0m\)/, /7d\u00a0.*62%/]) {
      assert.ok(last.split(' ').some((x) => want.test(x)), `${layout}: ${JSON.stringify(last)}`);
    }
  }
});

// R8 the fancy layout's last line fits 80 columns in the worst case
//   GOAL: Codex 0.172 shows at most three footer lines and cuts the rest with
//         "…" (seen on the real TUI), and fancy already uses three. Codex
//         indents the footer by 2, so 78 columns are left.
//   NEGATIVE CONTROL: in layouts.js make the fancy bar 12 wide -> fails.
test('R8 fancy fits 80 columns with every value at its longest', () => {
  const state = clone(REAL_SNAPSHOT);
  state.thread.usage.context.used_percentage = 100;
  state.account.rate_limits[0].primary_limit = { used_percent: 100, window_minutes: 300, resets_at: NOW + 4 * 3600 + 59 * 60 };
  state.account.rate_limits[0].secondary_limit = { used_percent: 100, window_minutes: 10080, resets_at: NOW + 6 * 86400 + 23 * 3600 };
  const last = text(state, { LAYOUT: 'fancy' }).split('\n').pop();
  assert.match(last, /4h59m.*6d23h/);
  assert.ok([...last].length <= 78, `${[...last].length}: ${last}`);
});

// R9 the user name shows after the model, in every layout, only when wanted
//   GOAL: SHOW_USER=true shows USER_NAME, or the computer's login name when it
//         is empty and there is no account (accounts: account.test.js); SHOW_USER=false shows neither; a hostile name (newline,
//         very long) cannot break the footer.
//   NEGATIVE CONTROL: in render.js ignore SHOW_USER -> fails; ignore USER_NAME
//         -> fails; in layouts.js drop the user part of one layout, or the mark -> fails; in
//         snapshot.js do not clip the user -> fails.
test('R9 user name: custom, login name, off, hostile', () => {
  const login = require('os').userInfo().username;
  for (const layout of LAYOUT_NAMES) {
    const t = (s) => text(REAL_SNAPSHOT, { LAYOUT: layout, ...s });
    const custom = t({ USER_NAME: 'Zoë 戴' });
    assert.ok(custom.indexOf('GPT-6.2-Sol') < custom.indexOf('Zoë 戴') && custom.indexOf('Zoë 戴') < custom.indexOf('ws'), `${layout}: ${custom}`);
    assert.ok(custom.includes(layout === 'pure' ? 'user:Zoë 戴' : '👤 Zoë 戴'), `${layout}: the name needs a mark: ${custom}`);
    assert.ok(t({}).includes(login), `${layout}: ${t({})}`);
    assert.ok(!t({ SHOW_USER: false, USER_NAME: 'Zoë 戴' }).includes('Zoë'), layout);
    const lines = t({ USER_NAME: 'a' }).split('\n').length;
    const evil = t({ USER_NAME: `x\n${'y'.repeat(500)}` });
    assert.strictEqual(evil.split('\n').length, lines, layout);
    assert.ok(!evil.includes('y'.repeat(30)), layout);
  }
});

// R10 no icon-font characters unless SHOW_ICONS=true
//   GOAL: without a Nerd Font such characters show as a replacement mark (seen
//         on a user's screen), so the default must contain none in any layout.
//   NEGATIVE CONTROL: in conf.js make SHOW_ICONS default to true -> fails; in
//         layouts.js let icon() ignore v.icons -> fails; in powerline always
//         use ARROW -> fails.
test('R10 icons only with SHOW_ICONS', () => {
  const git = { branch: 'feat/x', counts: { add: 1, mod: 1, del: 1, ahead: 1, behind: 1 } };
  const pua = /[\ue000-\uf8ff]/;
  for (const layout of LAYOUT_NAMES) {
    assert.ok(!pua.test(text(REAL_SNAPSHOT, { LAYOUT: layout }, { git })), layout);
    const on = pua.test(text(REAL_SNAPSHOT, { LAYOUT: layout, SHOW_ICONS: true }, { git }));
    assert.strictEqual(on, layout !== 'pure', layout);
  }
});

// R11 folder and branch say what they are, in every layout
//   GOAL: a bare "ws" or "main" explains nothing; each is marked with an emoji,
//         or with dir: / git: in the plain-text layout.
//   NEGATIVE CONTROL: in layouts.js drop the emoji from folder() -> fails; from
//         branch() -> fails; drop "dir:" -> fails; drop "git:" -> fails.
test('R11 folder and branch are marked in every layout', () => {
  for (const layout of LAYOUT_NAMES) {
    const t = text(REAL_SNAPSHOT, { LAYOUT: layout }, { git: { branch: 'main', counts: null } });
    for (const want of layout === 'pure' ? ['dir:ws', 'git:main'] : ['📁 ws', '🌿 main']) assert.ok(t.includes(want), `${layout}: ${t}`);
  }
});
