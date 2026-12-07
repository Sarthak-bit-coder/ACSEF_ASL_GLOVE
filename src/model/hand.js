// Hand: two-part palm, pin-jointed fingers, return springs and flexor tendon guides.
import * as THREE from 'three';
import { MAT } from './materials.js';
import { union, subtract, intersect, box, rod } from './csg.js';
import { loft } from './loft.js';
import { makePart, bought, cached } from './part.js';
import { tpuBand, tendonRuns } from './servos.js';

const PALM = [[-22, 28, 8], [-28, 33, 10.5], [-40, 36.5, 12.5], [-55, 37.5, 12], [-70, 36.5, 10], [-77, 32, 7.5], [-80, 27, 3]];

function palm() {
  const outer = union(
    loft(PALM, { n: 3.5, segments: 56 }),
    loft([[-23, 4, 3], [-27, 11, 7], [-36, 15, 10.5], [-46, 12, 9], [-54, 4, 3]], { n: 2, cx: 19, cz: 4 }),
  );
  const inner = loft(PALM.slice(1, -2).map(([y, a, b]) => [y, a - 2.6, b - 2.6]), { n: 3.5, segments: 48 });
  const shell = subtract(outer, inner);
  return { front: intersect(shell, box(-60, 60, -90, 0, 0.013, 30)), back: intersect(shell, box(-60, 60, -90, 0, -30, 0.013)) };
}

/** One tapered segment along −Y with a knuckle at the top; the last one gets a rounded tip. */
function phalanx(length, r, tip) {
  const s = [[r * 0.5, r * 0.55], [r * 0.2, r * 0.9], [-r * 0.15, r * 1.02], [-r * 0.8, r * 0.9], [-length * 0.6, r * 0.82]];
  if (tip) s.push([-length + r * 0.9, r * 0.82], [-length + r * 0.5, r * 0.72], [-length + r * 0.18, r * 0.5], [-length, r * 0.12]);
  else s.push([-length + r * 0.75, r * 0.9], [-length + r * 0.45, r * 0.72], [-length + r * 0.35, r * 0.45]);
  return loft(s.map(([y, k]) => [y, k, k * 0.93]), { n: 2.3, segments: 28 });
}

/** Meshes for the hand; `S` is 'L' | 'R'. Returns springs to be stretched each pose. */
export function buildHand(arm, S) {
  const shells = cached('palm', palm);
  arm.hand.add(makePart(shells.front, MAT.pla, 'palm-front', {}, S), makePart(shells.back, MAT.pla, 'palm-back', {}, S));
  const springs = [];
  for (const d of arm.digits) {
    d.joints.forEach((joint, i) => {
      const r = d.r * (1 - 0.1 * i) * (d.name === 'thumb' && i === 0 ? 1.08 : 1);
      const geo = cached(`phalanx-${d.name}-${i}`, () => ({
        g: phalanx(d.seg[i], r, i === 2),
        pin: rod([-r * 1.04, 0, 0], [r * 1.04, 0, 0], 2.1, 14),
      }));
      const label = `${d.name} ${d.name === 'thumb' ? ['metacarpal', 'proximal', 'distal'][i] : ['proximal', 'middle', 'distal'][i]}`;
      const mesh = makePart(geo.g, MAT.pla, 'phalanx', { suffix: `${d.name}-${i + 1}`, name: label }, S);
      mesh.userData.part.stage = 'fingers';
      const pin = new THREE.Mesh(geo.pin, MAT.plaAccent);
      pin.castShadow = true;
      mesh.add(pin);
      joint.add(mesh);
    });
    // dorsal return spring across the first joint
    const thumb = d.name === 'thumb';
    const a = new THREE.Object3D();
    const b = new THREE.Object3D();
    a.position.set(...(thumb ? [18, -30, -11.5] : [d.x, d.y + 20, -12.5]));
    b.position.set(0, thumb ? -d.seg[0] * 0.5 : -d.seg[0] * 0.55, -d.r - 1.8);
    arm.hand.add(a);
    d.joints[0].add(b);
    const mesh = tpuBand(3, 0.8); // printed in TPU instead of a bought spring
    const part = bought(new THREE.Group().add(mesh), `${S}-spring-${d.name}`, {
      bom: 'tpu-filament', name: `Return band (TPU), ${d.name}`, layer: 'tendon', assembly: `${S === 'R' ? 'right' : 'left'}-hand`, stage: 'fingers',
    });
    arm.root.add(part);
    springs.push({ mesh, a, b });
  }
  return springs;
}

/** Tendon from a pulley anchor, through the wrist axis, to a digit. */
export function buildTendons(arm, S, pulleys) {
  const at = (parent, x, y, z) => {
    const n = new THREE.Object3D();
    n.position.set(x, y, z);
    parent.add(n);
    return n;
  };
  const [thumb, ...fingers] = arm.digits;
  const t = thumb.joints;
  const links = [];
  for (const p of pulleys) {
    const wx = p.wristX;
    const path = [p.anchor, at(arm.j4, wx, -170, p.front * 6), at(arm.j5, wx, 0, 0), at(arm.hand, -wx, -25, 6)];
    const finger = fingers.find((f) => f.key === p.key);
    if (finger) {
      const { r, seg, joints } = finger;
      path.push(at(arm.hand, finger.x, finger.y + 10, r + 2.5), at(joints[0], 0, -seg[0] * 0.55, r + 0.5),
        at(joints[1], 0, -seg[1] * 0.5, r * 0.9), at(joints[2], 0, -seg[2] * 0.6, r * 0.75));
    } else if (p.key === 'f1') {
      path.push(at(arm.hand, 22, -32, 14), at(t[0], 0, -20, thumb.r + 1), at(t[1], 0, -14, thumb.r), at(t[2], 0, -13, thumb.r * 0.7));
    } else if (p.key === 'f6') {
      path.push(at(arm.hand, 12, -40, 13), at(t[0], -thumb.r, -22, 3));
    } else {
      path.push(at(arm.hand, 22, -24, 13), at(t[0], thumb.r, -14, thumb.r * 0.5));
    }
    const group = bought(new THREE.Group(), `${S}-tendon-${p.key}`, {
      bom: 'braid-50lb', name: `Tendon, ${p.label}`, layer: 'tendon', assembly: `${S === 'R' ? 'right' : 'left'}-hand`, stage: 'fingers',
    });
    const mesh = tendonRuns(path.length - 1);
    group.add(mesh);
    for (let i = 1; i < path.length; i++) links.push({ mesh, index: i - 1, a: path[i - 1], b: path[i] });
    arm.root.add(group);
  }
  return links;
}
