---
name: status-setup
description: Set up the oh-my-status statusline for Codex - the built-in footer items as a fallback, the themed oh-my-status provider, and the default status.conf. Use when the user wants to set up, enable, repair or remove the oh-my-status statusline (invoked as $status-setup).
---

# Set up oh-my-status

`<plugin>` is the directory that contains this plugin's `.codex-plugin/` folder (this file is `<plugin>/skills/status-setup/SKILL.md`, so it is two levels up). All edits go through `node "<plugin>/server/configure.js"`; do not edit `config.toml` or `status.conf` by hand.

Codex has two kinds of statusline. Explain both to the user before changing anything:

- **Built-in items** (fallback, always available): Codex draws model, directory, git branch, context and quota itself from `[tui] status_line` in `config.toml`. No colours or themes.
- **oh-my-status provider** (themed): this plugin's MCP server draws the footer with the chosen theme and layout. It needs the experimental "Custom status line" feature.

## Steps

1. Run `node "<plugin>/server/configure.js" status`. The first line is `none`, `ours`, `other` or `unsupported`.
2. Built-in fallback:
   - `none`: ask "Add the built-in statusline items (model, directory, git branch, context, 5-hour and weekly limits) to ~/.codex/config.toml? The old file is backed up and other settings are kept." If yes, run `node "<plugin>/server/configure.js" install-builtin`.
   - `ours`: already set; change nothing.
   - `other`: show the current `status_line` line and ask whether to replace it. Only if the user confirms, run `install-builtin --force`.
   - `unsupported`: show the reason; tell the user to edit `[tui] status_line` by hand.
   - To remove it later: `node "<plugin>/server/configure.js" uninstall-builtin`.
3. Run `node "<plugin>/server/configure.js" init-conf` (creates the default `status.conf` only if missing).
4. Tell the user how to turn on the themed provider (Codex settings the user changes in the TUI):
   1. Type `/experimental` and enable **Custom status line**.
   2. Restart Codex.
   3. Type `/statusline`, choose **Choose a status line provider**, then select **oh-my-status**.
   If the footer falls back or stops updating, press F2 to see the failed attempt, then reselect the provider in `/statusline`.
   If **oh-my-status** is not in the provider list at all, Codex did not start the plugin's server: check that `node --version` works and that Codex was restarted after the install. Otherwise offer the fallback, which registers the same server by absolute path (verified on Windows): with `<plugin>` as an absolute path in forward slashes, run `codex mcp add oh-my-status-direct -- node "<plugin>/server/statusline.js"` (in Windows PowerShell write `codex.cmd`: the `codex.ps1` shim is usually blocked by the execution policy), restart Codex, and select **oh-my-status-direct**. After a plugin upgrade the version folder in that path changes: remove it (`codex mcp remove oh-my-status-direct`) and add it again.
5. Finish with: `$status-themes` previews themes and layouts, `$status-theme <theme> [layout]` switches them, and changes apply on the next refresh without a restart.
