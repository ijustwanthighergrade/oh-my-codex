'use strict';
// Snapshot -> UI tree. Never throws: Codex stops polling after any error, so
// every failure becomes a short plain string instead.
const os = require('os');
const { THEMES } = require('./themes');
const { LAYOUTS } = require('./layouts');
const { toView } = require('./snapshot');
const { toTree, plainText, validateTree } = require('./tree');
const { DEFAULTS } = require('./conf');

// The login name of this computer, for when Codex has no account name.
function loginName() {
  try { return os.userInfo().username; } catch { return null; }
}

// Build the tree without the safety net (used by tests and by renderSafe).
function buildTree(state, settings = DEFAULTS, extras = {}) {
  const view = toView(state, {
    warnPercent: settings.QUOTA_WARN_PERCENT,
    nowSec: extras.nowSec,
    git: settings.SHOW_GIT ? extras.git : null,
    user: settings.SHOW_USER ? settings.USER_NAME || (extras.account == null ? loginName() : extras.account) : null,
    icons: settings.SHOW_ICONS,
  });
  if (!settings.SHOW_QUOTA) { view.five = null; view.week = null; }
  const theme = THEMES[settings.THEME] || THEMES[DEFAULTS.THEME];
  const layout = LAYOUTS[settings.LAYOUT] || LAYOUTS[DEFAULTS.LAYOUT];
  const lines = layout.render(view);
  return { tree: toTree(lines, theme, extras.warning), lines, warning: extras.warning || null };
}

function shortError(e) {
  return `oh-my-status: ${String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 60)}`;
}

// Always returns a valid UI tree or a string.
function renderSafe(state, settings, extras) {
  try {
    const { tree, lines, warning } = buildTree(state, settings, extras);
    if (validateTree(tree).ok) return tree;
    // A bad tree would stop Codex polling: fall back to the plain text.
    return plainText(lines, warning).slice(0, 1000);
  } catch (e) {
    return shortError(e);
  }
}

module.exports = { buildTree, renderSafe, shortError };
