// Builds the model without a browser and checks sizes and mesh integrity.
// Run: npm run check-model
import * as THREE from 'three';
import { buildBase } from '../src/model/base.js';
import { buildTorso } from '../src/model/torso.js';
import { buildHead, buildNeck } from '../src/model/head.js';
import { buildTouchTargets, touchTargets } from '../src/model/touchTargets.js';

/** Edges that are not shared by exactly two triangles (0 = watertight). */
function openEdges(g) {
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

function volume(g) {
  const p = g.attributes.position;
  const count = g.index ? g.index.count : p.count;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let i = 0; i < count; i += 3) {
    v.forEach((x, k) => x.fromBufferAttribute(p, g.index ? g.index.getX(i + k) : i + k));
    sum += v[0].dot(v[1].clone().cross(v[2])) / 6;
  }
  return sum;
}

const time = (label, fn) => {
  const t = performance.now();
  const r = fn();
  console.log(`${label.padEnd(6)} ${Math.round(performance.now() - t)} ms`);
  return r;
};
const base = time('base', buildBase);
const torso = time('torso', buildTorso);
const neck = time('neck', buildNeck);
const head = time('head', buildHead);
const robot = new THREE.Group();
robot.add(base, torso, neck, head);
robot.updateMatrixWorld(true);

let triangles = 0;
const leaky = [];
console.log('\npart            size x × y × z (mm)      tris   cm³(solid)  open edges');
robot.traverse((o) => {
  if (!o.isMesh) return;
  const g = o.geometry;
  const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
  triangles += n;
  if (!o.userData.part?.printable) return;
  if (openEdges(g)) leaky.push(o.name);
  const s = new THREE.Box3().setFromBufferAttribute(g.attributes.position).getSize(new THREE.Vector3());
  console.log(
    `${o.name.padEnd(15)} ${[s.x, s.y, s.z].map((v) => v.toFixed(1)).join(' × ').padEnd(24)} ${String(n).padStart(6)} ${(volume(g) / 1000).toFixed(0).padStart(8)} ${String(openEdges(g)).padStart(10)}`,
  );
});
const all = new THREE.Box3().setFromObject(robot);
console.log(`\ntriangles ${triangles}, bounds y ${all.min.y.toFixed(0)}..${all.max.y.toFixed(0)}, z ${all.min.z.toFixed(0)}..${all.max.z.toFixed(0)}`);

const markers = buildTouchTargets({ head, torso }).children;
console.log(`touch targets placed ${markers.length}/${touchTargets.length}`);
for (const m of markers) console.log(`  ${m.userData.target.id.padEnd(12)} ${m.position.toArray().map((v) => v.toFixed(0)).join(', ')}`);
if (leaky.length) console.error(`\nNOT watertight: ${leaky.join(', ')}`);
if (leaky.length || markers.length !== touchTargets.length) process.exit(1);
console.log('\nModel OK');
