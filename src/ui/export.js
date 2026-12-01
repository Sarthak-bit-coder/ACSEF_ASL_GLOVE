// STL export of printed parts (concept level; final CAD happens in Fusion 360).
import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Binary STL of one printed part, in its own coordinates. Right-side parts are mirrored. */
export function toSTL(part) {
  part.updateWorldMatrix(true, true);
  const inverse = part.matrixWorld.clone().invert();
  const mirrored = part.matrixWorld.determinant() < 0;
  const geos = [];
  part.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    if (mirrored) {
      g.scale(-1, 1, 1);
      const a = g.attributes.position.array;
      for (let i = 0; i < a.length; i += 9)
        for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]];
    }
    geos.push(g);
  });
  return new STLExporter().parse(new THREE.Mesh(mergeGeometries(geos)), { binary: true });
}

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export const fileName = (part) => `${part.userData.part.id}_${part.userData.part.bracket}.stl`;
export const exportSTL = (part) => save(new Blob([toSTL(part)], { type: 'model/stl' }), fileName(part));

export async function zipAll(parts) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const printable = parts.filter((p) => p.userData.part.printable);
  for (const p of printable) zip.file(fileName(p), toSTL(p).buffer); // JSZip cannot read a DataView
  zip.file('README.txt', 'SignSense concept-level STLs (millimetres). Final CAD will be done in Fusion 360.\nMeasure every purchased part before printing its bracket.\n');
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), count: printable.length };
}
export async function exportZip(parts) {
  const { blob, count } = await zipAll(parts);
  save(blob, 'signsense-printed-parts.zip');
  return count;
}
