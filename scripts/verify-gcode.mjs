// Checks every exports/gcode/*.gcode against its STL and the printer's limits, and writes exports/GCODE-REPORT.md.
// Run: npm run verify-gcode   (after npm run export and npm run slice)
// This is a static check of the file. It cannot tell you a part will print well: supports and orientation are not judged.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const root = new URL('../exports/', import.meta.url);
const PRINTER = { name: 'Anycubic Kobra 3 Max, 0.4 mm nozzle, Anycubic PLA', maxZ: 501, nozzle: [190, 250], bed: [45, 75], layer: 0.2 };

/** Size of an STL in mm, read from its vertices. */
function stlSize(buf) {
  const n = buf.readUInt32LE(80);
  if (buf.length !== 84 + 50 * n || n === 0) return null;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) {
    const c = buf.readFloatLE(84 + i * 50 + 12 + v * 12 + a * 4);
    if (c < lo[a]) lo[a] = c;
    if (c > hi[a]) hi[a] = c;
  }
  return hi.map((h, a) => h - lo[a]);
}

function check(name, gcode, size) {
  const problems = [];
  const lines = gcode.split(/\r?\n/);
  const bedMatch = /^; bed_shape = (.+)$/m.exec(gcode);
  const pts = bedMatch ? bedMatch[1].split(',').map((p) => p.split('x').map(Number)) : [];
  const W = Math.max(...pts.map((p) => p[0]));
  const D = Math.max(...pts.map((p) => p[1]));
  if (!bedMatch || !(W > 0 && D > 0)) problems.push('no bed_shape in file');

  let x = 0, y = 0, z = 0;
  let absolute = true, relativeE = false;
  let outside = 0, badNumber = 0, minZ = Infinity, maxZ = -Infinity, extrudeMoves = 0, firstExtrudeZ = null;
  let type = '';
  const ext = { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }; // part only: brim and skirt left out
  const first = { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }; // everything on the first layer
  let eTotal = 0, eRisky = 0, eSupport = 0; // extruded length: all, bridge/overhang wall, support material
  let heated = false, extrudedBeforeHeat = false;
  const nozzle = [], bed = [];
  let offAtEnd = { nozzle: false, bed: false, motors: false };
  for (const raw of lines) {
    if (raw.startsWith(';TYPE:')) type = raw.slice(6).trim();
    const line = raw.split(';')[0].trim();
    if (!line) continue;
    const cmd = line.split(/\s+/)[0];
    if (cmd === 'G90') absolute = true;
    else if (cmd === 'G91') absolute = false;
    else if (cmd === 'M83') relativeE = true;
    else if (cmd === 'M82') relativeE = false;
    else if (/^M(104|109)$/.test(cmd)) { const s = /S(-?[\d.]+)/.exec(line); if (s) { nozzle.push(+s[1]); if (+s[1] === 0) offAtEnd.nozzle = true; else { heated = true; offAtEnd.nozzle = false; } } }
    else if (/^M(140|190)$/.test(cmd)) { const s = /S(-?[\d.]+)/.exec(line); if (s) { bed.push(+s[1]); if (+s[1] === 0) offAtEnd.bed = true; else offAtEnd.bed = false; } }
    else if (cmd === 'G9111') { const b = /bedTemp=([\d.]+)/.exec(line), e = /extruderTemp=([\d.]+)/.exec(line); if (e) { nozzle.push(+e[1]); heated = true; } if (b) bed.push(+b[1]); }
    else if (cmd === 'M84') offAtEnd.motors = true;
    else if (/^G[0-3]$/.test(cmd)) {
      const w = {};
      for (const m of line.matchAll(/([XYZE])(-?[\d.]+(?:e-?\d+)?|nan|inf)/gi)) {
        const v = Number(m[2]);
        if (!Number.isFinite(v)) { badNumber++; continue; }
        w[m[1].toUpperCase()] = v;
      }
      if (!absolute) continue; // this slicer only uses G90; anything else is unexpected and reported below
      if ('X' in w) x = w.X;
      if ('Y' in w) y = w.Y;
      if ('Z' in w) z = w.Z;
      const extruding = 'E' in w && w.E > 0 && ('X' in w || 'Y' in w);
      if (extruding) {
        extrudeMoves++;
        if (firstExtrudeZ === null) firstExtrudeZ = z;
        if (!heated) extrudedBeforeHeat = true;
        if (x < -0.01 || x > W + 0.01 || y < -0.01 || y > D + 0.01) outside++;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        eTotal += w.E;
        if (type === 'Bridge' || type === 'Overhang wall') eRisky += w.E;
        if (/^Support/.test(type)) eSupport += w.E;
        if (!/^(Brim|Skirt|Custom|Support)/.test(type)) {
          ext.lo = [Math.min(ext.lo[0], x), Math.min(ext.lo[1], y)];
          ext.hi = [Math.max(ext.hi[0], x), Math.max(ext.hi[1], y)];
        }
        if (z <= PRINTER.layer + 0.01 && !/^Support/.test(type)) { // supports do not count as bed contact
          first.lo = [Math.min(first.lo[0], x), Math.min(first.lo[1], y)];
          first.hi = [Math.max(first.hi[0], x), Math.max(first.hi[1], y)];
        }
      }
      if (z < -0.01 || z > PRINTER.maxZ) outside++;
    }
  }
  if (!absolute) problems.push('ends in relative positioning (G91)');
  if (!relativeE) problems.push('extrusion is not relative (no M83)');
  if (badNumber) problems.push(`${badNumber} non-finite coordinates`);
  if (outside) problems.push(`${outside} moves outside the ${W} × ${D} × ${PRINTER.maxZ} mm build volume`);
  if (extrudeMoves < 10) problems.push('almost no extrusion');
  if (extrudedBeforeHeat) problems.push('extrudes before heating');
  const ts = nozzle.filter((t) => t > 0);
  if (!ts.length || ts.some((t) => t < PRINTER.nozzle[0] || t > PRINTER.nozzle[1])) problems.push(`nozzle temperatures ${[...new Set(nozzle)].join('/')} outside ${PRINTER.nozzle.join('-')} °C`);
  const bs = bed.filter((t) => t > 0);
  if (!bs.length || bs.some((t) => t < PRINTER.bed[0] || t > PRINTER.bed[1])) problems.push(`bed temperatures ${[...new Set(bed)].join('/')} outside ${PRINTER.bed.join('-')} °C`);
  if (!(offAtEnd.nozzle && offAtEnd.bed && offAtEnd.motors)) problems.push(`end of file: heaters/motors not all turned off (${JSON.stringify(offAtEnd)})`);
  if (firstExtrudeZ !== null && Math.abs(firstExtrudeZ - PRINTER.layer) > 0.05) problems.push(`first layer at Z ${firstExtrudeZ}, expected ${PRINTER.layer}`);

  // The printed footprint must match the STL (outer walls sit about half a line width inside it).
  const printed = [ext.hi[0] - ext.lo[0], ext.hi[1] - ext.lo[1]];
  if (size && Number.isFinite(printed[0])) {
    if (Math.abs(printed[0] - size[0]) > 1.5 || Math.abs(printed[1] - size[1]) > 1.5) problems.push(`printed footprint ${printed.map((v) => v.toFixed(1)).join(' × ')} differs from STL ${size[0].toFixed(1)} × ${size[1].toFixed(1)}`);
  }
  // Warnings: the file is valid but the part may not print without supports or a better orientation.
  const warnings = [];
  if (size && Number.isFinite(first.lo[0]) && size[2] > 10) {
    const contact = ((first.hi[0] - first.lo[0]) * (first.hi[1] - first.lo[1])) / (size[0] * size[1]);
    if (contact < 0.35) warnings.push(`first layer covers only ${(contact * 100).toFixed(0)}% of the footprint`);
  }
  if (eTotal > 0 && eRisky / eTotal > 0.08) warnings.push(`${((eRisky / eTotal) * 100).toFixed(0)}% of the plastic is bridge or overhang wall`);
  if (eTotal > 0 && eSupport / eTotal > 0.25) warnings.push(`${((eSupport / eTotal) * 100).toFixed(0)}% of the plastic is support`);
  if (maxZ > 150) warnings.push(`stands ${maxZ.toFixed(0)} mm tall`);
  const hours = Number(/^; print_time = (?:(\d+)d )?(?:(\d+)h )?/m.exec(gcode)?.slice(1).reduce((s, v, i) => s + Number(v ?? 0) * (i ? 1 : 24), 0));
  if (hours > 12) warnings.push(`prints for about ${hours} h in one go`);
  if (Number.isFinite(maxZ) && size && maxZ > size[2] + PRINTER.layer + 0.05) problems.push(`prints up to Z ${maxZ.toFixed(2)} but the part is ${size[2].toFixed(2)} mm tall`);
  const grams = /^; total filament used \[g\] = ([\d.]+)/m.exec(gcode)?.[1];
  const layers = /^; total layers count = (\d+)/m.exec(gcode)?.[1];
  const time = /^; print_time = (.+)$/m.exec(gcode)?.[1];
  const support = /^; enable_support = (\d)/m.exec(gcode)?.[1] === '1';
  return { name, problems, warnings, grams: grams ? +grams : null, layers: layers ? +layers : null, time: time ?? '?', support };
}

