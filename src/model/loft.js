// Closed lofted solids from cross-sections. Used for the torso, arms, palms and fingers.
import * as THREE from 'three';
import { clean } from './csg.js';

/** Triangulate vertex grids into one geometry, skipping zero-area triangles. */
export function geometryFrom(faces) {
  const pos = [];
  const idx = [];
  const push = (p, q, r, ...ids) => {
    if (p.distanceToSquared(q) > 1e-8 && q.distanceToSquared(r) > 1e-8 && r.distanceToSquared(p) > 1e-8) idx.push(...ids);
  };
  for (const { grid, flip } of faces) {
    const start = pos.length / 3;
    const cols = grid[0].length;
    for (const row of grid) for (const v of row) pos.push(v.x, v.y, v.z);
    for (let i = 0; i < grid.length - 1; i++)
      for (let j = 0; j < cols - 1; j++) {
        const a = start + i * cols + j;
        const b = a + cols;
        const [v00, v01, v10, v11] = [grid[i][j], grid[i][j + 1], grid[i + 1][j], grid[i + 1][j + 1]];
        if (flip) {
          push(v00, v01, v10, a, a + 1, b);
          push(v10, v01, v11, b, a + 1, b + 1);
        } else {
          push(v00, v10, v01, a, b, a + 1);
          push(v10, v11, v01, b, b + 1, a + 1);
        }
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return clean(g);
}

/**
 * Solid through superellipse sections [y, halfX, halfZ] stacked along Y.
 * `n` is the exponent (2 = ellipse, 4 = rounded box).
 */
export function loft(sections, { n = 2.4, segments = 40, cx = 0, cz = 0 } = {}) {
  const ordered = [...sections].sort((p, q) => p[0] - q[0]);
  const grid = ordered.map(([y, a, b]) => {
    const ring = Array.from({ length: segments }, (_, j) => {
      const t = (j / segments) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const r = (Math.abs(c / a) ** n + Math.abs(s / b) ** n) ** (-1 / n);
      return new THREE.Vector3(cx + r * c, y, cz + r * s);
    });
    return [...ring, ring[0]];
  });
  const cap = (ring) => {
    const centre = new THREE.Vector3(cx, ring[0].y, cz);
    return [ring.map(() => centre), ring];
  };
  const first = cap(grid[0]);
  const last = cap(grid[grid.length - 1]);
  return geometryFrom([{ grid }, { grid: first }, { grid: [last[1], last[0]] }]);
}
