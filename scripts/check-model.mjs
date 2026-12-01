// Builds the whole robot without a browser and checks it. Run: npm run check-model
import * as THREE from 'three';
import { buildRobot } from '../src/model/robot.js';
import { anchors, PARTS } from '../src/model/part.js';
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
for (const S of ['R', 'L']) for (const j of ['J1', 'J2', 'J3', 'J4a', 'J4b', 'J5']) if (!names.has(`brg-${S}-${j}`)) errors.push(`no bearing brg-${S}-${j}`);
for (const p of PARTS.printed) if (![...names].some((n) => n === p.id || n.startsWith(`R-${p.id}`))) errors.push(`printed part ${p.id} not in model`);
for (const p of [...PARTS.bom].filter((r) => r.inModel && r.bracket && !r.bracket.includes('{')))
  if (!PARTS.printed.some((q) => q.bracket === p.bracket)) errors.push(`${p.id}: bracket ${p.bracket} not modelled`);

console.log(`parts ${names.size}, meshes ${meshes}, triangles ${Math.round(triangles)}, touch targets ${targets.children.length}/15, wall ${DIM.print.minWall} mm design minimum`);
if (warnings.length) console.log(`\nwarnings:\n  ${warnings.join('\n  ')}`);
if (targets.children.length !== 15) errors.push('touch target missing');
if (errors.length) {
  console.error(`\nERRORS:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('\nModel OK');
