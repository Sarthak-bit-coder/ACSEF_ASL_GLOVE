// Torso electronics tray and base electronics, each on a printed mount.
// Tray parts are drawn facing local +Z (out of the tray, toward the rear hatch).
import * as THREE from 'three';
import { DIM, Y } from './dimensions.js';
import { MAT, label } from './materials.js';
import { union, subtract, box, rod, screwCut, screwLog } from './csg.js';
import { makePart, bought, cached, screwsInto, anchor, compact, PARTS } from './part.js';
import { placed } from './brackets.js';
import { block, disc } from './servos.js';
import { roundedPrism } from './torso.js';

const C = DIM.print.clearance;
const TZ = DIM.torso.z + 2; // component face of the tray
const dims = (id) => [...PARTS.bom, ...PARTS.gaps].find((p) => p.id === id).dimensions_mm;
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, MAT[mat] ?? mat);
  m.position.set(x, y, z);
  return m;
};
const cube = (w, h, d, mat, x, y, z, r = 0.6) => mesh(block(w, h, d, 0, 0, 0, Math.min(r, d / 3, w / 3, h / 3)), mat, x, y, z);
const sticker = (w, h, title, sub, x, y, z, bg, fg) => mesh(new THREE.PlaneGeometry(w, h), label(title, sub, false, bg, fg), x, y, z);
const pins = (g, cols, rows, x, y, z, pitch = 2.54) => {
  g.add(cube(cols * pitch, rows * pitch, 2.5, 'blackPlastic', x, y, z + 1.25));
  const geo = new THREE.BoxGeometry(0.65, 0.65, 7);
  const m = new THREE.InstancedMesh(geo, MAT.gold, cols * rows);
  const t = new THREE.Matrix4();
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) m.setMatrixAt(i * rows + j, t.makeTranslation(x + (i - (cols - 1) / 2) * pitch, y + (j - (rows - 1) / 2) * pitch, z + 4));
  g.add(m);
};

/** Board standoffs on a plate with two screw ears into the tray. */
function standoffs(w, h, holes, size = 'M2.5') {
  const t = 5.4; // 2.4 under an M3 counterbore
  let g = box(-w / 2, w / 2, -h / 2 - 9, h / 2 + 9, 0, 2.4);
  for (const y of [-h / 2 - 5, h / 2 + 5]) {
    g = union(g, box(-6, 6, y - 4.2, y + 4.2, 0, t));
    g = subtract(g, screwCut('M3', [0, y, t], [0, 0, -1], { length: 8 }));
  }
  for (const [x, y] of holes) {
    g = union(g, rod([x, y, 2], [x, y, 6], size === 'M2.5' ? 3 : 2.6, 20));
    g = subtract(g, rod([x, y, -1], [x, y, 8], size === 'M2.5' ? 1.1 : 0.9, 14));
  }
  return g;
}
/** Open pocket around a potted or boxed part, with screw ears and cable exits. */
function cradle(w, h, depth) {
  const W = DIM.print.minWall;
  const x = w / 2 + C + W;
  const y = h / 2 + C + W;
  let g = box(-x, x, -y, y, 0, depth + W);
  g = subtract(g, box(-w / 2 - C, w / 2 + C, -h / 2 - C, h / 2 + C, W, depth + 10));
  g = subtract(g, box(-w / 4, w / 4, -y - 2, y + 2, W + 2, depth + 10)); // cable exits top and bottom
  for (const s of [-1, 1]) {
    g = union(g, box(s > 0 ? x - 0.5 : -x - 9, s > 0 ? x + 9 : -x + 0.5, -6, 6, 0, 5.4));
    g = subtract(g, screwCut('M3', [s * (x + 4.6), 0, 5.4], [0, 0, -1], { length: 8 }));
  }
  return g;
}

