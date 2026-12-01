#!/bin/bash
# check-moved.sh <new knowledge_dir>   (oh-my-codex: setup skill, "Moving the KB")
# Prints ok (a knowledge base with its history), no-history (copied without .git)
# or missing. A leading ~/ or ~\ is expanded like init.sh does. A script instead of
# the upstream inline lines: see mark-handoff.sh (decision D-041).
# Exit: 0 | 2 usage.
set -u
[ "$#" -eq 1 ] && [ -n "$1" ] || { echo "usage: check-moved.sh <new knowledge_dir>" >&2; exit 2; }
d="$1"; case "$d" in '~/'*|'~\'*) d="$HOME/${d#??}" ;; esac
if [ -f "$d/SCHEMA.md" ] && [ -e "$d/.git" ]; then echo ok; elif [ -f "$d/SCHEMA.md" ]; then echo no-history; else echo missing; fi
