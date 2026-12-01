// Places on the face and body that ASL signs touch or point to.
// "R" / "L" are the robot's own right and left (right = -X).
import * as THREE from 'three';
import { DIM, Y } from './dimensions.js';
import { MAT } from './materials.js';

const chestY = Y.shoulder - 75;
const stomachY = Y.shellBottom + 85;

// surface: which assembly to project onto. from/dir: ray in that assembly's frame.
const front = (x, y) => ({ from: [x, y, 400], dir: [0, 0, -1] });
const sideRay = (s, y, z) => ({ from: [s * 400, y, z], dir: [-s, 0, 0] });
const pair = (id, name, surface, ray, signs) =>
  [[-1, 'R', 'right'], [1, 'L', 'left']].map(([s, k, word]) => ({
    id: `${id}-${k}`, name: `${name} (${word})`, surface, ...ray(s), signs,
  }));

export const touchTargets = [
  { id: 'forehead', name: 'Forehead', surface: 'head', ...front(0, 46), signs: ['FATHER', 'KNOW', 'REMEMBER'] },
  ...pair('temple', 'Temple', 'head', (s) => sideRay(s, 22, 36), ['THINK', 'DREAM', 'UNDERSTAND']),
  { id: 'eyes', name: 'Eyes (right side)', surface: 'head', ...front(-27, -9), signs: ['SEE', 'LOOK'] },
  { id: 'nose', name: 'Nose', surface: 'head', ...front(0, -24), signs: ['FLOWER', 'SMELL', 'BORED'] },
  { id: 'mouth', name: 'Mouth', surface: 'head', ...front(0, -45.5), signs: ['EAT', 'DRINK', 'TALK'] },
  { id: 'chin', name: 'Chin', surface: 'head', ...front(0, -74), signs: ['MOTHER', 'THANK-YOU', 'GOOD'] },
  ...pair('cheek', 'Cheek', 'head', (s) => front(s * 41, -30), ['GIRL', 'HOME', 'TOMORROW']),
  ...pair('ear', 'Ear', 'head', (s) => sideRay(s, -10, -11), ['HEAR', 'DEAF']),
  { id: 'chest', name: 'Chest centre', surface: 'torso', ...front(0, chestY), signs: ['ME', 'MY', 'PLEASE', 'SORRY', 'FINE'] },
  ...pair('shoulder', 'Shoulder', 'torso', (s) => ({ from: [s * 112, Y.torsoTop + 200, DIM.torso.z], dir: [0, -1, 0] }), ['RESPONSIBILITY']),
  { id: 'stomach', name: 'Stomach', surface: 'torso', ...front(0, stomachY), signs: ['HUNGRY', 'SICK'] },
];

/**
 * Adds a glowing marker for each target, snapped to the real surface.
 * Call before the robot root is scaled, while everything is still in millimetres.
 */
export function buildTouchTargets(assemblies) {
  const group = new THREE.Group();
  group.name = 'touch-targets';
  const ray = new THREE.Raycaster();
  for (const t of touchTargets) {
    const host = assemblies[t.surface];
    host.updateWorldMatrix(true, true);
    const origin = new THREE.Vector3(...t.from);
    if (t.surface === 'head') origin.add(host.position);
    ray.set(origin, new THREE.Vector3(...t.dir));
    const hit = ray.intersectObject(host, true)[0];
    if (!hit) {
      console.warn(`touch target ${t.id}: no surface found`);
      continue;
    }
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (normal.dot(ray.ray.direction) > 0) normal.negate();
    const position = hit.point.clone().addScaledVector(normal, 1.5);

    const marker = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 14), MAT.target.clone());
    const halo = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), MAT.targetHalo.clone());
    halo.raycast = () => {};
    marker.add(halo);
    marker.position.copy(position);
    marker.userData.target = { ...t, position, normal, host: t.surface };
    group.add(marker);
  }
  return group;
}
