---
name: SignSense Explorer
description: A quiet dark engineering workbench; one teal accent marks what is active.
colors:
  workbench-bg: "#0d1819"
  panel: "#142324"
  hairline: "#26393a"
  text: "#e7f0ee"
  muted: "#93aaa7"
  teal: "#57c9b6"
  pass-green: "#6fd183"
  fail-red: "#ff6b6b"
  paper-bg: "#f3f7f6"
  paper-panel: "#ffffff"
  paper-text: "#14211f"
  paper-muted: "#536664"
  paper-hairline: "#d3dfdc"
  paper-pass: "#1f8a3b"
  paper-fail: "#c62828"
typography:
  title:
    fontFamily: "'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.45
  body:
    fontFamily: "'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 400
  caption:
    fontFamily: "'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "12px"
    fontWeight: 400
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
spacing:
  xs: "5px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
  button-primary:
    backgroundColor: "{colors.teal}"
    textColor: "#07201c"
    rounded: "{rounded.md}"
    padding: "6px 10px"
  sidebar:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    padding: "8px 12px"
    width: "282px"
  detail-panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.lg}"
    padding: "14px 16px"
    width: "320px"
---

# Design System: SignSense Explorer

## Overview

**Creative North Star: "The Bench Notebook"**

A calm dark workbench around a bright 3D model. The interface stays out of the way: flat panels, hairline borders, one typeface (Schibsted Grotesk, self-hosted). The model, not the chrome, carries the colour: skin, hair and a blue shirt, with dark joints. A single teal accent marks the one thing that is active or primary. It follows the OS light or dark setting, with a manual toggle.

**Key Characteristics:**
- Flat panels separated by 1px hairlines, not shadows.
- One accent (teal) for active tabs, primary actions, focus and slider fill.
- Labels say what is measured and where it came from (datasheet or approximate).
- Dense but legible: 13 to 14px text, 5 to 8px gaps.

## Colors

- **Workbench** `#0d1819` is the page and canvas background; **Panel** `#142324` is every surface above it.
- **Hairline** `#26393a` draws every border. **Text** `#e7f0ee` and **Muted** `#93aaa7` are the only two text tones.
- **Teal** `#57c9b6` is the only accent. Text on it is near-black `#07201c`.
- **Pass green** `#6fd183` and **Fail red** `#ff6b6b` appear only in checks and the reach table, always with a word or mark, never colour alone.
- The light theme mirrors each role (`paper-*` tokens) with the same teal.
- In the 3D scene, printed parts are coloured like a person (skin, hair, blue shirt) with dark joints; the UI never uses those fills for chrome.

## Typography

One family: the system sans stack. Page title 18px bold; body 14px; controls 13px; hints and captions 12px muted. Small uppercase labels (11px, wide tracking, muted) are used only for field names in the detail panel. Numerals in data tables should use tabular figures.

## Layout

Header bar, then a fixed 282px left sidebar, the 3D viewport filling the rest, and a 320px floating detail panel on the right when a part is selected. Document tabs (Parts list, Wiring, Checks) fill the stage with a max width of 1500px. On narrow screens the sidebar becomes a toggled drawer.

## Elevation & Depth

Flat by default. Only things that float over the 3D view get a soft shadow: the tooltip (`0 4px 14px` at 18% black) and the detail panel (`0 8px 30px` at 20% black).

## Shapes

Controls 8px radius, floating panel 12px, 3D label tags 4px. Borders are always full 1px hairlines.

## Components

- **Button:** panel fill, hairline border, 8px radius, 13px text. Hover turns the border teal. Pressed or primary fills teal.
- **Chip row:** small buttons (4px 9px) in a wrapping row for views and sign presets.
- **Group tabs:** a row of buttons over the viewport; the selected one is filled teal.
- **Slider:** native range with teal accent, label left and value right.
- **Sidebar section:** `details` with a bold summary and a hairline under each.
- **Badge:** small status pill for Have, Ordered, TBD, Printed part.

## Do's and Don'ts

**Do**
- Keep teal for the active or primary thing only.
- Label every number's source and keep copy plain.
- Keep keyboard focus visible on every control.

**Don't**
- Add gradients anywhere except behind the live robot on the home page and in the build guide (`--glow` in `src/style.css`), or add glass, decorative icons or extra accent colours.
- Use shadows on in-flow panels.
- Show pass or fail with colour alone.
- Nest panels inside panels.
