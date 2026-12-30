// One arm, built on the left (+X) tree and mirrored for the right by the skeleton.
import * as THREE from 'three';
import { MAT } from './materials.js';
import { union, subtract, intersect, box, rod, screwCut, screwLog, dropSlivers } from './csg.js';
import { loft } from './loft.js';
import { roundedPrism } from './torso.js';
import { makePart, bought, cached, screwsInto, anchor, tag } from './part.js';
import { servoPocket, servoMatrix, placed, mgTray } from './brackets.js';
import { st3215, mg90s, bearing, spring, stretch, stretchRun, disc } from './servos.js';
import { buildSkeleton, LABELS } from './skeleton.js';
import { buildHand, buildTendons } from './hand.js';

const J1 = servoMatrix([-40, 0, 0], [1, 0, 0], [0, -1, 0]);
const J2 = servoMatrix([0, 0, 14.5], [0, 0, 1], [0, 1, 0]);
// twist servo: axis down the upper arm, long side front-to-back
const J2T = servoMatrix([0, -114, 0], [0, -1, 0], [0, 0, -1]);
const J3 = servoMatrix([16, -230, 0], [1, 0, 0], [0, 1, 0]);
const J4 = servoMatrix([0, -78, 0], [0, -1, 0], [-1, 0, 0]);
const J5 = servoMatrix([-1, -210, 0], [-1, 0, 0], [0, 1, 0]);
// J2 counterbalance spring anchors (mm). Middle hole is the default; the others are for tuning once the spring rate is measured.
const SPRING_POST_Y = [54, 68, 82];
const SPRING_LUG_Y = -70;
const PILOT = 1.35; // radius of the hole an M3 grub screw cuts its own thread into
const pocket = (m, opts) => placed(() => servoPocket(opts), m, screwLog);

/** Flat yoke arm lying in the Y–Z plane between x0 and x1. */
const sideArm = (x0, x1, y0, y1, halfZ) => dropSlivers(roundedPrism(halfZ * 2, y0, y1, halfZ - 1, x0, x1).rotateY(Math.PI / 2));
/** Four M3 horn screws around a joint axis. */
function hornScrews(g, centre, dir, u, v, length = 7) {
  for (const [a, b] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) {
    const at = centre.map((c, i) => c + u[i] * a + v[i] * b);
    g = subtract(g, screwCut('M3', at, dir, { length }));
  }
  return g;
}

/** Hollow plug that slides up inside a tube (cables pass through), pilot holes for two cross screws at `ys`. */
function spigot(g, y0, y1, rx, rz, ys) {
  let ring = subtract(loft([[y1, rx, rz], [y0, rx, rz]], { n: 3 }), loft([[y1 + 2, rx - 3, rz - 3], [y0 - 2, rx - 3, rz - 3]], { n: 3 }));
  // pilot holes go into the plain ring first: cutting them after the union leaves cracks
  for (const s of [-1, 1]) ring = subtract(ring, rod([s * (rx - 5), ys, 0], [s * (rx + 1), ys, 0], PILOT, 16));
  const out = union(dropSlivers(g), dropSlivers(ring));
  return out;
}

