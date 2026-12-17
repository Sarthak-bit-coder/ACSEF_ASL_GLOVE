// Can the printed parts carry what the servos put into them? Run: npm run check-strength
// Hand calculation (beam sections cut from the real geometry, pins, screws), not finite elements.
// Design load: a joint passes at most its servo's stall torque about its own axis (arm jammed against something);
// in directions no servo drives, the gravity moment.
import * as THREE from 'three';
import { buildRobot } from '../src/model/robot.js';
import { PARTS } from '../src/model/part.js';
import { volumeMm3 } from '../src/ui/checks.js';

const ALLOW = 12; // MPa, assumed PLA strength between layers to design against
const NEED = 2; // safety factor required
const WALLS = { '2 walls (stock)': 0.87, '4 walls': 1.77, '6 walls': 2.67, solid: 99 };
const SIX_WALLS = ['j1-bracket', 'shoulder', 'upperarm', 'wrist-yoke']; // keep in step with STRUCTURAL in slice-all.mjs
const bom = (id) => PARTS.bom.find((r) => r.id === id);
const STALL = bom('st3215').electrical.stall_torque_kgcm * 0.0981; // N·m

const { robot, arms } = buildRobot();
const arm = arms.R;

// ---- worst gravity torque about each arm joint, solid prints, over a grid of poses
const items = [];
robot.updateMatrixWorld(true);
arm.root.traverse((o) => {
  const m = o.userData.part;
  if (!m || o === arm.root) return;
  let grams = 0;
  if (m.printable) grams = (volumeMm3(o.geometry) / 1000) * bom('pla').material.density_g_cm3;
  else if (m.bom?.startsWith('st3215')) grams = 69;
  else if (m.bom?.startsWith('mg90s')) grams = bom('mg90s').dimensions_mm.mass_g;
  else if (m.bom === 'bearing-kit') grams = 4;
  else if (m.bom === 'screw-kit') grams = 0.7 * (m.count ?? 1);
  if (!grams) return;
  items.push({ o, grams, local: o.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())) });
});
const below = (node, o) => { for (let p = o; p; p = p.parent) if (p === node) return true; return false; };
const JOINTS = { J1: [arm.j1, 'x'], J2: [arm.j2, 'z'], J2T: [arm.j2t, 'y'], J3: [arm.j3, 'x'], J4: [arm.j4, 'y'], J5: [arm.j5, 'x'] };
const carried = Object.fromEntries(Object.entries(JOINTS).map(([k, [n]]) => [k, items.filter((i) => below(n, i.o))]));
const torque = Object.fromEntries(Object.keys(JOINTS).map((k) => [k, 0]));
const bending = { ...torque }; // gravity moment about the joint in any direction (what a support has to hold)
const [at, pivot, axis] = [0, 1, 2].map(() => new THREE.Vector3());
const range = (a, b, s) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
for (const J1 of range(-40, 170, 30)) for (const J2 of range(-30, 150, 15)) for (const J2T of [-90, 0, 90]) for (const J3 of range(0, 150, 30)) {
  arm.apply({ J1, J2, J2T, J3, J4: 0, J5: 0 });
  robot.updateMatrixWorld(true);
  for (const [k, [node, a]] of Object.entries(JOINTS)) {
    pivot.setFromMatrixPosition(node.matrixWorld);
    axis.set(a === 'x' ? 1 : 0, a === 'y' ? 1 : 0, a === 'z' ? 1 : 0).transformDirection(node.matrixWorld);
    let mx = 0, mz = 0;
    for (const i of carried[k]) {
      at.copy(i.local).applyMatrix4(i.o.matrixWorld).sub(pivot);
      mx += i.grams * at.z; // gravity is -Y
      mz -= i.grams * at.x;
    }
    const toNm = 9.81e-6;
    torque[k] = Math.max(torque[k], Math.abs(mx * axis.x + mz * axis.z) * toNm);
    bending[k] = Math.max(bending[k], Math.hypot(mx, mz) * toNm);
  }
}

