// Joint sliders, sign presets, inverse kinematics, reach check and collision warning.
import * as THREE from 'three';
import { h, $ } from './dom.js';
import { LIMITS, LABELS, REST, ARM_KEYS } from '../model/skeleton.js';
import { solve } from '../model/ik.js';
import { armCollision } from '../model/collide.js';

const hand = (f1, f2, f3, f4, f5, f6, f7) => ({ f1, f2, f3, f4, f5, f6, f7 });
const SPELL = { J1: 15, J2: 8, J2T: 0, J3: 125, J4: 0, J5: 0 };
export const LETTERS = {
  A: hand(0, 100, 100, 100, 100, 64, 6),
  B: hand(75, 0, 0, 0, 0, 96, 45),
  C: hand(30, 42, 42, 42, 42, 45, 60),
  D: hand(55, 0, 78, 82, 85, 72, 70),
  I: hand(65, 100, 100, 100, 0, 82, 55),
  L: hand(0, 0, 100, 100, 100, 0, 0),
  O: hand(40, 62, 64, 66, 68, 62, 85),
  V: hand(70, 0, 0, 100, 100, 88, 60),
  Y: hand(0, 100, 100, 100, 0, 0, 0),
};
/** Touch signs: which digit goes to which target. Right hand is dominant. */
export const SIGNS = {
  MOTHER: { target: 'chin', digit: 'thumb', hand: hand(0, 0, 0, 0, 0, 5, 10) },
  FATHER: { target: 'forehead', digit: 'thumb', hand: hand(0, 0, 0, 0, 0, 5, 10) },
  EAT: { target: 'mouth', digit: 'middle', hand: hand(35, 45, 45, 48, 52, 66, 80) },
  THINK: { target: 'temple-R', digit: 'index', hand: hand(65, 0, 100, 100, 100, 80, 55) },
};
const NAME = { '-1': 'Right', 1: 'Left' };

