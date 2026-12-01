// Builds the whole robot without a browser and checks it. Run: npm run check-model
import * as THREE from 'three';
import { buildRobot } from '../src/model/robot.js';
import { anchors, PARTS, bake } from '../src/model/part.js';
import { SCREWS } from '../src/model/csg.js';
import { buildWires, WIRES } from '../src/model/wires.js';
import { DIM } from '../src/model/dimensions.js';

/** Edges not shared by two opposite triangles (0 = watertight). */
export function openEdges(g) {
  const p = g.attributes.position;
  const count = g.index ? g.index.count : p.count;
  const key = (i) => {
    const v = g.index ? g.index.getX(i) : i;
    return `${Math.round(p.getX(v) * 100)},${Math.round(p.getY(v) * 100)},${Math.round(p.getZ(v) * 100)}`;
  };
  const edges = new Map();
  for (let i = 0; i < count; i += 3) {
    const k = [key(i), key(i + 1), key(i + 2)];
    if (new Set(k).size < 3) continue;
    for (let e = 0; e < 3; e++) {
      const [a, b] = [k[e], k[(e + 1) % 3]];
      const id = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set(id, (edges.get(id) ?? 0) + (a < b ? 1 : -1));
    }
  }
  return [...edges.values()].filter((n) => n !== 0).length;
}

const t = performance.now();
const { robot, targets } = buildRobot();
buildWires(robot);
console.log(`built in ${((performance.now() - t) / 1000).toFixed(1)} s`);

const errors = [];
const warnings = [];
const seen = new Set();
const names = new Set();
const bed = 256;
let triangles = 0;
let meshes = 0;
robot.traverse((o) => {
  if (o.userData.part) names.add(o.userData.part.id);
  if (!o.isMesh) return;
  meshes++;
  const g = o.geometry;
  triangles += ((g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3) * (o.count ?? 1);
  const p = o.userData.part;
  if (!p?.printable || seen.has(g)) return;
  seen.add(g);
  const open = openEdges(g);
  if (open) warnings.push(`${p.id}: ${open} open edges`);
  const s = new THREE.Box3().setFromBufferAttribute(g.attributes.position).getSize(new THREE.Vector3()).toArray().sort((a, b) => b - a);
  if (s[0] > bed) warnings.push(`${p.id}: ${s.map((v) => v.toFixed(0)).join(' × ')} mm is larger than a ${bed} mm print bed`);
});
for (const i of PARTS.instances) if (!names.has(i.id)) errors.push(`no model for ${i.id}`);
for (const w of WIRES) for (const end of [w.from, w.to]) if (!anchors.has(end)) errors.push(`wire ${w.id}: no anchor ${end}`);
for (const S of ['R', 'L']) for (const j of ['J1', 'J2', 'J2Ta', 'J2Tb', 'J3', 'J4a', 'J4b', 'J5']) if (!names.has(`brg-${S}-${j}`)) errors.push(`no bearing brg-${S}-${j}`);
for (const p of PARTS.printed) if (![...names].some((n) => n === p.id || n.startsWith(`R-${p.id}`))) errors.push(`printed part ${p.id} not in model`);
for (const p of [...PARTS.bom].filter((r) => r.inModel && r.bracket && !r.bracket.includes('{')))
  if (!PARTS.printed.some((q) => q.bracket === p.bracket)) errors.push(`${p.id}: bracket ${p.bracket} not modelled`);

// every "held by" link must name a printed part that exists
const brackets = new Set();
robot.traverse((o) => o.userData.part?.printable && brackets.add(o.userData.part.bracket));
robot.traverse((o) => {
  const p = o.userData.part;
  if (p && !p.printable && p.bracket && !brackets.has(p.bracket)) errors.push(`${p.id}: bracket ${p.bracket} matches no printed part`);
});

// tray brackets must not run into each other
const trayBoxes = [];
robot.traverse((o) => o.name?.startsWith('br-') && o.userData.part?.printable && trayBoxes.push([o.name, new THREE.Box3().setFromObject(o).expandByScalar(-0.2)]));
trayBoxes.forEach(([n, b], i) => trayBoxes.slice(i + 1).forEach(([m, c]) => b.intersectsBox(c) && errors.push(`brackets ${n} and ${m} overlap`)));

// measured: material left under each counterbore (ray through the ring where the washer sits)
const ray = new THREE.Raycaster();
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
let seats = 0;
for (const [key, { geos, screws }] of bake) {
  const meshList = Object.values(geos).filter((g) => g?.isBufferGeometry).map((g) => new THREE.Mesh(g, material));
  for (const { size, at, dir, bore } of screws) {
    if (!bore) continue;
    const s = SCREWS[size];
    const d = new THREE.Vector3(...dir).normalize();
    const side = new THREE.Vector3(1, 0.31, 0.17).cross(d).normalize();
    const floors = [0, 1, 2, 3].map((k) => {
      const o = new THREE.Vector3(...at).addScaledVector(side.clone().applyAxisAngle(d, (k * Math.PI) / 2), (s.counterbore_dia + s.clearance_hole) / 4)
        .addScaledVector(d, s.counterbore_depth - 0.3);
      ray.set(o, d);
      const hits = ray.intersectObjects(meshList).map((h) => h.distance).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.02);
      return hits.length > 1 ? hits[1] - hits[0] : null;
    }).filter((v) => v !== null);
    if (!floors.length) continue;
    seats++;
    floors.sort((p, q) => p - q);
    const typical = floors[Math.floor(floors.length / 2)];
    if (typical < DIM.print.minWall - 0.05) warnings.push(`${key}: only ${typical.toFixed(1)} mm under an ${size} counterbore at ${at.map((v) => v.toFixed(0))}`);
  }
}

console.log(`parts ${names.size}, meshes ${meshes}, triangles ${Math.round(triangles)}, touch targets ${targets.children.length}/15`);
console.log(`counterbore floors measured: ${seats} (other wall thicknesses are not measured)`);
if (warnings.length) console.log(`\nwarnings:\n  ${warnings.join('\n  ')}`);
if (targets.children.length !== 15) errors.push('touch target missing');
if (errors.length) {
  console.error(`\nERRORS:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('\nModel OK');
