# SignSense Explorer

Interactive 3D model of SignSense, a speech-to-ASL robot (ACSEF 2027). Work in progress, built in phases.

```bash
npm install
npm run dev         # local dev server
npm run build       # production build for Vercel
npm run check-data  # validate src/data/parts.json and wiring.json
npm run check-model # build the geometry headlessly; checks sizes and watertightness
```

`src/data/parts.json` is the single source of truth for every part (dimensions, status, cost, links).
`src/data/wiring.json` lists every wire. Dimensions marked `approx` must be measured before printing.

All proportions are in `src/model/dimensions.js` (millimetres). Robot right = -X.
