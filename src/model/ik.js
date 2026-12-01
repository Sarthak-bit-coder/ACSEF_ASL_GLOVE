// Numeric IK: coordinate descent over J1–J5 with several starting poses.
import * as THREE from 'three';
import { buildSkeleton, ARM_KEYS, LIMITS } from './skeleton.js';
import { armCollision } from './collide.js';

const scratch = { '-1': buildSkeleton(-1), 1: buildSkeleton(1) };
const SEEDS = [
  [20, 10, 120, 0, 0], [45, -10, 135, 0, 20], [70, -5, 110, 40, 10], [30, 30, 140, -40, 30], [90, 20, 100, 60, -10],
  [10, 5, 140, 90, 40], [60, 40, 130, -90, 20], [-20, -10, 140, -90, -40], [-10, -25, 120, -150, -60], [30, -25, 90, -120, -60], [0, -10, 130, 150, 60], [100, -10, 80, 0, 40], [0, 20, 90, 60, 0], [40, 0, 145, 20, 60],
];
const tip = new THREE.Vector3();

/**
 * Send one fingertip to `target` (mm, robot frame).
 * hand: finger values to hold. digit: 'thumb' | 'index' | ... Returns the best pose found.
 */
export function solve(side, target, { digit = 'index', hand = {}, tolerance = 8 } = {}) {
  const arm = scratch[side];
  const finger = arm.digits.find((d) => d.name === digit);
  const evaluate = (q) => {
    arm.apply({ ...hand, J1: q[0], J2: q[1], J3: q[2], J4: q[3], J5: q[4] });
    arm.root.updateMatrixWorld(true);
    const distance = finger.tip.getWorldPosition(tip).distanceTo(target);
    const hit = armCollision(arm, digit);
    // a small comfort term keeps the wrist from sitting at its limits
    return { distance, hit, cost: distance + hit * 2.5 + 0.01 * (Math.abs(q[3]) + Math.abs(q[4])) };
  };
  let best = null;
  for (const seed of SEEDS) {
    const q = [...seed];
    let now = evaluate(q);
    for (let step = 24; step > 0.4; step *= 0.6) {
      for (let pass = 0, moved = true; moved && pass < 25; pass++) {
        moved = false;
        for (let i = 0; i < 5; i++)
          for (const dir of [1, -1]) {
            const [lo, hi] = LIMITS[ARM_KEYS[i]];
            const trial = [...q];
            trial[i] = THREE.MathUtils.clamp(q[i] + dir * step, lo, hi);
            const r = evaluate(trial);
            if (r.cost < now.cost - 1e-3) {
              q[i] = trial[i];
              now = r;
              moved = true;
              break;
            }
          }
      }
    }
    if (!best || now.cost < best.cost) best = { ...now, q: [...q] };
    if (best.distance < tolerance / 2 && best.hit < 1) break;
  }
  const pose = { ...hand };
  ARM_KEYS.forEach((k, i) => (pose[k] = Math.round(best.q[i] * 10) / 10));
  return { pose, distance: best.distance, collision: best.hit, ok: best.distance <= tolerance && best.hit < 2 };
}
