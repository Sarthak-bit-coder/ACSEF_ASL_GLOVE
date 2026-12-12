// Joint sliders, sign presets, inverse kinematics, reach check and collision warning.
import * as THREE from 'three';
import { h, $ } from './dom.js';
import { LIMITS, LABELS, REST, ARM_KEYS } from '../model/skeleton.js';
import { solve, solveBoth } from '../model/ik.js';
import { armCollision, armsCollision } from '../model/collide.js';
import { hand, SPELL, LETTERS, NUMBERS, WORDS, SHAPES, SIGNS, TWO_ARM } from '../data/signs.js';

const NAME = { '-1': 'Right', 1: 'Left' };

export function setupPoses(app) {
  const arms = { '-1': app.arms.R, 1: app.arms.L };
  let selected = [-1];
  let tween = null;
  const touching = { '-1': null, 1: null };
  const sliders = new Map();
  const note = h('p', { class: 'hint', role: 'status' });
  const warning = $('#warning');
  const guide = h('div', { class: 'guide' });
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
    const armsHit = armsCollision(arms[-1], arms[1], touching[-1], touching[1], app.robot) > 6;
    warning.hidden = !hit.length && !armsHit;
    warning.textContent = [
      hit.length ? `⚠ Collision: ${hit.join(' and ').toLowerCase()} arm intersects the head, torso or base` : '',
      armsHit ? '⚠ Collision: the two arms intersect each other' : '',
    ].filter(Boolean).join('. ');
    return armsHit ? [...hit, 'arms'] : hit;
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
    sendRobot(goals, seconds);
  }

  // Real robot: open the page with ?robot=http://<pi-address>:8765 and every move is also sent to robot/bridge.py.
  const robotUrl = new URLSearchParams(location.search).get('robot');
  function sendRobot(goals, seconds) {
    if (!robotUrl) return;
    const arms = {};
    for (const [side, pose] of Object.entries(goals)) arms[side === '-1' ? 'right' : 'left'] = pose;
    // a string body is text/plain, so the browser sends no CORS preflight
    fetch(`${robotUrl}/pose`, { method: 'POST', body: JSON.stringify({ seconds, arms }) })
      .catch(() => { heard.textContent = `Robot bridge at ${robotUrl} is not reachable. Showing the model only.`; });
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

  function sendTo(side, targetId, { digit = 'index', fingers = hand(60, 0, 85, 88, 90, 75, 55), quiet = false, move = true } = {}) {
    const r = solve(side, goal(targetId), { digit, hand: fingers });
    touching[side] = digit;
    if (move) moveTo({ [side]: r.pose });
    const name = marker(targetId).userData.target.name;
    if (!quiet) note.textContent = r.ok ? `${NAME[side]} ${digit} reaches ${name} (${r.distance.toFixed(0)} mm).`
      : `${NAME[side]} ${digit} cannot reach ${name}: ${r.distance.toFixed(0)} mm short${r.collision > 2 ? ', and it collides' : ''}.`;
    return r;
  }

  /** Several arms touch their own targets at once; one animation moves them all. */
  function touchWith(name, jobs) {
    const sides = Object.keys(jobs);
    let results = {};
    if (sides.length === 2) {
      // two arms are posed together so they stay clear of each other (hands sent to one spot meet side by side)
      const both = {};
      for (const side of sides) both[side] = { id: jobs[side].target, target: goal(jobs[side].target), digit: jobs[side].digit, hand: jobs[side].fingers };
      results = solveBoth(both);
    } else {
      for (const side of sides) results[side] = solve(Number(side), goal(jobs[side].target), { digit: jobs[side].digit, hand: jobs[side].fingers });
    }
    const goals = {};
    const parts = [];
    for (const side of sides) {
      const r = results[side];
      touching[side] = jobs[side].digit;
      goals[side] = r.pose;
      parts.push(`${NAME[side].toLowerCase()} ${jobs[side].digit} to ${jobs[side].target}${r.ok ? '' : ` (${r.distance.toFixed(0)} mm short${r.collision > 2 ? ', collides' : ''})`}`);
    }
    moveTo(goals);
    note.textContent = `${name}: ${parts.join('; ')}.`;
  }

  /** Step-by-step card for a two-arm word: what each arm does, then the whole motion. */
  function showGuide(name, word) {
    guide.replaceChildren(...(word ? [
      h('h3', {}, `${name}: ${word.gloss}`),
      h('p', {}, h('b', {}, 'Right arm: '), word.right.job),
      h('p', {}, h('b', {}, 'Left arm: '), word.left.job),
      h('ol', {}, word.steps.map((s) => h('li', {}, s))),
    ] : []));
  }

  function preset(name) {
    spellRun++; // any preset stops a word being spelled
    const goals = {};
    note.textContent = '';
    showGuide(name, null);
    if (name === 'Rest') {
      for (const side of [-1, 1]) {
        goals[side] = { ...REST };
        touching[side] = null;
      }
      return moveTo(goals);
    }
    if (SHAPES[name]) {
      for (const side of selected) {
        goals[side] = { ...SPELL, ...SHAPES[name] };
        touching[side] = null;
      }
      return moveTo(goals);
    }
    const two = TWO_ARM[name];
    if (two) {
      showGuide(name, two);
      return touchWith(name, { '-1': { ...two.right, fingers: SHAPES[two.right.shape] }, 1: { ...two.left, fingers: SHAPES[two.left.shape] } });
    }
    const sign = SIGNS[name];
    // with "Both arms" each arm signs it; the left one uses the left-side target (temple, ear, cheek) when there is one
    const jobs = {};
    for (const side of selected) {
      const mirrored = sign.target.replace(/-R$/, '-L');
      jobs[side] = { target: side === 1 && marker(mirrored) ? mirrored : sign.target, digit: sign.digit, fingers: sign.hand };
    }
    touchWith(name, jobs);
  }

  // ---- type any word: sign it if the library has it, otherwise fingerspell it
  let spellRun = 0;
  const waitIdle = () => new Promise((resolve) => { const t = setInterval(() => { if (!tween) { clearInterval(t); resolve(); } }, 30); });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const library = () => ({ ...TWO_ARM, ...SIGNS, ...SHAPES });
  async function say(text) {
    const key = text.trim().toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '');
    if (!key) return void (note.textContent = 'Type a word, a letter or a number.');
    if (library()[key]) return preset(key);
    const chars = [...key].filter((c) => SHAPES[c]);
    if (!chars.length) return void (note.textContent = 'Only letters and digits can be spelled.');
    const run = ++spellRun;
    showGuide(key, null);
    const sides = selected.length === 1 ? selected : [-1, 1]; // two arms take turns, so you see them work together
    for (let i = 0; i < chars.length; i++) {
      if (run !== spellRun) return;
      const goals = {};
      sides.forEach((side, k) => {
        goals[side] = i % sides.length === k ? { ...SPELL, ...SHAPES[chars[i]] } : { ...REST };
        touching[side] = null;
      });
      note.textContent = `Spelling ${chars.join(' ')}: ${chars[i]} (${i + 1} of ${chars.length}) with the ${NAME[sides[i % sides.length]].toLowerCase()} arm.`;
      moveTo(goals, 0.5);
      await waitIdle();
      await wait(250);
    }
    if (run === spellRun) note.textContent = `Spelled ${chars.join('')}. Not in the library, so it was fingerspelled.`;
  }

  // ---- voice: listen, then sign each word in turn (ASL drops these little words)
  const SKIP = new Set(['A', 'AN', 'THE', 'IS', 'ARE', 'AM', 'TO', 'OF', 'BE', 'DO', 'DOES']);
  const ALIAS = { I: 'ME', IM: 'ME', MINE: 'MY', THANK: 'THANK-YOU' };
  let speakRun = 0;
  async function speak(text) {
    const run = ++speakRun;
    const words = text.toUpperCase().replace(/[^A-Z0-9 -]/g, '').split(/\s+/).filter(Boolean).filter((w) => !SKIP.has(w));
    for (let i = 0; i < words.length; i++) {
      if (run !== speakRun) return;
      const pair = `${words[i]}-${words[i + 1]}`; // e.g. EXCUSE ME → EXCUSE-ME
      const word = library()[pair] ? (i++, pair) : (ALIAS[words[i]] ?? words[i]);
      await say(word);
      await waitIdle();
      await wait(500);
    }
    if (run === speakRun) preset('Rest');
  }
  const heard = h('p', { class: 'hint', role: 'status' });
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  function listen() {
    if (rec) return rec.stop();
    rec = Object.assign(new Recognition(), { lang: 'en-US' });
    rec.onresult = (e) => { heard.textContent = `Heard: “${e.results[0][0].transcript}”`; speak(e.results[0][0].transcript); };
    rec.onerror = (e) => { heard.textContent = `Mic error: ${e.error}`; };
    rec.onend = () => { rec = null; mic.classList.remove('listening'); mic.textContent = 'Speak'; };
    rec.start();
    mic.classList.add('listening');
    mic.textContent = 'Listening…';
  }
  const mic = h('button', { class: 'primary', id: 'btn-mic', onclick: listen, disabled: !Recognition,
    title: Recognition ? 'Say a word or sentence' : 'Speech input needs Chrome or Edge' }, 'Speak');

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
  const presetGroup = (title, names, kind) => h('div', { class: 'preset-group' }, h('h3', {}, title),
    h('div', { class: `chips presets ${kind}` }, names.map((n) => h('button', { 'data-preset': n, onclick: () => preset(n) }, n))));
  const sliderRows = [...ARM_KEYS, 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'].map((key) => {
    const [min, max] = LIMITS[key];
    const out = h('output', {}, '0');
    const input = h('input', { type: 'range', min, max, step: 1, 'aria-label': LABELS[key], oninput: () => {
      spellRun++;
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

  const wordInput = h('input', { type: 'text', id: 'word-input', 'aria-label': 'Type a word to sign or fingerspell', placeholder: 'Type any word…', autocomplete: 'off',
    onkeydown: (e) => e.key === 'Enter' && speak(wordInput.value) });
  $('#poses').append(
    side,
    h('div', { class: 'row' }, mic, wordInput, h('button', { class: 'primary', id: 'btn-say', onclick: () => speak(wordInput.value) }, 'Sign it')),
    heard,
    h('p', { class: 'hint' }, `Words in the library are signed; any other word is fingerspelled letter by letter. ${Object.keys(library()).length} signs and shapes so far.`),
    h('button', { 'data-preset': 'Rest', onclick: () => preset('Rest') }, 'Rest'),
    presetGroup('Two-arm words', Object.keys(TWO_ARM), 'words'),
    presetGroup('Letters', Object.keys(LETTERS), 'letters'),
    presetGroup('Numbers', Object.keys(NUMBERS), 'letters'),
    presetGroup('Words', [...Object.keys(WORDS), ...Object.keys(SIGNS)], 'words'),
    h('div', { class: 'row' }, targetSelect, h('button', { onclick: () => sendTo(selected[0], targetSelect.value) }, 'Send fingertip')),
    h('button', { class: 'primary', id: 'btn-reach', onclick: reachCheck }, 'Reach check'),
    note, guide, reachOut,
    h('details', {}, h('summary', {}, 'Joint sliders'), sliderRows),
    h('p', { class: 'hint' }, 'Hand shapes are approximations: the hand has no side-to-side finger servos.'),
  );
  refresh();
  return { step, preset, say, speak, sendTo, reachCheck, checkCollision, get results() { return results; } };
}
