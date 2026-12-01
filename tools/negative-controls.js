#!/usr/bin/env node
// Negative controls: prove each test can fail. For every entry, copy the repo
// to a temp folder, apply one deliberate bug, run the test group, and check that
// the named test now fails. A test that still passes with its target broken
// protects nothing and must be fixed or removed.
//   node tools/negative-controls.js            run all, print a Markdown table
//   node tools/negative-controls.js <filter>   only entries whose test name contains <filter>
// Exit 1 when any control did not make its test fail (or the baseline fails).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DEFAULT_GROUP = 'tests/knowledge/test-codex.sh';

// [test name (exact, as printed), file, find (literal, must occur), replace, what the bug simulates, group?]
const CONTROLS = [
  ['config: knowledge.conf beats the default, env beats the file, paths follow CODEX_HOME',
    'plugins/oh-my-knowledge/scripts/lib/common.sh', '_omk_conf_load\n  _omk_pick t KNOWLEDGE_DIR', ':\n  _omk_pick t KNOWLEDGE_DIR',
    '不讀 knowledge.conf'],
  ["usage: PostModelRequest writes '<percent> <window>' for main-agent requests only",
    'plugins/oh-my-knowledge/hooks/usage.sh', ' && [ -z "$agent" ]', '',
    '子 agent 的請求也算進用量'],
  ['auto handoff end to end without a statusline: usage.sh -> Stop blocks once at 70%',
    'plugins/oh-my-knowledge/hooks/usage.sh', `printf '%s %s\\n' "$pct" "$window"`, `printf '%s\\n' "$window"`,
    '用量檔格式寫錯（只寫上限）'],
  ['Stop answers {} on every silent path',
    'plugins/oh-my-knowledge/hooks/auto-handoff.sh', `trap '[ -n "\${_omk_said:-}" ] || printf "{}\\n"' EXIT`, '',
    '拿掉輸出 {} 的 trap'],
  ['after /compact the next prompt re-injects project memory once',
    'plugins/oh-my-knowledge/hooks/lookup-reminder.sh', 'if [ -f "$OMC_STATE_DIR/compact-$san" ]; then', 'if false; then',
    '壓縮後不補注入'],
  ['after /compact a SessionStart(compact) is not repeated by the next prompt',
    'plugins/oh-my-knowledge/hooks/session-start.sh', 'rm -f "$OMC_STATE_DIR/compact-$san" 2>/dev/null', ':',
    '壓縮後 SessionStart 補過，下一則訊息又補一次'],
  ['after /compact a SessionStart(compact) is not repeated by the next prompt',
    'plugins/oh-my-knowledge/hooks/session-start.sh', 'case "$source_" in\n  compact|clear)\n    if', 'case "$source_" in\n  *)\n    if',
    '任何 SessionStart 都清掉標記'],
  ['session start injects scripts path, project memory, rules and writes the heartbeat',
    'plugins/oh-my-knowledge/hooks/session-start.sh', 'omk_codex_rules crules;', 'crules="";',
    '不注入規則'],
  ['rules over the size cap are listed for the model to read',
    'plugins/oh-my-knowledge/scripts/lib/codex.sh', 'Too long to inject in full; read these files now: ${_list}.', '',
    '超過上限時不列出規則檔'],
  ['lookup reminder: user trigger words work, unrelated prompts stay silent',
    'plugins/oh-my-knowledge/hooks/lookup-reminder.sh', 'if [ "$hit" = 0 ] && [ -n "${OMK_LOOKUP_REMINDER_WORDS:-}" ]; then', 'if false; then',
    '忽略自訂觸發詞'],
  ['commit: a credential blocks the commit (exit 5, nothing committed or staged, masked)',
    'plugins/oh-my-knowledge/scripts/commit.sh', 'if [ "$OMK_SECRET_SCAN" = true ] && [ "${OMK_SECRET_SCAN_CONFIRMED:-}" != 1 ]; then', 'if false; then',
    '拿掉機密掃描'],
  ['commit: a credential blocks the commit (exit 5, nothing committed or staged, masked)',
    'plugins/oh-my-knowledge/scripts/commit.sh', 'GIT_OBJECT_DIRECTORY="$(omk_native_path "$SCAN/objects")"', 'GIT_OBJECT_DIRECTORY="$(omk_native_path "$objects")"',
    '掃描時把內容存進知識庫的 .git'],
  ['commit: a credential blocks the commit (exit 5, nothing committed or staged, masked)',
    'plugins/oh-my-knowledge/scripts/commit.sh', '[ -z "$SCAN" ] || rm -rf "$SCAN"', ':',
    '掃描用的暫存資料夾沒刪掉'],
  ['commit: tracked pages are scanned; no scan, no commit; moves and deletions pass',
    'plugins/oh-my-knowledge/scripts/commit.sh', '($1); nothing committed" >&2; exit 1; }', '($1); nothing committed" >&2; SCANNED=1; }',
    '無法掃描時仍然提交'],
  ['commit: placeholders pass, a confirmed hit commits, commits name the tool',
    'plugins/oh-my-knowledge/scripts/lib/secrets.awk', 'function placeholder(v,   l) {', 'function placeholder(v,   l) { return 0;',
    '把佔位符也當成機密'],
  ['conf.sh: invalid input writes nothing; valid input keeps the rest',
    'plugins/oh-my-knowledge/scripts/conf.sh', 'nv="$(validate "$k" "$v")" || exit 2', 'nv="$(validate "$k" "$v")" || nv="$v"',
    '不合法的值也寫入'],
  ['doctor: hooks check compares the heartbeat with the installed version',
    'plugins/oh-my-knowledge/scripts/doctor.sh', '| sort -V | tail -1)" != "$hv" ]; then', '| sort -V | tail -1)" = "$hv" ]; then',
    '版本比較方向寫反'],
  ['hooks.json and the ported skills match their generators; no Claude-only placeholders',
    'plugins/oh-my-knowledge/hooks/hooks.json', '"timeout": 20,', '"timeout": 21,',
    '手改 hooks.json'],
  ['Windows: the PowerShell launcher runs Git Bash and keeps UTF-8 intact',
    'plugins/oh-my-knowledge/hooks/hooks.json', "if($b){& $b '${PLUGIN_ROOT}/hooks/session-start.sh'}else{'{}'}", "bash '${PLUGIN_ROOT}/hooks/session-start.sh'",
    'Windows 啟動指令只寫 bash（會叫到 WSL）'],
  ["the session note's script call works from PowerShell; sandbox advice only on Windows",
    'plugins/oh-my-knowledge/scripts/lib/codex.sh', "& '%s/bin/bash.exe' '<scripts>/X.sh' <arguments>", "& 'bash' '<scripts>/X.sh' %.0s<arguments>",
    '注入的指令寫法只寫 bash（會叫到 WSL）'],
  ["the session note's script call works from PowerShell; sandbox advice only on Windows",
    'plugins/oh-my-knowledge/scripts/lib/codex.sh', "& '%s/bin/bash.exe' '<scripts>/X.sh' <arguments>", "& '%s/bin/bash.exe' -c '<command>'",
    '只剩 bash -c 的寫法'],
  ["the session note's script call works from PowerShell; sandbox advice only on Windows",
    'plugins/oh-my-knowledge/scripts/lib/codex.sh', 'outside the sandbox on the first attempt', 'again',
    '不提醒直接請求在沙箱外執行'],
  ['hooks.json and the ported skills match their generators; no Claude-only placeholders',
    'plugins/oh-my-knowledge/skills/handoff/SKILL.md', "'<session id>'", "'${CLAUDE_SESSION_ID}'",
    'skill 裡殘留 Claude 專屬的 ${CLAUDE_SESSION_ID}'],
  ['handoff step 4: marker gets max(r, c); 0 only when both invalid',
    'plugins/oh-my-knowledge/scripts/mark-handoff.sh', "case \"$sid\" in ''|*'{'*|*'<'*)", "case \"$sid\" in ''|*'{'*)",
    'handoff 守門條件沒擋未填的 <session id>', 'tests/knowledge/test-skills.sh'],
  ['every skill command survives PowerShell, with spaces and Chinese in the paths',
    'plugins/oh-my-knowledge/skills/handoff/SKILL.md', `bash "<scripts>/mark-handoff.sh" '<state dir>' '<session id>'`, `d='<state dir>'\nbash "<scripts>/mark-handoff.sh" "$d" '<session id>'`,
    'handoff 的登記改回多行指令'],
  ['every skill command survives PowerShell, with spaces and Chinese in the paths',
    'plugins/oh-my-knowledge/scripts/lib/codex.sh', `write every quote as a single quote, then double each one: ''`, `write each ' as ''`,
    '說明只教單引號的寫法（雙引號被 PowerShell 吃掉）'],
  ['every skill command survives PowerShell, with spaces and Chinese in the paths',
    'plugins/oh-my-knowledge/scripts/lib/codex.sh', 'Get-Content -Encoding UTF8', 'Get-Content',
    '說明沒有要求用 UTF-8 讀檔'],
  ['mark-handoff and check-moved refuse missing or unfilled arguments',
    'plugins/oh-my-knowledge/scripts/mark-handoff.sh', `case "$d" in ''|*'{'*|*'<'*)`, `case "$d" in '')`,
    '沒擋未填的 <state dir>'],
];

