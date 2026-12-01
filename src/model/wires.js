// 3D wiring: smooth tubes routed through the torso channels and along each arm.
import * as THREE from 'three';
import { DIM } from './dimensions.js';
import { anchors, tag } from './part.js';
import wiring from '../data/wiring.json' with { type: 'json' };

export const WIRES = wiring.wires;
const Z = DIM.torso.z;
const LEVELS = ['inboard', 'shoulder', 'upper', 'lower', 'elbow', 'forearm', 'sleeve', 'wristTop'];
const reach = { J1: 0, J2: 1, J2T: 2, J3: 3, J4: 5, J5: 7 }; // how far down the arm each joint sits

const partOf = (end) => end.split(':')[0];
const inTray = (id) => /^(rpi4$|bus-|pca|buck|relay|fuse)/.test(id);
const onFront = (id) => /^(fuse-|bus-12v|bus-gnd)/.test(id); // front face of the tray

function radius(w) {
  if (w.group === 'usb') return 1.7;
  if (w.group === 'ac' || w.gauge === '16 AWG') return 1.4;
  return w.group === 'servo-bus' ? 1.1 : 0.7;
}

/** Points (robot frame, mm) for one wire. `i` spreads neighbouring wires apart. */
function route(robot, w, i) {
  const at = (key) => robot.worldToLocal(anchors.get(key).getWorldPosition(new THREE.Vector3()));
  const [a, b] = [at(w.from), at(w.to)];
  const [fa, fb] = [partOf(w.from), partOf(w.to)];
  const j = new THREE.Vector3(((i % 5) - 2) * 1.6, ((i % 3) - 1) * 1.4, ((i % 4) - 1.5) * 1.8);
  const V = (x, y, z) => new THREE.Vector3(x, y, z).add(j);
  const arm = /^(st|mg)-([RL])-(J\dT?|\d)/.exec(fb);

  if (arm) {
    const S = arm[2];
    const s = S === 'R' ? -1 : 1;
    const level = reach[arm[3]] ?? 6; // finger servos sit in the sleeve
    const from = /^st-[RL]-(J\dT?)/.exec(fa);
    const via = (from ? LEVELS.slice(reach[from[1]], level + 1) : LEVELS.slice(0, level + 1)).map((n) => at(`way-${S}:${n}`).add(j));
    const lead = from ? [] : [a.clone().add(new THREE.Vector3(0, 0, -12)), V(s * 95, a.y, Z - 5),
      V(s * 95, 268, Z - 5), V(s * 86, 296, Z - 22)];
    return [a, ...lead, ...via, b];
  }
  const baseA = !inTray(fa);
  const baseB = !inTray(fb);
  if (baseA && baseB) {
    // along the base; the e-stop run goes round the right-hand end of the torso
    if (fa === 'fuse-F2' || fa === 'estop' || fb === 'estop') return [a, V(180, 24, 40), V(150, 24, -22), b];
    return [a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 12, 0)).add(j), b];
  }
  if (baseA !== baseB) {
    // through the cable notch at the back of the pelvis
    const [outer, inner] = baseA ? [a, b] : [b, a];
    const id = baseA ? fa : fb;
    const run = id === 'usb-mic' ? [V(-165, 24, 105), V(-150, 24, -18)] : id === 'estop' ? [V(180, 24, 40), V(150, 24, -18)] : [];
    const path = [outer, ...run, V(0, 34, -30), V(0, 40, 24), V(inner.x * 0.6, 68, Z - 12), inner.clone().add(new THREE.Vector3(0, 0, -10)), inner];
    return baseA ? path : path.reverse();
  }
  // between the two tray faces: pass under the bottom edge
  if (onFront(fa) !== onFront(fb)) {
    const [front, back] = onFront(fa) ? [a, b] : [b, a];
    const path = [front, V(front.x, front.y, Z + 24), V(front.x, 68, Z + 18), V(back.x, 68, Z - 16), V(back.x, back.y, Z - 24), back];
    return onFront(fa) ? path : path.reverse();
  }
  if (onFront(fa)) return [a, V(a.x, a.y, Z + 30), V((a.x + b.x) / 2, (a.y + b.y) / 2 - 6, Z + 34), V(b.x, b.y, Z + 30), b];
  // both on the back face: lift off the boards, cross, drop back
  const lift = Z - 38 - (i % 6) * 3.5;
  return [a, V(a.x, a.y, lift), V((a.x + b.x) / 2, (a.y + b.y) / 2 - 8, lift - 4), V(b.x, b.y, lift), b];
}

export function buildWires(robot) {
  const group = new THREE.Group();
  group.name = 'wiring';
  const items = WIRES.map((w, i) => {
    const striped = !!w.stripe;
    const mat = new THREE.MeshStandardMaterial({ color: striped ? 0xffffff : new THREE.Color(w.color), roughness: 0.55, vertexColors: striped });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    tag(mesh, { id: `wire-${w.id}`, name: `Wire ${w.id}: ${w.signal}`, layer: 'wiring', assembly: 'wiring', wire: w });
    group.add(mesh);
    return { w, i, mesh };
  });
  robot.add(group);

  function update() {
    robot.updateMatrixWorld(true);
    for (const { w, i, mesh } of items) {
      if (!anchors.has(w.from) || !anchors.has(w.to)) continue;
      const pts = route(robot, w, i);
      const segments = Math.min(120, pts.length * 12);
      mesh.geometry.dispose();
      mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), segments, radius(w), 6);
      if (w.stripe) {
        const colors = [];
        const [c1, c2] = [new THREE.Color(w.color), new THREE.Color(w.stripe)];
        for (let s = 0; s <= segments; s++) for (let r = 0; r <= 6; r++) colors.push(...(s % 4 < 2 ? c1 : c2).toArray());
        mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      }
    }
  }
  update();
  return { group, update };
}
