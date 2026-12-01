'use strict';
// Git segment tests. Codex gives each read 1 second; git status in a big repo
// (or on a cold Windows disk) can take longer, so git must never block a read.
//
// G1 reads stay fast while git is slow, and the counts arrive later
//   GOAL: with a fake git that takes 1.5 s, every read of the real server
//         process answers in < 250 ms (branch only at first); after git
//         finishes, a later read shows its counts (~3 ↑4 +2 -1).
//   NEGATIVE CONTROL: in git.js defaultRunner call execFileSync instead of
//         execFile (git runs inside the read) -> first read takes ~1.5 s -> fails.
//
// G2 branch comes from .git/HEAD, also for a worktree `.git` file
//   GOAL: branch shown at once without any git process; a worktree / submodule
//         `.git` FILE ("gitdir: ...") is followed; a detached HEAD shows 7 hex
//         chars; a non-repo returns null.
//   NEGATIVE CONTROL: in git.js findRepo delete the `st.isFile()` branch
//         -> the worktree case fails.
//
// G3 per-repo cache: at most one git run per 5 s, re-run when HEAD/index change
//   GOAL: repeated reads within 5 s start git once; after 5 s a refresh runs;
//         when .git/index changes the old counts are hidden at once and a new
//         run starts without waiting 5 s.
//   NEGATIVE CONTROL: (a) in createGitInfo get() drop the
//         `now() - entry.at >= REFRESH_MS` condition (refresh whenever idle)
//         -> fails; (b) drop `changed ||` -> fails.
//
// G4 porcelain v2 parsing
//   GOAL: untracked and staged-added count as added; modified (index or
//         worktree) and renamed as modified; deleted as deleted; branch.ab
//         gives ahead / behind.
//   NEGATIVE CONTROL: in parsePorcelainV2 stop counting `? ` lines -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { TMP, server, REAL_SNAPSHOT, clone, treeText, readRequest, spawnServer } = require('./helpers');

const { findRepo, readBranch, parsePorcelainV2, createGitInfo } = server('git.js');

function makeRepo(name, head = 'ref: refs/heads/feat/x\n') {
  const root = path.join(TMP, name);
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), head);
  fs.writeFileSync(path.join(root, '.git', 'index'), 'i');
  return root;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('G1 reads stay under 250 ms while git takes 1.5 s; counts arrive later', async () => {
  const root = makeRepo('g1');
  fs.writeFileSync(path.join(process.env.OMX_HOME, 'status.conf'), 'LAYOUT=pure\n');
  const s = spawnServer({ OMX_STATUS_GIT: path.join(__dirname, 'fixtures', 'fake-git.js'), FAKE_GIT_DELAY_MS: '1500' });
  try {
    await s.send({ jsonrpc: '2.0', id: 0, method: 'initialize', params: {} });
    const state = clone(REAL_SNAPSHOT);
    state.thread.workspace.cwd = path.join(root, 'sub', 'dir');
    const start = Date.now();
    let id = 1;
    while (Date.now() - start < 1000) {
      const t0 = Date.now();
      const r = await s.send(readRequest(id++, state));
      const ms = Date.now() - t0;
      assert.ok(ms < 250, `read took ${ms} ms`);
      const t = treeText(JSON.parse(r.result.contents[0].text));
      assert.ok(t.includes('git:feat/x'), `branch expected at once: ${t}`);
      assert.ok(!t.includes('~3'), `counts cannot be ready yet: ${t}`);
      await sleep(150);
    }
    let t = '';
    for (let i = 0; i < 30 && !t.includes('~3'); i++) {
      await sleep(200);
      t = treeText(JSON.parse((await s.send(readRequest(id++, state))).result.contents[0].text));
    }
    for (const want of ['+2', '~3', '-1', '↑4']) assert.ok(t.includes(want), `missing ${want}: ${t}`);
  } finally {
    await s.close();
    fs.rmSync(path.join(process.env.OMX_HOME, 'status.conf'), { force: true });
  }
});

