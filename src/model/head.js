// Mannequin head: a lathe-like surface from side/front silhouettes, sculpted with
// smooth falloff functions for each facial landmark, then hollowed and split.
import * as THREE from 'three';
import { DIM, Y } from './dimensions.js';
import { MAT } from './materials.js';
import { union, subtract, intersect, box, rod, screwCut, merge, clean } from './csg.js';
import { makePart, cached, screwsInto } from './part.js';

const H = DIM.head;
const C = DIM.print.clearance;
const HALF = H.height / 2;

// [y, half width (without ears), front z, back z]  — head centre at the origin
const SILHOUETTE = [
  [-95, 0, 40, 40], [-94, 8, 49, 28], [-91, 15, 57, 20], [-84, 25, 63, 7],
  [-74, 35, 66, -9], [-60, 45, 66, -30], [-45, 53, 66.5, -48], [-30, 59.5, 67, -64],
  [-16, 63.5, 66.5, -75], [0, 66, 66.5, -81], [16, 67.5, 69.5, -84], [32, 68.5, 71.5, -85],
  [48, 67, 70, -83], [64, 62, 63.5, -77], [78, 52, 51, -67], [86, 41, 39, -56],
  [91, 29, 25, -42], [93.8, 17, 12, -28], [95, 0, -7, -7],
];

