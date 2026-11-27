'use strict';
// Fake `git` for the oh-my-status tests: waits FAKE_GIT_DELAY_MS, then prints
// `git status --porcelain=v2 --branch` style output (2 untracked, 3 modified,
// 1 deleted, ahead 4). Each call appends a line to FAKE_GIT_LOG if set.
const fs = require('fs');
if (process.env.FAKE_GIT_LOG) fs.appendFileSync(process.env.FAKE_GIT_LOG, `${process.argv.slice(2).join(' ')}\n`);
const out = [
  '# branch.oid 0123456789abcdef0123456789abcdef01234567',
  '# branch.head feat/x',
  '# branch.upstream origin/feat/x',
  '# branch.ab +4 -0',
  '1 .M N... 100644 100644 100644 aaaa aaaa a.txt',
  '1 M. N... 100644 100644 100644 aaaa bbbb b.txt',
  '1 MM N... 100644 100644 100644 aaaa bbbb c.txt',
  '1 D. N... 100644 000000 000000 aaaa 0000 d.txt',
  '? new1.txt',
  '? new2.txt',
  '',
].join('\n');
setTimeout(() => process.stdout.write(out), Number(process.env.FAKE_GIT_DELAY_MS || 0));
