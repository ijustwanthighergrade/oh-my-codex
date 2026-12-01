'use strict';
// configure.js: edits of the user's real Codex config.toml and status.conf.
//
// K1 install-builtin is idempotent, keeps every other line, backs up first
//   GOAL: running setup twice must not duplicate status_line; comments, other
//         tables, multi-line arrays (with "[...]" lines inside) and a
//         multi-line string that contains "[tui]" must survive byte for byte;
//         the original file is saved as a backup before the first write and
//         uninstall-builtin restores the original text exactly.
//   NEGATIVE CONTROL: (a) in toml.js install() delete the
//         `if (r.state === 'ours') return ...` line -> second run duplicates
//         -> fails; (b) in configure.js editConfig delete the backup() call ->
//         fails; (c) in toml.js inspect() delete `if (mask[i]) continue;`
//         -> the "[tui]" inside the multi-line string is taken for a header
//         -> fails.
//
// K2 no [tui] table / no file / CRLF file
//   GOAL: a [tui] table is appended when missing, the file is created when
//         missing, CRLF line endings are kept.
//   NEGATIVE CONTROL: in toml.js splitLines always use '\n' as eol -> fails.
//
// K3 a status_line the user set themselves is not replaced without --force
//   GOAL: setup must ask first; the helper refuses (exit 1, file untouched)
//         unless --force, and then still writes a backup.
//   NEGATIVE CONTROL: in toml.js install() drop `&& !force` -> fails.
//
// K4 set-theme validates names and edits only THEME / LAYOUT
//   GOAL: an unknown name exits 2 and changes nothing; "mygo" alone sets both;
//         other lines of status.conf are kept.
//   NEGATIVE CONTROL: in configure.js setTheme skip the validation
//         (theme = args[0]) -> fails.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { server } = require('./helpers');

const { main } = server('configure.js');
const { OUR_LINE } = server('toml.js');

const cfg = () => path.join(process.env.CODEX_HOME, 'config.toml');
const backups = () => fs.readdirSync(process.env.CODEX_HOME).filter((f) => f.startsWith('config.toml.bak-'));
function clean() {
  for (const f of fs.readdirSync(process.env.CODEX_HOME)) if (f.startsWith('config.toml')) fs.rmSync(path.join(process.env.CODEX_HOME, f));
}
function run(...argv) {
  const out = { lines: [], errs: [] };
  const code = main(argv, { log: (s) => out.lines.push(s), err: (s) => out.errs.push(s) });
  return { code, ...out };
}

const ORIGINAL = [
  '# my codex config',
  'model = "gpt-6.2-sol"',
  'notes = """',
  '[tui]',
  'status_line = ["not", "real"]',
  '"""',
  '',
  '[tui]',
  '# keep this comment',
  'animations = false',
  '',
  '[mcp_servers.docs]',
  'command = "node"',
  'args = [',
  '  ["nested"],',
  '  "x.js",',
  ']',
  '',
].join('\n');

test('K1 install-builtin is idempotent, preserves content, backs up, uninstall restores', () => {
  clean();
  fs.writeFileSync(cfg(), ORIGINAL);
  const first = run('install-builtin');
  assert.strictEqual(first.code, 0, first.errs.join('\n'));
  const after = fs.readFileSync(cfg(), 'utf8');
  assert.strictEqual(backups().length, 1, 'one backup');
  assert.strictEqual(fs.readFileSync(path.join(process.env.CODEX_HOME, backups()[0]), 'utf8'), ORIGINAL, 'backup = original');

  const lines = after.split('\n');
  assert.strictEqual(lines.filter((l) => l === OUR_LINE).length, 1, 'exactly one status_line added');
  assert.strictEqual(lines[lines.indexOf(OUR_LINE) - 1], '[tui]', 'added right under the real [tui]');
  assert.strictEqual(lines.indexOf(OUR_LINE), 8, 'not inside the multi-line string');
  assert.deepStrictEqual(lines.filter((l) => l !== OUR_LINE), ORIGINAL.split('\n'), 'every other line kept in order');

  const second = run('install-builtin');
  assert.strictEqual(second.code, 0);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), after, 'second run changes nothing');
  assert.strictEqual(backups().length, 1, 'no new backup when nothing changes');

  assert.strictEqual(run('status').lines[0], 'ours');
  assert.strictEqual(run('uninstall-builtin').code, 0);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), ORIGINAL, 'uninstall restores the original');
  clean();
});

test('K2 missing [tui], missing file, CRLF', () => {
  clean();
  assert.strictEqual(run('install-builtin').code, 0);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), `[tui]\n${OUR_LINE}\n`, 'created from nothing');
  assert.strictEqual(backups().length, 0, 'nothing to back up');

  clean();
  fs.writeFileSync(cfg(), 'model = "m"\r\n[history]\r\npersistence = "none"\r\n');
  assert.strictEqual(run('install-builtin').code, 0);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), `model = "m"\r\n[history]\r\npersistence = "none"\r\n\r\n[tui]\r\n${OUR_LINE}\r\n`);
  assert.strictEqual(run('uninstall-builtin').code, 0);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), 'model = "m"\r\n[history]\r\npersistence = "none"\r\n');
  clean();
});

test('K3 a user status_line is kept unless --force', () => {
  clean();
  const mine = '[tui]\nstatus_line = [\n  "model",\n  "current-dir",\n]\nother = 1\n';
  fs.writeFileSync(cfg(), mine);
  assert.strictEqual(run('status').lines[0], 'other');
  const refused = run('install-builtin');
  assert.strictEqual(refused.code, 1);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), mine, 'untouched without --force');
  assert.strictEqual(run('uninstall-builtin').code, 1, 'uninstall also refuses a foreign status_line');
  assert.strictEqual(backups().length, 0);

  assert.strictEqual(run('install-builtin', '--force').code, 0);
  assert.strictEqual(fs.readFileSync(cfg(), 'utf8'), `[tui]\n${OUR_LINE}\nother = 1\n`);
  assert.strictEqual(backups().length, 1);
  clean();
});

test('K4 set-theme validates and edits only THEME/LAYOUT', () => {
  const conf = path.join(process.env.OMX_HOME, 'status.conf');
  fs.writeFileSync(conf, '# mine\nTHEME=nord\nSHOW_GIT=false\n');
  const bad = run('set-theme', 'dracla');
  assert.strictEqual(bad.code, 2);
  assert.ok(bad.errs.join('\n').includes('dracula'), 'lists valid names');
  assert.strictEqual(fs.readFileSync(conf, 'utf8'), '# mine\nTHEME=nord\nSHOW_GIT=false\n');
  assert.strictEqual(run('set-theme', 'nord', 'bogus').code, 2);

  assert.strictEqual(run('set-theme', 'mygo').code, 0);
  assert.strictEqual(fs.readFileSync(conf, 'utf8'), '# mine\nTHEME=mygo\nSHOW_GIT=false\nLAYOUT=mygo\n');
  assert.strictEqual(run('set-theme', 'tokyonight', 'powerline').code, 0);
  assert.strictEqual(fs.readFileSync(conf, 'utf8'), '# mine\nTHEME=tokyonight\nSHOW_GIT=false\nLAYOUT=powerline\n');
  assert.strictEqual(run('set-theme', 'pure').code, 0, 'a layout name alone');
  assert.ok(fs.readFileSync(conf, 'utf8').includes('LAYOUT=pure\n') && fs.readFileSync(conf, 'utf8').includes('THEME=tokyonight\n'));
  fs.rmSync(conf);
});
