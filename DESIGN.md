---
name: SignSense Explorer
description: A quiet dark engineering workbench; one orange accent marks what is active.
colors:
  workbench-bg: "#0f141b"
  panel: "#171e27"
  hairline: "#2a3440"
  text: "#e6ebf2"
  muted: "#93a0b2"
  forge-orange: "#e8743b"
  pass-green: "#4cc76a"
  fail-red: "#ff6b6b"
  paper-bg: "#f4f6f9"
  paper-panel: "#ffffff"
  paper-text: "#1b2330"
  paper-muted: "#5b6676"
  paper-hairline: "#d9dee6"
  paper-pass: "#1f8a3b"
  paper-fail: "#c62828"
typography:
  title:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.45
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 400
  caption:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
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
    backgroundColor: "{colors.forge-orange}"
    textColor: "#1b1109"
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

A calm dark workbench around a bright 3D model. The interface stays out of the way: flat panels, hairline borders, small system type. The model, not the chrome, carries the colour. A single orange accent marks the one thing that is active or primary. It follows the OS light or dark setting, with a manual toggle.

**Key Characteristics:**
- Flat panels separated by 1px hairlines, not shadows.
- One accent (forge orange) for active tabs, primary actions, focus and slider fill.
- Labels say what is measured and where it came from (datasheet or approximate).
- Dense but legible: 13 to 14px text, 5 to 8px gaps.

## Colors

- **Workbench** `#0f141b` is the page and canvas background; **Panel** `#171e27` is every surface above it.
- **Hairline** `#2a3440` draws every border. **Text** `#e6ebf2` and **Muted** `#93a0b2` are the only two text tones.
- **Forge Orange** `#e8743b` is the only accent. Text on it is near-black `#1b1109`.
- **Pass green** `#4cc76a` and **Fail red** `#ff6b6b` appear only in checks and the reach table, always with a word or mark, never colour alone.
- The light theme mirrors each role (`paper-*` tokens) with the same orange.
- In the 3D scene, printed parts are blue and bought parts orange; the UI never uses those fills for chrome.

## Typography

One family: the system sans stack. Page title 18px bold; body 14px; controls 13px; hints and captions 12px muted. Small uppercase labels (11px, wide tracking, muted) are used only for field names in the detail panel. Numerals in data tables should use tabular figures.

## Layout

Header bar, then a fixed 282px left sidebar, the 3D viewport filling the rest, and a 320px floating detail panel on the right when a part is selected. Document tabs (Parts list, Wiring, Checks) fill the stage with a max width of 1500px. On narrow screens the sidebar becomes a toggled drawer.

## Elevation & Depth

Flat by default. Only things that float over the 3D view get a soft shadow: the tooltip (`0 4px 14px` at 18% black) and the detail panel (`0 8px 30px` at 20% black).

## Shapes

Controls 8px radius, floating panel 12px, 3D label tags 4px. Borders are always full 1px hairlines.

## Components

- **Button:** panel fill, hairline border, 8px radius, 13px text. Hover turns the border orange. Pressed or primary fills orange.
- **Chip row:** small buttons (4px 9px) in a wrapping row for views and sign presets.
- **Group tabs:** a row of buttons over the viewport; the selected one is filled orange.
- **Slider:** native range with orange accent, label left and value right.
- **Sidebar section:** `details` with a bold summary and a hairline under each.
- **Badge:** small status pill for Have, Ordered, TBD, Printed part.

## Do's and Don'ts

**Do**
- Keep orange for the active or primary thing only.
- Label every number's source and keep copy plain.
- Keep keyboard focus visible on every control.

**Don't**
- Add gradients, glass, decorative icons or extra accent colours.
- Use shadows on in-flow panels.
- Show pass or fail with colour alone.
- Nest panels inside panels.
