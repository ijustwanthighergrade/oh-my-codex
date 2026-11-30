'use strict';
// Layout output -> Codex UI tree (or ANSI text for preview.js), plus a checker
// for what Codex 0.172 accepts. Codex stops polling on an invalid tree, so the
// server checks every tree before sending it.
//
// Only text, link, row, bold, italic, underline and strings exist in 0.172: no
// col, badge or preserveWhitespace (they are in newer references and make
// 0.172 show "Status line failed"). Verified on the real TUI, decision D-033.
// So a footer is one text element: lines are separated by "\n" leaves, and
// because Codex collapses runs of spaces, repeated spaces become U+00A0.
//
// Layout output ("view lines"): an array of lines; a line is an array of parts
// { t: 'text', c: 'primary' | ... | '#RRGGBB' | undefined }.
// The heartbeat warning is not part of the layout; it is passed separately.

const LIMITS = { jsonBytes: 64 * 1024, textBytes: 16 * 1024, nodes: 256, depth: 16 };

const NAMED_COLORS = new Set([
  'primary', 'surface', 'accent',
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'status-model', 'status-path', 'status-branch', 'status-state', 'status-usage',
  'status-limit', 'status-metadata', 'status-mode', 'status-thread', 'status-progress',
]);
const HEX = /^#[0-9A-Fa-f]{6}$/;

function isColor(c) { return typeof c === 'string' && (NAMED_COLORS.has(c) || HEX.test(c)); }
function isGap(g) { return Number.isSafeInteger(g) && g >= 0; }

function resolveColor(c, theme) {
  if (!c) return null;
  if (HEX.test(c)) return c.toUpperCase();
  return theme[c] || null;
}

// Merge neighbouring parts with the same colour so the tree stays small.
function mergeParts(parts, theme) {
  const out = [];
  for (const p of parts) {
    if (!p || typeof p.t !== 'string' || p.t === '') continue;
    const color = resolveColor(p.c, theme);
    const last = out[out.length - 1];
    if (last && last.color === color) last.t += p.t;
    else out.push({ t: p.t, color });
  }
  return out;
}

// Keep every space: Codex collapses a run, and drops one that starts a line.
function keepSpaces(parts) {
  let prev = ' ';
  return parts.map((p) => ({
    ...p,
    t: p.t.replace(/[^]/gu, (ch) => {
      const out = ch === ' ' && prev === ' ' ? '\u00a0' : ch;
      prev = ch;
      return out;
    }),
  }));
}

function lineToLeaves(parts, theme) {
  return keepSpaces(mergeParts(parts, theme)).map((p) => (p.color
    ? { type: 'text', props: { color: p.color }, children: [p.t] }
    : p.t));
}

function toTree(lines, theme, warning) {
  const rows = lines.filter((l) => Array.isArray(l) && l.length > 0).map((l) => lineToLeaves(l, theme));
  if (warning) {
    const mark = { type: 'text', props: { color: 'yellow', weight: 'bold' }, children: [String(warning)] };
    rows[0] = rows[0] ? [mark, ' | ', ...rows[0]] : [mark];
  }
  if (rows.length === 0) return null;
  return { type: 'text', children: rows.flatMap((r, i) => (i === 0 ? r : ['\n', ...r])) };
}

function plainText(lines, warning) {
  const text = lines.filter((l) => Array.isArray(l) && l.length > 0)
    .map((l) => l.map((p) => (p && typeof p.t === 'string' ? p.t : '')).join(''))
    .join('  ');
  return warning ? `[${warning}] ${text}` : text;
}

function toAnsi(lines, theme, warning) {
  const out = [];
  lines.filter((l) => Array.isArray(l) && l.length > 0).forEach((l, i) => {
    let s = '';
    if (i === 0 && warning) s += `\x1b[1;33m${warning}\x1b[0m | `;
    for (const p of mergeParts(l, theme)) {
      if (p.color) {
        const n = parseInt(p.color.slice(1), 16);
        s += `\x1b[38;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m${p.t}\x1b[0m`;
      } else s += p.t;
    }
    out.push(s);
  });
  return out.join('\n');
}

// Check a UI tree against the element shapes and limits of Codex 0.172.
// Returns { ok, errors, nodes, depth, jsonBytes, textBytes }.
function validateTree(tree) {
  const errors = [];
  let nodes = 0;
  let maxDepth = 0;
  let textBytes = 0;

  function children(el, where) {
    if (!Array.isArray(el.children)) { errors.push(`${where}: children must be an array`); return []; }
    return el.children;
  }

  function walk(el, depth, where) {
    if (el === null) return;
    nodes += 1;
    if (depth > maxDepth) maxDepth = depth;
    if (typeof el === 'string') { textBytes += Buffer.byteLength(el, 'utf8'); return; }
    if (typeof el !== 'object' || Array.isArray(el)) { errors.push(`${where}: not an element`); return; }
    const p = el.props;
    const kids = () => children(el, where).forEach((c, i) => walk(c, depth + 1, `${where}/${el.type}[${i}]`));
    // Codex rejects a tree with a property it does not know.
    const only = (names) => Object.keys(p || {}).forEach((k) => { if (!names.includes(k)) errors.push(`${where}: unknown property ${k}`); });
    switch (el.type) {
      case 'text':
        if (p !== undefined && (typeof p !== 'object' || p === null)) { errors.push(`${where}: text props`); break; }
        if (p) {
          only(['color', 'weight', 'italic', 'underline']);
          if (p.color != null && !isColor(p.color)) errors.push(`${where}: bad color ${p.color}`);
          if (p.weight != null && p.weight !== 'normal' && p.weight !== 'bold') errors.push(`${where}: bad weight`);
          for (const k of ['italic', 'underline']) {
            if (p[k] != null && typeof p[k] !== 'boolean') errors.push(`${where}: ${k} must be boolean`);
          }
        }
        kids();
        break;
      case 'row':
        if (!p || !isGap(p.gap)) errors.push(`${where}: row needs integer gap`);
        else {
          only(['gap', 'background', 'wrap']);
          if (p.background != null && !isColor(p.background)) errors.push(`${where}: bad background`);
          if (p.wrap !== undefined && p.wrap !== 'wrap' && p.wrap !== 'nowrap') errors.push(`${where}: bad wrap`);
        }
        kids();
        break;
      case 'link':
        if (!p || typeof p.href !== 'string' || !/^https?:\/\//.test(p.href)) errors.push(`${where}: bad link href`);
        else only(['href', 'title']);
        kids();
        break;
      case 'bold': case 'italic': case 'underline':
        kids();
        break;
      default:
        errors.push(`${where}: unknown element type ${el.type}`);
    }
  }

  walk(tree, 0, 'root');
  const jsonBytes = Buffer.byteLength(JSON.stringify(tree), 'utf8');
  if (nodes > LIMITS.nodes) errors.push(`too many nodes: ${nodes}`);
  if (maxDepth > LIMITS.depth) errors.push(`too deep: ${maxDepth}`);
  if (jsonBytes > LIMITS.jsonBytes) errors.push(`JSON too large: ${jsonBytes}`);
  if (textBytes > LIMITS.textBytes) errors.push(`text too large: ${textBytes}`);
  return { ok: errors.length === 0, errors, nodes, depth: maxDepth, jsonBytes, textBytes };
}

module.exports = { LIMITS, toTree, toAnsi, plainText, validateTree, isColor };
