// Simple bounding volumes for "does the arm hit the head or torso?".
import * as THREE from 'three';
import { DIM, Y } from './dimensions.js';

const T = DIM.torso;
const HEAD = { c: new THREE.Vector3(0, Y.headCentre, T.z + DIM.head.zOffset - 6), r: new THREE.Vector3(68, 95, 80) };

function torsoSection(h) {
  const p = T.profile;
  if (h <= p[0][0]) return p[0];
  for (let i = 1; i < p.length; i++)
    if (h <= p[i][0]) {
      const k = (h - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
      return [h, p[i - 1][1] + k * (p[i][1] - p[i - 1][1]), p[i - 1][2] + k * (p[i][2] - p[i - 1][2])];
    }
  return p[p.length - 1];
}

/** How far (mm) a sphere of radius `r` at `p` sinks into the head, neck or torso. */
export function penetration(p, r) {
  let worst = 0;
  const { c, r: e } = HEAD;
  const k = Math.hypot((p.x - c.x) / (e.x + r), (p.y - c.y) / (e.y + r), (p.z - c.z) / (e.z + r));
  if (k < 1) worst = (1 - k) * (e.x + r);
  const neck = Math.hypot(p.x, p.z - T.z);
  if (p.y > Y.torsoTop && p.y < Y.torsoTop + 80) worst = Math.max(worst, 34 + r - neck);
  if (p.y > Y.baseTop - r && p.y < Y.torsoTop + r) {
    const h = THREE.MathUtils.clamp(p.y - Y.shellBottom, 0, 349);
    const [, a, b] = torsoSection(h);
    const n = T.squareness;
    const q = (Math.abs(p.x / (a + r)) ** n + Math.abs((p.z - T.z) / (b + r)) ** n) ** (1 / n);
    const above = Math.max(0, 1 - Math.max(0, p.y - Y.torsoTop) / r);
    if (q < 1) worst = Math.max(worst, (1 - q) * (b + r) * above);
  }
  if (p.y < Y.baseTop + r) worst = Math.max(worst, Y.baseTop + r - p.y);
  return worst;
}

/**
 * The arm as a handful of spheres [x, y, z, radius] in millimetres relative to `space`.
 * `skip` names the digit that is meant to touch, so its tip is left out. World matrices must be current.
 */
function spheres(arm, skip, space) {
  const out = [];
  const add = (node, x, y, z, r) => {
    const p = node.localToWorld(new THREE.Vector3(x, y, z));
    if (space) space.worldToLocal(p);
    out.push([p, r]);
  };
  for (const d of [120, 170, 215]) add(arm.j2, 0, -d, 0, 22);
  for (const [d, r] of [[45, 30], [75, 30], [105, 28]]) add(arm.j2, 0, -d, 0, r);
  for (const z of [-24, -2]) add(arm.j2, 0, -94, z, 18); // twist servo housing, long side front-to-back
  for (const d of [45, 90, 135, 180]) add(arm.j4, 0, -d, 0, 32);
  add(arm.hand, 0, -15, 0, 20);
  add(arm.hand, 14, -50, 0, 17);
  add(arm.hand, -18, -50, 0, 17);
  for (const f of arm.digits) {
    add(f.joints[1], 0, 0, 0, 7);
    if (f.name !== skip) {
      add(f.joints[2], 0, 0, 0, 6);
      add(f.tip, 0, 3, 0, 5);
    }
  }
  return out;
}

/**
 * Total sink depth of one posed arm. `skip` names the digit that is meant to touch.
 * World matrices must be current and in millimetres relative to `space`.
 */
export function armCollision(arm, skip, space) {
  return spheres(arm, skip, space).reduce((total, [p, r]) => total + Math.max(0, penetration(p, r) - 2), 0);
}

/**
 * Total overlap (mm) between two posed arms. Each arm's touching digit (`skipA`, `skipB`) is left out so
 * fingertips can meet; 4 mm of overlap is forgiven (2 mm in the body test above).
 */
export function armsCollision(a, b, skipA, skipB, space) {
  const sa = spheres(a, skipA, space);
  const sb = spheres(b, skipB, space);
  let total = 0;
  for (const [p, r] of sa) for (const [q, s] of sb) total += Math.max(0, r + s - p.distanceTo(q) - 4);
  return total;
}
