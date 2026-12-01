'use strict';
// Hook-trust warning (decision D-011). Codex disables a plugin's hooks after
// any file of the plugin changes (for example an upgrade) until the user
// re-trusts them in /hooks. The oh-my-knowledge hooks write a heartbeat file
// with their version each time they run. If the installed oh-my-knowledge is
// newer than the last heartbeat (or there is no heartbeat), its hooks are not
// running: show a warning. Not installed -> no warning.
const fs = require('fs');
const path = require('path');
const paths = require('./paths');

const PLUGIN = 'oh-my-knowledge';
// The sign is drawn two cells wide in some terminals and covers the next cell; Codex
// collapses runs of plain spaces, so the second one is a no-break space.
const WARNING = '⚠ \u00a0trust hooks: /hooks';
const CACHE_MS = 5000;

// "1.2.3" or "1.2.3-rc.1" -> comparable parts, else null.
function parseSemver(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v || '').trim());
  if (!m) return null;
  return { nums: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : [] };
}

function compareSemver(a, b) {
  const x = parseSemver(a);
  const y = parseSemver(b);
  if (!x || !y) throw new Error(`not a version: ${!x ? a : b}`);
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] < y.nums[i] ? -1 : 1;
  if (!x.pre.length || !y.pre.length) return x.pre.length === y.pre.length ? 0 : (x.pre.length ? -1 : 1);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) < Number(q) ? -1 : 1;
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

function listDirs(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch { return []; }
}

// Highest version of <CODEX_HOME>/plugins/cache/<marketplace>/<plugin>/<version>/.
function installedVersion(plugin = PLUGIN) {
  const cache = paths.pluginCacheDir();
  let best = null;
  for (const market of listDirs(cache)) {
    for (const ver of listDirs(path.join(cache, market, plugin))) {
      if (parseSemver(ver) && (best === null || compareSemver(ver, best) > 0)) best = ver;
    }
  }
  return best;
}

// Version recorded by the last hook run, or null (missing / unreadable).
function heartbeatVersion(plugin = PLUGIN) {
  try {
    const data = JSON.parse(fs.readFileSync(paths.heartbeatPath(plugin), 'utf8'));
    return data && parseSemver(data.version) ? String(data.version).trim() : null;
  } catch { return null; }
}

// Pure decision: warning text or null.
function decide(installed, heartbeat) {
  if (!installed) return null;
  if (!heartbeat) return WARNING;
  return compareSemver(heartbeat, installed) < 0 ? WARNING : null;
}

function check() {
  try { return decide(installedVersion(), heartbeatVersion()); } catch { return null; }
}

// Cached for CACHE_MS: Codex reads about once a second.
function createHeartbeatCheck(opts = {}) {
  const now = opts.now || Date.now;
  const ttl = opts.ttlMs === undefined ? CACHE_MS : opts.ttlMs;
  let at = -Infinity;
  let value = null;
  return function cached() {
    if (now() - at >= ttl) { value = check(); at = now(); }
    return value;
  };
}

module.exports = { PLUGIN, WARNING, parseSemver, compareSemver, installedVersion, heartbeatVersion, decide, check, createHeartbeatCheck };
