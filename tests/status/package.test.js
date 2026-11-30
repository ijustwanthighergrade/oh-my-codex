'use strict';
// The plugin's .mcp.json must start the server the way Codex starts it.
//
// M1 the packaged MCP declaration starts the server and passes CODEX_HOME
//   GOAL: Codex 0.172 does not expand ${PLUGIN_ROOT} in a .mcp.json, runs the
//         command from the user's project unless "cwd" is set (relative to the
//         plugin root), and passes only a few environment variables plus the
//         ones named in "env_vars". A wrong declaration = the provider is
//         missing from /statusline, or it reads the wrong status.conf.
//         These rules were observed on real Codex (docs/decisions.md D-032);
//         this test imitates them, it does not run Codex.
//   NEGATIVE CONTROLS: args ["${PLUGIN_ROOT}/server/statusline.js"] -> fails;
//         no "cwd" -> fails; no CODEX_HOME in "env_vars" -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { REAL_SNAPSHOT, readRequest, treeText } = require('./helpers');

const PLUGIN = path.resolve(__dirname, '..', '..', 'plugins', 'oh-my-status');
// What Codex passes without being asked (a subset that is enough to start node).
const BASE_ENV = ['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR'];

function start(project, home, extra) {
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.codex-plugin', 'plugin.json'), 'utf8'));
  const decl = JSON.parse(fs.readFileSync(path.join(PLUGIN, manifest.mcpServers), 'utf8')).mcpServers['oh-my-status'];
  const shell = { ...process.env, ...extra };
  const env = { USERPROFILE: home, HOME: home };
  for (const k of [...BASE_ENV, ...(decl.env_vars || [])]) if (shell[k] !== undefined) env[k] = shell[k];
  const cwd = decl.cwd === undefined ? project : path.resolve(PLUGIN, decl.cwd);
  return spawn(decl.command, decl.args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
}

// One request -> its reply, or an error carrying the server's stderr.
function ask(child, msg) {
  return new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('exit', (code) => reject(new Error(`server exited (${code}): ${err.slice(0, 300)}`)));
    child.stdout.on('data', (d) => { out += d; if (out.includes('\n')) resolve(JSON.parse(out.split('\n')[0])); });
    child.stdin.write(`${JSON.stringify(msg)}\n`);
  });
}

test('M1 the packaged MCP declaration starts the server and passes CODEX_HOME', async (t) => {
  const tmp = fs.mkdtempSync(path.join(process.env.CODEX_HOME, '..', 'pkg-'));
  const [project, home, codexHome] = ['project', 'home', 'codex'].map((d) => path.join(tmp, d));
  // Two homes with different settings: the footer shows which one was read.
  for (const [root, quota] of [[path.join(home, '.codex'), 'true'], [codexHome, 'false']]) {
    fs.mkdirSync(path.join(root, 'oh-my-codex'), { recursive: true });
    fs.writeFileSync(path.join(root, 'oh-my-codex', 'status.conf'), `SHOW_QUOTA="${quota}"\nSHOW_GIT="false"\n`);
  }
  fs.mkdirSync(project, { recursive: true });
  const footer = async (extra) => {
    const child = start(project, home, extra);
    t.after(() => child.kill());
    const reply = await ask(child, readRequest(1, REAL_SNAPSHOT));
    assert.ok(reply.result, JSON.stringify(reply.error));
    return treeText(JSON.parse(reply.result.contents[0].text));
  };
  const withHome = await footer({ CODEX_HOME: codexHome, OMX_HOME: undefined });
  assert.ok(!/28\s*%/.test(withHome), `CODEX_HOME status.conf hides quota, got: ${withHome}`);
  // Positive control: with the default home the same footer does show quota.
  const defaultHome = await footer({ CODEX_HOME: undefined, OMX_HOME: undefined });
  assert.match(defaultHome, /28\s*%/);
});
