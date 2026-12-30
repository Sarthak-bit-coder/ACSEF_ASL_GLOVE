# SignSense Explorer: guide for coding agents

SignSense is a speech-to-ASL robot: two 6-joint arms with hands that sign what is said. This repo is its
design, not a built robot. It holds an interactive 3D model (Vite + three.js, no framework, no backend),
the data behind it (parts, wiring, sign library), the scripts that turn the model into print files, and a
Raspberry Pi bridge that can drive the servos. Nothing has been built or tested on hardware yet.

## Commands

Node 22 or newer.

| Command | Use |
|---|---|
| `npm run dev` | Bake geometry (about 10 s), then start Vite on :5173 |
| `npm run bake` | Re-bake only. **Required after any edit in `src/model/`**, or the page shows the old shapes |
| `npm run build` | Validate data, bake, build into `dist/` |
| `npm run check-data` | Validate `parts.json` and `wiring.json` |
| `npm run check-model` | Build the robot without a browser: leaks, bed size, counterbore floors, wiring anchors, brackets, bearings |
| `npm run check-motion` | Mesh-on-mesh clash test over every sign (about a minute). Exits 1 while any word still clashes or falls short. Run after changing arm or torso shape, joint limits or `collide.js` |
| `npm run check-strength` | Hand-calculated strength of printed parts, pins, screws, horn flanges, servo pockets |
| `npm run export` | Every printable part as STL, dimensions table, sign instructions, into `exports/` (about a minute) |
| `npm run export-print` | Print-ready STLs and `PRINT-LIST.md` in `exports/print/`. Exits 1 if a part does not fit both printers |
| `npm run slice` | Orient and slice `exports/stl/*.stl` with Anycubic Slicer Next (needs it installed) |
| `npm run verify-gcode` | Static check of the G-code against the STLs and printer limits |
| `node scripts/export-assembly.mjs` | Whole assembled robot as named OBJ files for Onshape. Deletes `exports/assembly/` first |
| `python3 robot/bridge.py --selftest` | Pi bridge packet maths. Dry run without `--live` |

Before calling model or data work done, run `check-data`, `check-model` and `build`. Run `check-strength`
after changing any printed structural part.

## Layout

- `src/data/parts.json`: every part (size, size source, status, cost, link) in `bom`, `printed` and `instances`. `wiring.json`: every wire. `signs.js`: the sign library, shapes and two-arm words.
- `src/model/dimensions.js`: all main proportions. `skeleton.js`: joint tree, limits, rest pose, shared by the model and the IK. `arm.js`, `hand.js`, `torso.js`, `head.js`, `brackets.js`, `servos.js`, `electronics.js`, `wires.js`: geometry. `ik.js`, `collide.js`: solving and checks.
- `src/ui/`: interface (parts list, wiring, checks, poses, search, export, explode). `src/main.js` wires it together.
- `scripts/`: bake, validation, export, slicing, strength. `robot/bridge.py`: Pi bridge.
- `exports/`: generated output. Regenerate it, do not hand-edit it.

## Conventions that are easy to get wrong

- Units are millimetres. +Y up, +Z front, robot right is −X. Onshape OBJ exports rotate to Z-up as (x, −z, y); import them with Units set to Millimeter.
- Arm joints: J1 about x, J2 about z (same position as J1), J2T about y, J3 about x, J4 about y, J5 about x. Right arm is the left arm mirrored (`scale.x = -1`). Bus chain per arm: 1 → 2 → 6 → 3 → 4 → 5.
- A printable part carries `userData.part.printable`. Bought parts and fasteners are tagged with a BOM id and layer `fastener`.
- Printed structural parts (`j1-bracket`, `shoulder`, `upperarm`, `upperarm-lower`, `wrist-yoke`) are sliced with 6 walls. The list lives in three places and must stay in step: `SIX_WALLS` in `scripts/check-strength.mjs` and `scripts/export-print.mjs`, and `STRUCTURAL` in `scripts/slice-all.mjs`.
- Print bed assumed 256 mm (Anycubic Kobra 3 Max). Each torso half is printed as four pieces to fit, glued and taped.
- Typed or spoken English goes through `toSigns()` in `src/data/english.js` (rules only). A new sign in `signs.js` is picked up automatically; add its synonyms and phrases there. `check-data` tests it.
- There is one live 3D view (`#viewport`). `dock()` in `src/main.js` moves it between the home page, the build guide and the 3D model tab; do not create a second renderer.
- J1 is keyed: a 20 mm spigot on the shoulder runs through a 6704 bearing and screws to the servo horn. The build guide tab (`src/ui/build.js`) lists parts and screws from the model; its step text is hand-written, so update it when assembly order changes.
- Hinge pins are M3 grub screws in a printed boss and pilot hole, not printed pins.
- Strength figures are hand calculations (allowable 12 MPa between PLA layers, safety factor 2), not finite elements and not tested. Say so when quoting them.
- Label every number as datasheet or approximate (`dimension_source` in `parts.json`). Never present an untested figure as measured.

## Safety

- `robot/bridge.py --live` drives real servos and has no authentication. Never run it for the user. `ZERO`, `DIR` and `FINGER_DEG` at its top are placeholders until the arm is built and calibrated.
- The page only reaches a robot when opened with `?robot=http://<pi>:8765`.

## Design

Dark engineering workbench, one teal accent for what is active; tokens in `DESIGN.md`, product intent in `PRODUCT.md`. Static site that must run on school Chromebooks (keep the low-power mode) and stay keyboard reachable with visible focus. Honest and calm tone: no hype in UI copy.

## Competition rules

This is a student science fair project (ACSEF, qualifying to ISEF). Keep suggestions inside the team's approved research plan; the title, plan and team are locked after 2027-02-01. Do not write or draft the research plan, abstract, poster, display items or citations: the team writes those. AI-written code must be cited and its prompts logged, so keep commits small and say plainly what was generated.
