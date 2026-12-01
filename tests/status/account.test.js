'use strict';
// The account name (account.js).
//
// A1 asks the official app-server, without credentials, and leaves nothing running
//   GOAL: the name comes from account/read (no token refresh), is the part of
//         the email before "@", and the app-server is told to exit; logged out,
//         API key, odd answers, a missing command and silence all give null.
//   NEGATIVE CONTROL: in account.js return the whole email -> fails; skip the
//         type check -> fails; do not end stdin -> fails (no "closed"); ask
//         with refreshToken true -> fails; drop the timeout -> fails.
// A2 a read never waits for the answer, and it is asked again only later
//   GOAL: the first read shows no name (not the computer's), later reads show
//         the account; asking happens once per REFRESH_MS, never in parallel;
//         a changed login is picked up; the question starts after the read
//         was answered (starting a process blocks, seen as a 360 ms read).
//   NEGATIVE CONTROL: in createAccount drop the asking flag -> fails; drop the
//         REFRESH_MS check -> fails; in statusline.js pass null while pending -> fails; call ask()
//         directly instead of later() -> fails.
// A3 USER_NAME and SHOW_USER=false never start Codex
//   GOAL: no process is started for a name that is not shown.
//   NEGATIVE CONTROL: in statusline.js call account.get() always -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { TMP, server, REAL_SNAPSHOT, readRequest, treeText } = require('./helpers');

const { askCodex, createAccount, REFRESH_MS } = server('account.js');
const { createServer } = server('statusline.js');
const { DEFAULTS } = server('conf.js');

// A command that runs the fake, the way "codex" is installed: .cmd on Windows.
function fakeCommand() {
  const js = path.join(__dirname, 'fixtures', 'fake-codex.js');
  const dir = path.join(TMP, 'fake codex');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, process.platform === 'win32' ? 'codex.cmd' : 'codex');
  fs.writeFileSync(file, process.platform === 'win32' ? `@"${process.execPath}" "${js}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`);
  fs.chmodSync(file, 0o755);
  return file;
}
const ask = (reply, opts = {}) => new Promise((resolve) => {
  const log = path.join(TMP, `codex-${process.hrtime.bigint()}.log`);
  process.env.FAKE_CODEX_REPLY = typeof reply === 'string' ? reply : JSON.stringify(reply);
  process.env.FAKE_CODEX_LOG = log;
  let calls = 0;
  askCodex((name) => {
    calls += 1;
    // Give the process time to see the closed stdin (and a second call time to happen).
    const until = Date.now() + 5000;
    const poll = () => {
      const text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
      if (opts.noLog || text.includes('closed') || Date.now() > until) setTimeout(() => resolve({ name, text, calls }), 100);
      else setTimeout(poll, 50);
    };
    poll();
  }, { command: opts.command || fakeCommand(), timeoutMs: opts.timeoutMs });
});
const chatgpt = (email) => ({ account: { type: 'chatgpt', email, planType: 'plus' } });

test('A1 account name from account/read; null otherwise; nothing left running', async () => {
  const ok = await ask(chatgpt('amy.lin@example.com'));
  assert.strictEqual(ok.name, 'amy.lin');
  assert.strictEqual(ok.calls, 1);
  assert.match(ok.text, /^args app-server$/m);
  assert.match(ok.text, /^account\/read \{"refreshToken":false\}$/m);
  assert.match(ok.text, /^closed$/m, 'app-server must see its stdin closed');
  for (const r of [{ account: null }, { account: { type: 'apiKey', email: 'x@y' } }, chatgpt(null), chatgpt('@y'), {}]) {
    assert.strictEqual((await ask(r)).name, null, JSON.stringify(r));
  }
  assert.strictEqual((await ask({}, { command: 'no-such-codex-in-tests', noLog: true })).name, null);
  const t0 = Date.now();
  assert.strictEqual((await ask('silent', { timeoutMs: 1500, noLog: true })).name, null);
  assert.ok(Date.now() - t0 < 8000, 'a silent Codex must time out');
});

test('A2 reads never wait; asked once per refresh; a new login is picked up', () => {
  let now = 0;
  const pending = [];
  const queue = [];
  let duringRead = 0;
  let reading = false;
  const account = createAccount({ ask: (done) => { if (reading) duringRead += 1; pending.push(done); }, now: () => now, later: (f) => queue.push(f) });
  const s = createServer({ git: { get: () => null }, heartbeat: () => null, account, conf: () => ({ ...DEFAULTS, LAYOUT: 'pure' }) });
  const footer = () => {
    reading = true;
    const t = treeText(JSON.parse(s.handle(readRequest(1, REAL_SNAPSHOT)).result.contents[0].text));
    reading = false;
    while (queue.length) queue.shift()();   // what setImmediate does once the reply is out
    return t;
  };
  assert.ok(!footer().includes('user:'), `no name before the answer: ${footer()}`);
  now += REFRESH_MS * 2;
  footer();
  assert.strictEqual(pending.length, 1, 'never two questions at once');
  pending[0]('amy');
  now += 1000; // the refresh time has long passed since the question, so this read asks again
  assert.ok(footer().includes('user:amy'));
  assert.strictEqual(pending.length, 2);
  pending[1]('bob');
  for (let i = 0; i < 5; i++) { now += 1000; assert.ok(footer().includes('user:bob')); }
  assert.strictEqual(pending.length, 2, 'not asked again before the refresh time');
  now += REFRESH_MS;
  footer();
  assert.strictEqual(pending.length, 3);
  pending[2](null);
  assert.ok(footer().includes(`user:${os.userInfo().username}`), 'no account -> computer name');
  assert.strictEqual(duringRead, 0, 'never start Codex before the read is answered');
});

test('A3 USER_NAME and SHOW_USER=false never ask', () => {
  let asked = 0;
  const account = { get: () => { asked += 1; return 'amy'; } };
  for (const extra of [{ USER_NAME: 'Zoe' }, { SHOW_USER: false }]) {
    const s = createServer({ git: { get: () => null }, heartbeat: () => null, account, conf: () => ({ ...DEFAULTS, ...extra }) });
    const t = treeText(JSON.parse(s.handle(readRequest(1, REAL_SNAPSHOT)).result.contents[0].text));
    assert.ok(!t.includes('amy'), t);
  }
  assert.strictEqual(asked, 0);
});
