// Every selectable object carries userData.part. Later phases (explode, info panel,
// layers, STL export) read only this, so set it for everything that gets added.
import * as THREE from 'three';
import parts from '../data/parts.json' with { type: 'json' };

const printed = new Map(parts.printed.map((p) => [p.id, p]));

export function makePart(geometry, material, id, extra = {}) {
  const meta = printed.get(id);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = id;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.part = meta
    ? { id, name: meta.name, assembly: meta.assembly, layer: 'printed', bracket: meta.bracket, printable: true, ...extra }
    : { id, ...extra };
  return mesh;
}
