// Runs the slow boolean cuts once and writes the results to public/geo/, so the
// page loads in about a second. Run by `npm run dev` and `npm run build`.
import { writeFileSync, mkdirSync } from 'node:fs';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildRobot } from '../src/model/robot.js';
import { bake } from '../src/model/part.js';

const t = performance.now();
buildRobot();

const chunks = [];
let offset = 0;
const push = (array) => {
  const buf = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  chunks.push(buf);
  const at = [offset, array.length];
  offset += buf.length;
  return at;
};

const manifest = {};
for (const [key, { geos, screws }] of bake) {
  const out = {};
  for (const [name, value] of Object.entries(geos)) {
    if (!value?.isBufferGeometry) {
      out[name] = { value };
      continue;
    }
    const g = mergeVertices(value, 1e-4);
    const attrs = {};
    for (const [a, attr] of Object.entries(g.attributes)) attrs[a] = [...push(new Float32Array(attr.array)), attr.itemSize];
    out[name] = { attrs, index: push(new Uint32Array(g.index.array)) };
  }
  manifest[key] = { geos: out, screws };
}
mkdirSync(new URL('../public/geo/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/geo/geo.bin', import.meta.url), Buffer.concat(chunks));
writeFileSync(new URL('../public/geo/geo.json', import.meta.url), JSON.stringify(manifest));
console.log(`baked ${bake.size} geometry sets, ${(offset / 1e6).toFixed(1)} MB, in ${((performance.now() - t) / 1000).toFixed(1)} s`);
