// Prepares every exports/stl/*.stl for printing and slices it into exports/gcode/ with Anycubic Slicer Next's command line.
// Run: npm run export, then npm run slice, then npm run verify-gcode
// Printer: Anycubic Kobra 3 Max, 0.4 mm nozzle, 0.20 mm Standard, Anycubic PLA (profiles ship with the slicer).
// For each part: pick the axis-aligned face-down orientation with the least overhang, centre it on the bed,
// write it to exports/stl-print/, and slice it with automatic supports on.
// shortcut: only the six axis-aligned orientations are tried, so a part whose best face is slanted still needs
// supports. Upgrade by orienting by hand in the slicer for the parts verify-gcode warns about.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const SLICER_DIR = process.env.SLICER_DIR ?? 'C:/Users/brijb/Documents/AnycubicSlicerNext';
const exe = join(SLICER_DIR, 'AnycubicSlicerNext.exe');
const prof = join(SLICER_DIR, 'resources/profiles/Anycubic');
const machine = join(prof, 'machine/Anycubic Kobra 3 Max 0.4 nozzle.json');
const process_ = join(prof, 'process/0.20mm Standard @Anycubic Kobra 3 Max 0.4 nozzle.json');
const filament = join(prof, 'filament/Anycubic PLA @Anycubic Kobra 3 Max 0.4 nozzle.json');
for (const f of [exe, machine, process_, filament]) if (!existsSync(f)) throw new Error(`Missing ${f}. Set SLICER_DIR to the Anycubic Slicer Next folder.`);
const BED = { w: 426, d: 420 }; // from the machine profile's printable_area

const root = fileURLToPath(new URL('../exports/', import.meta.url));
const stlDir = join(root, 'stl');
const printDir = join(root, 'stl-print');
const outDir = join(root, 'gcode');
mkdirSync(printDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
// The slicer accepts one process file, so flatten the profile it inherits from and turn supports on in a copy.
const loadProfile = (n) => JSON.parse(readFileSync(join(prof, 'process', `${n}.json`), 'utf8'));
const chain = [];
for (let p = loadProfile('0.20mm Standard @Anycubic Kobra 3 Max 0.4 nozzle'); p; p = p.inherits ? loadProfile(p.inherits) : null) chain.unshift(p);
const merged = Object.assign({}, ...chain);
delete merged.inherits;
Object.assign(merged, { name: '0.20mm Standard supports @Kobra 3 Max', enable_support: '1', support_type: 'tree(auto)', support_threshold_angle: '40' });
const supportsProcess = join(outDir, '_process-supports.json');
writeFileSync(supportsProcess, JSON.stringify(merged, null, 1));
// only the parts that fail npm run check-strength on the stock 2 walls get 6; extra walls elsewhere just load the servos
const STRUCTURAL = /^[RL]-(j1-bracket|shoulder_|upperarm_|upperarm-lower_|wrist-yoke)/;
const strongProcess = join(outDir, '_process-structural.json');
writeFileSync(strongProcess, JSON.stringify({ ...merged, name: '0.20mm 6 walls @Kobra 3 Max', wall_loops: '6' }, null, 1));

// ---- STL helpers (binary STL, one Float32 triple per vertex)
const readStl = (file) => {
  const b = readFileSync(file);
  const n = b.readUInt32LE(80);
  const t = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) t[i * 9 + k] = b.readFloatLE(84 + i * 50 + 12 + k * 4); // 50 bytes per triangle: normal, 3 vertices, 2 spare
  return t;
};
// proper rotations (no mirroring) that bring each axis direction to face down (-Z)
const TURNS = [
  ([x, y, z]) => [x, y, z], // -Z already down
  ([x, y, z]) => [x, -y, -z], // +Z down
  ([x, y, z]) => [x, -z, y], // -Y down
  ([x, y, z]) => [x, z, -y], // +Y down
  ([x, y, z]) => [-z, y, x], // -X down
  ([x, y, z]) => [z, y, -x], // +X down
];
const tris = (t) => Array.from({ length: t.length / 9 }, (_, i) => [0, 1, 2].map((v) => [t[i * 9 + v * 3], t[i * 9 + v * 3 + 1], t[i * 9 + v * 3 + 2]]));
const normal = ([a, b, c]) => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n) || 1;
  return { n: n.map((c) => c / len), area: len / 2 };
};
function orient(t) {
  const all = tris(t);
  let best = null;
  TURNS.forEach((turn, idx) => {
    const m = all.map((tri) => tri.map(turn));
    let zmin = Infinity, zmax = -Infinity; // loops, not Math.min(...list): big meshes overflow the call stack
    for (const tri of m) for (const p of tri) { if (p[2] < zmin) zmin = p[2]; if (p[2] > zmax) zmax = p[2]; }
    let contact = 0, overhang = 0;
    for (const tri of m) {
      const { n, area } = normal(tri);
      if (n[2] > -0.7071) continue; // only faces looking down more than 45 degrees matter
      if (Math.max(tri[0][2], tri[1][2], tri[2][2]) <= zmin + 0.15) contact += area * -n[2];
      else overhang += area * -n[2];
    }
    const score = contact - 0.5 * overhang - 0.5 * (zmax - zmin); // a wide base matters most, then little overhang, then a low part
    if (!best || score > best.score) best = { idx, m, zmin, contact, overhang, score };
  });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const tri of best.m) for (const p of tri) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const dx = BED.w / 2 - (x0 + x1) / 2, dy = BED.d / 2 - (y0 + y1) / 2;
  const placed = best.m.map((tri) => tri.map((p) => [p[0] + dx, p[1] + dy, p[2] - best.zmin]));
  const buf = Buffer.alloc(84 + 50 * placed.length);
  buf.write('SignSense print-oriented STL', 0);
  buf.writeUInt32LE(placed.length, 80);
  placed.forEach((tri, i) => {
    const o = 84 + i * 50;
    normal(tri).n.forEach((c, k) => buf.writeFloatLE(c, o + k * 4));
    tri.forEach((p, v) => p.forEach((c, k) => buf.writeFloatLE(c, o + 12 + v * 12 + k * 4)));
  });
  return { buf, turn: best.idx, contact: best.contact, overhang: best.overhang };
}

