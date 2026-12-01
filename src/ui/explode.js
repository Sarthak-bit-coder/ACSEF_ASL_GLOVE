// Exploded view: every part slides out from its assembly, staggered base -> fingers -> electronics.
import * as THREE from 'three';

const ORDER = ['base', 'torso', 'head', 'shoulder', 'upper-arm', 'forearm', 'hand', 'fingers', 'electronics'];
export function stageOf(meta) {
  if (meta.stage) return ORDER.indexOf(meta.stage);
  const a = meta.assembly ?? '';
  if (a.startsWith('electronics') || a === 'base-electronics') return 8;
  const i = ORDER.indexOf(a.replace(/^(left|right)-/, ''));
  return i < 0 ? 0 : i;
}

export function setupExplode(robot, parts) {
  const centre = new THREE.Vector3(0, 320, 60);
  let items = [];
  let amount = 0;
  const lineGeo = new THREE.BufferGeometry();
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineDashedMaterial({ color: 0x8c97a8, dashSize: 6, gapSize: 5, transparent: true }));
  lines.visible = false;
  lines.frustumCulled = false;
  robot.add(lines);

  /** Recompute where each part goes; call while assembled (or after a pose change). */
  function prepare() {
    for (const o of parts) if (o.userData.home) o.position.copy(o.userData.home);
    robot.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const entries = parts
      .filter((o) => o.userData.part.layer !== 'wiring')
      .map((o) => {
        o.userData.home ??= o.position.clone();
        box.setFromObject(o);
        const c = robot.worldToLocal(box.getCenter(new THREE.Vector3()));
        return { o, c, meta: o.userData.part, stage: stageOf(o.userData.part) };
      });
    const groups = new Map();
    for (const e of entries) {
      const g = groups.get(e.meta.assembly) ?? groups.set(e.meta.assembly, new THREE.Box3()).get(e.meta.assembly);
      g.expandByPoint(e.c);
    }
    items = entries.map((e) => {
      const a = e.meta.assembly ?? '';
      const mid = groups.get(a).getCenter(new THREE.Vector3());
      const spread = e.c.clone().sub(mid);
      const off = new THREE.Vector3();
      const arm = /^(left|right)-/.exec(a);
      if (e.o.userData.open) off.copy(e.o.userData.open).multiplyScalar(1.3);
      else if (arm) {
        const s = arm[1] === 'left' ? 1 : -1;
        off.set(s * (110 + (e.stage - 3) * 80), 150, 60 + (e.stage - 3) * 25).add(spread.multiplyScalar(1.6));
      } else if (a === 'electronics-tray') off.set(spread.x * 1.1, spread.y * 0.9 + 40, -330 + spread.z * 2);
      else if (a === 'base-electronics') off.set(mid.x * 0.2 + spread.x * 0.5, 90 + spread.y, spread.z * 0.7 + (e.c.z - centre.z) * 0.5);
      else off.copy(e.c).sub(centre).multiplyScalar(e.meta.layer === 'base' ? 0.12 : 0.6);
      if (e.meta.id === 'plywood' || e.meta.id === 'table') off.set(0, e.meta.id === 'table' ? -150 : -70, 0);
      if (e.meta.layer === 'fastener' && e.meta.bom === 'screw-kit' && e.o.isMesh) {
        // screws back straight out of their holes
        const out = new THREE.Vector3(0, -1, 0).applyQuaternion(e.o.getWorldQuaternion(new THREE.Quaternion()));
        off.addScaledVector(out, 45);
      }
      const target = robot.localToWorld(e.c.clone().add(off));
      const from = robot.localToWorld(e.c.clone());
      const parent = e.o.parent;
      const delta = parent.worldToLocal(target).sub(parent.worldToLocal(from));
      return { ...e, off, delta };
    });
    apply(amount);
  }

  function apply(value) {
    amount = value;
    const pts = [];
    for (const it of items) {
      const k = THREE.MathUtils.smootherstep(THREE.MathUtils.clamp((amount - it.stage * 0.065) / (1 - 8 * 0.065), 0, 1), 0, 1);
      it.o.position.copy(it.o.userData.home).addScaledVector(it.delta, k);
      if (amount > 0.97 && it.o.visible && it.meta.layer !== 'fastener' && it.meta.layer !== 'tendon' && it.stage !== 7)
        pts.push(it.c, it.c.clone().add(it.off));
    }
    lines.visible = pts.length > 0;
    if (pts.length) {
      lineGeo.dispose();
      lineGeo.setFromPoints(pts);
      lines.computeLineDistances();
    }
  }

  return { prepare, apply, get amount() { return amount; } };
}
