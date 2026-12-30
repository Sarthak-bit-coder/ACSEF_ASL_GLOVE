// Hollow torso: front and back shells, rear hatch, pelvis block.
// All surfaces come from one parametric loft, so pads, ledges and tabs follow the
// shell exactly: shell(o0, o1) is the slab between two inward offsets.
import * as THREE from 'three';
import { DIM, Y } from './dimensions.js';
import { MAT } from './materials.js';
import { union, subtract, intersect, box, rod, screwCut, clean } from './csg.js';
import { geometryFrom } from './loft.js';
import { makePart, cached, screwsInto } from './part.js';

const T = DIM.torso;
const C = DIM.print.clearance;
const SHELL_H = T.height - T.pelvisHeight;
const SINK = 1.4; // how far pads reach into the wall they are fused to

const spine = new THREE.CatmullRomCurve3(
  T.profile.map(([y, a, b]) => new THREE.Vector3(a, y, b)), false, 'centripetal',
);
const SAMPLES = 96;
const table = Array.from({ length: SAMPLES + 1 }, (_, i) => spine.getPoint(i / SAMPLES));

const exponent = (y) => THREE.MathUtils.lerp(T.squareness, 2, THREE.MathUtils.smoothstep(y, T.roundTopFrom, SHELL_H - 2));

/** Point on the outer surface. t in [0,1] up the profile, th = angle (sin > 0 is the front). */
function surface(t, th, out = new THREE.Vector3()) {
  const p = spine.getPoint(THREE.MathUtils.clamp(t, 0, 1));
  const n = exponent(p.y);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const r = (Math.abs(c / p.x) ** n + Math.abs(s / p.z) ** n) ** (-1 / n);
  return out.set(r * c, Y.shellBottom + p.y, T.z + r * s);
}

/** Outer surface point moved inward along the surface normal by `offset`. */
function offsetPoint(t, th, offset) {
  const p = surface(t, th);
  if (!offset) return p;
  const e = 1e-4;
  const du = surface(t, th + e).sub(surface(t, th - e));
  const dv = surface(t + e, th).sub(surface(t - e, th));
  return p.addScaledVector(dv.cross(du).normalize(), -offset); // dv × du points outward
}

/**
 * Watertight slab of shell between inward offsets o0 < o1, covering heights y0..y1
 * (above the shell bottom) and angles th0..th1. side: +1 front half, -1 back half.
 */
export function shell(side, o0, o1, { y0 = 0, y1 = SHELL_H, th0, th1, rows = 56, cols = 48 } = {}) {
  const a0 = th0 ?? (side > 0 ? 0 : Math.PI);
  const a1 = th1 ?? a0 + Math.PI;
  const t0 = tAtHeight(y0);
  const t1 = tAtHeight(y1);
  const make = (o) =>
    Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: cols + 1 }, (_, j) => offsetPoint(t0 + ((t1 - t0) * i) / rows, a0 + ((a1 - a0) * j) / cols, o)));
  const outer = make(o0);
  const inner = make(o1);
  const column = (j) => outer.map((row, i) => [row[j], inner[i][j]]);
  return geometryFrom([
    { grid: outer },
    { grid: inner, flip: true },
    { grid: column(0), flip: true },
    { grid: column(cols) },
    { grid: [outer[0], inner[0]], flip: true },
    { grid: [outer[rows], inner[rows]] },
  ]);
}

/** Angle of the surface point at side `sx` (±1) and depth z from the centre plane, height y. */
function angleAt(sx, y, z) {
  return Math.atan2(z, sx * halfWidth(y, z));
}

/** Small conformal pad on a side wall, spanning heights y0..y1 and depths z0..z1. */
function sidePad(sx, o0, o1, y0, y1, z0, z1) {
  const mid = (y0 + y1) / 2;
  let [th0, th1] = [angleAt(sx, mid, z0), angleAt(sx, mid, z1)].sort((p, q) => p - q);
  if (sx < 0 && th1 - th0 > Math.PI) [th0, th1] = [th1, th0 + Math.PI * 2]; // range straddles ±180°
  return shell(1, o0, o1, { y0, y1, th0, th1, rows: 5, cols: 10 });
}

/** Closed solid that follows the shell profile between two heights, inset by `offset`. */
export function loftSolid(offset, y0, y1, { rows = 6, cols = 96 } = {}) {
  const grid = Array.from({ length: rows + 1 }, (_, i) => {
    const y = y0 + ((y1 - y0) * i) / rows; // height above shell bottom (may be negative)
    const t = tAtHeight(Math.max(y, 0));
    return Array.from({ length: cols + 1 }, (_, j) => {
      const p = offsetPoint(t, (j / cols) * Math.PI * 2, offset);
      p.y = Y.shellBottom + y;
      return p;
    });
  });
  for (const row of grid) row[cols] = row[0];
  const cap = (row) => {
    const c = row.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(row.length);
    return [row.map(() => c), row];
  };
  return geometryFrom([
    { grid },
    { grid: cap(grid[0]), flip: false },
    { grid: cap(grid[rows]), flip: true },
  ]);
}