export function setupPoses(app) {
  const arms = { '-1': app.arms.R, 1: app.arms.L };
  let selected = [-1];
  let tween = null;
  const touching = { '-1': null, 1: null };
  const sliders = new Map();
  const note = h('p', { class: 'hint', role: 'status' });
  const warning = $('#warning');
  const reachOut = h('div', {});
  let results = null;

  const marker = (id) => app.targets.children.find((m) => m.userData.target.id === id);
  const goal = (id) => {
    const t = marker(id).userData.target;
    return t.position.clone().addScaledVector(t.normal, 4);
  };

  // ---- applying poses
  const redMaterials = new Map();
  function tint(arm, on) {
    arm.hand.traverse((o) => {
      if (!o.isMesh) return;
      if (on && !o.userData.calm) {
        o.userData.calm = o.material;
        if (!redMaterials.has(o.material)) {
          const m = o.material.clone();
          m.emissive.set(0xd62828);
          m.emissiveIntensity = 0.7;
          redMaterials.set(o.material, m);
        }
        o.material = redMaterials.get(o.material);
      } else if (!on && o.userData.calm) {
        o.material = o.userData.calm;
        delete o.userData.calm;
      }
    });
  }
  function checkCollision() {
    const hit = [];
    app.robot.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const bad = armCollision(arms[side], touching[side], app.robot) > 6;
      tint(arms[side], bad);
      if (bad) hit.push(NAME[side]);
    }
    warning.hidden = !hit.length;
    warning.textContent = hit.length ? `⚠ Collision: ${hit.join(' and ').toLowerCase()} arm intersects the head, torso or base` : '';
    return hit;
  }
  function refresh() {
    for (const side of [-1, 1]) arms[side].update();
    app.wires.update();
    for (const [key, { input, out }] of sliders) {
      input.value = arms[selected[0]].pose[key];
      out.value = Math.round(arms[selected[0]].pose[key]);
    }
    app.invalidate(!tween || tween.t === 1); // skip shadow redraws mid-animation
  }

  /** Animate arms to new poses: { '-1': pose, 1: pose }. */
  function moveTo(goals, seconds = 0.7) {
    app.assemble();
    const from = {};
    for (const side of Object.keys(goals)) from[side] = { ...arms[side].pose };
    tween = { t: 0, seconds, from, goals };
    app.invalidate(true);
  }
  function step(dt) {
    if (!tween) return false;
    tween.t = Math.min(1, tween.t + dt / tween.seconds);
    const k = THREE.MathUtils.smootherstep(tween.t, 0, 1);
    for (const [side, pose] of Object.entries(tween.goals)) {
      const now = {};
      for (const [key, v] of Object.entries(pose)) now[key] = THREE.MathUtils.lerp(tween.from[side][key], v, k);
      arms[side].apply(now);
    }
    refresh();
    if (tween.t === 1) {
      tween = null;
      checkCollision();
      app.explode.prepare();
    }
    return true;
  }

  function sendTo(side, targetId, { digit = 'index', fingers = hand(60, 0, 85, 88, 90, 75, 55), quiet = false } = {}) {
    const r = solve(side, goal(targetId), { digit, hand: fingers });
    touching[side] = digit;
    moveTo({ [side]: r.pose });
    const name = marker(targetId).userData.target.name;
    if (!quiet) note.textContent = r.ok ? `${NAME[side]} ${digit} reaches ${name} (${r.distance.toFixed(0)} mm).`
      : `${NAME[side]} ${digit} cannot reach ${name}: ${r.distance.toFixed(0)} mm short${r.collision > 2 ? ', and it collides' : ''}.`;
    return r;
  }

  function preset(name) {
    const goals = {};
    note.textContent = '';
    if (name === 'Rest') {
      for (const side of [-1, 1]) {
        goals[side] = { ...REST };
        touching[side] = null;
      }
      return moveTo(goals);
    }
    if (LETTERS[name]) {
      for (const side of selected) {
        goals[side] = { ...SPELL, ...LETTERS[name] };
        touching[side] = null;
      }
      return moveTo(goals);
    }
    const sign = SIGNS[name];
    const side = selected.length === 1 ? selected[0] : -1;
    const target = side === 1 && sign.target === 'temple-R' ? 'temple-L' : sign.target;
    const r = sendTo(side, target, { digit: sign.digit, fingers: sign.hand, quiet: true });
    note.textContent = `${name}: ${sign.digit} to ${target}, ${r.ok ? 'touching' : `${r.distance.toFixed(0)} mm short`}.`;
  }

  // ---- reach check
  let running = false;
  async function reachCheck() {
    if (running) return results;
    running = true;
    try {
      reachOut.replaceChildren(h('p', { class: 'hint' }, 'Checking…'));
      results = [];
      for (const m of app.targets.children) {
        const t = m.userData.target;
        const row = { id: t.id, name: t.name };
        for (const side of [-1, 1]) {
          await new Promise((r) => setTimeout(r, 0));
          let best = null;
          for (const digit of ['index', 'thumb', 'middle']) {
            const r = solve(side, goal(t.id), { digit, hand: hand(0, 0, 0, 0, 0, 20, 15) });
            if (!best || (r.ok && !best.ok) || (!best.ok && r.distance < best.distance)) best = { ...r, digit };
            if (r.ok) break;
          }
          row[side] = best;
        }
        row.ok = row[-1].ok || row[1].ok;
        m.material.color.set(row.ok ? 0x2fbf4a : 0xe53935);
        m.material.emissive.set(row.ok ? 0x1f9d38 : 0xc62020);
        m.children[0].material.color.set(row.ok ? 0x2fbf4a : 0xe53935);
        results.push(row);
        app.invalidate();
      }
      reachOut.replaceChildren(reachTable());
      app.onReach?.();
    } finally {
      running = false;
    }
    return results;
  }
  function reachTable() {
    const cell = (r) => h('td', { class: r.ok ? 'pass' : 'fail' }, r.ok ? `✓ ${r.digit}` : `✗ ${r.distance.toFixed(0)} mm`);
    return h('div', {},
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Target'), h('th', {}, 'Right'), h('th', {}, 'Left'))),
        h('tbody', {}, results.map((r) => h('tr', {}, h('td', {}, r.name), cell(r[-1]), cell(r[1]))))),
      h('p', { class: 'hint' }, 'Green marker: at least one hand reaches it. Each hand is tested separately.'));
  }

  // ---- panel
  const sliderRows = [...ARM_KEYS, 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'].map((key) => {
    const [min, max] = LIMITS[key];
    const out = h('output', {}, '0');
    const input = h('input', { type: 'range', min, max, step: 1, 'aria-label': LABELS[key], oninput: () => {
      tween = null;
      app.assemble();
      for (const side of selected) {
        arms[side].apply({ [key]: +input.value });
        touching[side] = null;
      }
      refresh();
      checkCollision();
    }, onchange: () => app.explode.prepare() });
    sliders.set(key, { input, out });
    return h('label', { class: 'slider' }, h('span', {}, LABELS[key], ' ', out), input);
  });
  const targetSelect = h('select', { 'aria-label': 'Touch target' }, app.targets.children.map((m) => h('option', { value: m.userData.target.id }, m.userData.target.name)));
  const side = h('select', { 'aria-label': 'Arm', onchange: (e) => {
    selected = e.target.value === 'both' ? [-1, 1] : [Number(e.target.value)];
    refresh();
  } }, h('option', { value: '-1' }, 'Right arm (dominant)'), h('option', { value: '1' }, 'Left arm'), h('option', { value: 'both' }, 'Both arms'));

  $('#poses').append(
    side,
    h('div', { class: 'chips' }, ['Rest', ...Object.keys(LETTERS), ...Object.keys(SIGNS)].map((n) => h('button', { 'data-preset': n, onclick: () => preset(n) }, n))),
    h('div', { class: 'row' }, targetSelect, h('button', { onclick: () => sendTo(selected[0], targetSelect.value) }, 'Send fingertip')),
    h('button', { class: 'primary', id: 'btn-reach', onclick: reachCheck }, 'Reach check'),
    note, reachOut,
    h('details', {}, h('summary', {}, 'Joint sliders'), sliderRows),
    h('p', { class: 'hint' }, 'Hand shapes are approximations: the hand has no side-to-side finger servos.'),
  );
  refresh();
  return { step, preset, sendTo, reachCheck, checkCollision, get results() { return results; } };
}
