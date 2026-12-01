import * as THREE from 'three';
import { bake } from './part.js';

/** Fill the geometry cache from public/geo/. Missing files just mean a slower live build. */
export async function loadBake(base = '/') {
  try {
    const [manifest, bin] = await Promise.all([
      fetch(`${base}geo/geo.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
      fetch(`${base}geo/geo.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
    ]);
    for (const [key, { geos, screws }] of Object.entries(manifest)) {
      const out = {};
      for (const [name, entry] of Object.entries(geos)) {
        if ('value' in entry) {
          out[name] = entry.value;
          continue;
        }
        const g = new THREE.BufferGeometry();
        for (const [a, [at, length, size]] of Object.entries(entry.attrs)) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(bin, at, length), size));
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, entry.index[0], entry.index[1]), 1));
        out[name] = g;
      }
      bake.set(key, { geos: out, screws });
    }
  } catch (error) {
    console.warn('No baked geometry, building live:', error);
  }
}
