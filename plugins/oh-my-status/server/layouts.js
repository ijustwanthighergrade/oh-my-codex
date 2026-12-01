'use strict';
// Layouts for oh-my-status: arrangement, separators and icons.
// Ported from oh-my-claude plugins/oh-my-status/layouts/*.sh
// (https://github.com/sw-willie-wu/oh-my-claude, MIT License,
// Copyright (c) 2026 sw-willie-wu and oh-my-claude contributors).
// Changes for Codex: the account segment shows USER_NAME or the Codex
// account (account.js), and there are no changed-line counts (the Codex snapshot has
// neither); Nerd Font icons are off unless SHOW_ICONS=true (D-036); ahead/behind counts added after the file counts;
// every layout shows the quota reset countdown; an unknown percentage is "?";
// every meter has a label (upstream default and minimal have none, D-035).
//
// Each layout takes the view from snapshot.js and returns view lines (see
// tree.js). Colours are theme keys; tree.js resolves them to #RRGGBB.

const FOLDER_ICON = '';   // Nerd Font folder
const BRANCH_ICON = '';   // Nerd Font / Powerline branch
const ARROW = '';         // Powerline arrow

const part = (t, c) => ({ t, c });
// Say what a segment is: an emoji, or a Nerd Font icon with SHOW_ICONS=true.
const person = (v) => glue(`👤 ${v.user}`);
const folder = (v) => `${glue(`${v.icons ? FOLDER_ICON : '📁'} `)}${v.dir}`;
const branch = (v) => `${glue(`${v.icons ? BRANCH_ICON : '🌿'} `)}${v.git.branch}`;
// A label, its bar and its value must not be split over two lines (U+00A0 does not wrap).
const glue = (t) => t.replace(/ /g, '\u00a0');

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

// The meters to draw, in order: [label, percent-or-null, quota]. ctx always shows.
// Labels stay within three characters: the footer is short of space (D-035).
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

// Line 1: model @ dir | branch +A ~M -D;  Line 2: three labelled thin progress bars.
function layoutDefault(v) {
  const l1 = [part(v.model, 'primary')];
  if (v.user) l1.push(part(' | '), part(person(v), 'subtext'));
  if (v.dir) l1.push(part(' | '), part(folder(v), 'secondary'));
  if (hasBranch(v)) {
    l1.push(part(' | '), part(branch(v), 'accent'));
    for (const [t, c] of gitCounts(v.git)) l1.push(part(' '), part(t, c));
  }
  const l2 = [];
  meters(v).forEach(([label, p, q], i) => {
    if (i > 0) l2.push(part('  '));
    l2.push(part(glue(`${label} `), 'subtext'), part(barString(p, 10, '━', '─'), pctColor(p)), part(glue(` ${pctText(p)}${suffix(q)}`)));
  });
  return [l1, l2];
}

// Line 1: model · dir;  Line 2: git details;  Line 3: labelled meters. Codex shows
// three lines at most, so line 3 must fit 80 columns.
function layoutFancy(v) {
  const l1 = [part(v.model, 'primary')];
  if (v.user) l1.push(part(' '), part('·', 'subtext'), part(' '), part(person(v), 'subtext'));
  if (v.dir) l1.push(part(' '), part('·', 'subtext'), part(' '), part(folder(v), 'secondary'));
  const lines = [l1];
  if (hasBranch(v)) {
    const l2 = [part(branch(v), 'accent')];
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
    l3.push(part(glue(`${label} `), 'subtext'),
      part(barString(p, 10, '━', '╌'), pctColor(p)), part(glue(` ${pctText(p)}${suffix(q)}`)));
  });
  lines.push(l3);
  return lines;
}

