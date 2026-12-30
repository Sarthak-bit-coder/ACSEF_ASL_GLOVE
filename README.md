# SignSense Explorer

**An interactive 3D design of a robot that listens and signs ASL.**

![Node 22+](https://img.shields.io/badge/node-22%2B-3c873a) ![three.js](https://img.shields.io/badge/three.js-0.187-black) ![Vite](https://img.shields.io/badge/vite-8-646cff) ![status: bench design](https://img.shields.io/badge/status-bench%20design-e8743b)

SignSense turns speech into American Sign Language with two six-joint arms and jointed hands. This repo is its
design: a browser model you can orbit, take apart and check, plus the files to print it and the code to drive it.
Built for ACSEF 2027.

**Live demo: [signsense-explorer.vercel.app](https://signsense-explorer.vercel.app)**

> **Status: bench design.** Nothing has been built or tested on hardware yet. Every number in the model is
> labelled as datasheet or approximate, and the engineering checks are hand calculations, not test results.

## What you can do with it

- **Inspect the robot.** Orbit, zoom, click any part for its size, source, cost and link, double-click to isolate an assembly, X-ray and exploded views, layers, search with <kbd>Ctrl</kbd>+<kbd>K</kbd>.
- **Watch it sign.** A library of letters and words, including two-arm words. Type a sentence or press **Speak** and it signs word by word, fingerspelling anything not in the library and skipping the small words ASL drops.
- **Check the engineering.** Reach, collisions, shoulder torque, power draw, print size, wall thickness and a strength check of every printed structural part.
- **Plan the build.** Parts list with costs and an STL zip, a wiring schematic with every wire, step-by-step sign instructions.
- **Print it.** One command exports every printable part, orients and slices it, and checks the G-code.
- **Drive it.** A Raspberry Pi bridge sends the same poses to the real servos once the arm exists.

## Quick start

Needs Node 22 or newer.

```bash
git clone https://github.com/Sarthak-bit-coder/ACSEF_ASL_GLOVE.git
cd ACSEF_ASL_GLOVE
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173). The first start "bakes" the geometry for about 10 seconds so the page loads fast.
**After editing anything in `src/model/`, restart it or run `npm run bake`**, otherwise the old shapes are shown.

The **Build guide** tab walks through assembling the first arm in 13 steps. Each step shows its CAD in 3D next to the printed parts, bought parts, screws and wires. Link straight to it with `#build`.

## Using the explorer

| Do this | To get this |
|---|---|
| Drag, scroll | Orbit and zoom |
| Click a part | Details panel |
| Double-click, then <kbd>Esc</kbd> | Isolate an assembly, show everything again |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> | Search parts, brackets, wires, touch targets |
| Sidebar | Camera views, X-ray, exploded view, layers, poses, inverse kinematics, reach check |
| Tabs | Home page with the live robot, 3D model, build guide, parts list (with STL zip export), wiring, engineering checks |

### Voice to robot

Click **Speak** in the Poses panel (Chrome or Edge; the browser's speech service needs internet), or type a sentence and press **Sign it**.
The 3D model always plays, and it moves the real robot too when a bridge is attached.

## From model to printed parts

```mermaid
flowchart LR
  A[src/model + parts.json] -->|npm run export| B[exports/stl]
  B -->|npm run slice| C[exports/gcode]
  C -->|npm run verify-gcode| D[GCODE-REPORT.md]
  A -->|npm run check-strength| E[strength report]
  A -->|export-assembly.mjs| F[OBJ for Onshape]
```

Printer assumed: Anycubic Kobra 3 Max, 0.4 mm nozzle, 0.20 mm layers, PLA, 256 mm usable bed. `npm run slice` needs Anycubic Slicer Next installed.
Structural parts (J1 bracket, shoulder, both upper-arm tubes, wrist yoke) are sliced with 6 walls; the rest use the stock profile.
`verify-gcode` is a static check: it cannot tell you a part will print well, so read its warnings about supports and first-layer contact.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Bake, then start the dev server |
| `npm run build` | Validate data, bake, build into `dist/` |
| `npm run preview` | Serve the built site |
| `npm run bake` | Re-bake geometry only |
| `npm run check-data` | Validate `parts.json` and `wiring.json` |
| `npm run check-model` | Build the robot headless: leaks, bed size, counterbore floors, wiring anchors, brackets, bearings |
| `npm run check-motion` | Moves the real part shapes through every sign; lists words that clash or fall short |
| `npm run check-strength` | Beam, pin, screw, horn and servo-pocket strength; flags anything under a safety factor of 2 |
| `npm run export-print` | Every printed part laid flat as an STL into `exports/print/`, one folder per assembly, checked against a 256 mm Bambu bed and the Kobra 3 Max |
| `npm run export` | Every printable part as STL, a dimensions table and sign instructions into `exports/` |
| `npm run slice` | Orient and slice every STL |
| `npm run verify-gcode` | Check the G-code against the STLs and printer limits |
| `node scripts/export-assembly.mjs` | Whole assembled robot as named OBJ files (import into Onshape with Units set to Millimeter) |

## Driving the real robot

On the Raspberry Pi (Python 3, I2C enabled, `pip install pyserial smbus2`):

```bash
python3 robot/bridge.py --selftest   # checks the packet maths
python3 robot/bridge.py              # dry run: prints what it would send
python3 robot/bridge.py --live       # drives the servos
```

Open the page with `?robot=http://<pi-address>:8765`. Arm joints go to ST3215 bus servos (IDs 1-6 right, 11-16 left) through the Waveshare driver; fingers go to MG90S servos on a PCA9685 (channels 0-6 right, 8-14 left).

> **Before `--live` on a built arm:** fill in `ZERO`, `DIR` and `FINGER_DEG` at the top of `robot/bridge.py`. They are placeholders. Test one joint at a time with the arm unloaded.
> The bridge has no password: use it on a trusted network only, and keep the emergency stop in reach.

## Project layout

```
src/data/        parts.json (every part), wiring.json (every wire), signs.js (sign library)
src/model/       geometry: dimensions.js, skeleton.js, arm.js, hand.js, torso.js, head.js, ik.js, collide.js ...
src/ui/          interface: parts list, wiring, checks, poses, search, export
scripts/         bake, validation, export, slicing, strength, G-code check
robot/bridge.py  Raspberry Pi servo bridge
exports/         generated STLs, G-code, reports (regenerate, don't hand-edit)
DESIGN.md        visual design tokens      PRODUCT.md   what the tool is for
AGENTS.md        guide for coding agents   CLAUDE.md    imports AGENTS.md
```

Units are millimetres; +Y up, +Z front, robot right is −X.

## Deploy

Import the GitHub repo in Vercel. It detects Vite: build command `npm run build`, output `dist`. No settings or secrets needed.

## Known limits

- STLs are concept level; final CAD is being done in Onshape. Measure every bought part first (`approx` in the data).
- Each torso half prints as four pieces (to fit a 256 mm bed), glued and taped inside. The glue seams are not strength checked.
- Each arm has a sixth bus servo, J2T (upper-arm twist, IDs 6 and 16). Without it the chest is out of reach. The bus chain on each arm is 1 → 2 → 6 → 3 → 4 → 5.
- J2T adds two ST3215 servos (about $61.98), raises shoulder torque and pushes the worst-case 12 V draw well past 29 A (see the Checks tab). Set a torque limit in the servo settings.
- The J2T pocket and J3 bracket plug into the upper-arm tubes with two M3 cross screws each. Untested.
- Cables crossing J2T and J4 need a slack loop, which the model does not show.
- Joint ranges in use: wrist bend ±90°, shoulder lift −30° to 125°, elbow to 126° (the brackets touch at 129°), twist ±90°. `npm run check-motion` tests the real part shapes in every sign and lists the words that still clash or fall short.
- The J2 spring post has three anchor holes (y = 54, 68, 82 mm); the arm lug has one (y = −70 mm). The Checks tab uses the middle post hole. The spring force is still an unmeasured guess.
- A counterweight tail behind J2 does not fit: a tail longer than about 20 mm hits the torso at 90° lift.
- Finger return springs are printed TPU bands, not bought springs. Only the J2 shoulder spring is steel: about 1.0 mm wire, 10 mm OD, 63 mm free length, 0.3 N/mm, max load 35 N or more, able to stretch 75 mm. That spec is a hand calculation; measure the real rate before trusting the Checks tab.
- Strength checks assume 12 MPa between PLA layers and a safety factor of 2. They are hand calculations, not finite elements, and nothing has been load tested.
- Purchase plan is for one arm first. The model still draws both arms; left-arm rows are marked "Needed for arm 2".
- J1 uses a 6704 bearing (not in the bearing kit) on the output side of the servo, because a rear yoke cannot pass through the torso wall. Its screw positions assume an approximate horn hole pattern.
- Not tested on a Chromebook. On a Mac the model draws in about 450 draw calls; slower machines get a low-power mode.
- Wall thickness is only measured under screw counterbores, not everywhere.
- Collision checks use simple bounding shapes. Finger poses are approximate (no side-to-side finger servos).

## Credits and AI assistance

Design, parts choices and the research are the team's. Some of the code in this repo was written with an AI coding assistant
(Claude Code), which the science fair rules require the team to cite and keep a prompt log for. The research plan, abstract and poster are written by the team.