function tAtHeight(y) {
  if (y <= table[0].y) return 0;
  for (let i = 1; i <= SAMPLES; i++)
    if (table[i].y >= y) return (i - 1 + (y - table[i - 1].y) / (table[i].y - table[i - 1].y || 1)) / SAMPLES;
  return 1;
}

/** Outer half width at height y (above shell bottom), measured at depth z from the centre plane. */
export function halfWidth(y, z = 0) {
  const p = spine.getPoint(tAtHeight(y));
  const n = exponent(p.y);
  return p.x * Math.max(0, 1 - Math.abs(z / p.z) ** n) ** (1 / n);
}

const H = (y) => Y.shellBottom + y;
const Z = (z) => T.z + z;

export function roundedPrism(w, y0, y1, r, z0, z1) {
  const s = new THREE.Shape();
  const x = w / 2;
  s.moveTo(-x + r, y0);
  s.lineTo(x - r, y0).absarc(x - r, y0 + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y1 - r).absarc(x - r, y1 - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y1).absarc(-x + r, y1 - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, y0 + r).absarc(-x + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: 12 });
  g.translate(0, 0, z0);
  return clean(g);
}

function shoulderFeatures(side, geo) {
  const sh = T.shoulder;
  const half = sh.padSize / 2;
  for (const sx of [-1, 1]) {
    const x = sx * halfWidth(sh.y);
    // reinforcement pad inside the wall for the J1 servo, then the horn opening
    geo = union(geo, sidePad(sx, T.wall - SINK, T.wall + 3, H(sh.y - half) - H(0), sh.y + half - 8,
      side > 0 ? 0.05 : -half, side > 0 ? half : -0.05));
    geo = subtract(geo, rod([x - sx * 30, H(sh.y), Z(0)], [x + sx * 20, H(sh.y), Z(0)], sh.hornHole / 2, 48));
    // J1 bracket screws, from outside into the bracket's inserts
    const z = side * 19;
    for (const dy of [-19, 19])
      geo = subtract(geo, screwCut('M3', [sx * halfWidth(sh.y + dy, z), H(sh.y + dy), Z(z)], [-sx, 0, 0], { length: 12 }));
  }
  return geo;
}

function pelvisScrewPads(side, geo) {
  const { y, z } = T.pelvisScrew;
  for (const sx of [-1, 1]) {
    const x = sx * halfWidth(y, z);
    geo = union(geo, sidePad(sx, T.wall - SINK, T.wall + 2.6, y - 8, y + 8, side * z - 9, side * z + 9));
    geo = subtract(geo, screwCut('M3', [x, H(y), Z(side * z)], [-sx, 0, 0], { length: 14 }));
  }
  return geo;
}

function frontHalf() {
  let g = shell(1, 0, T.wall);
  g = shoulderFeatures(1, g);
  g = pelvisScrewPads(1, g);
  const inner = T.wall + 2.6 + C; // tab face that slides inside the back half's pad
  for (const y of T.seamTabHeights)
    for (const sx of [-1, 1]) {
      // root on the front wall, then the tongue that reaches into the back half
      g = union(g, sidePad(sx, T.wall - SINK, inner + 6.6, y - 9, y + 9, 0.05, 15));
      g = union(g, sidePad(sx, inner, inner + 6.5, y - 8.9, y + 8.9, -14, 0.6));
      // heat-set insert hole, drilled from the tab's outer face
      const face = halfWidth(y, 7) - inner;
      g = subtract(g, rod([sx * (face + 2), H(y), Z(-7)], [sx * (face - DIM.print.insertM3.depth), H(y), Z(-7)], DIM.print.insertM3.dia / 2, 24));
    }
  return g;
}

