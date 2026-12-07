// Bought mechanical parts: ST3215, MG90S, bearings, springs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, label } from './materials.js';
import { PARTS, bought, anchor, compact } from './part.js';

const dims = (id) => PARTS.bom.find((p) => p.id === id).dimensions_mm;
const memo = new Map();
const once = (key, fn) => memo.get(key) ?? memo.set(key, fn()).get(key);

export const block = (w, h, d, x = 0, y = 0, z = 0, r = 1) => new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z);
/** Cylinder along Z. */
export const disc = (r, z0, z1, x = 0, y = 0, seg = 24) =>
  new THREE.CylinderGeometry(r, r, z1 - z0, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2);

function assemble(key, layers) {
  const geos = once(key, () => layers().map(([mat, list]) => [mat, mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))]));
  const g = new THREE.Group();
  for (const [mat, geo] of geos) g.add(new THREE.Mesh(geo, MAT[mat]));
  return g;
}

/**
 * ST3215. Local frame: output axis +Z, horn seat at z = 0, body x −35…10.2.
 * Connectors A and B sit on the far end face.
 */
export function st3215(id, side) {
  const g = assemble('st3215', () => [
    ['servo', [block(45.2, 24.7, 31.6, -12.4, 0, -16.2), block(9, 24.7, 33, -20, 0, -16.5, 0.6)]],
    ['steel', [disc(10, 0.2, 3), disc(3.2, -0.4, 4), disc(4, -33.5, -31.8), ...[0, 1, 2, 3].map((i) => disc(1.1, 3, 3.5, 7 * Math.cos((i * Math.PI) / 2), 7 * Math.sin((i * Math.PI) / 2), 10))]],
    ['connector', [block(3, 7.5, 6, -35.6, 6, -24, 0.4), block(3, 7.5, 6, -35.6, -6, -24, 0.4)]],
  ]);
  for (const s of [1, -1]) {
    const tagPlane = new THREE.Mesh(new THREE.PlaneGeometry(34, 14), label('ST3215', '30 kg·cm  12 V', side === 'R'));
    tagPlane.position.set(-13, s * 12.45, -16);
    tagPlane.rotation.x = (-s * Math.PI) / 2;
    g.add(tagPlane);
  }
  compact(g);
  bought(g, id, { dims: dims('st3215') });
  anchor(g, `${id}:A`, -37, 6, -24);
  anchor(g, `${id}:B`, -37, -6, -24);
  return g;
}

/** MG90S. Local frame: shaft +Z at y = −5.5, body centred on x/y, z −14…8.5. */
export function mg90s(id, side) {
  const g = assemble('mg90s', () => [
    ['servo', [block(12.2, 22.8, 22.5, 0, 0, -2.75), block(12, 32.5, 2.5, 0, 0, 3.75, 0.5), disc(5.9, 8.4, 12.5, 0, -5.5), disc(2.6, 8.4, 11.5, 0, 2)]],
    ['steel', [disc(2.4, 12.4, 14.6, 0, -5.5, 12), disc(1, 5, 6, 0, 13.75, 8), disc(1, 5, 6, 0, -13.75, 8)]],
  ]);
  const tagPlane = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), label('MG90S', 'micro servo', side === 'R'));
  tagPlane.position.set(6.2, 0, -4);
  tagPlane.rotation.set(0, Math.PI / 2, 0);
  g.add(tagPlane);
  bought(g, id, { dims: dims('mg90s') });
  anchor(g, `${id}:lead`, 0, 11.6, -12);
  return g;
}

/** Ball bearing by kit number, axis +Z, centred. */
export function bearing(size, id) {
  const [bore, od, w] = dims('bearing-kit')[size];
  const g = assemble(`brg-${size}`, () => {
    const ring = (r0, r1) =>
      new THREE.LatheGeometry([[r0, -w / 2], [r1, -w / 2], [r1, w / 2], [r0, w / 2], [r0, -w / 2]].map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateX(Math.PI / 2);
    const t = (od - bore) / 2;
    return [['steel', [ring(od / 2 - t * 0.3, od / 2), ring(bore / 2, bore / 2 + t * 0.3)]],
      ['servo', [new THREE.TorusGeometry((od + bore) / 4, t * 0.17, 8, 28)]]];
  });
  return bought(g, id, { bom: 'bearing-kit', name: `${size} bearing (${bore} × ${od} × ${w} mm)`, layer: 'fastener' });
}

/** Extension spring: coil radius, wire radius and nominal length (mm). Unit length along Y. */
export function spring(radius, wire, length) {
  const geo = once(`spring-${radius}-${length}`, () => {
    const curve = new (class extends THREE.Curve {
      getPoint(t, v = new THREE.Vector3()) {
        const k = (t - 0.08) / 0.84; // straight hook at each end
        const r = k > 0 && k < 1 ? radius : 0;
        const turns = Math.round(length / (wire * 5));
        return v.set(r * Math.cos(k * turns * 2 * Math.PI), t * length, r * Math.sin(k * turns * 2 * Math.PI));
      }
    })();
    return new THREE.TubeGeometry(curve, Math.round((length / wire) * 1.8), wire, 4).scale(1, 1 / length, 1);
  });
  return new THREE.Mesh(geo, MAT.spring);
}

/** Printed TPU return band: width and thickness (mm), unit length along Y so `stretch` can size it. */
export function tpuBand(width, thickness) {
  const geo = once(`tpu-band-${width}-${thickness}`, () => new THREE.BoxGeometry(width, 1, thickness).translate(0, 0.5, 0));
  return new THREE.Mesh(geo, MAT.tpu);
}

const up = new THREE.Vector3(0, 1, 0);
const pa = new THREE.Vector3();
const pb = new THREE.Vector3();
/** Stretch a unit-length Y mesh between two nodes, in `space` coordinates. */
export function stretch(mesh, a, b, space) {
  space.worldToLocal(a.getWorldPosition(pa));
  space.worldToLocal(b.getWorldPosition(pb));
  mesh.position.copy(pa);
  const len = pb.sub(pa).length();
  mesh.scale.y = len;
  mesh.quaternion.setFromUnitVectors(up, pb.normalize());
}

const unit = new THREE.CylinderGeometry(0.4, 0.4, 1, 6).translate(0, 0.5, 0);
/** One draw call for a whole tendon of `count` straight runs. */
export function tendonRuns(count) {
  const mesh = new THREE.InstancedMesh(unit, MAT.tendon, count);
  mesh.frustumCulled = false;
  return mesh;
}
const proxy = new THREE.Object3D();
export function stretchRun(mesh, index, a, b, space) {
  stretch(proxy, a, b, space);
  proxy.updateMatrix();
  mesh.setMatrixAt(index, proxy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.boundingSphere = null; // so picking follows the new shape
}
