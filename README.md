# SignSense Explorer

Interactive 3D model of SignSense, a speech-to-ASL robot (ACSEF 2027). A bench design: nothing has been built or tested yet.

## Run

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Open the address it prints. `npm run dev` first "bakes" the geometry (about 10 s) so the page loads fast.
**After editing anything in `src/model/`, restart it (or run `npm run bake`)**, otherwise the old shapes are shown.

| Command | What it does |
|---|---|
| `npm run build` | Bake, then build into `dist/` |
| `npm run preview` | Serve the built site |
| `npm run check-data` | Validate `parts.json` and `wiring.json` |
| `npm run check-model` | Build the robot without a browser: leaks, bed size, counterbore floors, wiring anchors, bracket links, bearings |

## Deploy to Vercel

Import the GitHub repo in Vercel. It detects Vite; build command `npm run build`, output folder `dist`. No settings or secrets needed.

## Use

- Drag to orbit, scroll to zoom. Click a part for details; double-click to isolate its assembly; Esc shows all.
- Ctrl+K / Cmd+K searches parts, brackets, wires and touch targets.
- Sidebar: camera views, X-ray, exploded view, layers, poses, inverse kinematics, reach check.
- Tabs: parts list (with STL zip export), wiring schematic, engineering checks.

## Voice to robot

Click **Speak** in the Poses panel (Chrome or Edge; the browser's speech service needs internet). The words you say are signed one after another: words in the library are signed, anything else is fingerspelled, and little words ASL drops ("the", "is", "to") are skipped. Typing a sentence in the box and pressing Sign it does the same. The 3D model always plays; it moves the real robot too when a bridge is attached.

On the Pi (Python 3, `pip install pyserial smbus2`, I2C enabled):

```bash
python3 robot/bridge.py --selftest   # checks the packet maths
python3 robot/bridge.py              # dry run: prints what it would send
python3 robot/bridge.py --live       # drives the servos
```

Open the page with `?robot=http://<pi-address>:8765`. Arm joints go to the ST3215 servos (IDs 1-6 right, 11-16 left) through the Waveshare driver; fingers go to the MG90S servos on the PCA9685 (channels 0-6 right, 8-14 left). The bridge has no password: use it on a trusted network only, and keep the e-stop in reach.

**Before `--live` on a built arm:** fill in `ZERO`, `DIR` and `FINGER_DEG` at the top of `robot/bridge.py`. They are placeholders (centre, positive direction, 20-160°) and the real values depend on how each horn is mounted. Test one joint at a time with the arm unloaded.

## Layout

- `src/data/parts.json` – every part: size, size source, status, cost, link. `wiring.json` – every wire.
- `src/model/dimensions.js` – all main proportions (mm). Robot right = −X.
- `src/model/skeleton.js` – joint tree, limits, rest pose (shared by the model and the IK).
- `src/model/` – geometry. `src/ui/` – interface.

## Known limits

- STLs are concept level; final CAD will be done in Fusion 360. Measure every bought part first (`approx` in the data).
- The torso halves (350 mm) are larger than a 256 mm print bed and need splitting.
- Each arm has a sixth bus servo, J2T (upper-arm twist, IDs 6 and 16). Without it the chest is out of reach. The bus chain on each arm is 1 → 2 → 6 → 3 → 4 → 5.
- J2T adds two ST3215 servos (≈ $61.98), raises shoulder torque and pushes the worst-case 12 V draw well past 29 A (see the Checks tab). Set a torque limit in the servo settings.
- The J2T servo pocket and the J3 elbow bracket only butt against the upper-arm tubes: add screws or merge them in Fusion.
- Cables crossing J2T and J4 need a slack loop, which the model does not show.
- Joint ranges in use: wrist bend ±90°, shoulder lift to −30°, elbow to 150°, twist ±90°.
- The J2 spring post has three anchor holes (y = 54, 68, 82 mm); the arm lug has one (y = −70 mm). The Checks tab uses the middle post hole, so its "spring removes X kg·cm" figure rose from the longer lever only. The spring force is still an unmeasured guess.
- A counterweight tail behind J2 does not fit: the pivot is 170 mm out and the torso is 150 mm half-width at that height, so a tail longer than about 20 mm hits the torso at 90° lift.
- Finger return springs are printed TPU bands (orange in the model), not bought springs. Only the J2 shoulder spring is steel: about 1.0 mm wire, 10 mm OD, 63 mm free length, 0.3 N/mm, max load 35 N or more, able to stretch 75 mm. That spec is a hand calculation, so measure the real rate before trusting the Checks tab.
- Purchase plan is for one arm first. The model still draws both arms; the left arm rows are marked "Needed for arm 2".
- The J1 support bearing sits on the output side of the servo, because a rear yoke cannot pass through the torso wall.
- Not tested on a Chromebook. On a Mac the model draws in about 450 draw calls; slower machines get a low-power mode.
- Wall thickness is only measured under screw counterbores, not everywhere.
- Collision checks use simple bounding shapes. Finger poses are approximate (no side-to-side finger servos).