function backHalf() {
  const hc = T.hatch;
  let g = shell(-1, 0, T.wall);
  g = shoulderFeatures(-1, g);
  g = pelvisScrewPads(-1, g);
  for (const y of T.seamTabHeights)
    for (const sx of [-1, 1]) {
      g = union(g, sidePad(sx, T.wall - SINK, T.wall + 2.6, y - 9.2, y + 9.2, -15, -0.05));
      g = subtract(g, screwCut('M3', [sx * halfWidth(y, 7), H(y), Z(-7)], [-sx, 0, 0], { length: 10 }));
    }

  // hatch opening with a ledge behind it
  const opening = roundedPrism(hc.width, H(hc.y0), H(hc.y1), hc.radius, Z(-130), Z(-20));
  const frame = subtract(
    roundedPrism(hc.width + 12, H(hc.y0 - 6), H(hc.y1 + 6), hc.radius + 6, Z(-130), Z(-20)),
    roundedPrism(hc.width - 2 * hc.ledge, H(hc.y0 + hc.ledge), H(hc.y1 - hc.ledge), 8, Z(-140), Z(-10)),
  );
  g = subtract(g, opening);
  const ledge = intersect(hatchSlab(T.wall - SINK, hc.thickness + C + 3.2), frame);
  // the relief is 0.2 mm smaller than the opening so the two cuts have no shared faces
  const relief = roundedPrism(hc.width - 0.4, H(hc.y0 + 0.2), H(hc.y1 - 0.2), hc.radius - 0.2, Z(-131), Z(-19));
  g = union(g, subtract(ledge, intersect(hatchSlab(-2, hc.thickness + C), relief)));
  for (const p of hatchScrews()) {
    g = subtract(g, rod([p.x, p.y, p.z - 2], [p.x, p.y, p.z + hc.thickness + C + 6], DIM.print.insertM3.dia / 2, 24));
  }

  // cable pass-through at the bottom, towards the base electronics
  g = subtract(g, cableNotch());
  return g;
}

/** Rear shell slab just big enough to cover the hatch area. */
export function hatchSlab(o0, o1) {
  const hc = T.hatch;
  return shell(-1, o0, o1, { y0: hc.y0 - 14, y1: hc.y1 + 14, th0: Math.PI * 1.5 - 1.05, th1: Math.PI * 1.5 + 1.05, rows: 30, cols: 40 });
}

function cableNotch() {
  const n = T.cableNotch;
  return box(-n.width / 2, n.width / 2, Y.shellBottom - 18, H(n.height), Z(-120), Z(-45));
}

/** Screw positions on the hatch outer surface (drilled along +Z). */
function hatchScrews() {
  const hc = T.hatch;
  const out = [];
  const x = hc.width / 2 - hc.ledge / 2;
  for (const y of [hc.y0 + hc.ledge / 2 + 2, hc.y1 - hc.ledge / 2 - 2])
    for (const sx of [-1, 1]) {
      const p = spine.getPoint(tAtHeight(y));
      const n = exponent(p.y);
      const depth = p.z * (1 - Math.abs(x / p.x) ** n) ** (1 / n);
      out.push(new THREE.Vector3(sx * x, H(y), Z(-depth)));
    }
  return out;
}

function hatch() {
  const hc = T.hatch;
  let g = intersect(
    hatchSlab(0, hc.thickness),
    roundedPrism(hc.width - 2 * C, H(hc.y0 + C), H(hc.y1 - C), hc.radius - C, Z(-130), Z(-20)),
  );
  for (const p of hatchScrews()) g = subtract(g, screwCut('M3', [p.x, p.y, p.z], [0, 0, 1], { length: 12 }));
  // vent slots over the Raspberry Pi
  for (let i = -4; i <= 4; i++) {
    const x = i * 12;
    g = subtract(g, roundedPrism(4.5, H(125), H(190), 2.2, Z(-130), Z(-20)).translate(x, 0, 0));
  }
  return g;
}

function pelvis() {
  const sp = T.wall + 2.6 + C; // spigot sits inside the shell screw pads
  const ph = T.pelvisHeight;
  // set back 4 mm from the shell: 248 mm wide, so it fits a 256 mm bed with a margin
  let g = union(loftSolid(4, -ph, 0, { rows: 2 }), loftSolid(sp, -0.4, 18));
  g = subtract(g, loftSolid(sp + 9, -ph + 6, 24));
  // cable hole to the base, and the rear notch shared with the back shell
  g = subtract(g, rod([0, Y.baseTop - 5, Z(0)], [0, Y.baseTop + 12, Z(0)], 25, 48));
  g = subtract(g, cableNotch());
  const b = T.pelvisBolts;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g = subtract(g, screwCut('M4', [sx * b.x, Y.baseTop + 6, Z(sz * b.z)], [0, -1, 0], { length: 10 }));
  const { y, z } = T.pelvisScrew;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const face = halfWidth(y, z) - sp;
      g = subtract(g, rod([sx * (face + 3), H(y), Z(sz * z)], [sx * (face - DIM.print.insertM3.depth), H(y), Z(sz * z)], DIM.print.insertM3.dia / 2, 24));
    }
  return g;
}

/**
 * Curved guard behind and above each shoulder joint. It is fixed to the torso, so it adds no load to the arm
 * servos. It is an arc at 54 mm radius about the J1 axis, 140-200 degrees (0 = front, 90 = up), and it
 * stops short of the spring post, which swings through that stretch. side: -1 right, +1 left.
 */
