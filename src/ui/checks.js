// Engineering checks, calculated from parts.json and the model geometry.
import * as THREE from 'three';
import { h, $ } from './dom.js';
import parts from '../data/parts.json' with { type: 'json' };

const row = (id) => parts.bom.find((r) => r.id === id);
const G = 9.81;

export function volumeMm3(g) {
  const p = g.attributes.position;
  const n = g.index ? g.index.count : p.count;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let i = 0; i < n; i += 3) {
    const at = (v, k) => v.fromBufferAttribute(p, g.index ? g.index.getX(i + k) : i + k);
    sum += at(a, 0).dot(at(b, 1).cross(at(c, 2))) / 6;
  }
  return Math.abs(sum);
}

/** Mass and first moment of everything J2 has to lift, with the arm straight out. */
export function shoulderLoad(app, infill) {
  const arm = app.arms.R;
  const saved = { ...arm.pose };
  const exploded = app.explode.amount;
  app.assemble();
  arm.apply({ J1: 0, J2: 90, J2T: 0, J3: 0, J4: 0, J5: 0 });
  arm.update();
  app.robot.updateMatrixWorld(true);
  const pivot = app.robot.worldToLocal(arm.j2.getWorldPosition(new THREE.Vector3()));
  const items = [];
  const centre = new THREE.Vector3();
  const box = new THREE.Box3();
  const add = (name, grams, object) => {
    app.robot.worldToLocal(box.setFromObject(object).getCenter(centre));
    items.push({ name, grams, d: Math.abs(centre.x - pivot.x) });
  };
  const density = row('pla').material.density_g_cm3;
  arm.j2.traverse((o) => {
    const m = o.userData.part;
    if (!m) return;
    if (m.printable) add('Printed PLA', (volumeMm3(o.geometry) / 1000) * density * infill, o);
    else if (m.bom?.startsWith('st3215')) add('ST3215 servos', 69, o);
    else if (m.bom?.startsWith('mg90s')) add('MG90S servos', row('mg90s').dimensions_mm.mass_g, o);
    else if (m.bom === 'bearing-kit') add('Bearings', 4, o);
    else if (m.bom === 'screw-kit') add('Screws', 0.7 * (m.count ?? 1), o);
  });
  add('Wires, tendons, springs (allowance)', 60, arm.j4);
  // spring moment arm about the J2 axis (in the lifting plane)
  const p1 = app.robot.worldToLocal(arm.balance.top.getWorldPosition(new THREE.Vector3())).sub(pivot);
  const p2 = app.robot.worldToLocal(arm.balance.bottom.getWorldPosition(new THREE.Vector3())).sub(pivot);
  const dir = p1.clone().sub(p2).setZ(0).normalize();
  const springArm = Math.abs(p2.x * dir.y - p2.y * dir.x);
  arm.apply(saved);
  arm.update();
  app.wires.update();
  if (exploded > 0) app.setExplode(exploded);
  app.invalidate(true);
  const grams = items.reduce((s, i) => s + i.grams, 0);
  const moment = items.reduce((s, i) => s + (i.grams / 1000) * (i.d / 10), 0); // kg·cm
  const byName = items.reduce((m, i) => m.set(i.name, (m.get(i.name) ?? 0) + i.grams), new Map());
  return { grams, moment, com: (moment / (grams / 1000)) * 10, springArm, byName };
}

/** `arms` is 1 (right arm only, the first build) or 2. */
export function powerChecks(arms = 2) {
  const st = row('st3215').electrical;
  const mg = row('mg90s').electrical;
  const buck = row('buck-5v').electrical;
  const psu = row('psu').electrical;
  const buckIn = (a) => (a * 5) / (12 * 0.88);
  const servos = parts.instances.filter((i) => i.bom.startsWith('st3215') && (arms === 2 || i.side === 'right')).length;
  const fingers = 7 * arms;
  const moving = 0.9; // assumed per ST3215 under moderate load
  const perChain = arms === 1 ? servos : servos / 2; // one bus chain per arm
  return {
    servos, fingers, perChain,
    v12: { typical: servos * moving + buckIn(fingers * mg.typical_moving_current_a), worst: servos * st.stall_current_a + buckIn(buck.max_current_a), limit: psu.max_current_a, moving },
    v5: { typical: fingers * mg.typical_moving_current_a, worst: fingers * mg.stall_current_a, perHand: 7 * mg.stall_current_a, limit: buck.max_current_a },
    chain: perChain * st.stall_current_a,
    board: servos * st.stall_current_a,
  };
}

const card = (state, title, ...body) => h('section', { class: `card check ${state}` }, h('h3', {}, h('span', { class: `badge ${state}` }, state === 'pass' ? 'PASS' : state === 'warn' ? 'WARN' : 'RUN'), ' ', title), ...body);
const state = (ok) => (ok ? 'pass' : 'warn');