export function buildElectronics() {
  const root = new THREE.Group();
  root.name = 'electronics';
  const tray = 'electronics-tray';

  const printed = (parent, key, build, mat, name) => {
    const m = makePart(cached(key, () => ({ g: build() })).g, mat, key);
    if (name) m.userData.part.name = name;
    parent.add(m);
    screwsInto(parent, m.userData.part.assembly);
    return m;
  };

  // ---- removable tray: plate, cable channels and two legs down to the pelvis floor
  printed(root, 'tray', () => {
    const z = DIM.torso.z;
    let g = box(-100, 100, 74, 278, z + 2, z + 5);
    for (const x of [-70, 70]) g = union(g, box(x - 8.1, x + 8.1, Y.baseTop + 6.25, 76.35, z - 1.15, z + 4.65), box(x - 12, x + 12, Y.baseTop + 6, Y.baseTop + 11.4, z - 18, z + 8));
    for (const x of [-100.25, 92.6]) g = union(g, box(x, x + 7.65, 80, 272, z - 9, z + 2.4));
    for (const x of [-97.6, 95]) g = subtract(g, box(x, x + 2.6, 70, 290, z - 12, z - 0.4)); // channel
    for (let i = -3; i <= 3; i++) g = subtract(g, roundedPrism(6, 140, 168, 3, z, z + 8).translate(i * 14, 0, 0));
    for (const x of [-70, 70]) g = subtract(g, screwCut('M3', [x, Y.baseTop + 11.4, z - 10], [0, -1, 0], { length: 14 }));
    return g;
  }, MAT.pla);

  /** A tray-mounted part at robot position (x, y); returns its group (local frame). */
  const mount = (x, y, z = 0, front = false) => {
    const g = new THREE.Group();
    g.position.set(x, y, front ? TZ + 3 + z : TZ - z);
    g.rotation.y = front ? 0 : Math.PI;
    root.add(g);
    return g;
  };
  const place = (x, y, bracket, build, front) => printed(mount(x, y, 0, front), bracket, build, MAT.plaAccent);
  const component = (x, y, z, id, assembly, fill, extra = {}, front = false) => {
    const g = mount(x, y, z, front);
    fill(g);
    compact(g);
    bought(g, extra.partId ?? id, { bom: id, assembly, dims: dims(id), ...extra });
    return g;
  };

  // Raspberry Pi 4
  const piHoles = [[-39, -24.5], [-39, 24.5], [19, -24.5], [19, 24.5]];
  place(-45, 235, 'br-pi4', () => standoffs(85, 56, piHoles));
  component(-45, 235, 6, 'rpi4', tray, (g) => {
    g.add(cube(85, 56, 1.4, 'pcbGreen', 0, 0, 0.7, 0.4), cube(15, 15, 2.4, 'alu', -13, -1, 2.6), cube(10, 14, 1.4, 'chip', 6, -1, 2),
      cube(17, 13.2, 15.6, 'alu', 35.5, -19, 9.2), cube(17, 13.2, 15.6, 'alu', 35.5, -1, 9.2), cube(21, 16, 13.5, 'alu', 33.5, 18.5, 8.1),
      cube(9, 7.5, 3.2, 'alu', -31, -25, 3), cube(7, 7, 3, 'blackPlastic', -5, -26, 3), cube(14, 11, 1.4, 'pcbBlue', -40, 0, -0.7));
    pins(g, 20, 2, -10, 24, 1.4);
    g.add(sticker(30, 9, 'Pi 4', 'Raspberry Pi', -12, -14, 1.5, '#14683f', '#ffffff'));
    for (const n of [1, 3, 5, 6]) anchor(g, `rpi4:pin${n}`, -34.1 + Math.floor((n - 1) / 2) * 2.54, n % 2 ? 22.7 : 25.3, 7);
    anchor(g, 'rpi4:USB1', 44, -19, 9);
    anchor(g, 'rpi4:USB2', 44, -1, 9);
    anchor(g, 'rpi4:USB-C', -31, -29, 3);
  });
  component(-45 + 41.5, 235, 3.5, 'microsd', tray, (g) => g.add(cube(11, 15, 1, 'blackPlastic', 0, 0, 0, 0.3)));

  // Waveshare serial bus servo driver
  place(45, 246, 'br-busdrv', () => standoffs(42, 33, [[-18.5, -14], [-18.5, 14], [18.5, -14], [18.5, 14]]));
  component(45, 246, 6, 'bus-driver', tray, (g) => {
    g.add(cube(42, 33, 1.6, 'pcbBlack', 0, 0, 0.8, 0.4), cube(10, 8, 10, 'pcbGreen', -14, -9, 6.6), cube(7.5, 6, 6, 'connector', 14, 9, 4.6),
      cube(7.5, 6, 6, 'connector', 14, -3, 4.6), cube(9, 7.5, 3.2, 'alu', 0, -13.5, 3.2), cube(7, 7, 1.4, 'chip', -2, 2, 2.3), cube(5, 2.5, 5, 'yellow', -12, 10, 4));
    g.add(sticker(18, 6, 'USB = B', 'bus servo driver', 0, 10, 1.75, '#16191d', '#ffffff'));
    anchor(g, 'bus-driver:V+', -16.5, -13, 8);
    anchor(g, 'bus-driver:V-', -11.5, -13, 8);
    anchor(g, 'bus-driver:USB-C', 0, -17.5, 3);
    anchor(g, 'bus-driver:PORT1', 14, 9, 8);
    anchor(g, 'bus-driver:PORT2', 14, -3, 8);
  });

  // PCA9685
  place(-57, 172, 'br-pca9685', () => standoffs(62.5, 25.4, [[-27.9, -9.5], [-27.9, 9.5], [27.9, -9.5], [27.9, 9.5]]));
  component(-57, 172, 6, 'pca9685', tray, (g) => {
    g.add(cube(62.5, 25.4, 1.6, 'pcbBlue', 0, 0, 0.8, 0.4), cube(9, 5, 1.4, 'chip', 0, 3, 2.3), cube(11, 7.5, 9, 'pcbGreen', 0, 9.5, 6.1), disc4(g));
    for (let b = 0; b < 4; b++) pins(g, 4, 3, -19.5 + b * 13, -8, 1.6);
    pins(g, 1, 6, -29, 1, 1.6);
    anchor(g, 'pca9685:V+', -2.5, 13, 8);
    anchor(g, 'pca9685:GND-terminal', 2.5, 13, 8);
    ['GND', 'SCL', 'SDA', 'VCC'].forEach((n, i) => anchor(g, `pca9685:${n}`, -29, 5 - i * 2.54, 9));
    for (let ch = 0; ch < 16; ch++) anchor(g, `pca9685:CH${ch}`, -19.5 + Math.floor(ch / 4) * 13 + ((ch % 4) - 1.5) * 2.54, -9, 9);
  });

  // relay on its socket
  place(62, 190, 'br-relay', () => cradle(32, 32, 12));
  component(62, 190, 2.4, 'relay', tray, (g) => {
    g.add(cube(32, 32, 20, 'blackPlastic', 0, 0, 10), cube(28, 28, 25, 'servo', 0, 0, 33, 2), sticker(22, 11, 'RELAY', '12 V 30/40 A', 0, 0, 45.6));
    [['30', -10, 0], ['87', 10, 0], ['86', 0, 10], ['85', 0, -10]].forEach(([n, x, y]) => anchor(g, `relay:${n}`, x, y * 1.6, 4));
  });

  // 12 V -> 5 V buck
  place(24, 128, 'br-buck', () => cradle(66, 60, 12));
  component(24, 128, 2.4, 'buck-5v', tray, (g) => {
    g.add(cube(66, 60, 22, 'servo', 0, 0, 11, 2));
    for (let i = -3; i <= 3; i++) g.add(cube(62, 3, 3, 'servo', 0, i * 7.5, 23));
    g.add(sticker(34, 13, 'BUCK 5 V', '12 V in · 5 A max', 0, 0, 24.8));
    anchor(g, 'buck-5v:IN+', 14, -31, 10);
    anchor(g, 'buck-5v:IN-', 6, -31, 10);
    anchor(g, 'buck-5v:OUT+', -6, 31, 10);
    anchor(g, 'buck-5v:OUT-', -14, 31, 10);
  });

  // four inline fuse holders
  place(-35, 130, 'br-fuses', () => {
    let g = box(-52, 52.3, -16.2, 16.2, 0, 2.4);
    for (let i = 0; i < 4; i++)
      g = union(g, subtract(box(i * 26 - 51.5, i * 26 - 26.5, -16, 16, 1, 11), rod([i * 26 - 39, -20, 11.17], [i * 26 - 39, 20, 11.17], 8 + C, 28)));
    for (const x of [-56, 56]) {
      g = union(g, box(x - 5, x + 5, -6, 6, 0.2, 5.6));
      g = subtract(g, screwCut('M3', [x, 0, 5.6], [0, 0, -1], { length: 9 }));
    }
    return g;
  }, true);
  PARTS.bom.find((p) => p.id === 'fuse-kit').fuses.forEach((f, i) => {
    component(-74 + i * 26, 130, 11, 'fuse-kit', tray, (g) => {
      g.add(mesh(new THREE.CylinderGeometry(8, 8, 44, 24), 'blackPlastic'), mesh(new THREE.CylinderGeometry(8.6, 8.6, 14, 24), 'red', 0, 6),
        mesh(new THREE.CylinderGeometry(3.5, 3.5, 60, 12), 'blackPlastic'), sticker(10, 7, f.id, '', 0, -12, 8.3));
      anchor(g, `fuse-${f.id}:in`, 0, 30, 0);
      anchor(g, `fuse-${f.id}:out`, 0, -30, 0);
    }, { partId: `fuse-${f.id}`, name: `Inline fuse ${f.id}: ${f.name} (${f.location})`, notes: `Rating: ${f.rating_a}` }, true);
  });

  // 12 V and ground distribution blocks
  place(63, 130, 'br-bus', () => cradle(50, 60, 8), true);
  for (const [key, x, mat, title] of [['bus-12v', 50, 'red', '12 V bus'], ['bus-gnd', 76, 'blackPlastic', 'GND bus']]) {
    component(x, 130, 2.4, 'bus-terminals', tray, (g) => {
      g.add(cube(20, 60, 10, mat, 0, 0, 5));
      for (let i = -2; i <= 2; i++) g.add(mesh(disc(3.5, 10, 13), 'alu', 0, i * 11));
      g.add(sticker(16, 6, title, '', 0, 27, 10.2));
      anchor(g, `${key}:in`, 0, 22, 13);
      anchor(g, `${key}:out1`, 0, -11, 13);
      anchor(g, `${key}:out2`, 0, -22, 13);
    }, { partId: key, name: `${title} (terminal block, not yet on the parts list)` }, true);
  }

  buildBaseElectronics(root, printed);
  return root;
}

