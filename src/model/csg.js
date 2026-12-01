import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg/src/index.js'; // ESM entry, so Node checks share one copy of three
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import parts from '../data/parts.json' with { type: 'json' };

export const SCREWS = parts.bom.find((p) => p.id === 'screw-kit').dimensions_mm;

const evaluator = new Evaluator();
evaluator.attributes = ['position', 'normal'];
evaluator.useGroups = false;
evaluator.useCDTClipping = true; // far fewer cracks than the default splitter

function brush(geometry) {
  const b = new Brush(geometry);
  b.updateMatrixWorld();
  return b;
}
const run = (a, b, op) => evaluator.evaluate(brush(a), brush(b), op).geometry;

export const union = (a, ...rest) => rest.reduce((acc, g) => run(acc, g, ADDITION), a);
export const subtract = (a, ...rest) => rest.reduce((acc, g) => run(acc, g, SUBTRACTION), a);
export const intersect = (a, b) => run(a, b, INTERSECTION);

/** Strip to the attributes CSG uses so different sources can be merged. */
export function clean(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  out.clearGroups();
  return out;
}
export const merge = (...geos) => mergeGeometries(geos.map(clean));

export function box(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return clean(g);
}

/** Cylinder running from point a to point b. */
export function rod(a, b, radius, segments = 32) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(radius, radius, dir.length(), segments);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(...from.add(to).multiplyScalar(0.5).toArray());
  return clean(g);
}

/** Remove zero-area triangles (lathe poles), which upset the boolean cuts. */
export function dropSlivers(geometry) {
  const g = clean(geometry);
  const p = g.attributes.position;
  const keep = [];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-12) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const src = g.attributes[name];
    out.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap((i) => [src.getX(i), src.getY(i), src.getZ(i)]), 3));
  }
  return out;
}

/** Every screw hole cut so far; part.js turns these into visible screws. */
export const screwLog = [];

/**
 * Clearance hole plus counterbore for a pan head with attached washer, as one
 * stepped solid. `at` is on the outer surface, `dir` points into the material.
 */
export function screwCut(size, at, dir, { length = 20, bore = true } = {}) {
  screwLog.push({ size, at, dir, bore });
  const s = SCREWS[size];
  const hole = s.clearance_hole / 2;
  const head = bore ? s.counterbore_dia / 2 : hole;
  const step = bore ? s.counterbore_depth : 0;
  const pts = [[0, -8], [head, -8], [head, step], [hole, step], [hole, length], [0, length]];
  const profile = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  const g = merge(...profile.slice(1).map((p, i) =>
    new THREE.LatheGeometry([new THREE.Vector2(...profile[i]), new THREE.Vector2(...p)], 28)));
  const d = new THREE.Vector3(...dir).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
  g.translate(...at);
  return dropSlivers(g);
}
