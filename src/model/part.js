// Every selectable object carries userData.part. Explode, info panel, layers and
// STL export read only this. Also holds the geometry cache and wire anchors.
import * as THREE from 'three';
import parts from '../data/parts.json' with { type: 'json' };
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { screwLog, SCREWS } from './csg.js';
import { MAT } from './materials.js';

export const PARTS = parts;
const printed = new Map(parts.printed.map((p) => [p.id, p]));
const bom = new Map([...parts.bom, ...parts.gaps].map((p) => [p.id, p]));
const instances = new Map(parts.instances.map((p) => [p.id, p]));

/** Wiring endpoints, "part:terminal" -> Object3D. */
export const anchors = new Map();
export function anchor(parent, key, x = 0, y = 0, z = 0) {
  const a = new THREE.Object3D();
  a.position.set(x, y, z);
  parent.add(a);
  anchors.set(key, a);
  return a;
}

/** Key -> { geos, screws }. scripts/bake.mjs fills this ahead of time. */
export const bake = new Map();
export function cached(key, build) {
  let hit = bake.get(key);
  if (!hit) {
    const mark = screwLog.length;
    const geos = build();
    hit = { geos, screws: screwLog.splice(mark) };
    bake.set(key, hit);
  }
  screwLog.push(...hit.screws);
  return hit.geos;
}

export function tag(object, meta) {
  object.userData.part = meta;
  object.name = meta.id;
  object.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return object;
}

/** A printed part. `side` ('L' | 'R') prefixes the shared definition in parts.json. */
export function makePart(geometry, material, id, extra = {}, side = null) {
  const meta = printed.get(id);
  const word = side === 'R' ? 'Right ' : side === 'L' ? 'Left ' : '';
  const full = side ? `${side}-${extra.suffix ? `${id}-${extra.suffix}` : id}` : id;
  const info = meta
    ? {
        id: full, name: word + (extra.name ?? meta.name), assembly: side ? `${word.trim().toLowerCase()}-${meta.assembly}` : meta.assembly,
        layer: 'printed', bracket: (extra.bracket ?? meta.bracket).replace('{S}', side), notes: meta.notes, printable: true,
      }
    : { id: full, ...extra };
  return tag(new THREE.Mesh(geometry, material), info);
}

/** Tag a bought part (servo, board, bearing…) by its parts.json id. */
export function bought(object, id, extra = {}) {
  const inst = instances.get(id);
  const row = bom.get(extra.bom ?? inst?.bom ?? id);
  return tag(object, { id, name: inst?.name ?? row?.item ?? id, bom: row?.id, bracket: inst?.bracket ?? row?.bracket, layer: 'electronics', ...extra });
}

// ---- screws drawn wherever a screw hole was cut
const screwGeo = new Map();
function screwGeometry(size) {
  if (!screwGeo.has(size)) {
    const s = SCREWS[size];
    const r = s.head_with_washer_dia / 2;
    const h = s.head_height;
    const d = s.clearance_hole / 2 - 0.35;
    const pts = [[0, 0], [r * 0.7, 0.15], [r * 0.72, h * 0.75], [r, h * 0.75], [r, h], [d, h], [d, h + 8], [0, h + 8]];
    screwGeo.set(size, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 14));
  }
  return screwGeo.get(size);
}

/** Merge a part's static meshes that share a material: one draw call each. */
export function compact(group) {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const byMaterial = new Map();
  const doomed = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(toLocal.clone().multiply(o.matrixWorld));
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g);
    doomed.push(o);
  });
  for (const o of doomed) o.removeFromParent();
  for (const [material, list] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Turn logged screws into one mesh per size inside `parent` (the cut geometry's frame). */
export function screwsInto(parent, assembly) {
  const bySize = new Map();
  const up = new THREE.Vector3(0, 1, 0);
  const holes = new Map();
  for (const { size, at, dir, bore } of screwLog.splice(0)) {
    if (!holes.has(size)) holes.set(size, []);
    holes.get(size).push({ size, at, dir, bore });
    const s = SCREWS[size];
    const d = new THREE.Vector3(...dir).normalize();
    const position = new THREE.Vector3(...at).addScaledVector(d, bore ? s.counterbore_depth - s.head_height : -s.head_height);
    const matrix = new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromUnitVectors(up, d), new THREE.Vector3(1, 1, 1));
    if (!bySize.has(size)) bySize.set(size, []);
    bySize.get(size).push(screwGeometry(size).clone().applyMatrix4(matrix));
  }
  for (const [size, list] of bySize) {
    const m = new THREE.Mesh(mergeGeometries(list), MAT.steel);
    parent.add(tag(m, { id: `screw-${size}`, name: `${size} pan-head screws (${list.length} here)`, bom: 'screw-kit', layer: 'fastener', assembly, count: list.length, screws: holes.get(size) }));
  }
}
