// Plywood base, the table it is clamped to, and two 4 in C-clamps.
import * as THREE from 'three';
import { DIM } from './dimensions.js';
import { MAT } from './materials.js';
import { SCREWS } from './csg.js';
import { makePart } from './part.js';

function plywoodBoard() {
  const { width: w, depth: d, thickness: t } = DIM.base;
  // drawn in the XY plane (shape y = -world z), extruded along +Z, then laid flat
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -d / 2).lineTo(w / 2, -d / 2).lineTo(w / 2, d / 2).lineTo(-w / 2, d / 2).closePath();
  const { x, z } = DIM.torso.pelvisBolts;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const h = new THREE.Path();
      h.absarc(sx * x, -(DIM.torso.z + sz * z), SCREWS.M4.clearance_hole / 2, 0, Math.PI * 2, true);
      shape.holes.push(h);
    }
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return makePart(g, [MAT.plywoodFace, MAT.plywoodEdge], 'plywood', {
    name: 'Baltic birch plywood base', assembly: 'base', layer: 'base', bom: 'plywood',
  });
}

/** C-clamp gripping the back edge of the base and table. Local z = 0 is that edge. */
function cClamp(id, label) {
  const group = new THREE.Group();
  const info = { name: label, assembly: 'base', layer: 'base', bom: 'c-clamps' };
  const top = DIM.base.thickness;
  const bottom = -DIM.table.thickness;
  const frame = new THREE.Shape(); // (z, y) profile
  frame.moveTo(34, top + 26);
  frame.lineTo(34, top + 8);
  frame.lineTo(-12, top + 8);
  frame.lineTo(-12, bottom - 42);
  frame.lineTo(34, bottom - 42);
  frame.lineTo(34, bottom - 62);
  frame.lineTo(-24, bottom - 62);
  frame.quadraticCurveTo(-40, bottom - 62, -40, bottom - 46);
  frame.lineTo(-40, top + 10);
  frame.quadraticCurveTo(-40, top + 26, -24, top + 26);
  frame.closePath();
  const fg = new THREE.ExtrudeGeometry(frame, { depth: 14, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 2 });
  fg.translate(0, 0, -7);
  fg.rotateY(-Math.PI / 2); // shape x -> world z
  group.add(makePart(fg, MAT.clamp, id, info));

  const add = (geo, y, z) => {
    geo.translate(0, y, z);
    group.add(makePart(geo, MAT.steel, id, info));
  };
  add(new THREE.CylinderGeometry(9, 9, 8, 24), top + 4, 20); // fixed anvil
  add(new THREE.CylinderGeometry(12, 12, 4, 24), bottom - 2, 20); // swivel pad
  add(new THREE.CylinderGeometry(5.5, 5.5, 74, 16), bottom - 40, 20); // screw
  const handle = new THREE.CylinderGeometry(3.5, 3.5, 70, 12);
  handle.rotateZ(Math.PI / 2);
  add(handle, bottom - 76, 20);
  return group;
}

export function buildBase() {
  const group = new THREE.Group();
  group.name = 'base';
  group.add(plywoodBoard());

  const t = DIM.table;
  const tg = new THREE.BoxGeometry(t.width, t.thickness, t.depth);
  const backEdge = -DIM.base.depth / 2;
  tg.translate(0, -t.thickness / 2, backEdge + t.depth / 2);
  const table = makePart(tg, MAT.table, 'table', { name: 'Your table (not part of the robot)', assembly: 'base', layer: 'base' });
  table.castShadow = false;
  group.add(table);

  for (const [sx, id, label] of [[-1, 'clamp-R', 'C-clamp (back, robot right)'], [1, 'clamp-L', 'C-clamp (back, robot left)']]) {
    const c = cClamp(id, label);
    c.position.set(sx * (DIM.base.width / 2 - DIM.base.clampInset), 0, backEdge);
    group.add(c);
  }
  return group;
}