function copyRepo() {
  const dst = fs.mkdtempSync(path.join(os.tmpdir(), 'omx-nc-'));
  fs.cpSync(ROOT, dst, { recursive: true, filter: (s) => !/[\\/]\.git([\\/]|$)/.test(s) && !/[\\/]node_modules([\\/]|$)/.test(s) });
  return dst;
}

function runGroup(dir, group = DEFAULT_GROUP) {
  const r = spawnSync('bash', [group], { cwd: dir, encoding: 'utf8', env: Object.assign({}, process.env), timeout: 600000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const failed = new Set();
  const passed = new Set();
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^\s+([✓✗]) (.+)$/);
    if (m) (m[1] === '✓' ? passed : failed).add(m[2].trim());
  }
  return { failed, passed, out };
}

const filter = process.argv[2] || '';
let bad = 0;
const rows = [];

const base = copyRepo();
const b = runGroup(base);
fs.rmSync(base, { recursive: true, force: true });
if (b.failed.size || !b.passed.size) {
  console.error('baseline is not green; fix the tests first:\n' + b.out);
  process.exit(1);
}

for (const [name, file, find, replace, why, group] of CONTROLS) {
  if (filter && !name.includes(filter)) continue;
  const dir = copyRepo();
  const f = path.join(dir, file);
  const src = fs.readFileSync(f, 'utf8');
  let verdict;
  if (!src.includes(find)) {
    verdict = 'ERROR: 要弄壞的原文不存在（控制組沒套上）';
    bad++;
  } else {
    fs.writeFileSync(f, src.split(find).join(replace));
    const r = runGroup(dir, group);
    if (r.failed.has(name)) verdict = '測試失敗 ✓（測得到）';
    else { verdict = r.passed.has(name) ? '測試仍通過 ✗（測不到！）' : '測試沒有執行 ✗'; bad++; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
  rows.push(`| ${name} | ${why} | \`${file.replace(/^plugins\/oh-my-knowledge\//, '')}\` | ${verdict} |`);
  process.stderr.write('.');
}
process.stderr.write('\n');
console.log('| 測試 | 故意弄壞的方式 | 改動的檔案 | 結果 |');
console.log('| --- | --- | --- | --- |');
for (const r of rows) console.log(r);
console.log(`\n基準（沒有弄壞）：${b.passed.size} 個測試全部通過。`);
process.exit(bad ? 1 : 0);
