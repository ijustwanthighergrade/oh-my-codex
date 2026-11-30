'use strict';
// Git info that never blocks a statusline read.
//
// - The branch comes from <gitdir>/HEAD, read directly (no git process).
//   A `.git` FILE (worktree, submodule) is followed to the real gitdir.
// - File and ahead/behind counts come from
//   `git status --porcelain=v2 --branch`, started in the background. A read
//   returns the last cached counts (or none yet) immediately.
// - Per repository cache: refreshed at most every REFRESH_MS, and at once
//   when <gitdir>/HEAD or <gitdir>/index changes (counts from before the change
//   are not shown, only the branch, until the new run finishes).
//
// The git executable is `git`, or env OMX_STATUS_GIT (a path; a `.js` path is
// run with this Node, which the tests use for a fake slow git).
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const REFRESH_MS = 5000;
const GIT_TIMEOUT_MS = 10000;
const MAX_ENTRIES = 32;
const MAX_WALK = 64;

// Find the repository that contains cwd -> { root, gitDir } or null.
function findRepo(cwd) {
  if (typeof cwd !== 'string' || cwd === '') return null;
  let dir = path.resolve(cwd);
  for (let i = 0; i < MAX_WALK; i++) {
    const dotGit = path.join(dir, '.git');
    let st = null;
    try { st = fs.statSync(dotGit); } catch { st = null; }
    if (st && st.isDirectory()) {
      if (fs.existsSync(path.join(dotGit, 'HEAD'))) return { root: dir, gitDir: dotGit };
    } else if (st && st.isFile()) {
      try {
        const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dotGit, 'utf8'));
        if (m) return { root: dir, gitDir: path.resolve(dir, m[1]) };
      } catch { /* unreadable gitfile: keep walking */ }
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return null;
}

function readBranch(gitDir) {
  try {
    const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    if (head.startsWith('ref: ')) {
      const ref = head.slice(5).trim();
      if (ref.startsWith('refs/heads/')) return ref.slice(11);
      return ref.replace(/^refs\//, '');
    }
    return /^[0-9a-f]{7,}$/i.test(head) ? head.slice(0, 7) : null;
  } catch { return null; }
}

function mtime(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return 0; }
}

// Parse `git status --porcelain=v2 --branch` output into counts.
// add: staged-added or untracked; mod: modified, renamed, copied, unmerged;
// del: deleted in index or worktree (same predicates as oh-my-claude).
function parsePorcelainV2(out) {
  const c = { add: 0, mod: 0, del: 0, ahead: 0, behind: 0 };
  for (const line of String(out).split(/\r?\n/)) {
    if (line.startsWith('# branch.ab ')) {
      const m = /\+(\d+) -(\d+)/.exec(line);
      if (m) { c.ahead = Number(m[1]); c.behind = Number(m[2]); }
    } else if (line.startsWith('? ')) {
      c.add += 1;
    } else if (line.startsWith('1 ') || line.startsWith('2 ')) {
      const xy = line.slice(2, 4);
      if (xy[0] === 'A') c.add += 1;
      if (xy[0] === 'M' || xy[1] === 'M' || line[0] === '2') c.mod += 1;
      if (xy[0] === 'D' || xy[1] === 'D') c.del += 1;
    } else if (line.startsWith('u ')) {
      c.mod += 1;
    }
  }
  return c;
}

function defaultRunner(root, cb) {
  const bin = process.env.OMX_STATUS_GIT || 'git';
  const args = ['--no-optional-locks', 'status', '--porcelain=v2', '--branch'];
  const [file, argv] = /\.js$/i.test(bin) ? [process.execPath, [bin, ...args]] : [bin, args];
  execFile(file, argv, {
    cwd: root,
    timeout: GIT_TIMEOUT_MS,
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  }, (err, stdout) => cb(err, stdout));
}

// createGitInfo({ runner, now, later }) -> { get(cwd), entries }
// runner(root, cb(err, stdout)) must be asynchronous. It is started through later()
// (setImmediate), after the read was answered: starting a process blocks for a
// moment, longest on a busy Windows machine.
function createGitInfo(opts = {}) {
  const runner = opts.runner || defaultRunner;
  const now = opts.now || Date.now;
  const later = opts.later || (opts.runner ? (f) => f() : setImmediate);
  const entries = new Map();   // root -> { counts, at, stamp, running }

  function refresh(repo, entry, stamp) {
    entry.running = true;
    entry.at = now();
    let done = false;
    const finish = (err, stdout) => {
      if (done) return;
      done = true;
      entry.running = false;
      entry.at = now();
      // A failed run shows branch only and is retried after REFRESH_MS.
      entry.counts = err ? null : parsePorcelainV2(stdout);
      entry.countsStamp = stamp;
    };
    later(() => { try { runner(repo.root, finish); } catch (e) { finish(e); } });
  }

  function get(cwd) {
    const repo = findRepo(cwd);
    if (!repo) return null;
    const branch = readBranch(repo.gitDir);
    const stamp = `${mtime(path.join(repo.gitDir, 'HEAD'))}:${mtime(path.join(repo.gitDir, 'index'))}`;
    let entry = entries.get(repo.root);
    if (!entry) {
      if (entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value);
      entry = { counts: null, countsStamp: null, at: 0, running: false };
      entries.set(repo.root, entry);
    }
    const changed = entry.countsStamp !== null && entry.countsStamp !== stamp;
    // entry.at is 0 for a new entry, so the first read starts a run at once.
    if (!entry.running && (changed || now() - entry.at >= REFRESH_MS)) refresh(repo, entry, stamp);
    const fresh = entry.counts && entry.countsStamp === stamp;
    return { branch, counts: fresh ? entry.counts : null };
  }

  return { get, entries };
}

module.exports = { findRepo, readBranch, parsePorcelainV2, createGitInfo, REFRESH_MS };