function disc4(g) {
  for (const x of [-27.9, 27.9]) for (const y of [-9.5, 9.5]) g.add(mesh(disc(2.2, 1.5, 1.9), 'gold', x, y));
  return new THREE.Object3D();
}

function buildBaseElectronics(root, printed) {
  const top = Y.baseTop;
  const asm = 'base-electronics';
  const put = (id, fill, extra = {}) => {
    const g = new THREE.Group();
    fill(g);
    compact(g);
    root.add(g);
    return bought(g, extra.partId ?? id, { bom: id, assembly: asm, dims: dims(id), ...extra });
  };

  // ---- power supply under its vented cover, behind the torso
  const psuZ = -89;
  put('psu', (g) => {
    g.add(cube(215, 30, 115, 'alu', 0, top + 15, psuZ, 1.2), cube(16, 8, 96, 'blackPlastic', 98, top + 34, psuZ));
    for (let i = -6; i <= 6; i++) g.add(cube(4, 0.6, 80, 'chip', i * 11 - 15, top + 30.1, psuZ, 0.2));
    const s = sticker(70, 28, 'LRS-350-12', '12 V 29 A · switch: 115 V', -30, top + 30.6, psuZ);
    s.rotation.x = -Math.PI / 2;
    g.add(s);
    ['L', 'N', 'FG', '-V', '+V'].forEach((n, i) => {
      g.add(mesh(new THREE.CylinderGeometry(3.2, 3.2, 2, 12), 'steel', 98, top + 39, psuZ - 36 + i * 18));
      anchor(g, `psu:${n}`, 98, top + 40, psuZ - 36 + i * 18);
    });
    anchor(g, 'psu:case', 108, top + 12, psuZ);
  });
  printed(root, 'psu-cover', () => {
    const x = 107.5 + C;
    const z = 57.5 + C;
    const h = top + 44;
    let g = box(-x - 2.4, x + 12, top, h + 2.4, psuZ - z - 2.4, psuZ + z + 2.4);
    g = subtract(g, box(-x, x + 9.6, top - 1, h, psuZ - z, psuZ + z));
    for (let i = -8; i <= 6; i++) g = subtract(g, box(i * 12 - 2.5, i * 12 + 2.5, h - 1, h + 4, psuZ - 38, psuZ + 38)); // vents
    g = subtract(g, box(x + 5, x + 16, top - 1, top + 30, psuZ - 44, psuZ + 44)); // cable end
    g = subtract(g, box(-20, 20, top - 1, top + 28, psuZ + z - 2, psuZ + z + 5)); // front cable slot
    for (const s of [-1, 1]) {
      const ex = s > 0 ? x + 11 : -x - 1.4;
      for (const dz of [-30, 30]) {
        g = union(g, box(Math.min(ex, ex + s * 11), Math.max(ex, ex + s * 11), top + 0.2, top + 6.2, psuZ + dz - 8, psuZ + dz + 8));
        g = subtract(g, screwCut('M4', [ex + s * 6, top + 6.2, psuZ + dz], [0, -1, 0], { length: 12 }));
      }
    }
    return g;
  }, MAT.pla);

  // ---- e-stop in an angled box at the front, on the operator's right
  const ex = 235;
  const ez = 95;
  const slope = Math.atan2(22, 70);
  printed(root, 'estop-box', () => {
    const profile = (inset, lift) => {
      const s = new THREE.Shape(); // (z, y)
      s.moveTo(-35 + inset, -lift).lineTo(35 - inset, -lift).lineTo(35 - inset, 36 - inset).lineTo(-35 + inset, 58 - inset).closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 70 - 2 * inset, bevelEnabled: false }).translate(0, 0, -35 + inset).rotateY(-Math.PI / 2);
    };
    let g = subtract(profile(0, 0), profile(3, 2));
    const n = [0, Math.cos(slope), Math.sin(slope)];
    g = subtract(g, rod([0, 47 - n[1] * 12, -n[2] * 12], [0, 47 + n[1] * 10, n[2] * 10], 11.15, 40));
    g = subtract(g, box(-10, 10, -2, 10, -40, -28)); // cable exit
    for (const s of [-1, 1]) {
      g = union(g, box(Math.min(s * 33, s * 47), Math.max(s * 33, s * 47), 0, 6, -8, 8));
      g = subtract(g, screwCut('M4', [s * 41, 6, 0], [0, -1, 0], { length: 12 }));
    }
    return g.translate(ex, top, ez);
  }, MAT.plaAccent);
  put('estop', (g) => {
    const head = new THREE.Group();
    head.position.set(ex, top + 47, ez);
    head.rotation.x = slope;
    head.add(mesh(new THREE.CylinderGeometry(22, 22, 3, 40), 'yellow', 0, 1.5), mesh(new THREE.CylinderGeometry(14, 14, 10, 32), 'steel', 0, 8),
      mesh(new THREE.SphereGeometry(20, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), 'red', 0, 15),
      mesh(new THREE.CylinderGeometry(20, 17, 4, 40), 'red', 0, 13), mesh(new THREE.CylinderGeometry(11, 11, 20, 24), 'blackPlastic', 0, -10),
      mesh(block(30, 24, 30), 'blackPlastic', 0, -26));
    g.add(head);
    anchor(g, 'estop:NC1', ex - 10, top + 8, ez - 14);
    anchor(g, 'estop:NC2', ex + 10, top + 8, ez - 14);
  });

  // ---- microphone on the front edge, operator's left
  const mx = -215;
  const mz = 128;
  printed(root, 'mic-clip', () => {
    let g = subtract(box(mx - 24, mx + 24, top, top + 17, mz - 13, mz + 13), box(mx - 30 - C, mx + 30 + C, top + 5, top + 40, mz - 10 - C, mz + 10 + C));
    for (const s of [-1, 1]) {
      g = union(g, box(Math.min(mx + s * 23, mx + s * 37), Math.max(mx + s * 23, mx + s * 37), top, top + 6, mz - 7, mz + 7));
      g = subtract(g, screwCut('M4', [mx + s * 31, top + 6, mz], [0, -1, 0], { length: 12 }));
    }
    return g;
  }, MAT.plaAccent);
  put('usb-mic', (g) => {
    g.add(cube(60, 20, 20, 'blackPlastic', mx, top + 15, mz, 6), cube(26, 13, 2, 'chip', mx + 8, top + 15, mz + 10), disc2(mx - 18, top + 15, mz + 10.2));
    anchor(g, 'usb-mic:USB', mx + 30, top + 14, mz);
  });

  // ---- mains side: cord from the wall, and the Pi's own supply
  const cord = (pts, r, mat) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 40, r, 10), mat);
  put('ac-cord', (g) => {
    g.add(cord([[260, 6, -330], [215, 10, -230], [175, 26, -165], [142, 30, -122]], 3.6, 'blackPlastic'));
    ['live', 'neutral', 'ground'].forEach((n, i) => anchor(g, `ac-cord:${n}`, 142, 30, -126 + i * 4));
  });
  put('rpi4', (g) => {
    g.add(cube(34, 24, 46, 'connector', -230, 12, -250, 4), cord([[-230, 12, -226], [-170, 6, -190], [-120, 24, -158]], 2.2, 'connector'));
    anchor(g, 'rpi4-psu:USB-C', -120, 24, -158);
  }, { partId: 'rpi4-psu', name: 'Raspberry Pi USB-C power supply (wall)', bracket: null });
}

const disc2 = (x, y, z) => mesh(disc(5, 0, 1), 'steel', x, y, z - 1);
