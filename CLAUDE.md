@AGENTS.md

## Claude Code

- Dev server: `signsense` in `.claude/launch.json` (port 5173). Start it with the preview tools, not a shell. The first start is slow because it bakes geometry first.
- Verify visual changes in the browser pane and read the console; run `npm run check-model` for geometry changes.
- Never push, merge or run `robot/bridge.py --live` unless asked.
