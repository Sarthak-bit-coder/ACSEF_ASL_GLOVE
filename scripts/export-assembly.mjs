// The whole robot, assembled: every part, screw, wire and tendon where it sits, as named OBJ objects
// (mm, Z up) in exports/assembly/, then a check for anything not touching the rest.
// Run: node scripts/export-assembly.mjs
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildRobot } from '../src/model/robot.js';
import { buildWires } from '../src/model/wires.js';

const out = new URL('../exports/assembly/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const { robot, arms } = buildRobot();
const wires = buildWires(robot);
for (const a of Object.values(arms)) a.update();
wires?.update?.();
robot.updateMatrixWorld(true);

// ---- collect world-space triangles per named part (touch-target markers are not hardware)
const parts = new Map();
const m = new THREE.Matrix4();
const inst = new THREE.Matrix4();
const v = new THREE.Vector3();
robot.traverse((o) => {
  if (!o.isMesh) return;
  let owner = null;
  for (let p = o; p && p !== robot; p = p.parent) {
    if (p.userData.target) return;
    if (!owner && p.userData.part) owner = p.userData.part.id;
  }
  const name = owner ?? (o.name || 'unnamed');
  const list = parts.get(name) ?? parts.set(name, []).get(name);
  const pos = o.geometry.attributes.position;
  const index = o.geometry.index;
  const n = index ? index.count : pos.count;
  for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
    if (o.isInstancedMesh) { o.getMatrixAt(k, inst); m.multiplyMatrices(o.matrixWorld, inst); } else m.copy(o.matrixWorld);
    for (let i = 0; i + 2 < n; i += 3) {
      list.push([0, 1, 2].map((c) => {
        v.fromBufferAttribute(pos, index ? index.getX(i + c) : i + c).applyMatrix4(m);
        return [v.x, -v.z, v.y]; // model is Y up
      }));
    }
  }
});

// ---- OBJ files, each small enough to upload
const LIMIT = 8e6;
let file = 1, base = 1, lines = [], bytes = 0;
const flush = () => {
  if (lines.length) writeFileSync(new URL(`signsense-assembly-${file++}.obj`, out), `${lines.join('\n')}\n`);
  lines = []; base = 1; bytes = 0;
};
for (const [name, tris] of parts) {
  const chunk = () => {
    const index = new Map(), verts = [], faces = [];
    for (const t of tris) {
      const f = t.map((p) => {
        const key = p.map((c) => +c.toFixed(1)).join(' ');
        if (!index.has(key)) { index.set(key, base + verts.length); verts.push(`v ${key}`); }
        return index.get(key);
      });
      if (new Set(f).size === 3) faces.push(`f ${f.join(' ')}`);
    }
    return { verts, faces, size: verts.reduce((s, l) => s + l.length + 1, 0) + faces.reduce((s, l) => s + l.length + 1, 0) };
  };
  let c = chunk();
  if (bytes && bytes + c.size > LIMIT) { flush(); c = chunk(); }
  lines.push(`o ${name}`);
  for (const l of c.verts) lines.push(l);
  for (const l of c.faces) lines.push(l);
  base += c.verts.length;
  bytes += c.size;
}
flush();

// ---- connectivity: sample every surface; two parts touch if samples come within about GAP mm
const GAP = 3;
const cells = new Map();
const parent = [...parts.keys()].map((_, i) => i);
const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
[...parts.values()].forEach((tris, id) => {
  for (const [a, b, c] of tris) {
    const s = Math.max(1, Math.ceil(Math.max(dist(a, b), dist(a, c), dist(b, c)) / GAP));
    for (let i = 0; i <= s; i++) for (let j = 0; i + j <= s; j++) {
      const key = [0, 1, 2].map((k) => Math.floor((a[k] + ((b[k] - a[k]) * i + (c[k] - a[k]) * j) / s) / GAP)).join(',');
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = new Set()));
      cell.add(id);
    }
  }
});
for (const [key, ids] of cells) {
  const [x, y, z] = key.split(',').map(Number);
  const first = ids.values().next().value;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
    for (const other of cells.get(`${x + dx},${y + dy},${z + dz}`) ?? []) parent[find(other)] = find(first);
}
const groups = new Map();
[...parts.keys()].forEach((name, i) => {
  const root = find(i);
  if (!groups.has(root)) groups.set(root, []);
  groups.get(root).push(name);
});
const sorted = [...groups.values()].sort((a, b) => b.length - a.length);
console.log(`${parts.size} named objects, ${file - 1} OBJ files, ${sorted.length} separate group(s); main group ${sorted[0].length}`);
for (const g of sorted.slice(1)) console.log(`  NOT CONNECTED: ${g.join(', ')}`);