// One compact line: model | dir | branch changes | ctx:% 5h:% 7d:%
function layoutMinimal(v) {
  const l = [part(v.model, 'primary')];
  if (v.user) l.push(part(' '), part('|', 'subtext'), part(' '), part(person(v), 'subtext'));
  if (v.dir) l.push(part(' '), part('|', 'subtext'), part(' '), part(folder(v), 'secondary'));
  if (hasBranch(v)) {
    l.push(part(' '), part('|', 'subtext'), part(' '), part(branch(v), 'accent'));
    const counts = gitCounts(v.git).map(([t]) => t);
    if (counts.length) l.push(part(' '), part(counts.join(' '), 'yellow'));
  }
  l.push(part(' '), part('|', 'subtext'));
  for (const [label, p, q] of meters(v)) l.push(part(' '), part(`${label}:${pctText(p)}${suffix(q)}`, pctColor(p)));
  return [l];
}

// Band-inspired: ★ model ♪ dir │ branch stats;  musical usage bars.
function layoutMygo(v) {
  const l1 = [part(`★ ${v.model}`, 'primary')];
  if (v.user) l1.push(part(' '), part('♪', 'subtext'), part(' '), part(person(v), 'subtext'));
  if (v.dir) l1.push(part(' '), part('♪', 'subtext'), part(' '), part(folder(v), 'secondary'));
  if (hasBranch(v)) {
    l1.push(part(' '), part('│', 'subtext'), part(' '), part(branch(v), 'accent'));
    for (const [t, c] of gitCounts(v.git)) l1.push(part(' '), part(t, c));
  }
  const l2 = [];
  meters(v).forEach(([label, p, q], i) => {
    if (i > 0) l2.push(part('  '));
    l2.push(part(glue(`${label} `), 'subtext'),
      part(barString(p, 10, '♩', '·'), pctColor(p)), part(glue(` ${pctText(p)}${suffix(q)}`)));
  });
  return [l1, l2];
}

// Arrows between segments (Powerline arrows with SHOW_ICONS, else ">").
function layoutPowerline(v) {
  const arrow = v.icons ? ARROW : '>';
  const l = [part(` ${v.model} `, 'primary'), part(arrow, 'primary'), part(' ')];
  if (v.user) l.push(part(` ${person(v)} `, 'subtext'), part(arrow, 'subtext'), part(' '));
  if (v.dir) l.push(part(` ${folder(v)} `, 'secondary'), part(arrow, 'secondary'), part(' '));
  if (hasBranch(v)) {
    const seg = [branch(v), ...gitCounts(v.git).map(([t]) => t)].join(' ');
    l.push(part(` ${seg} `, 'accent'), part(arrow, 'accent'), part(' '));
  }
  const stats = meters(v).map(([label, p, q]) => `${label}:${pctText(p)}${suffix(q)}`).join(' ');
  l.push(part(` ${stats} `, pctColor(v.ctx)));
  return [l];
}

// Plain text, no Nerd Font icons.
function layoutPure(v) {
  const l = [part(v.model, 'primary')];
  if (v.user) l.push(part('  '), part(`user:${v.user}`, 'subtext'));
  if (v.dir) l.push(part('  '), part(`dir:${v.dir}`, 'secondary'));
  if (hasBranch(v)) {
    l.push(part('  '), part(`git:${v.git.branch}`, 'accent'));
    for (const [t, c] of gitCounts(v.git)) l.push(part(' '), part(t, c));
  }
  for (const [label, p, q] of meters(v)) l.push(part('  '), part(`${label}:${pctText(p)}${suffix(q)}`, pctColor(p)));
  return [l];
}

const LAYOUTS = {
  default: { describe: 'two lines with progress bars', render: layoutDefault },
  fancy: { describe: 'three lines, detailed', render: layoutFancy },
  minimal: { describe: 'single compact line', render: layoutMinimal },
  mygo: { describe: 'band-inspired, musical separators', render: layoutMygo },
  powerline: { describe: 'arrow separators', render: layoutPowerline },
  pure: { describe: 'plain text', render: layoutPure },
};
const LAYOUT_NAMES = Object.keys(LAYOUTS);

module.exports = { LAYOUTS, LAYOUT_NAMES, barString, pctColor };