function shoulderGuard(side) {
  const sh = T.shoulder;
  const R0 = 54, R1 = 56.4, A0 = 140, A1 = 200, STEPS = 40;
  const OUTER = DIM.arm.shoulderHalfSpan - 8; // the spring post on the moving shoulder is 6 mm either side of the arm axis
  /** Outer half-width of the torso shell at height y and depth z, so the guard sits flush on it. */
  const skin = (y, z) => {
    const h = y - Y.shellBottom;
    const p = T.profile;
    const i = Math.max(1, p.findIndex((row) => row[0] >= h));
    const k = THREE.MathUtils.clamp((h - p[i - 1][0]) / (p[i][0] - p[i - 1][0]), 0, 1);
    const a = THREE.MathUtils.lerp(p[i - 1][1], p[i][1], k);
    const b = THREE.MathUtils.lerp(p[i - 1][2], p[i][2], k);
    const n = T.squareness;
    return a * Math.max(0, 1 - Math.abs((z - T.z) / b) ** n) ** (1 / n);
  };
  const pos = [];
  for (let s = 0; s <= STEPS; s++) {
    const angle = THREE.MathUtils.degToRad(A0 + ((A1 - A0) * s) / STEPS);
    for (const r of [R0, R1]) {
      const y = Y.shoulder + r * Math.sin(angle), z = T.z + r * Math.cos(angle);
      pos.push(side * (skin(y, z) - 0.4), y, z, side * OUTER, y, z); // edge on the torso, outer edge
    }
  }
  const index = [];
  const quad = (a, b, c, d) => index.push(a, b, c, a, c, d);
  for (let s = 0; s < STEPS; s++) {
    const i = s * 4, j = i + 4; // per station: 0 r0-in, 1 r0-out, 2 r1-in, 3 r1-out
    quad(i, j, j + 1, i + 1);
    quad(i + 2, i + 3, j + 3, j + 2);
    quad(i + 1, j + 1, j + 3, i + 3);
    quad(i, i + 2, j + 2, j);
  }
  quad(0, 1, 3, 2);
  const e = STEPS * 4;
  quad(e, e + 2, e + 3, e + 1);
  // outward-facing triangles give positive volume; flip if this side came out inside-out
  const v = (n) => new THREE.Vector3().fromArray(pos, n * 3);
  let volume = 0;
  for (let t = 0; t < index.length; t += 3) volume += v(index[t]).dot(v(index[t + 1]).cross(v(index[t + 2])));
  if (volume < 0) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  indexed.setIndex(index);
  const geo = indexed.toNonIndexed(); // flat faces, sharp edges
  geo.computeVertexNormals();
  return geo;
}

export function buildTorso() {
  const group = new THREE.Group();
  group.name = 'torso';
  const add = (build, mat, id, open) => {
    const m = makePart(cached(id, () => ({ g: build() })).g, mat, id);
    m.userData.open = new THREE.Vector3(...open); // offset used by the exploded view
    group.add(m);
    screwsInto(group, 'torso');
    return m;
  };
  add(pelvis, MAT.plaAccent, 'pelvis', [0, 0, 0]);
  // Each shell half is cut into four pieces so it fits a 256 mm bed; the seams are glued and taped inside.
  const quarters = (build, half, z) => {
    const whole = cached(`torso-${half}`, () => ({ g: build() })).g;
    screwsInto(group, 'torso');
    whole.computeBoundingBox();
    const midY = (whole.boundingBox.min.y + whole.boundingBox.max.y) / 2 - 11.2; // a cut height that leaves no cracks (check-model)
    for (const [n, x, y] of [[1, -1, 1], [2, 1, 1], [3, -1, -1], [4, 1, -1]]) {
      const id = `torso-${half}-${n}`;
      const piece = () => intersect(whole, box(x < 0 ? -200 : 0.071, x < 0 ? 0.071 : 200, y < 0 ? 0 : midY, y < 0 ? midY : 500, -200, 250));
      const m = makePart(cached(id, () => ({ g: piece() })).g, MAT.pla, id);
      m.userData.open = new THREE.Vector3(x * 60, 40 + y * 40, z);
      group.add(m);
    }
  };
  quarters(frontHalf, 'front', 130);
  quarters(backHalf, 'back', -90);
  add(hatch, MAT.plaAccent, 'torso-hatch', [0, 40, -200]);
  add(() => shoulderGuard(-1), MAT.plaAccent, 'shoulder-guard-R', [-200, 60, -40]);
  add(() => shoulderGuard(1), MAT.plaAccent, 'shoulder-guard-L', [200, 60, -40]);
  return group;
}
