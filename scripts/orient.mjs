// Lays a printable part flat for printing. Shared by slice-all.mjs and export-print.mjs.
// ---- STL helpers (binary STL, one Float32 triple per vertex)
export const readStl = (b) => {
  const n = b.readUInt32LE(80);
  const t = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) t[i * 9 + k] = b.readFloatLE(84 + i * 50 + 12 + k * 4); // 50 bytes per triangle: normal, 3 vertices, 2 spare
  return t;
};
// proper rotations (no mirroring) that bring each axis direction to face down (-Z)
const TURNS = [
  ([x, y, z]) => [x, y, z], // -Z already down
  ([x, y, z]) => [x, -y, -z], // +Z down
  ([x, y, z]) => [x, -z, y], // -Y down
  ([x, y, z]) => [x, z, -y], // +Y down
  ([x, y, z]) => [-z, y, x], // -X down
  ([x, y, z]) => [z, y, -x], // +X down
];
const tris = (t) => Array.from({ length: t.length / 9 }, (_, i) => [0, 1, 2].map((v) => [t[i * 9 + v * 3], t[i * 9 + v * 3 + 1], t[i * 9 + v * 3 + 2]]));
const normal = ([a, b, c]) => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n) || 1;
  return { n: n.map((c) => c / len), area: len / 2 };
};
/** Lay a part on its best face, centred on `bed` with its lowest point at z = 0. */
export function orient(t, bed) {
  const all = tris(t);
  let best = null;
  TURNS.forEach((turn, idx) => {
    const m = all.map((tri) => tri.map(turn));
    let zmin = Infinity, zmax = -Infinity; // loops, not Math.min(...list): big meshes overflow the call stack
    for (const tri of m) for (const p of tri) { if (p[2] < zmin) zmin = p[2]; if (p[2] > zmax) zmax = p[2]; }
    let contact = 0, overhang = 0;
    for (const tri of m) {
      const { n, area } = normal(tri);
      if (n[2] > -0.7071) continue; // only faces looking down more than 45 degrees matter
      if (Math.max(tri[0][2], tri[1][2], tri[2][2]) <= zmin + 0.15) contact += area * -n[2];
      else overhang += area * -n[2];
    }
    const score = contact - 0.5 * overhang - 0.5 * (zmax - zmin); // a wide base matters most, then little overhang, then a low part
    if (!best || score > best.score) best = { idx, m, zmin, zmax, contact, overhang, score };
  });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const tri of best.m) for (const p of tri) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const dx = bed.w / 2 - (x0 + x1) / 2, dy = bed.d / 2 - (y0 + y1) / 2;
  const placed = best.m.map((tri) => tri.map((p) => [p[0] + dx, p[1] + dy, p[2] - best.zmin]));
  const buf = Buffer.alloc(84 + 50 * placed.length);
  buf.write('SignSense print-oriented STL', 0);
  buf.writeUInt32LE(placed.length, 80);
  placed.forEach((tri, i) => {
    const o = 84 + i * 50;
    normal(tri).n.forEach((c, k) => buf.writeFloatLE(c, o + k * 4));
    tri.forEach((p, v) => p.forEach((c, k) => buf.writeFloatLE(c, o + 12 + v * 12 + k * 4)));
  });
  return { buf, size: [x1 - x0, y1 - y0, best.zmax - best.zmin], turn: best.idx, contact: best.contact, overhang: best.overhang };
}
