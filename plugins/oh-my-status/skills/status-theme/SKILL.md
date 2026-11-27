---
name: status-theme
description: Switch the oh-my-status statusline theme and/or layout, or list the available ones. Use when the user wants to change, set or show the statusline theme or layout (invoked as $status-theme <theme> [layout]).
---

# Switch oh-my-status theme and layout

`<plugin>` is the directory that contains this plugin's `.codex-plugin/` folder (this file is `<plugin>/skills/status-theme/SKILL.md`, so it is two levels up). The helper validates the names and rewrites only the `THEME=` / `LAYOUT=` lines of `status.conf`.

## Steps

1. Show the current settings and the options: `node "<plugin>/server/configure.js" list`
2. Apply the user's arguments:
   - none or `list`: stop after step 1.
   - one name: `node "<plugin>/server/configure.js" set-theme <name>` (a theme name sets the theme, a layout name sets the layout; `mygo` is both and sets both).
   - two names: `node "<plugin>/server/configure.js" set-theme <theme> <layout>`
   - `preview`: run `node "<plugin>/server/preview.js"` instead.
   If the helper reports an unknown name (exit code 2), show its list of valid names and ask which one the user meant.
3. Confirm what was set from the helper's output. The change applies on the next refresh; no restart needed.

## Layouts

- `default`: two lines with icons and progress bars
- `fancy`: three lines, detailed
- `minimal`: single compact line
- `mygo`: band-inspired, musical separators
- `powerline`: arrow separators (needs a Nerd Font)
- `pure`: plain text, no Nerd Font needed

Themes: catppuccin, dracula, gruvbox, mygo, nord, onedark, rosepine, solarized, tokyonight.