const printed = {
  'j1-bracket': () => {
    let g = union(pocket(J1), box(-33.4, -26.5, -23, 23, -23, 23));
    for (const s of [-1, 1]) g = union(g, box(-48, -33, -22.8, 12.8, s > 0 ? 16.2 : -22.8, s > 0 ? 22.8 : -16.2));
    g = subtract(g, rod([-34.5, 0, 0], [-30.4, 0, 0], 10.4)); // spigot clearance, right through to the bearing seat
    g = subtract(g, rod([-30.5, 0, 0], [-25, 0, 0], 13.55)); // 6704 seat (20 × 27 × 4)
    for (const y of [-19, 19]) for (const z of [-19, 19]) g = subtract(g, rod([-33, y, z], [-25, y, z], 2.1, 16));
    return g;
  },
  shoulder: () => {
    let g = union(pocket(J2, { bearing: '625' }), rod([-24, 0, 0], [-16, 0, 0], 11), box(-6, 6, 34, 89, -33, -22));
    // J1 keyed joint: a 20 mm spigot runs through the 6704 bearing and 4 × M3 screw it to the servo horn.
    // Fit these screws from inside the J2 pocket, before the J2 servo goes in.
    g = union(g, rod([-33.8, 0, 0], [-23, 0, 0], 10, 56));
    g = subtract(g, rod([-36, 0, 0], [-30.5, 0, 0], 4.5)); // room for the horn's centre screw
    g = hornScrews(g, [-20, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], 16);
    // three spring anchor holes: a higher one lengthens the lever at J2 (default is the middle one)
    for (const y of SPRING_POST_Y) g = subtract(g, rod([-10, y, -29.5], [10, y, -29.5], 1.4, 12));
    return g;
  },
  upperarm: () => {
    // front plate is 10 thick so it carries the J1 torque out of plane (npm run check-strength); the screws stay seated at 23.2
    let g = union(roundedPrism(26, -42, 13, 12, 17.8, 27.8), roundedPrism(26, -42, 13, 12, -30.7, -24.4), box(-13, 13, -42, -31, -30.6, 23.1));
    // fixed section: from the shoulder yoke down to the twist servo pocket
    g = union(g, subtract(loft([[-34, 14, 20], [-60, 22, 22], [-79.1, 21.8, 21.8]], { n: 3 }),
      loft([[-48, 14, 15], [-60, 19.2, 19.2], [-90, 19, 19]], { n: 3 })));
    // lug for the lower end of the counterbalance spring
    g = subtract(union(g, box(-4, 4, -74.5, -65.5, -36.5, -19.5)), rod([-8, SPRING_LUG_Y, -34], [8, SPRING_LUG_Y, -34], 1.4, 12));
    g = subtract(g, box(-7, 7, -66, -50, -30, -12)); // cable window
    g = hornScrews(g, [0, 0, 23.2], [0, 0, -1], [1, 0, 0], [0, 1, 0]);
    // cross screws into the spigot on the twist pocket
    for (const s of [-1, 1]) g = subtract(g, screwCut('M3', [s * 21.9, -73, 0], [-s, 0, 0], { length: 6, bore: false }));
    return subtract(g, screwCut('M5', [0, 0, -30.7], [0, 0, 1], { length: 10 }));
  },
  'j2t-bracket': () => {
    let g = pocket(J2T);
    for (const s of [-1, 1]) { // posts for the two 693 support rollers, on steel M3 grub screws (printed pins snap)
      g = union(g, box(s > 0 ? 16.8 : -29.5, s > 0 ? 29.5 : -16.8, -117.05, -104, -6, 6), rod([s * 26, -117.8, 0], [s * 26, -117, 0], 2.4, 20));
      g = subtract(g, rod([s * 26, -119, 0], [s * 26, -105.8, 0], PILOT, 16));
    }
    return spigot(g, -83.17, -67, 18.63, 18.63, -73);
  },
  'upperarm-lower': () => {
    // twisting section: flange on the J2T horn, tube down to the elbow bracket
    const tube = subtract(loft([[-122.2, 17, 18], [-135, 21, 21], [-170, 19, 20.5], [-192.2, 18, 18]], { n: 3 }),
      loft([[-110, 13, 14], [-135, 18.2, 18.2], [-170, 16.2, 17.7], [-200, 15, 15]], { n: 3 }));
    const g = union(rod([0, -122.5, 0], [0, -117.2, 0], 22, 56), tube);
    let out = hornScrews(g, [0, -122.5, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    for (const s of [-1, 1]) out = subtract(out, screwCut('M3', [s * 18.2, -186, 0], [-s, 0, 0], { length: 6, bore: false }));
    return out;
  },
  'j3-bracket': () => spigot(pocket(J3, { bearing: '624' }), -194.07, -180, 15.07, 15.43, -186),
  'forearm-yoke': () => {
    let g = union(sideArm(19.3, 24.8, -44, 13, 13), sideArm(-29, -23, -44, 13, 13), box(-28.83, 24.63, -44, -32.5, -12.9, 12.9), pocket(J4));
    for (const s of [-1, 1])
    {
      g = union(g, box(-6, 6, -80.4, -66, s > 0 ? 16.5 : -39.5, s > 0 ? 39.5 : -16.5), rod([0, -81.5, s * 35], [0, -80.3, s * 35], 2.4, 20));
      g = subtract(g, rod([0, -83, s * 35], [0, -70, s * 35], PILOT, 16));
    }
    g = hornScrews(g, [24.8, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]);
    return subtract(g, screwCut('M4', [-29, 0, 0], [1, 0, 0], { length: 9 }));
  },
  'sleeve-flange': () => hornScrews(subtract(rod([0, -86.8, 0], [0, -81.4, 0], 30.5, 56), box(-20, -11, -90, -78, -8, 8)),
    [0, -86.8, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]),
  sleeve: () => {
    const outer = loft([[-86, 37, 24.5], [-100, 37.5, 25], [-171, 37, 24.5]], { n: 4, segments: 56 });
    const shell = subtract(outer, loft([[-80, 34.55, 22.05], [-175, 34.55, 22.05]], { n: 4, segments: 48 }));
    return { front: intersect(shell, box(-50, 50, -180, -80, 0.013, 40)), back: intersect(shell, box(-50, 50, -180, -80, -40, 0.013)) };
  },
  'tray-a': () => mgTray([-20.25, -6.75, 6.75, 20.25], 34.7).translate(0, -107, 1),
  'tray-b': () => mgTray([-13.5, 0, 13.5], 34.7).translate(0, -147, -1),
  'wrist-bracket': () => {
    let plate = intersect(box(-36, 36.15, -172.45, -167.6, -23, 23), loft([[-178, 34.8, 22.4], [-160, 34.8, 22.4]], { n: 4 }));
    for (let i = 0; i < 7; i++) for (const z of [-6, 6]) plate = subtract(plate, rod([-29 + i * 3, -180, z], [-29 + i * 3, -160, z], 1, 10));
    return union(pocket(J5, { bearing: '623' }), plate);
  },
  'wrist-yoke': () => {
    let g = union(sideArm(-9.7, -4.2, -30, 11, 11), sideArm(37, 42.8, -30, 11, 11), box(-9.6, 42.7, -31, -23, -8.5, 8.5));
    g = hornScrews(g, [-9.7, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 7);
    return subtract(g, screwCut('M3', [42.8, 0, 0], [-1, 0, 0], { length: 9 }));
  },
};

/** side: +1 robot left, -1 robot right. */
export function buildArm(side) {
  const S = side > 0 ? 'L' : 'R';
  const word = side > 0 ? 'left' : 'right';
  const arm = buildSkeleton(side);
  const ids = side > 0 ? 10 : 0;

  const add = (node, key, material, assembly) => {
    const geo = cached(key, () => ({ g: printed[key]() })).g;
    node.add(makePart(geo, material, key, {}, S));
    screwsInto(node, `${word}-${assembly}`);
  };
  add(arm.root, 'j1-bracket', MAT.plaAccent, 'shoulder');
  add(arm.j1, 'shoulder', MAT.plaAccent, 'shoulder');
  add(arm.j2, 'upperarm', MAT.pla, 'upper-arm');
  add(arm.j2, 'j2t-bracket', MAT.plaAccent, 'upper-arm');
  add(arm.j2t, 'upperarm-lower', MAT.pla, 'upper-arm');
  add(arm.j2t, 'j3-bracket', MAT.plaAccent, 'upper-arm');
  add(arm.j3, 'forearm-yoke', MAT.plaAccent, 'forearm');
  add(arm.j4, 'sleeve-flange', MAT.plaAccent, 'forearm');
  const sleeve = cached('sleeve', printed.sleeve);
  arm.j4.add(makePart(sleeve.front, MAT.pla, 'sleeve-front', {}, S), makePart(sleeve.back, MAT.pla, 'sleeve-back', {}, S));
  add(arm.j4, 'tray-a', MAT.plaAccent, 'forearm');
  add(arm.j4, 'tray-b', MAT.plaAccent, 'forearm');
  add(arm.j4, 'wrist-bracket', MAT.plaAccent, 'forearm');
  add(arm.j5, 'wrist-yoke', MAT.plaAccent, 'hand');

  // ---- six bus servos, each with its support bearing(s)
  for (const [joint, node, matrix, assembly] of [
    ['J1', arm.root, J1, 'shoulder'], ['J2', arm.j1, J2, 'shoulder'], ['J2T', arm.j2, J2T, 'upper-arm'],
    ['J3', arm.j2t, J3, 'upper-arm'], ['J4', arm.j3, J4, 'forearm'], ['J5', arm.j4, J5, 'forearm'],
  ]) {
    const servo = st3215(`st-${S}-${joint}`, S);
    matrix.decompose(servo.position, servo.quaternion, servo.scale);
    servo.userData.part.assembly = `${word}-${assembly}`;
    node.add(servo);
  }
  const seat = (node, size, id, pos, axis, assembly, bom) => {
    const b = bearing(size, `brg-${S}-${id}`);
    if (bom) b.userData.part.bom = bom;
    b.position.set(...pos);
    b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis));
    const joint = id.replace(/[ab]$/, '');
    const holder = { J1: 'J1-rotate', J2: 'J2-lift', J2T: 'J2T-twist', J3: 'J3-elbow', J4: 'J4-wrist', J5: 'J5-wrist' }[joint];
    Object.assign(b.userData.part, { assembly: `${word}-${assembly}`, joint, bracket: `BR-${S}-${holder}` });
    node.add(b);
  };
  seat(arm.root, '6704', 'J1', [-28.5, 0, 0], [1, 0, 0], 'shoulder', 'bearing-6704');
  seat(arm.j1, '625', 'J2', [0, 0, -21.5], [0, 0, 1], 'shoulder');
  seat(arm.j2, '693', 'J2Ta', [26, -119.8, 0], [0, 1, 0], 'upper-arm');
  seat(arm.j2, '693', 'J2Tb', [-26, -119.8, 0], [0, 1, 0], 'upper-arm');
  seat(arm.j2t, '624', 'J3', [-20, 0, 0], [1, 0, 0], 'upper-arm');
  seat(arm.j3, '693', 'J4a', [0, -83.5, 35], [0, 1, 0], 'forearm');
  seat(arm.j3, '693', 'J4b', [0, -83.5, -35], [0, 1, 0], 'forearm');
  seat(arm.j4, '623', 'J5', [34.4, -210, 0], [1, 0, 0], 'forearm');

  // J1 horn: comes with the servo; the shoulder spigot screws straight to it
  const horn = new THREE.Mesh(disc(9.8, -37, -33.8).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2)), MAT.steel);
  arm.j1.add(tag(new THREE.Group().add(horn), { id: `${S}-J1-horn`, name: 'J1 servo horn', bom: 'st3215', layer: 'fastener', assembly: `${word}-shoulder`,
    notes: 'Supplied with the ST3215. Hole spacing is approximate: check it against a real horn before printing.' }));

  // the steel pins the four support rollers turn on
  for (const [node, id, x, z, top, bottom, assembly] of [
    [arm.j2, 'J2Ta', 26, 0, -105.8, -121.8, 'upper-arm'], [arm.j2, 'J2Tb', -26, 0, -105.8, -121.8, 'upper-arm'],
    [arm.j3, 'J4a', 0, 35, -71.5, -85.5, 'forearm'], [arm.j3, 'J4b', 0, -35, -71.5, -85.5, 'forearm'],
  ]) {
    const pin = new THREE.Mesh(disc(1.45, bottom, top).rotateX(-Math.PI / 2).translate(x, 0, z), MAT.steel);
    node.add(tag(new THREE.Group().add(pin), { id: `${S}-pin-${id}`, name: `M3 × ${Math.round(top - bottom)} grub screw (roller pin)`, bom: 'grub-screws', layer: 'fastener', assembly: `${word}-${assembly}` }));
  }

  // ---- seven finger servos in the forearm sleeve
  const layout = [
    ['f1', 1, -20.25, -29], ['f6', 6, -6.75, -26], ['f7', 7, 6.75, -23], ['f2', 2, 20.25, -20],
    ['f3', 3, -13.5, -17], ['f4', 4, 0, -14], ['f5', 5, 13.5, -11],
  ];
  const pulleys = layout.map(([key, n, x, wristX], i) => {
    const front = i < 4 ? 1 : -1;
    const y = i < 4 ? -107 : -147;
    const servo = mg90s(`mg-${S}-${n}`, S);
    servo.position.set(x, y, 0);
    if (front < 0) servo.rotation.y = Math.PI;
    servo.userData.part.assembly = `${word}-forearm`;
    arm.j4.add(servo);
    const geo = cached('pulley', () => ({ g: subtract(rod([0, 0, 14.7], [0, 0, 17.6], 6.4, 28), rod([0, 0, 13], [0, 0, 19], 1.2, 10)) })).g;
    const wheel = makePart(geo, MAT.plaAccent, 'pulley', { suffix: key }, S);
    wheel.position.set(x, y - 5.5, 0);
    if (front < 0) wheel.rotation.y = Math.PI;
    arm.j4.add(wheel);
    const tie = new THREE.Object3D();
    arm.j4.add(tie);
    return { key, front, wristX, wheel, tie, anchor: tie, x, y: y - 5.5, label: LABELS[key].toLowerCase() };
  });

  const links = buildTendons(arm, S, pulleys);
  const springs = buildHand(arm, S);

  // shoulder counterbalance spring: fixed post above J2 to the back of the upper arm
  const top = new THREE.Object3D();
  const bottom = new THREE.Object3D();
  top.position.set(0, SPRING_POST_Y[1], -36);
  bottom.position.set(0, SPRING_LUG_Y, -34);
  arm.j1.add(top);
  arm.j2.add(bottom);
  const balance = spring(5, 0.8, 120);
  arm.root.add(bought(new THREE.Group().add(balance), `${S}-spring-J2`, { bom: 'springs', name: 'J2 counterbalance spring', layer: 'tendon', assembly: `${word}-shoulder` }));
  springs.push({ mesh: balance, a: top, b: bottom });
  arm.balance = { top, bottom };

  // cable way-points used by the wire router
  for (const [name, node, x, y, z] of [
    ['inboard', arm.root, -56, -48, -6], ['shoulder', arm.j1, -20, 16, -20], ['upper', arm.j2, -6, -70, -17], ['lower', arm.j2t, -6, -180, -20],
    ['elbow', arm.j3, -31, -20, -10], ['forearm', arm.j3, -26, -62, -20], ['sleeve', arm.j4, 10, -90, -14], ['wristTop', arm.j4, 20, -166, -18],
  ]) anchor(node, `way-${S}:${name}`, x, y, z);

  /** Move pulleys, tendons and springs to match the current joint angles. */
  arm.update = () => {
    for (const p of pulleys) {
      const turn = (arm.pose[p.key] / 100) * 2.1;
      p.wheel.rotation.z = turn;
      p.tie.position.set(p.x - 5.8 * Math.cos(turn - 0.9), p.y - 5.8 * Math.sin(turn - 0.9), p.front * 18);
    }
    arm.root.updateWorldMatrix(true, true);
    for (const l of links) stretchRun(l.mesh, l.index, l.a, l.b, arm.root);
    for (const s of springs) stretch(s.mesh, s.a, s.b, arm.root);
  };
  arm.update();
  return arm;
}
