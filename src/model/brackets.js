// Printed mounts, generated from the purchased part's dimensions plus clearance.
import * as THREE from 'three';
import { DIM } from './dimensions.js';
import { union, subtract, box, rod, screwCut, clean } from './csg.js';
import { PARTS } from './part.js';

const C = DIM.print.clearance;
const W = DIM.print.minWall;
const BEARINGS = PARTS.bom.find((p) => p.id === 'bearing-kit').dimensions_mm;

/** Matrix that places a servo: output axis along `axis`, body extending along `body`. */
export function servoMatrix(origin, axis, body) {
  const z = new THREE.Vector3(...axis);
  const x = new THREE.Vector3(...body).negate();
  return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(...origin);
}

/** Support-bearing seat cut: pocket from face `z0` towards +Z, plus clearance for the pin. */
export function bearingSeat(size, at, dir, through = 14) {
  const [bore, od, w] = BEARINGS[size];
  const o = new THREE.Vector3(...at);
  const d = new THREE.Vector3(...dir).normalize();
  const p = (t) => o.clone().addScaledVector(d, t).toArray();
  return union(rod(p(-1), p(w), (od + 0.1) / 2, 32), rod(p(-2), p(through), bore / 2 + 0.6, 24));
}

/**
 * ST3215 pocket in the servo's local frame: body inserts from the horn side,
 * M2 side screws in counterbores, cable slot at the connector end, and an
 * optional bearing seat in the back wall on the joint axis.
 */
export function servoPocket({ bearing = null } = {}) {
  const side = 4.8; // leaves 2.5 mm under an M2 counterbore after the 0.3 clearance
  const back = bearing ? BEARINGS[bearing][2] + 1.2 : W + 0.2;
  const rear = -32 - C - back;
  let g = box(-35 - W - C, 10.2 + W + C, -12.35 - side, 12.35 + side, rear, -6);
  g = subtract(g, box(-35 - C, 10.2 + C, -12.35 - C, 12.35 + C, -32 - C, 2));
  g = subtract(g, box(-45, -34, -10, 10, -30, -2)); // cable exit
  for (const x of [-27, 3])
    for (const s of [-1, 1]) g = subtract(g, screwCut('M2', [x, s * (12.35 + side), -16], [0, -s, 0], { length: side + 0.6 }));
  if (bearing) g = subtract(g, bearingSeat(bearing, [0, 0, rear], [0, 0, 1]));
  return g;
}

/** Move a local pocket (and the screws it logged) into its parent frame. */
export function placed(build, matrix, log) {
  const mark = log.length;
  const g = build();
  const n = new THREE.Matrix3().getNormalMatrix(matrix);
  for (const s of log.slice(mark)) {
    s.at = new THREE.Vector3(...s.at).applyMatrix4(matrix).toArray();
    s.dir = new THREE.Vector3(...s.dir).applyMatrix3(n).toArray();
  }
  return clean(g.applyMatrix4(matrix));
}

/** Plate with MG90S cut-outs; servos sit in it by their tabs. xs = servo centres. */
export function mgTray(xs, halfWidth, thickness = 2.8) {
  let g = box(-halfWidth, halfWidth, -20, 20, -thickness / 2, thickness / 2);
  for (const x of xs) {
    g = subtract(g, box(x - 6.1 - C, x + 6.1 + C, -11.4 - C, 11.4 + C, -5, 5));
    for (const y of [-13.75, 13.75]) g = subtract(g, rod([x, y, -5], [x, y, 5], 0.9, 12)); // M2 pilot
  }
  return g;
}
