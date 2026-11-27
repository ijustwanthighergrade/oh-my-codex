'use strict';
// Layouts for oh-my-status: arrangement, separators and icons.
// Ported from oh-my-claude plugins/oh-my-status/layouts/*.sh
// (https://github.com/sw-willie-wu/oh-my-claude, MIT License,
// Copyright (c) 2026 sw-willie-wu and oh-my-claude contributors).
// Changes for Codex: no account segment and no changed-line counts (the Codex
// snapshot has neither); ahead/behind counts added after the file counts;
// every layout shows the quota reset countdown; an unknown percentage is "?".
//
// Each layout takes the view from snapshot.js and returns view lines (see
// tree.js). Colours are theme keys; tree.js resolves them to #RRGGBB.

const FOLDER_ICON = '';   // Nerd Font folder
const BRANCH_ICON = '';   // Nerd Font / Powerline branch
const ARROW = '';         // Powerline arrow

const part = (t, c) => ({ t, c });

function pctColor(p) {
  if (p === null || p === undefined) return 'subtext';
  if (p <= 30) return 'green';
  if (p <= 80) return 'yellow';
  return 'red';
}
const pctText = (p) => (p === null || p === undefined ? '?' : `${p}%`);
const suffix = (q) => (q && q.reset ? ` (${q.reset})` : '');

function barString(p, width, fill, empty) {
  let filled = p === null || p === undefined ? 0 : Math.floor((Math.max(0, p) * width) / 100);
  if (filled > width) filled = width;
  return fill.repeat(filled) + empty.repeat(width - filled);
}

// The quota meters to draw, in order: [label, value-or-null]. ctx always shows.
function meters(v) {
  const list = [['ctx', v.ctx, null]];
  if (v.five) list.push(['5h', v.five.pct, v.five]);
  if (v.week) list.push(['7d', v.week.pct, v.week]);
  return list;
}

// File and ahead/behind counts, or [] when git status has not finished yet.
function gitCounts(git, words) {
  const c = git && git.counts;
  if (!c) return [];
  const out = [];
  if (c.add > 0) out.push([`+${c.add}${words ? ' new' : ''}`, 'green']);
  if (c.mod > 0) out.push([`~${c.mod}${words ? ' mod' : ''}`, 'yellow']);
  if (c.del > 0) out.push([`-${c.del}${words ? ' del' : ''}`, 'red']);
  if (c.ahead > 0) out.push([`↑${c.ahead}`, 'text']);
  if (c.behind > 0) out.push([`↓${c.behind}`, 'text']);
  return out;
}

function hasBranch(v) { return Boolean(v.git && v.git.branch); }

// Line 1: model @ dir | branch +A ~M -D;  Line 2: three progress bars.
function layoutDefault(v) {
  const l1 = [part(v.model, 'primary')];
  if (v.dir) l1.push(part(' '), part(`${FOLDER_ICON} ${v.dir}`, 'secondary'));
  if (hasBranch(v)) {
    l1.push(part(' | '), part(`${BRANCH_ICON} ${v.git.branch}`, 'accent'));
    for (const [t, c] of gitCounts(v.git)) l1.push(part(' '), part(t, c));
  }
  const l2 = [];
  meters(v).forEach(([, p, q], i) => {
    if (i > 0) l2.push(part('  '));
    l2.push(part(barString(p, 15, '█', '░'), pctColor(p)), part(` ${pctText(p)}${suffix(q)}`));
  });
  return [l1, l2];
}

// Line 1: model · dir;  Line 2: git details;  Line 3: labelled meters.
function layoutFancy(v) {
  const l1 = [part(v.model, 'primary')];
  if (v.dir) l1.push(part(' '), part('·', 'subtext'), part(' '), part(`${FOLDER_ICON} ${v.dir}`, 'secondary'));
  const lines = [l1];
  if (hasBranch(v)) {
    const l2 = [part(`${BRANCH_ICON} ${v.git.branch}`, 'accent')];
    const counts = gitCounts(v.git, true);
    if (counts.length) {
      l2.push(part(' '), part('│', 'subtext'));
      for (const [t, c] of counts) l2.push(part(' '), part(t, c));
    }
    lines.push(l2);
  }
  const l3 = [];
  meters(v).forEach(([label, p, q], i) => {
    if (i > 0) l3.push(part('  '));
    l3.push(part(`${i > 0 ? ' ' : ''}${label} `, 'subtext'),
      part(barString(p, 12, '━', '╌'), pctColor(p)), part(` ${pctText(p)}${suffix(q)}`));
  });
  lines.push(l3);
  return lines;
}

