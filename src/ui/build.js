// Step-by-step build guide for the first (right) arm. Part, screw and wire lists come from the model,
// parts.json and wiring.json; only the instruction lines below are written by hand.
import * as THREE from 'three';
import { h, $, badge } from './dom.js';
import parts from '../data/parts.json' with { type: 'json' };
import wiring from '../data/wiring.json' with { type: 'json' };
import { SCREWS } from '../model/csg.js';

const STOCK = [4, 5, 6, 8, 10, 12, 16, 20, 25, 30]; // mm, lengths sold in assortment kits
const ENGAGE = 5; // mm of thread past the clamped part
const wires = (...groups) => (w) => groups.includes(w.group);

export const STEPS = [
  { title: 'Print and prepare', text: [
    'Measure the bought servos, bearings and screws with calipers. Sizes marked approx may be wrong: fix them before printing.',
    'Print the parts listed in each step. J1 bracket, shoulder, both upper-arm tubes and wrist yoke need 6 walls; everything else uses the stock profile.',
    'Give each ST3215 its ID before it goes in the arm, one servo on the bus at a time: J1 = 1, J2 = 2, J2T = 6, J3 = 3, J4 = 4, J5 = 5.',
    'Drive every servo to its middle position and leave it there. Fit each horn with the joint in its rest pose.',
  ] },
  { title: 'Base and electronics tray', assembly: ['base', 'base-electronics', 'electronics-tray'], text: [
    'Screw the printed brackets to the tray, then the boards to their brackets.',
    'Mount the fuses, relay, terminal blocks and power supply, but leave all power unplugged.',
  ] },
  { title: 'Torso', assembly: ['torso'], text: [
    'Glue the four pieces of each shell half, tape the seams on the inside and let the epoxy cure.',
    'Screw the pelvis block down, fit the two halves over it and close the side screws. Leave the rear hatch off for wiring.',
  ] },
  { title: 'Head', assembly: ['head'], text: ['Join the two head halves, press in the eyes and fit the neck to the torso.'] },
  { title: 'Shoulder (J1 and J2)', assembly: ['right-shoulder'], text: [
    'Put the J1 ST3215 in the J1 bracket with its M2 side screws, then press the 6704 bearing into the bracket.',
    'Pass the shoulder spigot through the bearing and screw it to the J1 horn with 4 × M3 from inside the J2 pocket.',
    'Only then fit the J2 servo and its 625 back bearing into the shoulder.',
  ] },
  { title: 'Upper arm and twist (J2T, J3)', assembly: ['right-upper-arm'], text: [
    'Screw the upper-arm yoke to the J2 horn. Slide the twist pocket spigot up into the tube and fix it with 2 × M3 from the sides.',
    'Fit the J2T servo and the two 693 rollers on their M3 grub screws.',
    'Screw the lower tube to the J2T horn from inside the tube.',
    'Only then slide the elbow bracket spigot into the lower tube, fix it with 2 × M3 and fit the J3 servo and 624 bearing.',
    'Hook the shoulder spring between the post on the shoulder and the lug on the upper arm.',
  ] },
  { title: 'Forearm and wrist (J4, J5, finger servos)', assembly: ['right-forearm'], text: [
    'Screw the elbow yoke to the J3 horn, fit J4 and its rollers, then the sleeve flange.',
    'Put the seven MG90S servos in the two trays with their supplied screws. Label each lead 1 to 7.',
    'Thread the tendons through the guide plate before closing the sleeve, then fit the wrist servo J5.',
  ] },
  { title: 'Hand and tendons', assembly: ['right-hand', 'tendons'], text: [
    'Screw the wrist yoke to the J5 horn and the palm to the yoke.',
    'Pin the finger segments, fit the printed return bands and tie one braid tendon from each fingertip to its servo pulley.',
    'With the finger servo at its open position, pull the tendon just tight and knot it.',
  ] },
  { title: 'Wiring: ground and 12 V', wire: wires('gnd', '12v', 'estop'), text: [
    'Everything unplugged. Wire in the order listed and check each one with a multimeter for continuity.',
    'The e-stop cuts servo power through the relay; the Raspberry Pi stays on.',
  ] },
  { title: 'Wiring: servo bus', wire: wires('servo-bus', 'usb'), text: ['Chain the bus in this order: driver → J1 → J2 → J2T → J3 → J4 → J5. Leave a loose loop where a cable crosses a twisting joint.'] },
  { title: 'Wiring: fingers and logic', wire: wires('5v', 'logic', 'pwm'), extra: (w) => w.id.startsWith('I2C') || w.id === 'GND-PCA', text: ['Set the buck converter to 5.0 V with a multimeter before connecting the PCA9685.'] },
  { title: 'Wiring: AC mains (adult only)', wire: wires('ac'), text: [
    'An adult wires the AC side. Set the supply switch to 115 V and cover the terminals before plugging in.',
  ] },
  { title: 'First power-up', text: [
    'With the servos unplugged, power on and measure 12 V and 5 V. Press the e-stop: the 12 V servo bus must drop to zero.',
    'Power off, plug in the servos, and run python3 robot/bridge.py without --live to see what it would send.',
    'Fill in ZERO, DIR and FINGER_DEG in robot/bridge.py. Only then use --live, one joint at a time, arm unloaded, hand on the e-stop.',
  ] },
];