test('G2 branch from .git/HEAD, worktree gitfile, detached HEAD, non-repo', () => {
  const main = makeRepo('g2main', 'ref: refs/heads/main\n');
  const wtGit = path.join(main, '.git', 'worktrees', 'wt');
  fs.mkdirSync(wtGit, { recursive: true });
  fs.writeFileSync(path.join(wtGit, 'HEAD'), 'ref: refs/heads/wt-branch\n');
  const wt = path.join(TMP, 'g2wt');
  fs.mkdirSync(path.join(wt, 'src'), { recursive: true });
  fs.writeFileSync(path.join(wt, '.git'), 'gitdir: ../g2main/.git/worktrees/wt\n');

  const never = () => {};                       // a git that never finishes
  const gi = createGitInfo({ runner: never });
  assert.deepStrictEqual(gi.get(path.join(main)), { branch: 'main', counts: null });
  assert.deepStrictEqual(gi.get(path.join(wt, 'src')), { branch: 'wt-branch', counts: null });
  assert.strictEqual(findRepo(path.join(wt, 'src')).gitDir, wtGit);

  const det = makeRepo('g2det', '0123456789abcdef0123456789abcdef01234567\n');
  assert.strictEqual(readBranch(path.join(det, '.git')), '0123456');

  const plain = path.join(TMP, 'g2plain');
  fs.mkdirSync(plain, { recursive: true });
  // TMP itself is not inside a repo on the test machine; guard the assumption.
  if (!findRepo(TMP)) assert.strictEqual(gi.get(plain), null);
});

test('G3 cache throttles git to one run per 5 s and re-runs on index change', () => {
  const root = makeRepo('g3');
  let clock = 1_000_000;
  const calls = [];
  const runner = (r, cb) => { calls.push(cb); };
  const gi = createGitInfo({ runner, now: () => clock });
  const out = 'x\n1 .M N... 100644 100644 100644 a a f\n';

  gi.get(root);
  gi.get(root);
  assert.strictEqual(calls.length, 1, 'one run while the first is in flight');
  calls[0](null, out);
  clock += 1000;
  assert.strictEqual(gi.get(root).counts.mod, 1);
  clock += 1000;
  gi.get(root);
  assert.strictEqual(calls.length, 1, 'no new run within 5 s');
  clock += 3500;
  gi.get(root);
  assert.strictEqual(calls.length, 2, 'refresh after 5 s');
  calls[1](null, out);

  // Stage something: index mtime changes -> old counts hidden, new run at once.
  clock += 100;
  const idx = path.join(root, '.git', 'index');
  const future = new Date(Date.now() + 60_000);
  fs.utimesSync(idx, future, future);
  const r = gi.get(root);
  assert.strictEqual(r.counts, null, 'stale counts must not be shown');
  assert.strictEqual(r.branch, 'feat/x');
  assert.strictEqual(calls.length, 3, 'index change triggers a run without waiting');
  calls[2](null, out);
  assert.strictEqual(gi.get(root).counts.mod, 1);
});

test('G4 porcelain v2 output is counted like oh-my-claude', () => {
  const out = fs.readFileSync(path.join(__dirname, 'fixtures', 'fake-git.js'), 'utf8');
  const lines = [...out.matchAll(/^  '(.*)',$/gm)].map((m) => m[1]).join('\n');
  const extra = '\n2 R. N... 100644 100644 100644 a b R100 new\told\n1 A. N... 000000 100644 100644 0 a added.txt\nu UU N... 1 2 3 4 a b c conflict.txt\n';
  assert.deepStrictEqual(parsePorcelainV2(lines + extra), { add: 3, mod: 5, del: 1, ahead: 4, behind: 0 });
});

// G5 git starts only after the read was answered
//   GOAL: starting a process blocked the first read for up to 785 ms on a busy
//         machine (Codex allows 1 s), so get() must only schedule it.
//   NEGATIVE CONTROL: in git.js call runner directly instead of later() -> fails.
test('G5 get() schedules git instead of starting it', () => {
  const root = makeRepo('g5');
  const queue = [];
  let started = 0;
  const git = createGitInfo({ runner: (r, cb) => { started += 1; cb(null, ''); }, later: (f) => queue.push(f) });
  assert.strictEqual(git.get(root).branch, 'feat/x', 'branch at once');
  assert.deepStrictEqual([started, queue.length], [0, 1], 'scheduled, not started');
  git.get(root);
  assert.strictEqual(queue.length, 1, 'scheduled once while pending');
  queue.shift()();
  assert.strictEqual(started, 1);
});
