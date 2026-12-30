// Every printed part as an STL laid flat for the slicer, in one folder per assembly, checked against both printers.
// Run: npm run export-print. Writes exports/print/ and exports/print/PRINT-LIST.md (about a minute).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { buildRobot } from '../src/model/robot.js';
import { toSTL, fileName } from '../src/ui/export.js';
import { orient, readStl } from './orient.mjs';

// usable build volume in mm; 3 mm is kept free on every side for a brim
const PRINTERS = { 'Bambu Lab X1, P1, A1 (256 mm)': [256, 256, 256], 'Anycubic Kobra 3 Max (420 mm)': [420, 420, 500] };
const MARGIN = 3;
const SIX_WALLS = /^[RL]-(j1-bracket|shoulder$|upperarm$|upperarm-lower|wrist-yoke)/; // keep in step with check-strength.mjs
const out = new URL('../exports/print/', import.meta.url);
rmSync(out, { recursive: true, force: true });

const { robot } = buildRobot();
const rows = [];
robot.traverse((o) => {
  const m = o.userData.part;
  if (!m?.printable) return;
  const view = toSTL(o);
  const laid = orient(readStl(Buffer.from(view.buffer, view.byteOffset, view.byteLength)), { w: 256, d: 256 });
  const [x, y, z] = laid.size;
  const fits = Object.values(PRINTERS).map(([w, d, h]) => x + 2 * MARGIN <= w && y + 2 * MARGIN <= d && z <= h);
  const dir = `${m.assembly ?? 'other'}/`;
  mkdirSync(new URL(dir, out), { recursive: true });
  writeFileSync(new URL(dir + fileName(o), out), laid.buf);
  rows.push({ dir, file: fileName(o), name: m.name, size: laid.size.map((v) => v.toFixed(1)).join(' × '), fits, walls: SIX_WALLS.test(m.id) ? 6 : 'stock' });
});
if (new Set(rows.map((r) => r.dir + r.file)).size !== rows.length) throw new Error('two parts share a file name');

rows.sort((a, b) => (a.dir + a.file).localeCompare(b.dir + b.file));
writeFileSync(new URL('PRINT-LIST.md', out), ['# Print list', '',
  `${rows.length} files, one per part: print each once. Millimetres, laid flat, not sliced. Bought parts are not included.`,
  'Print one small part first and measure it. Nothing here has been test printed.', '',
  `| Folder | File | Part | Size X × Y × Z | Walls | ${Object.keys(PRINTERS).join(' | ')} |`, `|---|---|---|---|---|${'---|'.repeat(Object.keys(PRINTERS).length)}`,
  ...rows.map((r) => `| ${r.dir.slice(0, -1)} | ${r.file} | ${r.name} | ${r.size} | ${r.walls} | ${r.fits.map((f) => (f ? 'fits' : '**too big**')).join(' | ')} |`), ''].join('\n'));
const bad = rows.filter((r) => r.fits.includes(false));
console.log(`${rows.length} parts written to exports/print. Too big for a printer: ${bad.length}`);
for (const r of bad) console.log(`  ${r.file}: ${r.size}`);
process.exitCode = bad.length ? 1 : 0;
