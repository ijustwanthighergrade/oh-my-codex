'use strict';
// Shared helpers for the oh-my-status tests. Requiring this file points
// CODEX_HOME and OMX_HOME at a fresh temp directory, so no test ever reads or
// writes the real %USERPROFILE%\.codex.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const SERVER_DIR = path.resolve(__dirname, '..', '..', 'plugins', 'oh-my-status', 'server');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'omx-status-test-'));
process.env.CODEX_HOME = path.join(TMP, 'codex');
process.env.OMX_HOME = path.join(TMP, 'codex', 'oh-my-codex');
delete process.env.OMX_STATUS_GIT;
process.env.OMX_STATUS_CODEX = 'no-such-codex-in-tests';   // never ask the real Codex for an account
fs.mkdirSync(process.env.OMX_HOME, { recursive: true });
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

const server = (name) => require(path.join(SERVER_DIR, name));

// The snapshot observed from Codex 0.172.0 on this machine.
const REAL_SNAPSHOT = {
  account: { rate_limits: [{ limit_id: 'codex', limit_name: 'codex', primary_limit: { used_percent: 28, window_minutes: 300, resets_at: 1795786922 }, secondary_limit: { used_percent: 62, window_minutes: 10080, resets_at: 1796095338 } }] },
  app: { cli_version: '0.172.0', display_mode: 'standard' },
  config: { statusline_items: ['model-with-reasoning', 'current-dir', 'thread-name'] },
  thread: {
    id: '01a2', name: 'Configure hooks', agent: { state: 'ready' },
    model: { display_name: 'GPT-6.2-Sol', id: 'gpt-6.2-sol', provider: 'openai', service_tier: 'normal' },
    workspace: { cwd: 'C:\\Users\\gill\\.codex-lab\\ws' },
    usage: { context: { used_percentage: 2 } },
    approval: { policy: 'on-request', reviewer: 'user' },
    permissions: { display_name: 'Workspace', type: 'managed', file_system: { type: 'restricted' }, network: 'restricted' },
  },
};
const clone = (o) => JSON.parse(JSON.stringify(o));

// All text in a UI tree, in order (U+00A0 is how the tree keeps repeated spaces).
function treeText(tree) {
  if (tree === null || tree === undefined) return '';
  if (typeof tree === 'string') return tree.replace(/\u00a0/g, ' ');
  return (tree.children || []).map(treeText).join('');
}

function readRequest(id, state, uri = 'ui://oh-my-status/footer') {
  return { jsonrpc: '2.0', id, method: 'resources/read', params: { uri, _meta: { 'com.openai/codex-statusline-state': state } } };
}

// Spawn the real server process. Returns { send(msg) -> Promise<reply>, sendRaw, close }.
function spawnServer(extraEnv = {}) {
  const child = spawn(process.execPath, [path.join(SERVER_DIR, 'statusline.js')], {
    env: { ...process.env, ...extraEnv }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  const waiting = [];
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      const w = waiting.shift();
      if (w) w(JSON.parse(line));
    }
  });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  child.stdin.on('error', () => {});   // EPIPE after a crash is reported via `crashed`
  let exited = null;
  // A server that dies makes every pending and later request fail at once.
  child.on('exit', (code) => {
    exited = code;
    while (waiting.length) waiting.shift()({ crashed: true, exitCode: code });
  });
  const sendRaw = (text) => new Promise((resolve) => {
    if (exited !== null) { resolve({ crashed: true, exitCode: exited }); return; }
    waiting.push(resolve);
    child.stdin.write(`${text}\n`, () => {});
  });
  return {
    child,
    stderr: () => stderr,
    sendRaw,
    send: (msg) => sendRaw(JSON.stringify(msg)),
    notify: (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`),
    close: () => new Promise((resolve) => {
      if (exited !== null) { resolve(); return; }
      child.on('exit', resolve);
      child.stdin.end();
    }),
  };
}

module.exports = { TMP, SERVER_DIR, server, REAL_SNAPSHOT, clone, treeText, readRequest, spawnServer };
