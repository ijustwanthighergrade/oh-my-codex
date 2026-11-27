'use strict';
// P1 OMX_HOME resolution order
//   GOAL: status.conf and the heartbeat live in <OMX_HOME>; OMX_HOME is env
//         OMX_HOME, else <CODEX_HOME>/oh-my-codex, else
//         %USERPROFILE%/.codex/oh-my-codex. Following CODEX_HOME matters for a
//         lab / non-default Codex home: hooks and statusline must agree on the
//         same file.
//   NEGATIVE CONTROL: in paths.js omxHome() use
//         path.join(userHome(), '.codex', 'oh-my-codex') instead of codexHome()
//         -> the CODEX_HOME case fails.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { server } = require('./helpers');

const paths = server('paths.js');

test('P1 OMX_HOME env > CODEX_HOME/oh-my-codex > USERPROFILE/.codex/oh-my-codex', () => {
  const saved = { ...process.env };
  try {
    process.env.USERPROFILE = path.join('X:', 'users', 'me');
    process.env.OMX_HOME = path.join('X:', 'omx');
    process.env.CODEX_HOME = path.join('X:', 'lab');
    assert.strictEqual(paths.omxHome(), path.join('X:', 'omx'));
    assert.strictEqual(paths.confPath(), path.join('X:', 'omx', 'status.conf'));
    assert.strictEqual(paths.heartbeatPath('oh-my-knowledge'), path.join('X:', 'omx', 'state', 'heartbeat-oh-my-knowledge.json'));

    delete process.env.OMX_HOME;
    assert.strictEqual(paths.omxHome(), path.join('X:', 'lab', 'oh-my-codex'));
    assert.strictEqual(paths.heartbeatPath('oh-my-knowledge'), path.join('X:', 'lab', 'oh-my-codex', 'state', 'heartbeat-oh-my-knowledge.json'));
    assert.strictEqual(paths.pluginCacheDir(), path.join('X:', 'lab', 'plugins', 'cache'));
    assert.strictEqual(paths.codexConfigPath(), path.join('X:', 'lab', 'config.toml'));

    delete process.env.CODEX_HOME;
    assert.strictEqual(paths.omxHome(), path.join('X:', 'users', 'me', '.codex', 'oh-my-codex'));
    assert.strictEqual(paths.codexConfigPath(), path.join('X:', 'users', 'me', '.codex', 'config.toml'));
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});