const files = readdirSync(stlDir).filter((f) => f.endsWith('.stl') && (!process.env.ONLY || new RegExp(process.env.ONLY).test(f))); // ONLY=regex to slice a few parts
const workers = Number(process.env.WORKERS ?? 3);
const failed = [];
const notes = [];
let done = 0;

async function slice(file) {
  const name = file.replace(/\.stl$/, '');
  const tmp = join(outDir, `_tmp_${name}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const o = orient(readStl(join(stlDir, file)));
    writeFileSync(join(printDir, file), o.buf);
    notes.push(`${name}: face-down turn ${o.turn}, bed contact ${o.contact.toFixed(0)} mm², overhang ${o.overhang.toFixed(0)} mm²`);
    await run(exe, ['--slice', '0', '--arrange', '0', '--orient', '0', '--load-settings', `${machine};${STRUCTURAL.test(name) ? strongProcess : supportsProcess}`, '--load-filaments', filament, '--outputdir', tmp, join(printDir, file)], { timeout: 1800000, maxBuffer: 1 << 26 });
    const made = join(tmp, 'plate_1.gcode');
    if (!existsSync(made)) throw new Error('no plate_1.gcode written');
    renameSync(made, join(outDir, `${name}.gcode`));
  } catch (e) {
    failed.push(`${file}: ${String(e.message).split('\n')[0]}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    console.log(`${++done}/${files.length} ${file}`);
  }
}

const queue = [...files];
await Promise.all(Array.from({ length: workers }, async () => { while (queue.length) await slice(queue.shift()); }));
if (!process.env.ONLY) writeFileSync(join(root, 'ORIENTATION.txt'), `${notes.sort().join('\n')}\n`); // a partial run must not overwrite the full list
console.log(`sliced ${files.length - failed.length} of ${files.length}`);
for (const f of failed) console.log(`  FAILED ${f}`);
process.exitCode = failed.length ? 1 : 0;
