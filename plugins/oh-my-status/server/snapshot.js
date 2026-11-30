'use strict';
// Turn a Codex statusline snapshot (com.openai/codex-statusline-state) into the
// small view model the layouts draw. Every field is optional: a missing value
// becomes null and the layouts show "?" or leave the segment out. Nothing here
// invents a number.

const MAX_FIELD = 48;

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function str(v) { return typeof v === 'string' && v.length > 0 ? v : null; }

function clip(s, max = MAX_FIELD) {
  if (s === null || s === undefined) return s;
  s = String(s).replace(/[\u0000-\u001f\u007f]/g, ' ');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// Basename that works for both C:\a\b and /a/b, with trailing separators.
function baseName(cwd) {
  if (!str(cwd)) return null;
  const trimmed = cwd.replace(/[\\/]+$/, '');
  if (trimmed === '' ) return cwd;           // "/" or "\"
  if (/^[A-Za-z]:$/.test(trimmed)) return `${trimmed}\\`;  // "C:\"
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || cwd;
}

// Compact countdown like oh-my-agy: 45m, 2h53m, 6d22h, <1m.
function countdown(seconds) {
  if (num(seconds) === null) return null;
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 86400) return `${Math.floor(s / 86400)}d${Math.floor((s % 86400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`;
  if (s >= 60) return `${Math.floor(s / 60)}m`;
  return '<1m';
}

// Find the rate-limit window with the given length among all limits. The
// "codex" limit wins when several limits report the same window length.
function findWindow(rateLimits, minutes) {
  if (!Array.isArray(rateLimits)) return null;
  const ordered = rateLimits.filter(isObj).slice()
    .sort((a, b) => (b.limit_id === 'codex') - (a.limit_id === 'codex'));
  for (const rl of ordered) {
    for (const w of [rl.primary_limit, rl.secondary_limit]) {
      if (isObj(w) && w.window_minutes === minutes && num(w.used_percent) !== null) return w;
    }
  }
  return null;
}

function quota(rateLimits, minutes, warnPercent, nowSec) {
  const w = findWindow(rateLimits, minutes);
  if (!w) return null;
  const pct = Math.round(w.used_percent);
  let reset = null;
  if (pct > warnPercent && num(w.resets_at) !== null) reset = countdown(w.resets_at - nowSec);
  return { pct, reset };
}

// opts: { warnPercent, nowSec, git, warning, user, icons }
function toView(state, opts = {}) {
  const warnPercent = num(opts.warnPercent) === null ? 80 : opts.warnPercent;
  const nowSec = num(opts.nowSec) === null ? Date.now() / 1000 : opts.nowSec;
  const st = isObj(state) ? state : {};
  const thread = isObj(st.thread) ? st.thread : {};
  const model = isObj(thread.model) ? thread.model : {};
  const workspace = isObj(thread.workspace) ? thread.workspace : {};
  const usage = isObj(thread.usage) ? thread.usage : {};
  const context = isObj(usage.context) ? usage.context : {};
  const account = isObj(st.account) ? st.account : {};

  let modelName = str(model.display_name) || str(model.id) || 'Codex';
  if (str(model.reasoning_level)) modelName += ` ${model.reasoning_level}`;

  const ctxPct = num(context.used_percentage);
  return {
    model: clip(modelName),
    user: str(opts.user) ? clip(opts.user.trim(), 24) || null : null,
    icons: opts.icons === true,
    dir: clip(baseName(workspace.cwd)),
    ctx: ctxPct === null ? null : Math.round(ctxPct),
    five: quota(account.rate_limits, 300, warnPercent, nowSec),
    week: quota(account.rate_limits, 10080, warnPercent, nowSec),
    git: opts.git ? { ...opts.git, branch: clip(opts.git.branch) } : null,
    warning: opts.warning || null,
  };
}

module.exports = { toView, baseName, countdown, findWindow, clip };
