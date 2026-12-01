#!/usr/bin/env node
'use strict';
// oh-my-status: Codex custom statusline provider.
// A stdio MCP server (one JSON-RPC message per line). Codex calls
// resources/read about once a second with the thread snapshot in
// params._meta["com.openai/codex-statusline-state"]; each read must answer
// within 1 s and must not be an error, or Codex stops polling.
const readline = require('readline');
const { renderSafe, shortError } = require('./render');
const { loadConf, DEFAULTS } = require('./conf');
const { createGitInfo } = require('./git');
const { createHeartbeatCheck } = require('./heartbeat');
const { createAccount } = require('./account');

const VERSION = '0.2.2';
const URI = 'ui://oh-my-status/footer';
const STATE_KEY = 'com.openai/codex-statusline-state';

const TOOL = {
  name: 'statusline',
  title: 'oh-my-status',
  description: 'Themeable footer: model, directory, git, context and quota meters.',
  inputSchema: { type: 'object', properties: {} },
  _meta: { 'openai/ui': { entrypoints: [{ type: 'statusline', resourceUri: URI }] } },
};

function rpcError(code, message) {
  return Object.assign(new Error(message), { rpcCode: code });
}

// deps (for tests): { git, heartbeat, account, conf, render, nowSec }
function createServer(deps = {}) {
  const git = deps.git || createGitInfo();
  const heartbeat = deps.heartbeat || createHeartbeatCheck();
  const account = deps.account || createAccount();
  const conf = deps.conf || loadConf;
  const render = deps.render || renderSafe;

  function readFooter(params) {
    let tree;
    try {
      const meta = params && params._meta;
      const state = (meta && typeof meta === 'object' && meta[STATE_KEY]) || {};
      let settings = DEFAULTS;
      try { settings = conf(); } catch { settings = DEFAULTS; }
      let gitInfo = null;
      if (settings.SHOW_GIT) {
        const cwd = state && state.thread && state.thread.workspace && state.thread.workspace.cwd;
        try { gitInfo = git.get(cwd); } catch { gitInfo = null; }
      }
      let warning = null;
      try { warning = heartbeat(); } catch { warning = null; }
      // '' = not known yet (show no name), null = no account (show the computer's name).
      let name = null;
      if (settings.SHOW_USER && !settings.USER_NAME) {
        try { name = account.get(); if (name === undefined) name = ''; } catch { name = null; }
      }
      tree = render(state, settings, { git: gitInfo, warning, account: name, nowSec: deps.nowSec });
    } catch (e) {
      tree = shortError(e);
    }
    let text;
    try { text = JSON.stringify(tree === undefined ? null : tree); } catch (e) { text = JSON.stringify(shortError(e)); }
    return { contents: [{ uri: URI, mimeType: 'application/json', text }] };
  }

  function respond(method, params) {
    switch (method) {
      case 'initialize':
        return {
          protocolVersion: '2025-06-18',
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: 'oh-my-status', version: VERSION },
        };
      case 'ping':
        return {};
      case 'tools/list':
        return { tools: [TOOL] };
      case 'tools/call':
        if (!params || params.name !== TOOL.name) throw rpcError(-32602, 'Unknown tool');
        return { content: [{ type: 'text', text: `oh-my-status renders the Codex footer from ${URI}. Select it in /statusline.` }] };
      case 'resources/list':
        return { resources: [{ name: 'footer', title: 'oh-my-status footer', uri: URI, mimeType: 'application/json' }] };
      case 'resources/templates/list':
        return { resourceTemplates: [] };
      case 'resources/read':
        if (!params || typeof params.uri !== 'string' || params.uri.split(/[?#]/)[0] !== URI) {
          throw rpcError(-32602, 'Unknown resource URI');
        }
        return readFooter(params);
      default:
        throw rpcError(-32601, 'Method not found');
    }
  }

  // One parsed message -> response object, or null for notifications.
  function handle(msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.method !== 'string') {
      const id = msg && typeof msg === 'object' && 'id' in msg ? msg.id : null;
      return { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid request' } };
    }
    if (!('id' in msg) || msg.id === undefined) return null;   // notification
    try {
      return { jsonrpc: '2.0', id: msg.id, result: respond(msg.method, msg.params || {}) };
    } catch (e) {
      return { jsonrpc: '2.0', id: msg.id, error: { code: e.rpcCode || -32603, message: String(e.message || e) } };
    }
  }

  // One input line -> output line (without newline), or null.
  function handleLine(line) {
    if (!line.trim()) return null;
    let msg;
    try { msg = JSON.parse(line); } catch {
      return JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    const reply = handle(msg);
    return reply ? JSON.stringify(reply) : null;
  }

  return { handle, handleLine, readFooter };
}

function main() {
  const server = createServer();
  process.stdout.on('error', () => process.exit(0));          // Codex went away
  process.on('uncaughtException', (e) => {
    try { process.stderr.write(`oh-my-status: ${e && e.stack ? e.stack : e}\n`); } catch { /* ignore */ }
  });
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    let out;
    try { out = server.handleLine(line); } catch (e) {
      out = JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: String(e && e.message) } });
    }
    if (out) process.stdout.write(`${out}\n`);
  });
  rl.on('close', () => process.exit(0));
}

if (require.main === module) main();

module.exports = { createServer, TOOL, URI, STATE_KEY, VERSION };
