#!/usr/bin/env node
// Mechanical Claude Code -> Codex rewrite of the oh-my-knowledge skills.
//   node tools/port-skills.js           rewrite skills/*/SKILL.md, reference.md, modes.md in place
//   node tools/port-skills.js --check   exit 1 if any file would still change (used by tests)
//
// Only text an agent copies verbatim is rewritten (commands and paths). Concept
// words such as "auto memory" stay as upstream wrote them; the preamble added to
// each SKILL.md maps them to Codex. Keeping the upstream wording makes the next
// upstream sync a small diff (decision D-019). Idempotent.
'use strict';
const fs = require('fs');
const path = require('path');

const SKILLS = path.join(__dirname, '..', 'plugins', 'oh-my-knowledge', 'skills');
const MARK = '<!-- oh-my-codex preamble -->';
const PREAMBLE = MARK + '\n' +
  '> **Codex:** first read [../CODEX-NOTES.md](../CODEX-NOTES.md) once per session ' +
  '(`<scripts>`, bash on Windows, "auto memory", "CLAUDE.md", `commit.sh` exit 5).\n';

// [pattern, replacement] applied in order; patterns are literal strings or RegExps.
const RULES = [
  // Settings passed as env prefixes: the scripts read knowledge.conf instead.
  [/OMK_[A-Z_]+='\$\{user_config\.[a-z_]+\}' /g, ''],
  // A setting quoted in prose: name the knowledge.conf key instead.
  [/'\$\{user_config\.([a-z_]+)\}'/g, (m, k) => `${k.toUpperCase()} in knowledge.conf`],
  // Script paths: Codex does not substitute ${CLAUDE_PLUGIN_ROOT} in skills.
  [/\$\{CLAUDE_PLUGIN_ROOT\}\/scripts/g, '<scripts>'],
  [/\$\{CLAUDE_PLUGIN_ROOT\}/g, '<plugin root>'],
  // Claude Code substitutes the session id and knows its state folder; in Codex
  // both are named in the session-start note.
  [/"\$\{OMC_STATE_DIR:-\$HOME\/\.claude\/oh-my-claude\/state\}"/g, "'<state dir>'"],
  [/\$\{CLAUDE_SESSION_ID\}/g, '<session id>'],
  // Multi-line snippets become scripts: Windows PowerShell 5.1 drops the double
  // quotes inside an argument of bash -c (decision D-041).
  [/d='<state dir>'; sid='<session id>'\n[\s\S]*?\nesac\n/g,
    `bash "<scripts>/mark-handoff.sh" '<state dir>' '<session id>'\n`],
  [/d='<new knowledge_dir>'; case [^\n]*\nif \[ -f [^\n]*\n/g,
    `bash "<scripts>/check-moved.sh" '<new knowledge_dir>'\n`],
  // Slash-command spelling of skills.
  [/\/oh-my-knowledge:([a-z]+)/g, 'the oh-my-knowledge:$1 skill'],
];

function portText(s, isSkill) {
  for (const [re, rep] of RULES) s = s.replace(re, rep);
  if (isSkill && s.includes(MARK)) {
    // Refresh an existing preamble (it ends at the first blank line after the mark).
    const i = s.indexOf(MARK), j = s.indexOf('\n\n', i);
    s = s.slice(0, i) + PREAMBLE + s.slice(j + 1);
  } else if (isSkill) {
    // Insert after the frontmatter block.
    const m = s.match(/^---\n[\s\S]*?\n---\n/);
    s = m ? s.slice(0, m[0].length) + '\n' + PREAMBLE + s.slice(m[0].length) : PREAMBLE + '\n' + s;
  }
  return s;
}

// Only the skills imported from upstream; oh-my-codex's own skills (doctor) are
// written for Codex directly.
const UPSTREAM_SKILLS = ['setup', 'lookup', 'distill', 'handoff', 'lint'];
let changed = 0;
for (const dir of UPSTREAM_SKILLS) {
  for (const name of ['SKILL.md', 'reference.md', 'modes.md']) {
    const f = path.join(SKILLS, dir, name);
    if (!fs.existsSync(f)) continue;
    const cur = fs.readFileSync(f, 'utf8');
    const next = portText(cur, name === 'SKILL.md');
    if (next !== cur) {
      changed++;
      if (process.argv.includes('--check')) console.error('needs porting: ' + path.relative(process.cwd(), f));
      else fs.writeFileSync(f, next);
    }
  }
}
if (process.argv.includes('--check')) {
  if (changed) process.exit(1);
  console.log('skills are ported');
} else {
  console.log(`ported ${changed} file(s)`);
}
