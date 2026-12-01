'use strict';
// V1 one version everywhere
//   GOAL: the version a user reads in the READMEs is the version of both plugins
//         and of the statusline server; Codex names the plugin cache folder after
//         it, and the hook heartbeat compares it after an upgrade.
//   NEGATIVE CONTROL: change the version in one README, one plugin.json,
//         statusline.js or account.js -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { server } = require('./helpers');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('V1 READMEs, plugins and server name the same version', () => {
  const found = {
    knowledge: JSON.parse(read('plugins/oh-my-knowledge/.codex-plugin/plugin.json')).version,
    status: JSON.parse(read('plugins/oh-my-status/.codex-plugin/plugin.json')).version,
    server: server('statusline.js').VERSION,
    account: (read('plugins/oh-my-status/server/account.js').match(/clientInfo: \{ name: 'oh-my-status', version: '([^']+)'/) || [])[1],
    readme: (read('README.md').match(/Version <strong>([^<]+)</) || [])[1],
    readmeZh: (read('README.zh-TW.md').match(/版本 <strong>([^<]+)</) || [])[1],
  };
  assert.match(found.knowledge, /^\d+\.\d+\.\d+/);
  assert.deepStrictEqual([...new Set(Object.values(found))], [found.knowledge], JSON.stringify(found));
});