/** Monotone cubic interpolation of one silhouette column (no overshoot). */
function spline(col) {
  const xs = SILHOUETTE.map((r) => r[0]);
  const ys = SILHOUETTE.map((r) => r[col]);
  const d = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
  const m = xs.map((_, i) => {
    if (i === 0) return d[0];
    if (i === xs.length - 1) return d[d.length - 1];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return (x) => {
    let i = 0;
    while (i < xs.length - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const WIDTH = spline(1);
const FRONT = spline(2);
const BACK = spline(3);

const { smoothstep, lerp } = THREE.MathUtils;
const g2 = (x, y, cx, cy, sx, sy, p = 1) => Math.exp(-((((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) ** p));

// piecewise-linear lookup with smooth segments
function curve(table, y) {
  if (y <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++)
    if (y <= table[i][0]) {
      const [a, va] = table[i - 1];
      const [b, vb] = table[i];
      return lerp(va, vb, smoothstep(y, a, b) * 0.5 + ((y - a) / (b - a)) * 0.5);
    }
  return table[table.length - 1][1];
}

const NOSE_HEIGHT = [[-36, 0], [-32, 3.5], [-28.5, 13], [-25, 18], [-20, 16.5], [-10, 10], [0, 6], [8, 3], [17, 0]];
const NOSE_WIDTH = [[-36, 8], [-28, 9.5], [-22, 8], [-8, 5.8], [2, 6.2], [17, 8]];

/** Depth change of the face at (x, y). Returns [raised, recessed] in mm. */
function features(x, y) {
  const ax = Math.abs(x);
  let up = 0;
  let down = 0;

  // brows and forehead
  up += 3.8 * g2(ax, y, 27, 13.5, 21, 5.5);
  down -= 1.2 * g2(ax, y, 0, 19, 7, 6);

  // eye sockets, almond opening and lids
  const e = H.eye;
  down -= 9 * g2(ax, y, e.x, e.y + 0.5, 15.5, 9.5, 1.6);
  const u = (ax - e.x) / 12.5;
  if (Math.abs(u) < 1.3) {
    const arch = Math.max(0, 1 - u * u);
    const centre = e.y - 0.4 + 0.9 * u; // outer corner slightly higher
    const top = 5.2 * arch ** 0.75;
    const bottom = -3.6 * arch ** 0.85;
    const inside = smoothstep(y - centre, bottom - 0.7, bottom + 0.7) * (1 - smoothstep(y - centre, top - 0.7, top + 0.7));
    down -= 7.5 * inside * smoothstep(1 - Math.abs(u), 0, 0.18);
    up += 1.7 * arch * g2(0, y - centre, 0, top + 1.9, 1, 1.7); // upper lid
    up += 1.1 * arch * g2(0, y - centre, 0, bottom - 1.6, 1, 1.5); // lower lid
    down -= 0.9 * arch * g2(0, y - centre, 0, top + 4.8, 1, 1.2); // lid crease
  }

  // nose: bridge, tip, wings and nostrils
  const nh = curve(NOSE_HEIGHT, y);
  if (nh > 0) up += nh * Math.exp(-((ax / curve(NOSE_WIDTH, y)) ** 2.4));
  up += 7.5 * g2(ax, y, 9.5, -27.5, 5.6, 4.6, 1.3);
  down -= 2.6 * g2(ax, y, 5.6, -32.6, 3.2, 1.9);
  down -= 1.1 * g2(ax, y, 14.8, -27.5, 2.2, 5);

  // mouth
  down -= 1.3 * g2(x, y, 0, -39.5, 2.4, 4.5); // philtrum
  up += 0.8 * g2(ax, y, 3.8, -39.5, 1.8, 4.5);
  const lipFade = Math.max(0, 1 - (ax / 25.5) ** 2);
  if (lipFade > 0) {
    const bow = 1.3 * Math.exp(-(((ax - 6) / 5) ** 2)) - 0.5 * Math.exp(-((x / 3.5) ** 2));
    const parting = -48 - 1.1 * (ax / 25) ** 2 + 0.35 * bow;
    up += 4.3 * lipFade ** 0.7 * Math.exp(-((((y - (parting + 3.1 + 0.55 * bow)) / 2.7) ** 2) ** 1.2));
    up += 4.8 * lipFade ** 1.1 * Math.exp(-((((y - (parting - 3.8)) / 3.3) ** 2) ** 1.2));
    down -= 2.4 * lipFade ** 0.35 * g2(0, y, 0, parting, 1, 0.95);
  }
  down -= 1.5 * g2(ax, y, 25, -49, 3.2, 3);
  down -= 2.2 * g2(x, y, 0, -60, 15, 4.2); // groove under the lip

  // chin, cheekbones, cheeks
  up += 4.2 * g2(x, y, 0, -75, 17, 9.5);
  up += 3.2 * g2(ax, y, 43, -14, 15, 11);
  down -= 1.4 * g2(ax, y, 37, -42, 13, 14);
  return [up, down];
}

/** Point on the head. phi = 0 faces front. `inset` > 0 gives the hollow inner surface. */
function point(y, phi, inset = 0) {
  const w = Math.max(WIDTH(y) - inset, 0);
  const zf = FRONT(y) - inset;
  const zb = Math.min(BACK(y) + inset, zf);
  const zc = (zf + zb) / 2;
  const d = (zf - zb) / 2;
  const s = Math.sin(phi);
  const c = Math.cos(phi);
  const n = c > 0 ? lerp(2.2, 2.45, c) : 2.15;
  const r = w < 0.01 || d < 0.01 ? 0 : (Math.abs(s / w) ** n + Math.abs(c / d) ** n) ** (-1 / n);
  let x = r * s;
  let z = zc + r * c;
  const front = smoothstep(c, 0.05, 0.55);
  if (front > 0 && r > 0) {
    const [up, down] = features(x, y);
    // the inner wall follows recesses only, so sockets never break through
    z += (inset ? down : up + down) * front * smoothstep(w, 4, 22);
  }
  // soft temple hollows and a flatter side of the skull
  x *= 1 - 0.035 * g2(0, y, 0, 20, 1, 16) * Math.exp(-(((z - 34) / 18) ** 2));
  return new THREE.Vector3(x, y * (1 - inset / HALF), z);
}

function ringHeights(coarse) {
  const ys = [];
  let y = -HALF;
  while (y < HALF) {
    ys.push(y);
    const edge = Math.min(y + HALF, HALF - y);
    let step = (y > -64 && y < 22 ? 0.85 : 2.4) * coarse;
    if (edge < 8) step = 0.35 + edge * 0.18;
    y += step;
  }
  ys.push(HALF);
  return ys;
}

export function surfaceGeometry(inset, segments = inset ? 96 : 180) {
  const ys = ringHeights(inset ? 2 : 1);
  const pos = [];
  for (const y of ys)
    for (let j = 0; j < segments; j++) {
      const u = (j / segments) * Math.PI * 2 - Math.PI;
      const v = point(y, u - 0.5 * Math.sin(u), inset); // denser at the face
      pos.push(v.x, v.y, v.z);
    }
  const idx = [];
  for (let i = 0; i < ys.length - 1; i++)
    for (let j = 0; j < segments; j++) {
      const a = i * segments + j;
      const b = i * segments + ((j + 1) % segments);
      const c = a + segments;
      const d = b + segments;
      // skip the zero-area triangles at the two poles
      if (i > 0) idx.push(a, b, c);
      if (i < ys.length - 2) idx.push(b, d, c);
    }
  if (inset) idx.reverse(); // inner wall faces inwards
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return clean(g);
}

/** One ear, sculpted from a flattened sphere. side: -1 robot right, +1 robot left. */
export function ear(side) {
  const e = H.ear;
  const g = new THREE.SphereGeometry(1, 56, 40);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const dz = v.z; // -1 back .. +1 front
    const dy = v.y;
    const taper = dy < 0 ? 1 + 0.3 * dy : 1; // narrower lobe
    let x = v.x * 5.5;
    if (v.x > 0) {
      const rr = Math.hypot((dz + 0.05) / 0.92, dy / 0.96);
      const rim = 3.6 * Math.exp(-(((rr - 0.82) / 0.13) ** 2)) * smoothstep(dy - 0.45 * dz, -0.75, -0.25);
      const antihelix = 1.8 * Math.exp(-(((rr - 0.47) / 0.1) ** 2)) * smoothstep(-dz + dy * 0.4, -0.35, 0.15);
      const concha = -4.2 * g2(dz, dy, 0.15, -0.12, 0.3, 0.3);
      const tragus = 3 * g2(dz, dy, 0.62, -0.2, 0.17, 0.19);
      x = v.x * 3.2 + (rim + antihelix + concha + tragus) * Math.min(1, v.x * 3);
    }
    p.setXYZ(i, x, dy * (e.height / 2), dz * (e.depth / 2) * taper);
  }
  if (side < 0) {
    p.array.forEach((_, i) => { if (i % 3 === 0) p.array[i] *= -1; });
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  }
  g.computeVertexNormals();
  g.rotateX(THREE.MathUtils.degToRad(-e.tilt));
  g.rotateY(side * 0.2); // back edge stands away from the skull
  g.translate(side * (WIDTH(e.y) + 1.2), e.y, e.z);
  return clean(g);
}

/** Neck solid in head coordinates, grown by `grow` for clearance. */
export function neckProfile(grow = 0) {
  const N = DIM.neck;
  return N.profile.map(([r, y]) => new THREE.Vector2(r + grow, y));
}
export function neckClearance() {
  const down = Y.headCentre - Y.torsoTop;
  const pts = neckProfile(C);
  const top = pts[pts.length - 1];
  const lathe = new THREE.LatheGeometry([new THREE.Vector2(0, pts[0].y), ...pts, new THREE.Vector2(top.x, top.y + C), new THREE.Vector2(0, top.y + C)], 64);
  lathe.translate(0, -down, -H.zOffset);
  return clean(lathe);
}

function eyeGeometry(side, z) {
  const e = H.eye;
  const g = new THREE.SphereGeometry(e.radius, 48, 36);
  g.rotateX(Math.PI / 2); // pole forward, so the iris edge follows a ring of vertices
  const p = g.attributes.position;
  const white = new THREE.Color(0xe8e4dc);
  const iris = new THREE.Color(0x3d5260);
  const pupil = new THREE.Color(0x0b0d10);
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const a = Math.acos(THREE.MathUtils.clamp(p.getZ(i) / e.radius, -1, 1));
    const c = a < 0.13 ? pupil : a < 0.37 ? iris : white;
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.translate(side * e.x, e.y, z);
  return g;
}

function headGeometry() {
  const outer = surfaceGeometry(0);
  const inner = surfaceGeometry(H.wall);
  // Add-ons are trimmed to surfaces that sit inside the wall, so no two faces coincide.
  const solidAt = (inset) => flipWinding(surfaceGeometry(inset, 120));
  const skin = solidAt(1.3); // just under the outer surface
  const core = solidAt(H.wall - 1.3); // just outside the inner surface

  let shell = merge(outer, inner);
  const ears = subtract(union(ear(-1), ear(1)), core);
  shell = union(shell, ears);

  // collar that grips the neck spigot
  const down = Y.headCentre - Y.torsoTop;
  const collar = intersect(rod([0, -HALF - 5, -H.zOffset], [0, H.collarTop, -H.zOffset], H.collarRadius, 64), skin);
  shell = union(shell, collar);
  shell = subtract(shell, neckClearance());

  // seat for each eyeball
  const frontZ = point(H.eye.y, Math.asin(H.eye.x / WIDTH(H.eye.y)) * 0.9).z;
  const lidZ = surfaceZ(outer, H.eye.x, H.eye.y + 7.5) ?? frontZ;
  const eyeZ = lidZ - H.eye.radius - 1.6;

  const split = H.splitZ;
  let front = intersect(shell, box(-120, 120, -120, 120, split, 120));
  let back = intersect(shell, box(-120, 120, -120, 120, -120, split));
  for (const s of [-1, 1]) {
    const seat = new THREE.SphereGeometry(H.eye.radius + C, 40, 28).translate(s * H.eye.x, H.eye.y, eyeZ);
    front = subtract(front, clean(seat));
  }

  // radial M3 screws: skull half -> heat-set tabs on the face half
  const probe = new THREE.Mesh(merge(outer, inner), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const axisY = -5;
  for (const deg of H.screwAngles) {
    const a = THREE.MathUtils.degToRad(deg);
    const d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const radii = (z) => {
      ray.set(new THREE.Vector3(0, axisY, z).addScaledVector(d, 300), d.clone().negate());
      const hits = ray.intersectObject(probe);
      return { out: 300 - hits[0].distance, in: 300 - hits[1].distance };
    };
    const at = (r, z) => [d.x * r, axisY + d.y * r, z];
    /** Block spanning radii r0..r1 and depths z0..z1, `w` wide. */
    const block = (r0, r1, z0, z1, w) =>
      clean(new THREE.BoxGeometry(r1 - r0, w, z1 - z0)).translate((r0 + r1) / 2, 0, (z0 + z1) / 2).rotateZ(a).translate(0, axisY, 0);

    const zs = split - 7;
    const sc = radii(zs);
    const fr = radii(split + 8);
    const face = sc.in - 2.6 - C;
    back = union(back, intersect(block(sc.in - 2.6, sc.in + 2.5, zs - 6, split - 0.05, 12), skin));
    back = subtract(back, screwCut('M3', at(sc.out, zs), [-d.x, -d.y, 0], { length: 12 }));

    front = union(front, intersect(block(Math.min(face, fr.in) - 7, fr.in + 1.4, split + 0.05, split + 12, 12), skin));
    front = union(front, block(face - 8, face, zs - 6, split + 0.6, 11.8));
    front = subtract(front, rod(at(face + 1, zs), at(face - DIM.print.insertM3.depth, zs), DIM.print.insertM3.dia / 2, 24));
  }

  return { front, back, eyeR: eyeGeometry(-1, eyeZ), eyeL: eyeGeometry(1, eyeZ) };
}

export function buildHead() {
  const g = cached('head', headGeometry);
  const group = new THREE.Group();
  group.name = 'head';
  group.position.set(0, Y.headCentre, DIM.torso.z + H.zOffset);
  const add = (geo, mat, id, open) => {
    const m = makePart(geo, mat, id);
    m.userData.open = new THREE.Vector3(...open);
    group.add(m);
    return m;
  };
  add(g.front, MAT.pla, 'head-front', [0, 90, 110]);
  add(g.back, MAT.pla, 'head-back', [0, 90, -60]);
  add(g.eyeR, MAT.eye, 'eye-R', [-20, 90, 45]);
  add(g.eyeL, MAT.eye, 'eye-L', [20, 90, 45]);
  screwsInto(group, 'head');
  return group;
}

/** Turns an inward-facing wall surface into an ordinary outward-facing solid. */
function flipWinding(g) {
  for (const name of ['position', 'normal']) {
    const a = g.attributes[name];
    for (let i = 0; i < a.count; i += 3)
      for (let k = 0; k < 3; k++) {
        const t = a.array[(i + 1) * 3 + k];
        a.array[(i + 1) * 3 + k] = a.array[(i + 2) * 3 + k];
        a.array[(i + 2) * 3 + k] = t;
      }
  }
  const n = g.attributes.normal.array;
  for (let i = 0; i < n.length; i++) n[i] *= -1;
  return g;
}

function surfaceZ(geo, x, y) {
  const mesh = new THREE.Mesh(geo);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 300), new THREE.Vector3(0, 0, -1));
  return ray.intersectObject(mesh)[0]?.point.z;
}

export function buildNeck() {
  const N = DIM.neck;
  const pts = neckProfile(0);
  const bore = N.boreRadius;
  const profile = [new THREE.Vector2(bore, pts[0].y), ...pts, new THREE.Vector2(bore, pts[pts.length - 1].y), new THREE.Vector2(bore, pts[0].y)];
  // flat shading per segment keeps the machined edges crisp
  const geo = merge(...profile.slice(1).map((p, i) => new THREE.LatheGeometry([profile[i], p], 72)));
  const m = makePart(geo, MAT.plaAccent, 'neck');
  m.position.set(0, Y.torsoTop, DIM.torso.z);
  m.userData.open = new THREE.Vector3(0, 55, 0);
  return m;
}
