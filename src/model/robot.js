// Assembles every sub-assembly. Used by the app and by the Node scripts.
import * as THREE from 'three';
import { buildBase } from './base.js';
import { buildTorso } from './torso.js';
import { buildHead, buildNeck } from './head.js';
import { buildTouchTargets } from './touchTargets.js';
import { buildArm } from './arm.js';
import { buildElectronics } from './electronics.js';

/** Everything in millimetres; the caller scales the group afterwards. */
export function buildRobot() {
  const robot = new THREE.Group();
  const torso = buildTorso();
  const head = buildHead();
  robot.add(buildBase(), torso, buildNeck(), head);
  const arms = { R: buildArm(-1), L: buildArm(1) };
  robot.add(arms.R.root, arms.L.root);
  robot.add(buildElectronics());
  robot.updateMatrixWorld(true);
  const targets = buildTouchTargets({ head, torso });
  robot.add(targets);
  return { robot, arms, targets, torso, head };
}