// ---- cross sections of the printed geometry
const STEP = 0.25;
function section(g, cut, c) {
  const p = g.attributes.position, idx = g.index;
  const [u, v] = [0, 1, 2].filter((k) => k !== cut);
  const segs = [];
  const n = idx ? idx.count : p.count;
  for (let i = 0; i < n; i += 3) {
    const t = [0, 1, 2].map((k) => { const j = idx ? idx.getX(i + k) : i + k; return [p.getX(j), p.getY(j), p.getZ(j)]; });
    const hit = [];
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3];
      if ((a[cut] < c) !== (b[cut] < c)) { const f = (c - a[cut]) / (b[cut] - a[cut]); hit.push([a[u] + (b[u] - a[u]) * f, a[v] + (b[v] - a[v]) * f]); }
    }
    if (hit.length === 2) segs.push(hit);
  }
  if (!segs.length) return null;
  const us = segs.flat().map((q) => q[0]), vs = segs.flat().map((q) => q[1]);
  const u0 = Math.min(...us) - STEP, v0 = Math.min(...vs) - STEP;
  const w = Math.ceil((Math.max(...us) - u0) / STEP) + 2, h = Math.ceil((Math.max(...vs) - v0) / STEP) + 2;
  const fill = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const line = v0 + (y + 0.5) * STEP;
    const xs = [];
    for (const [a, b] of segs) if ((a[1] < line) !== (b[1] < line)) xs.push(a[0] + ((b[0] - a[0]) * (line - a[1])) / (b[1] - a[1]));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.ceil((xs[k] - u0) / STEP - 0.5)); x < w && u0 + (x + 0.5) * STEP <= xs[k + 1]; x++) fill[y * w + x] = 1;
  }
  return { fill, w, h };
}

/** Section moduli (mm³) about the two in-plane axes. Separate islands bend together: they share by stiffness. */
function moduli({ fill, w, h }, wall) {
  let keep = fill;
  const r = Math.round(wall / STEP);
  if (r < 100) {
    keep = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!fill[y * w + x]) continue;
      let edge = false;
      for (let dy = -r; dy <= r && !edge; dy++) for (let dx = -r; dx <= r; dx++)
        if (dx * dx + dy * dy <= r * r && !fill[(y + dy) * w + x + dx]) { edge = true; break; }
      if (edge) keep[y * w + x] = 1;
    }
  }
  const seen = new Uint8Array(w * h);
  const stiff = [0, 0], reach = [0, 0]; // about the first and about the second in-plane axis
  for (let s = 0; s < w * h; s++) {
    if (!fill[s] || seen[s]) continue;
    const island = [s], cells = [];
    seen[s] = 1;
    while (island.length) {
      const c = island.pop();
      if (keep[c]) cells.push([(c % w) * STEP, Math.floor(c / w) * STEP]);
      for (const d of [1, -1, w, -w]) if (fill[c + d] && !seen[c + d]) { seen[c + d] = 1; island.push(c + d); }
    }
    if (cells.length < 40) continue;
    for (const k of [0, 1]) {
      const n = 1 - k; // distance from the neutral axis is measured along the other coordinate
      const mean = cells.reduce((a, c) => a + c[n], 0) / cells.length;
      let I = 0, far = 0;
      for (const c of cells) { I += (c[n] - mean) ** 2; far = Math.max(far, Math.abs(c[n] - mean)); }
      stiff[k] += I * STEP * STEP;
      reach[k] = Math.max(reach[k], far + STEP / 2);
    }
  }
  return stiff.map((I, k) => (reach[k] ? I / reach[k] : 0));
}

// part, cut axis (0 = x, 1 = y), stretch between its attachments, and the moment (N·m) about each of the two other
// axes (x cut: about y, z; y cut: about x, z). S = a servo drives that way, a number = gravity only.
const S = STALL;
const PATHS = [
  ['j1-bracket', 0, -46, -34, [S, S]], // everything the arm does passes through this to the torso
  ['shoulder', 0, -23, -17, [S, S]], // J1 hub: J2 moment and arm weight
  ['upperarm', 1, -79, -10, [S, S]], // J1 about x, J2 about z
  ['j2t-bracket', 1, -105, -86, [S, S]],
  ['upperarm-lower', 1, -190, -124, [S, S]],
  ['j3-bracket', 1, -222, -215, [S, bending.J3]],
  ['forearm-yoke', 1, -70, -10, [S, bending.J3]], // elbow drives about x
  ['wrist-bracket', 1, -196, -175, [S, bending.J4]],
  ['wrist-yoke', 1, -20, -5, [S, bending.J5]], // wrist bend drives about x
];
const geometry = new Map();
arm.root.traverse((o) => { if (o.userData.part?.printable) geometry.set(o.userData.part.id.replace(/^[RL]-/, ''), o.geometry); });
const rows = [];
for (const [name, cut, a, b, moments] of PATHS) {
  const g = geometry.get(name);
  if (!g) throw new Error(`no printed part ${name}`);
  const stress = Object.values(WALLS).map(() => 0);
  let weakest = '';
  let top = 0;
  for (let c = a + 0.11; c <= b; c += 3) {
    const sec = section(g, cut, c);
    if (!sec) continue;
    Object.values(WALLS).forEach((t, i) => {
      moduli(sec, t).forEach((z, k) => {
        if (!z) return;
        const mpa = (moments[k] * 1000) / z;
        stress[i] = Math.max(stress[i], mpa);
        if (i === 2 && mpa > top) { top = mpa; weakest = `about ${'xyz'.replace('xyz'[cut], '')[k]} at ${'xy'[cut]}=${c.toFixed(0)}`; }
      });
    });
  }
  rows.push({ part: name, check: `bending ${weakest}`, stress });
}