const left = (s) => /-L-/.test(s);
/** Parts grouped by name, so seven equal pulleys are one line. */
const byName = (list) => list.reduce((m, o) => m.set(o.userData.part.name, [...(m.get(o.userData.part.name) ?? []), o]), new Map());
const count = (list) => [...list.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map())];

export function setupBuild(app) {
  const ray = new THREE.Raycaster();
  const double = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  let done = false;
  const missing = [...parts.bom.filter((r) => r.status === 'TBD'), ...parts.gaps];
  const supplies = parts.bom.filter((r) => !r.inModel && r.status !== 'TBD' && !/arduino|arm2/.test(r.id));

  /** Approximate length: material between the head seat and the first surface behind it, plus thread. */
  function lengths(object) {
    const { assembly } = object.userData.part;
    const frame = object.parent;
    const solids = app.parts.filter((o) => o.parent === frame && o.userData.part.printable && o.userData.part.assembly === assembly)
      .map((o) => { const m = new THREE.Mesh(o.geometry, double); m.matrixAutoUpdate = false; m.matrixWorld.copy(o.matrix); return m; });
    // the rays are cast in the parent's own frame, where screw positions and part geometry live
    return object.userData.part.screws.map(({ size, at, dir, bore }) => {
      const s = SCREWS[size];
      const d = new THREE.Vector3(...dir).normalize();
      const side = new THREE.Vector3(1, 0, 0);
      if (Math.abs(d.x) > 0.9) side.set(0, 1, 0);
      side.cross(d).normalize();
      const from = new THREE.Vector3(...at).addScaledVector(d, (bore ? s.counterbore_depth : 0) + 0.05)
        .addScaledVector(side, s.clearance_hole / 2 + 0.6);
      ray.set(from, d);
      const hit = ray.intersectObjects(solids, false)[0];
      return hit ? `${size} × ${STOCK.find((l) => l >= hit.distance + ENGAGE) ?? 30}` : `${size}, length: measure`;
    });
  }

  const show = (pick) => h('button', { onclick: pick }, 'Show');
  const list = (title, rows) => (rows.length ? [h('h4', {}, title), h('ul', {}, rows)] : []);

  function step(s, n) {
    const inStep = app.parts.filter((o) => s.assembly?.includes(o.userData.part.assembly) && !/^L-|-L-/.test(o.userData.part.id));
    const printed = inStep.filter((o) => o.userData.part.printable);
    const screws = inStep.filter((o) => o.userData.part.screws);
    const grub = inStep.filter((o) => o.userData.part.bom === 'grub-screws');
    const bought = new Map();
    for (const o of inStep) {
      const p = o.userData.part;
      if (p.printable || p.screws || p.bom === 'grub-screws') continue;
      const name = `${/^st3215/.test(p.bom) ? 'ST3215 servo: ' : /^mg90s/.test(p.bom) ? 'MG90S servo: ' : ''}${p.name.replace(/^(Right|Left) /, '')}`;
      bought.set(name, [...(bought.get(name) ?? []), o]);
    }
    const run = wiring.wires.filter((w) => (s.wire?.(w) || s.extra?.(w)) && !left(w.from) && !left(w.to));
    return h('div', { class: 'step', hidden: true },
      h('p', { class: 'hint' }, `Step ${n + 1} of ${STEPS.length}`),
      h('h3', {}, s.title),
      h('ol', {}, s.text.map((t) => h('li', {}, t))),
      n === 0 ? [h('h4', {}, `Still to buy before you start (${missing.length})`), h('ul', {}, missing.map((r) => h('li', {}, `${r.item} `, badge('TBD')))),
        h('h4', {}, 'Tools and supplies'), h('ul', {}, supplies.map((r) => h('li', {}, `${r.item} `, badge(r.status))))] : [],
      list('Printed parts', [...byName(printed)].map(([name, all]) => h('li', {}, `${all.length} × ${name} `, show(() => app.spot(all[0]))))),
      list('Bought parts', [...bought].map(([name, all]) => h('li', {}, `${all.reduce((q, o) => q + (o.userData.part.count ?? 1), 0)} × ${name} `, show(() => app.spot(all[0]))))),
      list('Screws (lengths are approximate: dry-fit first)', [
        ...screws.flatMap((o) => count(lengths(o)).map(([what, q]) => h('li', {}, `${q} × ${what} pan head `, show(() => app.spot(o))))),
        ...count(grub.map((o) => o.userData.part.name)).map(([what, q]) => h('li', {}, `${q} × ${what}`)),
      ]),
      list('Wires', run.map((w) => h('li', {}, h('i', { class: 'swatch', style: `background:${w.color}` }),
        `${w.from} → ${w.to} · ${w.signal} · ${w.gauge}${w.note ? `. ${w.note}` : ''} `,
        show(() => app.spot(app.parts.find((o) => o.userData.part.id === `wire-${w.id}`)))))));
  }

  let now = 0;
  function render(to = now) {
    now = Math.min(Math.max(to, 0), STEPS.length - 1);
    if (done) return;
    done = true; // the lists do not change while the page is open
    for (const o of app.parts) o.updateMatrix();
    $('#build-steps').replaceChildren(...STEPS.map((s, n) => h('li', {}, h('button', { onclick: () => app.tab('build', n) }, h('span', { class: 'n' }, String(n + 1)), s.title))));
    $('#build-body').replaceChildren(...STEPS.map(step));
    $('#build-prev').addEventListener('click', () => app.tab('build', now - 1));
    $('#build-next').addEventListener('click', () => app.tab('build', now + 1));
  }
  /** Bring the current step's text and CAD on screen. */
  function show3d() {
    const s = STEPS[now];
    [...$('#build-body').children].forEach((e, n) => { e.hidden = n !== now; });
    [...$('#build-steps').children].forEach((e, n) => e.firstChild.setAttribute('aria-current', n === now ? 'step' : 'false'));
    $('#build-steps').children[now].scrollIntoView({ block: 'nearest', inline: 'center' });
    $('#build-body').scrollTop = 0;
    $('#build-prev').disabled = now === 0;
    $('#build-next').disabled = now === STEPS.length - 1;
    app.showStep(s.assembly, !!s.wire);
  }
  return { render, show: show3d };
}