// One compact line: model | dir | branch changes | ctx% 5h% 7d%
function layoutMinimal(v) {
  const l = [part(v.model, 'primary')];
  if (v.dir) l.push(part(' '), part('|', 'subtext'), part(' '), part(v.dir, 'secondary'));
  if (hasBranch(v)) {
    l.push(part(' '), part('|', 'subtext'), part(' '), part(v.git.branch, 'accent'));
    const counts = gitCounts(v.git).map(([t]) => t);
    if (counts.length) l.push(part(' '), part(counts.join(' '), 'yellow'));
  }
  l.push(part(' '), part('|', 'subtext'));
  for (const [, p, q] of meters(v)) l.push(part(' '), part(`${pctText(p)}${suffix(q)}`, pctColor(p)));
  return [l];
}

// Band-inspired: ★ model ♪ dir │ branch stats;  musical usage bars.
function layoutMygo(v) {
  const l1 = [part(`★ ${v.model}`, 'primary')];
  if (v.dir) l1.push(part(' '), part('♪', 'subtext'), part(' '), part(v.dir, 'secondary'));
  if (hasBranch(v)) {
    l1.push(part(' '), part('│', 'subtext'), part(' '), part(`${BRANCH_ICON} ${v.git.branch}`, 'accent'));
    for (const [t, c] of gitCounts(v.git)) l1.push(part(' '), part(t, c));
  }
  const l2 = [];
  meters(v).forEach(([label, p, q], i) => {
    if (i > 0) l2.push(part('  '));
    l2.push(part(label, 'subtext'), part(' '),
      part(barString(p, 12, '♩', '·'), pctColor(p)), part(` ${pctText(p)}${suffix(q)}`));
  });
  return [l1, l2];
}

// Powerline arrows between segments (needs a Nerd Font).
function layoutPowerline(v) {
  const l = [part(` ${v.model} `, 'primary'), part(ARROW, 'primary'), part(' ')];
  if (v.dir) l.push(part(` ${v.dir} `, 'secondary'), part(ARROW, 'secondary'), part(' '));
  if (hasBranch(v)) {
    const seg = [`${BRANCH_ICON} ${v.git.branch}`, ...gitCounts(v.git).map(([t]) => t)].join(' ');
    l.push(part(` ${seg} `, 'accent'), part(ARROW, 'accent'), part(' '));
  }
  const stats = meters(v).map(([label, p, q]) => `${label}:${pctText(p)}${suffix(q)}`).join(' ');
  l.push(part(` ${stats} `, pctColor(v.ctx)));
  return [l];
}

// Plain text, no Nerd Font icons.
function layoutPure(v) {
  const l = [part(v.model, 'primary')];
  if (v.dir) l.push(part('  '), part(v.dir, 'secondary'));
  if (hasBranch(v)) {
    l.push(part('  '), part(`(${v.git.branch})`, 'accent'));
    for (const [t, c] of gitCounts(v.git)) l.push(part(' '), part(t, c));
  }
  for (const [label, p, q] of meters(v)) l.push(part('  '), part(`${label}:${pctText(p)}${suffix(q)}`, pctColor(p)));
  return [l];
}

const LAYOUTS = {
  default: { describe: 'two lines with icons and progress bars', render: layoutDefault },
  fancy: { describe: 'three lines, detailed', render: layoutFancy },
  minimal: { describe: 'single compact line', render: layoutMinimal },
  mygo: { describe: 'band-inspired, musical separators', render: layoutMygo },
  powerline: { describe: 'arrow separators (needs a Nerd Font)', render: layoutPowerline },
  pure: { describe: 'plain text, no Nerd Font needed', render: layoutPure },
};
const LAYOUT_NAMES = Object.keys(LAYOUTS);

module.exports = { LAYOUTS, LAYOUT_NAMES, barString, pctColor };
