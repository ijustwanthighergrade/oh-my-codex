'use strict';
// Hook-trust heartbeat warning (decision D-011).
//
// H1 installed newer than heartbeat -> warning; equal -> none; not installed -> none
//   GOAL: after an upgrade of oh-my-knowledge Codex disables its hooks until
//         the user re-trusts them in /hooks; the footer must say so, and must
//         stay quiet when the versions match or the plugin is absent. Missing
//         heartbeat with the plugin installed also warns. The highest version
//         under any marketplace counts (semver order, not string order).
//   NEGATIVE CONTROL: (a) in heartbeat.js decide() use `<= 0` instead of
//         `< 0` -> "equal" case fails; (b) in installedVersion() pick the first
//         directory instead of the highest -> "highest" case fails.
//
// H2 the warning badge reaches the footer through the server
//   GOAL: the decision is actually wired into resources/read output.
//   NEGATIVE CONTROL: in statusline.js readFooter pass `warning: null` to
//         render -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { server, REAL_SNAPSHOT, treeText, readRequest } = require('./helpers');

const hb = server('heartbeat.js');
const { createServer } = server('statusline.js');

const cacheDir = () => path.join(process.env.CODEX_HOME, 'plugins', 'cache');
const hbFile = () => path.join(process.env.OMX_HOME, 'state', 'heartbeat-oh-my-knowledge.json');

function reset() {
  fs.rmSync(cacheDir(), { recursive: true, force: true });
  fs.rmSync(hbFile(), { force: true });
}
function install(market, version) {
  fs.mkdirSync(path.join(cacheDir(), market, 'oh-my-knowledge', version), { recursive: true });
}
function beat(version) {
  fs.mkdirSync(path.dirname(hbFile()), { recursive: true });
  fs.writeFileSync(hbFile(), JSON.stringify({ version, event: 'SessionStart', at: new Date().toISOString() }));
}

test('H1 heartbeat warning decision', () => {
  reset();
  assert.strictEqual(hb.check(), null, 'not installed, no heartbeat -> nothing');
  beat('0.1.0');
  assert.strictEqual(hb.check(), null, 'not installed, stray heartbeat -> nothing');

  reset();
  install('oh-my-codex', '0.2.0');
  assert.strictEqual(hb.check(), hb.WARNING, 'installed, no heartbeat -> warn');
  beat('0.1.0');
  assert.strictEqual(hb.check(), hb.WARNING, 'installed newer than heartbeat -> warn');
  beat('0.2.0');
  assert.strictEqual(hb.check(), null, 'equal -> nothing');
  beat('0.3.0');
  assert.strictEqual(hb.check(), null, 'heartbeat newer (downgrade) -> nothing');

  // Highest semver across marketplaces: 0.10.0 > 0.9.0 (string order would say otherwise).
  reset();
  install('a-market', '0.9.0');
  install('b-market', '0.10.0');
  install('b-market', 'not-a-version');
  assert.strictEqual(hb.installedVersion(), '0.10.0');
  beat('0.9.0');
  assert.strictEqual(hb.check(), hb.WARNING);
  beat('0.10.0');
  assert.strictEqual(hb.check(), null);

  // Prerelease is older than the release.
  assert.ok(hb.compareSemver('1.0.0-rc.1', '1.0.0') < 0);
  fs.writeFileSync(hbFile(), '{broken');
  assert.strictEqual(hb.check(), hb.WARNING, 'unreadable heartbeat counts as missing');
  reset();
});

test('H2 warning badge appears in the server output', () => {
  reset();
  install('oh-my-codex', '0.2.0');
  beat('0.1.0');
  const s = createServer({ git: { get: () => null }, heartbeat: hb.createHeartbeatCheck({ ttlMs: 0 }) });
  const tree = JSON.parse(s.handle(readRequest(1, REAL_SNAPSHOT)).result.contents[0].text);
  assert.deepStrictEqual(tree.children[0].props, { color: 'yellow', weight: 'bold' }, 'bold yellow warning first');
  assert.match(treeText(tree), /^⚠ {2}trust hooks: \/hooks \| GPT-6\.2-Sol/, 'set off from the model name');
  // Codex collapses plain spaces, and the sign can cover one cell: one must be a no-break space.
  assert.ok(JSON.stringify(tree).includes('⚠ \u00a0trust'), 'a gap that survives Codex');
  beat('0.2.0');
  const tree2 = JSON.parse(s.handle(readRequest(2, REAL_SNAPSHOT)).result.contents[0].text);
  assert.ok(!treeText(tree2).includes('/hooks'), 'no badge once the heartbeat is current');
  reset();
});