// ---- pins, screws and spring holes (independent of wall count)
const roller = (joint, radius) => (bending[joint] * 1000) / radius; // N on one support roller
const same = (part, check, mpa) => rows.push({ part, check, stress: Array(4).fill(mpa) });
const CRUSH = 30 / ALLOW; // compression allows 30 MPa, far more than tension across layers
const pin = (name, force, dia, overhang) => rows.push({ part: name, check: `ø${dia} printed pin, ${force.toFixed(0)} N`, stress: Array(4).fill((force * overhang) / ((Math.PI * dia ** 3) / 32)) });
const has = (name, box) => {
  const p = geometry.get(name).attributes.position;
  for (let i = 0; i < p.count; i++) if (box.containsPoint(at.fromBufferAttribute(p, i))) return true;
  return false;
};
const tip = (x, y, z) => new THREE.Box3(new THREE.Vector3(x - 1.5, y - 0.5, z - 1.5), new THREE.Vector3(x + 1.5, y + 0.5, z + 1.5));
if (has('j2t-bracket', tip(26, -122.8, 0))) pin('j2t-bracket', roller('J2T', 26), 2.9, 4);
if (has('forearm-yoke', tip(0, -86.5, 35))) pin('forearm-yoke', roller('J4', 35), 2.9, 4);
// steel M3 grub screw (core ø2.4, 45H ≈ 900 MPa) and the plastic it sits in, e mm below the hole mouth, L mm engaged
for (const [part, joint, radius, e, L] of [['j2t-bracket', 'J2T', 26, 2, 12], ['forearm-yoke', 'J4', 35, 2.5, 11]]) {
  const F = roller(joint, radius);
  same(part, `M3 pin bending, ${F.toFixed(0)} N (steel)`, (F * (e + 1)) / ((Math.PI * 2.4 ** 3) / 32) / (450 / ALLOW));
  same(part, `M3 pin crushing its hole`, ((F / (3 * L)) * (4 + (6 * e) / L)) / CRUSH);
}
same('horn flanges', '4 × M3 in shear at 7 mm radius, stall', (STALL * 1000) / (4 * 7) / (3 * 5) / CRUSH);
same('servo pockets', 'M2 side screws crushing PLA, stall', (STALL * 1000) / 30 / 2 / (2 * 2.5) / CRUSH);
same('j1-bracket', 'torsion through 2.4 mm pocket walls', (STALL * 1000) / (2 * 900 * 2.4));
same('J2 spring posts', '27 N spring through ø2.8 hole', 27 / (2 * 1.1 * 8));
// M5 bolt clamps the J1 coupler to the shoulder hub: friction is all that carries J1 torque
const slip = 0.3 * 500 * 0.008; // N·m: friction 0.3, 500 N clamp PLA can hold, 8 mm radius

console.log(`Servo stall ${STALL.toFixed(2)} N·m. Allowable ${ALLOW} MPa, safety factor needed ${NEED}.\n`);
console.log('Worst gravity torque per joint (solid prints), kg·cm, against 30 stall:');
console.log(`  ${Object.entries(torque).map(([k, v]) => `${k} ${(v / 0.0981).toFixed(1)}`).join('  ')}`);
console.log('Moment on each joint in any direction (supports / shaft), N·m:');
console.log(`  ${Object.entries(bending).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  ')}`);
console.log(`\n${'part'.padEnd(17)}${'check'.padEnd(40)}safety factor: ${Object.keys(WALLS).join(' | ')}`);
let weak = 0;
for (const r of rows) {
  const sf = r.stress.map((s) => ALLOW / s);
  const low = sf[SIX_WALLS.includes(r.part) ? 2 : 0] < NEED - 0.05; // the wall count it is actually sliced with
  if (low) weak++;
  console.log(`${r.part.padEnd(17)}${r.check.padEnd(40)}${sf.map((v) => v.toFixed(1).padStart(8)).join('')}${low ? '  WEAK as sliced' : ''}`);
}
console.log(`\nJ1 axle: friction grip about ${slip.toFixed(1)} N·m against ${STALL.toFixed(1)} N·m stall${slip < STALL ? ' — SLIPS, needs a keyed joint' : ''}`);
console.log(`${weak} printed item(s) under the safety factor as sliced`);