export function setupChecks(app) {
  let springForce = 10;
  let oneArm = true; // the first build is one arm; the model still draws both
  function render() {
    const spec = row('st3215').electrical.stall_torque_kgcm;
    const low = shoulderLoad(app, 0.3);
    const solid = shoulderLoad(app, 1);
    const help = (springForce * (low.springArm / 10)) / G;
    const net = (m) => Math.max(0, m - help);
    const p = powerChecks(oneArm ? 1 : 2);
    const reach = app.poses.results;
    const missed = reach?.filter((r) => !r.ok) ?? [];
    const big = [...new Map(app.parts.filter((o) => o.userData.part.printable).map((o) => {
      o.geometry.computeBoundingBox();
      const s = o.geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
      return [o.userData.part.name.replace(/^(Right|Left) /, ''), Math.max(...s)];
    }))].filter(([, s]) => s > 256);

    $('#tab-checks').replaceChildren(
      h('h2', {}, 'Engineering checks'),
      h('p', { class: 'hint' }, 'Estimates from parts.json and the model. Nothing here has been measured on hardware.'),
      h('label', {}, h('input', { type: 'checkbox', checked: oneArm, onchange: (e) => { oneArm = e.target.checked; render(); } }),
        ' One arm only (first build). Changes the power cards 2–4; the model still draws both arms.'),
      card(state(net(solid.moment) <= spec / 2), '1. Shoulder (J2) torque, arm straight out',
        h('p', {}, `Moving mass ${low.grams.toFixed(0)} g at 30 % fill (${solid.grams.toFixed(0)} g if printed solid). Centre of mass ${low.com.toFixed(0)} mm from J2.`),
        h('p', {}, `Gravity torque ${low.moment.toFixed(1)}–${solid.moment.toFixed(1)} kg·cm. Servo stall ${spec} kg·cm; aim to stay under ${spec / 2} kg·cm.`),
        h('label', {}, 'Counterbalance spring tension at 90° (N, measure your spring): ',
          h('input', { type: 'number', min: 0, max: 60, step: 1, value: springForce, onchange: (e) => { springForce = Math.max(0, +e.target.value || 0); render(); } })),
        h('p', {}, `Spring moment arm ${low.springArm.toFixed(0)} mm, so it removes ${help.toFixed(1)} kg·cm. Net ${net(low.moment).toFixed(1)}–${net(solid.moment).toFixed(1)} kg·cm.`),
        h('p', { class: 'hint' }, [...low.byName].map(([n, g]) => `${n}: ${g.toFixed(0)} g`).join(' · '))),
      card(state(p.v12.worst <= p.v12.limit), '2. 12 V budget (Mean Well, 29 A)',
        h('p', {}, `Typical ≈ ${p.v12.typical.toFixed(1)} A (assumes ${p.v12.moving} A per moving ST3215). All ${p.servos} stalled plus the buck at full load: ${p.v12.worst.toFixed(1)} A of ${p.v12.limit} A.`),
        p.v12.worst > p.v12.limit ? h('p', {}, 'Worst case exceeds the supply. Set a torque limit in the servo settings and never stall several joints at once.') : null),
      card(state(p.v5.worst <= p.v5.limit), `3. 5 V budget (${p.fingers} × MG90S on one 5 A buck)`,
        h('p', {}, `Typical moving: ${p.v5.typical.toFixed(1)} A. All stalled: ${p.v5.worst.toFixed(1)} A. Buck limit: ${p.v5.limit} A.`),
        h('p', {}, `It can fail when all fingers move or stall together. Even one buck per hand is not enough on paper: 7 × 0.75 = ${p.v5.perHand.toFixed(2)} A stalled, just over 5 A. ${oneArm ? 'Stagger finger moves in software, and move to a 10 A converter if it browns out.' : 'Use a 5 V converter rated 10 A or more, or two bucks and stagger finger moves in software.'}`)),
      card('warn', '4. Servo driver board and daisy chain',
        h('p', {}, `Waveshare publishes no current rating for the board. Each chain’s first cable can carry up to ${p.chain.toFixed(1)} A (${p.perChain} servos stalled), and ${p.board.toFixed(0)} A crosses the board.`),
        h('p', {}, 'Limit torque in software, keep F3 sized from measured current, and consider injecting 12 V part-way down each chain.')),
      card(reach ? state(!missed.length) : 'run', '5. Reach check',
        reach ? h('p', {}, missed.length ? `Neither hand reaches: ${missed.map((r) => r.name).join(', ')}.` : 'Every touch target is reachable by at least one hand.') : null,
        h('p', {}, 'The upper-arm twist (J2T) is what makes the chest reachable: tested with it locked at 0°, both hands miss the chest by about 21 mm.'),
        h('p', { class: 'hint' }, 'Ranges used: shoulder lift down to −30°, elbow 150°, wrist ±90°, twist ±90°. With the twist, all targets and touch signs also passed with −15°, 145° and ±75°.'),
        h('button', { class: 'primary', onclick: async () => { await app.poses.reachCheck(); render(); } }, reach ? 'Run again' : 'Run reach check')),
      card(state(!big.length), '6. Print size (256 mm bed assumed)',
        h('p', {}, big.length ? `Too big for the bed, split in CAD: ${big.map(([n, s]) => `${n} (${s.toFixed(0)} mm)`).join(', ')}.` : 'Every printed part fits.')),
      card('warn', '7. Printed part strength (hand calculation)',
        h('p', {}, 'Run npm run check-strength to regenerate. Allowable 12 MPa between PLA layers, safety factor 2 required. Not finite elements, not load tested.'),
        h('p', {}, 'With 6 walls, the J1 bracket (2.0), upper arm (2.1) and wrist yoke (2.1) only just reach the factor of 2. At the stock 2 walls they sit at 0.9–1.1, so keep the 6-wall slicing for those four parts.'),
        h('p', {}, 'J1 axle: friction grip is about 1.2 N·m against 2.9 N·m servo stall, so it slips. It needs a keyed joint.'),
        h('p', { class: 'hint' }, 'Other checked items (pins, horn screws, servo pockets, spring posts) read 2.1–17.6 with 6 walls, as of the last run.')),
    );
  }
  return { render };
}
