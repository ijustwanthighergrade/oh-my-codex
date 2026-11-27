'use strict';
// Layout output -> Codex UI tree (or ANSI text for preview.js), plus a checker
// for the limits in statusline.d.ts. Codex silently stops polling on an
// invalid tree, so the server checks every tree before sending it.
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
const BADGE_COLORS = new Set(['secondary', 'info', 'success', 'warning', 'danger']);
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

function lineToElement(parts, theme) {
  const children = mergeParts(parts, theme).map((p) => (p.color
    ? { type: 'text', props: { color: p.color }, children: [p.t] }
    : p.t));
  return { type: 'text', props: { preserveWhitespace: true }, children };
}

function toTree(lines, theme, warning) {
  const rows = lines.filter((l) => Array.isArray(l) && l.length > 0).map((l) => lineToElement(l, theme));
  if (warning) {
    const badge = { type: 'badge', props: { color: 'warning' }, children: [String(warning)] };
    const first = rows.shift();
    rows.unshift({ type: 'row', props: { gap: 1, wrap: 'wrap' }, children: first ? [badge, first] : [badge] });
  }
  if (rows.length === 0) return null;
  if (rows.length === 1) return rows[0];
  return { type: 'col', props: { gap: 0 }, children: rows };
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
    if (i === 0 && warning) s += `\x1b[30;43m ${warning} \x1b[0m `;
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

// Check a UI tree against the statusline.d.ts element shapes and limits.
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
    switch (el.type) {
      case 'text':
        if (p !== undefined && (typeof p !== 'object' || p === null)) { errors.push(`${where}: text props`); break; }
        if (p) {
          if (p.color != null && !isColor(p.color)) errors.push(`${where}: bad color ${p.color}`);
          if (p.weight != null && p.weight !== 'normal' && p.weight !== 'bold') errors.push(`${where}: bad weight`);
          for (const k of ['italic', 'underline', 'preserveWhitespace']) {
            if (p[k] != null && typeof p[k] !== 'boolean') errors.push(`${where}: ${k} must be boolean`);
          }
          if (p.maxLines !== undefined && !(Number.isSafeInteger(p.maxLines) && p.maxLines > 0)) errors.push(`${where}: maxLines`);
        }
        kids();
        break;
      case 'row':
        if (!p || !isGap(p.gap)) errors.push(`${where}: row needs integer gap`);
        else {
          if (p.background != null && !isColor(p.background)) errors.push(`${where}: bad background`);
          if (p.wrap !== undefined && p.wrap !== 'wrap' && p.wrap !== 'nowrap') errors.push(`${where}: bad wrap`);
          if (p.justify !== undefined && !['start', 'center', 'end', 'between'].includes(p.justify)) errors.push(`${where}: bad justify`);
        }
        kids();
        break;
      case 'col':
      case 'box':
        if (!p || !isGap(p.gap)) errors.push(`${where}: ${el.type} needs integer gap`);
        kids();
        break;
      case 'badge':
        if (p !== undefined && (p === null || (p.color !== undefined && !BADGE_COLORS.has(p.color)))) errors.push(`${where}: bad badge color`);
        if (!Array.isArray(el.children) || el.children.length !== 1 || typeof el.children[0] !== 'string') {
          errors.push(`${where}: badge needs exactly one string child`);
        } else { nodes += 1; textBytes += Buffer.byteLength(el.children[0], 'utf8'); maxDepth = Math.max(maxDepth, depth + 1); }
        break;
      case 'spacer':
        if (el.children !== undefined && !(Array.isArray(el.children) && el.children.length === 0)) errors.push(`${where}: spacer has children`);
        break;
      case 'link':
        if (!p || typeof p.href !== 'string' || !/^https?:\/\//.test(p.href)) errors.push(`${where}: bad link href`);
        kids();
        break;
      case 'bold': case 'italic': case 'underline': case 'code':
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
