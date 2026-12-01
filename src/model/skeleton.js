// The arm's joint tree, shared by the 3D model, the pose sliders and the IK solver.
// Built as the robot's LEFT arm (+X lateral); the right arm is the same tree with scale.x = -1.
// Hand frame: wrist at origin, fingers -Y, palm +Z, thumb +X.
import * as THREE from 'three';
import { DIM, Y } from './dimensions.js';

const { upper, forearm, shoulderHalfSpan } = DIM.arm;
export const RAD = THREE.MathUtils.DEG2RAD;

export const LIMITS = {
  J1: [-40, 170], J2: [-30, 150], J2T: [-90, 90], J3: [0, 150], J4: [-150, 150], J5: [-90, 90],
  f1: [0, 100], f2: [0, 100], f3: [0, 100], f4: [0, 100], f5: [0, 100], f6: [0, 100], f7: [0, 100],
};
export const ARM_KEYS = ['J1', 'J2', 'J2T', 'J3', 'J4', 'J5'];
export const LABELS = {
  J1: 'J1 shoulder rotate', J2: 'J2 shoulder lift', J2T: 'J2T upper-arm twist', J3: 'J3 elbow', J4: 'J4 wrist rotate', J5: 'J5 wrist bend',
  f1: 'Thumb curl', f2: 'Index curl', f3: 'Middle curl', f4: 'Ring curl', f5: 'Pinky curl', f6: 'Thumb swing', f7: 'Thumb rotation',
};

export const FINGERS = [
  { key: 'f2', name: 'index', x: 25, y: -75, splay: 6, seg: [30, 22, 19], r: 8.3 },
  { key: 'f3', name: 'middle', x: 7.5, y: -77, splay: -1, seg: [32, 23, 18], r: 8.5 },
  { key: 'f4', name: 'ring', x: -10, y: -75, splay: -5, seg: [30, 22, 18], r: 8.1 },
  { key: 'f5', name: 'pinky', x: -26, y: -69, splay: -11, seg: [24, 18, 16], r: 7.3 },
];
export const THUMB = { name: 'thumb', x: 27, y: -28, z: 4, seg: [36, 27, 22], r: 9.8 };

export const REST = { J1: -6, J2: 14, J2T: 0, J3: 100, J4: 70, J5: 0, f1: 10, f2: 12, f3: 14, f4: 16, f5: 18, f6: 25, f7: 20 };

const node = (parent, x = 0, y = 0, z = 0) => {
  const n = new THREE.Object3D();
  n.position.set(x, y, z);
  parent.add(n);
  return n;
};

/** side: +1 robot left, -1 robot right. */
export function buildSkeleton(side) {
  const root = new THREE.Group();
  root.position.set(side * shoulderHalfSpan, Y.shoulder, DIM.torso.z);
  root.scale.x = side;
  const j1 = node(root);
  const j2 = node(j1);
  // upper-arm twist about the arm's own axis. Its position along that axis does not
  // change the motion, so it sits at the J2 origin and lower-arm coordinates stay valid.
  const j2t = node(j2);
  const j3 = node(j2t, 0, -upper);
  const j4 = node(j3);
  const j5 = node(j4, 0, -forearm);
  const hand = node(j5);
  hand.rotation.y = Math.PI; // J4 = 0 faces the palm forward when the forearm is raised

  const fingers = FINGERS.map((f) => {
    const a = node(hand, f.x, f.y);
    a.rotation.order = 'ZXY';
    const b = node(a, 0, -f.seg[0]);
    const c = node(b, 0, -f.seg[1]);
    return { ...f, joints: [a, b, c], tip: node(c, 0, -f.seg[2]) };
  });
  const t0 = node(hand, THUMB.x, THUMB.y, THUMB.z);
  t0.rotation.order = 'ZXY';
  const t1 = node(t0, 0, -THUMB.seg[0]);
  const t2 = node(t1, 0, -THUMB.seg[1]);
  const thumb = { ...THUMB, joints: [t0, t1, t2], tip: node(t2, 0, -THUMB.seg[2]) };

  const pose = { ...REST };
  function apply(changes = {}) {
    for (const [k, v] of Object.entries(changes)) pose[k] = THREE.MathUtils.clamp(v, ...LIMITS[k]);
    j1.rotation.x = -pose.J1 * RAD;
    j2.rotation.z = pose.J2 * RAD;
    j2t.rotation.y = pose.J2T * RAD; // positive turns the forearm outward
    j3.rotation.x = -pose.J3 * RAD;
    j4.rotation.y = pose.J4 * RAD;
    j5.rotation.x = pose.J5 * RAD;
    for (const f of fingers) {
      const c = pose[f.key] / 100;
      f.joints[0].rotation.set(-c * 88 * RAD, 0, f.splay * RAD);
      f.joints[1].rotation.x = -c * 100 * RAD;
      f.joints[2].rotation.x = -c * 62 * RAD;
    }
    const c = pose.f1 / 100;
    const swing = pose.f6 / 100;
    const turn = pose.f7 / 100;
    t0.rotation.set(-turn * 62 * RAD, -turn * 45 * RAD, THREE.MathUtils.lerp(62, -28, swing) * RAD);
    t1.rotation.set(-c * 50 * RAD, 0, -c * 32 * RAD);
    t2.rotation.set(-c * 62 * RAD, 0, -c * 22 * RAD);
  }
  apply();

  return { side, root, j1, j2, j2t, j3, j4, j5, hand, fingers, thumb, digits: [thumb, ...fingers], pose, apply };
}