// ---- printed shells again at fine precision: coarse rounding opens them and Onshape drops the open ones
const shell = [];
let next = 1;
robot.traverse((o) => {
  const part = o.userData.part;
  if (!o.isMesh || !part?.printable) return;
  let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
  for (const n of Object.keys(g.attributes)) if (n !== 'position') g.deleteAttribute(n);
  g = mergeVertices(g, 0.01);
  const p = g.attributes.position;
  shell.push(`o shell-${part.id}`);
  for (let i = 0; i < p.count; i++) shell.push(`v ${p.getX(i).toFixed(3)} ${(-p.getZ(i)).toFixed(3)} ${p.getY(i).toFixed(3)}`);
  for (let i = 0; i < g.index.count; i += 3) {
    const f = [0, 1, 2].map((k) => g.index.getX(i + k));
    if (new Set(f).size === 3) shell.push(`f ${f.map((x) => x + next).join(' ')}`);
  }
  next += p.count;
});
writeFileSync(new URL('signsense-printed-shells.obj', out), `${shell.join('\n')}\n`);
console.log('printed shells written');

// ---- the whole robot for Onshape as two sealed files: printed parts, and everything bought (servos, boards, wires, screws).
// Import both, then insert both at the origin of one assembly. Onshape reads neither zipped OBJ nor colours (.mtl).
const files = { printed: { obj: [], at: 1 }, bought: { obj: [], at: 1 } };
const used = new Map();
let capped = 0;
robot.traverse((o) => {
  if (!o.isMesh) return;
  let id = null;
  const file = files[o.userData.part?.printable ? 'printed' : 'bought'];
  const { obj } = file;
  for (let p = o; p && p !== robot; p = p.parent) {
    if (p.userData.target) return;
    id ??= p.userData.part?.id;
  }
  for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
    if (o.isInstancedMesh) { o.getMatrixAt(k, inst); m.multiplyMatrices(o.matrixWorld, inst); } else m.copy(o.matrixWorld);
    let g = o.geometry.clone().applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== 'position') g.deleteAttribute(n);
    const q = g.attributes.position;
    for (let i = 0; i < q.array.length; i++) q.array[i] = Math.round(q.array[i] * 100) / 100; // round first, so shared corners stay shared
    g = mergeVertices(g, 0.001);
    const name = id ?? (o.name || 'unnamed');
    used.set(name, (used.get(name) ?? 0) + 1);
    obj.push(`o ${name}${used.get(name) > 1 ? `-${used.get(name)}` : ''}`);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) obj.push(`v ${+p.getX(i).toFixed(2)} ${+(-p.getZ(i)).toFixed(2)} ${+p.getY(i).toFixed(2)}`);
    const next = new Map(); // directed edges still without a partner: they border a hole
    const flip = m.determinant() < 0; // mirrored arm: keep faces pointing outwards
    for (let i = 0; i < g.index.count; i += 3) {
      const f = [0, 1, 2].map((c) => g.index.getX(i + c));
      if (new Set(f).size < 3) continue;
      if (flip) f.reverse();
      obj.push(`f ${f.map((x) => x + file.at).join(' ')}`);
      f.forEach((a, c) => {
        const b = f[(c + 1) % 3];
        if (!next.delete(`${b},${a}`)) next.set(`${a},${b}`, [a, b]);
      });
    }
    // cap open ends (wire tubes), or Onshape drops the part
    const to = new Map([...next.values()]);
    while (to.size) {
      const loop = [];
      for (let a = to.keys().next().value, b; to.has(a); a = b) { b = to.get(a); to.delete(a); loop.push(a); }
      for (let i = 1; i + 1 < loop.length; i++) obj.push(`f ${loop[0] + file.at} ${loop[i + 1] + file.at} ${loop[i] + file.at}`);
      capped++;
    }
    file.at += p.count;
  }
});
for (const [name, { obj }] of Object.entries(files)) writeFileSync(new URL(`robot-${name}.obj`, out), `${obj.join('\n')}\n`);
console.log(`robot-printed.obj and robot-bought.obj: ${[...used.values()].reduce((a, b) => a + b, 0)} objects, ${capped} open ends capped`);
