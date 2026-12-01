---
name: status-themes
description: Preview the oh-my-status statusline themes and layouts with real colours in the terminal. Use when the user asks to see, list, browse or compare statusline themes or layouts (invoked as $status-themes).
---

# Preview oh-my-status themes and layouts

`<plugin>` is the directory that contains this plugin's `.codex-plugin/` folder (this file is `<plugin>/skills/status-themes/SKILL.md`, so it is two levels up).

## Steps

1. Pick the command from the user's arguments:
   - nothing or "all": `node "<plugin>/server/preview.js"` (every theme x layout)
   - a theme name: `node "<plugin>/server/preview.js" <theme>`
   - a layout name: `node "<plugin>/server/preview.js" <layout>` (that layout in every theme)
   - a theme and a layout: `node "<plugin>/server/preview.js" <theme> <layout>`
2. The output uses ANSI truecolor. Show it; if the colours are not visible in the tool output, tell the user to run the same command in their own terminal.
3. Finish by telling the user how to switch: `$status-theme <theme> [layout]` (applies on the next refresh; no restart needed).
