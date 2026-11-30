'use strict';
// The name of the account Codex is logged in with, for the statusline.
// Codex's statusline snapshot has no account, so ask Codex itself through its
// official app-server (`account/read`). That answers with the email and never
// with credentials; auth.json is not read. Asking takes about two seconds, so it
// happens in the background and the answer is kept in memory only.
const { spawn, spawnSync } = require('child_process');

const REFRESH_MS = 10 * 60 * 1000;   // the user may log in to another account
const TIMEOUT_MS = 15 * 1000;

// The part before "@": the rest adds length and is nobody else's business.
function nameOf(result) {
  const a = result && result.account;
  if (!a || a.type !== 'chatgpt' || typeof a.email !== 'string') return null;
  return a.email.split('@')[0].trim() || null;
}

// Ask once. done(name|null) is called exactly once.
function askCodex(done, opts = {}) {
  const win = process.platform === 'win32';
  const command = opts.command || process.env.OMX_STATUS_CODEX || (win ? 'codex.cmd' : 'codex');
  let child;
  let finished = false;
  let timer = null;
  const finish = (name) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    try { child.stdin.end(); } catch { /* gone */ }   // app-server exits when stdin closes
    done(name);
  };
  try {
    // .cmd files need a shell on Windows; the command line is a constant.
    child = win ? spawn(`"${command}" app-server`, { shell: true, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
      : spawn(command, ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'] });
  } catch { finished = true; done(null); return; }
  timer = setTimeout(() => {
    finish(null);
    if (win) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else child.kill('SIGKILL');
  }, opts.timeoutMs || TIMEOUT_MS);
  child.on('error', () => finish(null));
  child.on('exit', () => finish(null));
  child.stdin.on('error', () => {});
  const send = (o) => child.stdin.write(`${JSON.stringify(o)}\n`);
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      let m;
      try { m = JSON.parse(line); } catch { continue; }
      if (m.id === 1) { send({ method: 'initialized' }); send({ id: 2, method: 'account/read', params: { refreshToken: false } }); }
      else if (m.id === 2) finish(nameOf(m.result));
    }
  });
  send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'oh-my-status', version: '0.2.0' } } });
}

// get() -> undefined while the first answer is pending, then the name, or null
// when there is no account name (not logged in, API key, no codex command).
// Starting a process blocks for a moment (longest on Windows), so get() only
// schedules the question: the read that calls it is answered first.
function createAccount(deps = {}) {
  const ask = deps.ask || askCodex;
  const now = deps.now || Date.now;
  const later = deps.later || setImmediate;
  let name;
  let asking = false;
  let askedAt = -Infinity;
  return {
    get() {
      if (!asking && now() - askedAt >= REFRESH_MS) {
        asking = true;
        askedAt = now();
        later(() => {
          try { ask((n) => { asking = false; name = n; }); } catch { asking = false; name = null; }
        });
      }
      return name;
    },
  };
}

module.exports = { createAccount, askCodex, nameOf, REFRESH_MS };