const stlDir = new URL(existsSync(new URL('stl-print/', root)) ? 'stl-print/' : 'stl/', root); // the print-oriented copies that were sliced
const gDir = new URL('gcode/', root);
if (!existsSync(gDir)) throw new Error('exports/gcode/ not found: run npm run slice first');
const stls = readdirSync(stlDir).filter((f) => f.endsWith('.stl'));
const results = [];
for (const f of stls) {
  const name = f.replace(/\.stl$/, '');
  const g = new URL(`${name}.gcode`, gDir);
  if (!existsSync(g)) { results.push({ name, problems: ['no G-code file'] }); continue; }
  const size = stlSize(readFileSync(new URL(f, stlDir)));
  results.push(check(name, readFileSync(g, 'utf8'), size));
}
const bad = results.filter((r) => r.problems.length);
const sum = (k) => results.reduce((s, r) => s + (r[k] ?? 0), 0);
const warned = results.filter((r) => !r.problems.length && r.warnings?.length);
const md = [`# G-code check: ${PRINTER.name}`, '',
  `${results.length - bad.length} of ${results.length} files pass every structural check. ${warned.length} of those carry a print-risk warning (see the last column). Total filament ${sum('grams').toFixed(0)} g.`, '',
  '**What this checks:** the file is complete and sane for this printer: every move inside the build volume, temperatures in range, heaters off at the end, first layer height, and the printed size matching the STL.',
  '**What it does not check:** that each part prints well. Parts are laid face-down by a simple rule (six axis-aligned orientations) and sliced with tree supports on, which the slicer places itself. Parts with a warning below, such as tall shells with little bed contact, need to be oriented by hand in the slicer. Print one small test part before committing to the long ones.', '',
  '| Part | Layers | Filament (g) | Print time | File check | Print risk |', '|---|---|---|---|---|---|'];
for (const r of results) md.push(`| ${r.name} | ${r.layers ?? '-'} | ${r.grams ?? '-'} | ${r.time ?? '-'} | ${r.problems.length ? `FAIL: ${r.problems.join('; ')}` : 'pass'} | ${r.warnings?.length ? `WARN: ${r.warnings.join('; ')}` : 'ok'} |`);
writeFileSync(new URL('GCODE-REPORT.md', root), `${md.join('\n')}\n`);
console.log(`${results.length - bad.length} of ${results.length} pass the file checks; ${warned.length} of those have a print-risk warning. Report: exports/GCODE-REPORT.md`);
for (const r of bad) console.log(`  FAIL ${r.name}: ${r.problems.join('; ')}`);
for (const r of warned) console.log(`  WARN ${r.name}: ${r.warnings.join('; ')}`);
process.exitCode = bad.length ? 1 : 0;
