// Numeric IK: coordinate descent over the six arm joints with several starting poses.
import * as THREE from 'three';
import { buildSkeleton, ARM_KEYS, LIMITS } from './skeleton.js';
import { armCollision } from './collide.js';

const scratch = { '-1': buildSkeleton(-1), 1: buildSkeleton(1) };
// starting poses as [J1, J2, J3, J4, J5]; the upper-arm twist is added below
const BASE = [
  [20, 10, 120, 0, 0], [45, -10, 135, 0, 20], [70, -5, 110, 40, 10], [30, 30, 140, -40, 30], [90, 20, 100, 60, -10],
  [10, 5, 140, 90, 40], [60, 40, 130, -90, 20], [-20, -10, 140, -90, -40], [-10, -25, 120, -150, -60], [30, -25, 90, -120, -60],
  [0, -10, 130, 150, 60], [100, -10, 80, 0, 40], [0, 20, 90, 60, 0], [40, 0, 145, 20, 60],
];
const seed = ([J1, J2, J3, J4, J5], J2T) => ({ J1, J2, J2T, J3, J4, J5 });
// reaching across the body is a separate branch, so also start with the arm twisted
const SEEDS = [...BASE.map((q) => seed(q, 0)), ...[-45, 45, -80, 80].flatMap((t) => [0, 1, 8].map((i) => seed(BASE[i], t)))];
const tip = new THREE.Vector3();

/**
 * Send one fingertip to `target` (mm, robot frame).
 * hand: finger values to hold. digit: 'thumb' | 'index' | ... lock: {J2T: [0, 0]} fixes a joint.
 * Returns the best pose found.
 */
export function solve(side, target, { digit = 'index', hand = {}, tolerance = 8, lock = {} } = {}) {
  const limits = { ...LIMITS, ...lock };
  const arm = scratch[side];
  const finger = arm.digits.find((d) => d.name === digit);
  const evaluate = (q) => {
    arm.apply({ ...hand, ...q });
    arm.root.updateMatrixWorld(true);
    const distance = finger.tip.getWorldPosition(tip).distanceTo(target);
    const hit = armCollision(arm, digit);
    // a small comfort term keeps the wrist from sitting at its limits
    return { distance, hit, cost: distance + hit * 2.5 + 0.01 * (Math.abs(q.J4) + Math.abs(q.J5) + Math.abs(q.J2T)) };
  };
  let best = null;
  for (const start of SEEDS) {
    const q = {};
    for (const k of ARM_KEYS) q[k] = THREE.MathUtils.clamp(start[k], ...limits[k]);
    let now = evaluate(q);
    for (let step = 24; step > 0.4; step *= 0.6) {
      for (let pass = 0, moved = true; moved && pass < 25; pass++) {
        moved = false;
        for (const key of ARM_KEYS)
          for (const dir of [1, -1]) {
            const trial = { ...q, [key]: THREE.MathUtils.clamp(q[key] + dir * step, ...limits[key]) };
            if (trial[key] === q[key]) continue;
            const r = evaluate(trial);
            if (r.cost < now.cost - 1e-3) {
              q[key] = trial[key];
              now = r;
              moved = true;
              break;
            }
          }
      }
    }
    if (!best || now.cost < best.cost) best = { ...now, q: { ...q } };
    if (best.distance < tolerance / 2 && best.hit < 1) break;
  }
  const pose = { ...hand };
  for (const k of ARM_KEYS) pose[k] = Math.round(best.q[k] * 10) / 10;
  return { pose, distance: best.distance, collision: best.hit, ok: best.distance <= tolerance && best.hit < 2 };
}
