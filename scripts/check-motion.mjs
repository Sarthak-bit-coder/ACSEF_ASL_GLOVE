// Do the printed parts run into each other when the robot signs? Tests the real meshes, not the spheres the page uses.
// Every one-arm sign, fingerspelling and two-arm word, at its end pose and at five points on the way from rest.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildRobot } from '../src/model/robot.js';
import { REST, ARM_KEYS, LIMITS } from '../src/model/skeleton.js';
import { solve, solveBoth } from '../src/model/ik.js';
import { SIGNS, TWO_ARM, SHAPES, SPELL } from '../src/data/signs.js';

const { robot, arms, targets } = buildRobot();
for (const S of ['R', 'L']) arms[S].apply({ ...REST });
robot.updateMatrixWorld(true);
const NODES = ['j5', 'j4', 'j3', 'j2t', 'j2', 'j1'];
/** Which moving link a mesh rides on; parts on the same link cannot hit each other. */
const link = (o) => {
  for (let p = o; p; p = p.parent) for (const S of ['R', 'L']) for (const k of NODES) if (p === arms[S][k]) return S + k;
  return 'fixed';
};
const items = [];
robot.traverse((o) => {
  const p = o.userData.part;
  // fingers are left out: they are meant to touch, and curl against each other
  if (!o.isMesh || !p || !(p.printable || p.screws) || /phalanx|pulley/.test(p.id)) return;
  o.geometry.boundsTree ??= new MeshBVH(o.geometry);
  o.geometry.computeBoundingBox();
  items.push({ o, link: link(o), id: p.screws ? `${p.id}@${link(o)}` : p.id });
});
function clashes() {
  robot.updateMatrixWorld(true);
  const box = items.map((i) => i.o.geometry.boundingBox.clone().applyMatrix4(i.o.matrixWorld));
  const found = [];
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
    if (items[a].link === items[b].link || !box[a].intersectsBox(box[b])) continue;
    const m = items[a].o.matrixWorld.clone().invert().multiply(items[b].o.matrixWorld);
    if (items[a].o.geometry.boundsTree.intersectsGeometry(items[b].o.geometry, m)) found.push(`${items[a].id} x ${items[b].id}`);
  }
  return found;
}
const goal = (id) => {
  const t = targets.children.find((m) => m.userData.target.id === id).userData.target;
  return t.position.clone().addScaledVector(t.normal, 4);
};
const words = { fingerspelling: { R: { ...REST, ...SPELL } } };
const short = [];
const note = (word, r) => { if (!r.ok) short.push(`${word} ${r.distance.toFixed(0)} mm`); return { ...REST, ...r.pose }; };
for (const [w, s] of Object.entries(SIGNS)) words[w] = { R: note(w, solve(-1, goal(s.target), { digit: s.digit, hand: s.hand })) };
for (const [w, s] of Object.entries(TWO_ARM)) {
  const job = (x) => ({ id: x.target, target: goal(x.target), digit: x.digit, hand: SHAPES[x.shape] });
  const r = solveBoth({ '-1': job(s.right), 1: job(s.left) });
  words[w] = { R: note(`${w} (right)`, r[-1]), L: note(`${w} (left)`, r[1]) };
}
const end = new Map(), way = new Map();
for (const [w, pose] of Object.entries(words))
  for (let t = 1; t <= 6; t++) {
    for (const S of ['R', 'L']) arms[S].apply(Object.fromEntries(Object.entries(pose[S] ?? REST).map(([k, v]) => [k, REST[k] + ((v - REST[k]) * t) / 6])));
    for (const hit of clashes()) {
      const m = t === 6 ? end : way;
      if (!m.has(hit)) m.set(hit, new Set());
      m.get(hit).add(w);
    }
  }
const all = Object.values(words).flatMap((p) => Object.values(p));
console.log(`${Object.keys(words).length} words. Joint range used (limit): ${ARM_KEYS.map((k) => `${k} ${Math.min(...all.map((p) => p[k]))}..${Math.max(...all.map((p) => p[k]))} (${LIMITS[k].join('..')})`).join(', ')}`);
console.log(`Out of reach (more than 8 mm short): ${short.join(', ') || 'none'}`);
for (const [name, m] of [['at the end pose', end], ['on the way', way]]) {
  console.log(`Words with a clash ${name}: ${new Set([...m.values()].flatMap((s) => [...s])).size}`);
  for (const [hit, s] of [...m].sort((a, b) => b[1].size - a[1].size).slice(0, 12)) console.log(`  ${s.size}  ${hit}  (${[...s].slice(0, 6).join(', ')})`);
}
if (end.size || way.size || short.length) process.exitCode = 1;
