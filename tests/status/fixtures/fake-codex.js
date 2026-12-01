'use strict';
// Stands in for "codex app-server": answers initialize and account/read.
// FAKE_CODEX_REPLY: JSON for the account/read result; "silent" = never answer.
// FAKE_CODEX_LOG: file that receives one line per request and one on exit.
const fs = require('fs');
const log = (s) => { if (process.env.FAKE_CODEX_LOG) fs.appendFileSync(process.env.FAKE_CODEX_LOG, `${s}\n`); };
log(`args ${process.argv.slice(2).join(' ')}`);
const rl = require('readline').createInterface({ input: process.stdin });
rl.on('line', (l) => {
  const m = JSON.parse(l);
  log(`${m.method} ${JSON.stringify(m.params || {})}`);
  const reply = process.env.FAKE_CODEX_REPLY;
  if (reply === 'silent') return;
  if (m.method === 'initialize') process.stdout.write(`not json\n${JSON.stringify({ id: m.id, result: {} })}\n`);
  if (m.method === 'account/read') process.stdout.write(`${JSON.stringify({ id: m.id, result: JSON.parse(reply) })}\n`);
});
rl.on('close', () => { log('closed'); process.exit(0); });
