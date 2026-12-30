// SignSense Explorer: scene, renderer, lighting, controls, picking and view state.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import { DIM, Y } from './model/dimensions.js';
import { MAT } from './model/materials.js';
import { loadBake } from './model/loadBake.js';
import { buildRobot } from './model/robot.js';
import { buildWires } from './model/wires.js';
import { h, $ } from './ui/dom.js';
import { setupExplode } from './ui/explode.js';
import { setupPanel } from './ui/panel.js';
import { setupSearch } from './ui/search.js';
import { setupBom } from './ui/bom.js';
import { setupSchematic } from './ui/wiring.js';
import { setupPoses } from './ui/poses.js';
import { setupChecks } from './ui/checks.js';
import { setupBuild } from './ui/build.js';
import { setupHome } from './ui/home.js';

const S = DIM.sceneScale;
const host = $('#viewport');

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4; // typical school Chromebook
renderer.setPixelRatio(lowPower ? 1 : Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // refreshed only when something moves
host.prepend(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
host.prepend(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;
const sun = new THREE.DirectionalLight(0xfff4e6, 2.1);
sun.position.set(5, 11, 8);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(lowPower ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 11, bottom: -6, near: 1, far: 34 });
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.02;
const fill = new THREE.DirectionalLight(0xbfd4ff, 1.1);
fill.position.set(-6, 6, -9);
scene.add(sun, fill);

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.6;
controls.maxDistance = 60;

// ---- render only when something changed
let dirty = 3;
const invalidate = (shadows = false) => {
  dirty = 2;
  if (shadows) renderer.shadowMap.needsUpdate = true;
};
controls.addEventListener('change', () => invalidate());

// ---- model
await loadBake(import.meta.env.BASE_URL);
await new Promise((resolve) => setTimeout(resolve, 20)); // let the loading message paint
const t0 = performance.now();
const { robot, arms, targets } = buildRobot();
const wires = buildWires(robot);
robot.scale.setScalar(S);
scene.add(robot);
console.info(`model ready in ${Math.round(performance.now() - t0)} ms`);

THREE.Mesh.prototype.raycast = acceleratedRaycast;
const parts = [];
robot.traverse((o) => {
  if (o.userData.part) {
    parts.push(o);
    o.userData.home = o.position.clone();
  }
  if (o.isMesh && o.geometry.attributes.position?.count > 1500 && o.userData.part?.layer !== 'wiring') computeBoundsTree.call(o.geometry);
});

// ---- labels for the main components
const labels = new THREE.Group();
robot.updateMatrixWorld(true);
for (const o of parts) {
  const m = o.userData.part;
  const servo = m.bom?.startsWith('st3215');
  if (!(servo || ['rpi4', 'bus-driver', 'pca9685', 'buck-5v', 'psu', 'estop', 'usb-mic', 'relay', 'bus-12v', 'bus-gnd', 'head-front', 'torso-front-1'].includes(m.id))) continue;
  const tagEl = new CSS2DObject(h('span', { class: 'label3d' }, servo ? m.id.replace('st-', '') : m.name.split(/[,(]/)[0].slice(0, 28)));
  tagEl.userData.of = o;
  labels.add(tagEl);
}
labels.visible = false;
scene.add(labels);
const placeLabels = () => {
  if (!labels.visible) return;
  const box = new THREE.Box3();
  for (const l of labels.children) {
    box.setFromObject(l.userData.of).getCenter(l.position);
    const inside = l.userData.of.userData.part.assembly === 'electronics-tray';
    l.visible = l.userData.of.visible && (!inside || app.explode.amount > 0.5 || $('#btn-xray').getAttribute('aria-pressed') === 'true');
    l.element.style.display = labels.visible && l.visible ? '' : 'none';
  }
};

const app = { robot, arms, targets, wires, parts, invalidate };

// ---- visibility: layers, isolate, explode
const layers = { printed: true, electronics: true, fastener: true, tendon: true, wiring: true, base: true, targets: true, labels: false };
let isolated = null; // list of assembly names, or null for everything
let explodeGoal = null;
const group = (meta) => meta.assembly ?? meta.layer;
const arm = (s) => [`${s}-shoulder`, `${s}-upper-arm`, `${s}-forearm`];
const GROUPS = {
  'Head & torso': ['head', 'torso'],
  'Right arm': arm('right'), 'Left arm': arm('left'),
  'Right hand': ['right-hand'], 'Left hand': ['left-hand'],
  Electronics: ['electronics-tray', 'base-electronics'], Base: ['base'],
};
const tabBar = $('#groups');
tabBar.append(h('button', { 'data-group': 'all', onclick: () => showGroup(null) }, 'All'),
  ...Object.keys(GROUPS).map((k) => h('button', { 'data-group': k, onclick: () => showGroup(GROUPS[k]) }, k)));
/** Fly the camera so everything visible fills the view (parts look bigger when fewer are shown). */
function fitVisible(faceFront = false, from = null) {
  const centre = new THREE.Vector3();
  const box = new THREE.Box3();
  robot.updateMatrixWorld(true);
  for (const p of parts) if (p.visible && p.userData.part.layer !== 'tendon') box.expandByObject(p); // long strings would zoom out too far
  box.getCenter(centre);
  const dir = from ?? (faceFront ? frontDir() : camera.position.clone().sub(controls.target));
  flyTo(centre, centre.clone().add(dir.normalize().multiplyScalar(box.getSize(new THREE.Vector3()).length() * 1.45 + 0.3)));
}
/** Look at a single hand along its palm normal (so it reads upright); everything else from the front. */
function frontDir() {
  const side = handSide();
  if (!side) return new THREE.Vector3(0.3, 0.2, 1);
  robot.updateMatrixWorld(true);
  // exploded: come in from the side so the two palm halves show as separate layers
  const tilt = app.explode.amount > 0.5 ? new THREE.Vector3(1.1, 0.25, 1) : new THREE.Vector3(0.15, 0.1, 1);
  return tilt.applyQuaternion(arms[side].hand.getWorldQuaternion(new THREE.Quaternion()));
}
const handSide = () => (isolated?.length === 1 ? { 'right-hand': 'R', 'left-hand': 'L' }[isolated[0]] : undefined);
// A lone hand is shown with fingers up and palm to the viewer (same joint angles work for both arms).
const HAND_UP = { J1: 9, J2: 149, J2T: 49, J3: 39, J4: 124, J5: -15 };
let savedPose = null;
function syncHandPose() {
  const side = handSide();
  if (savedPose?.side === side) return;
  if (savedPose) {
    const { side: was, pose, applied } = savedPose;
    // a preset or slider used meanwhile is the user's choice: keep it
    if (Object.keys(applied).every((k) => arms[was].pose[k] === applied[k])) arms[was].apply(pose);
    savedPose = null;
  }
  if (side) {
    const pose = { ...arms[side].pose };
    arms[side].apply(HAND_UP);
    savedPose = { side, pose, applied: { ...arms[side].pose } };
  }
  for (const a of Object.values(arms)) a.update();
  wires.update();
  app.explode.prepare();
}
function showGroup(list, faceFront = true) {
  isolated = list;
  applyVisibility();
  if (list) fitVisible(faceFront);
  else view('home');
}
function applyVisibility() {
  syncHandPose();
  const exploded = app.explode.amount > 0.02;
  for (const o of parts) {
    const m = o.userData.part;
    o.visible = layers[m.layer] !== false && (!isolated || isolated.includes(group(m))) && !(m.layer === 'wiring' && exploded)
      && !(isolated && m.id.includes('-tendon-') && !isolated.some((a) => a.endsWith('forearm'))); // their far end is in the hidden forearm
  }
  targets.visible = layers.targets && !exploded && !isolated;
  labels.visible = layers.labels;
  for (const l of labels.children) if (!layers.labels) l.element.style.display = 'none';
  $('#btn-showall').hidden = !isolated;
  $('#btn-showall').textContent = isolated ? `Isolated: ${isolated.join(', ')} · show all` : '';
  for (const b of tabBar.children) b.setAttribute('aria-selected', b.dataset.group === 'all' ? !isolated : isolated === GROUPS[b.dataset.group]);
  placeLabels();
  invalidate(explodeGoal === null); // shadows catch up when the animation ends
}

app.explode = setupExplode(robot, parts);
app.explode.prepare();

const slider = $('#explode');
const explodeButton = $('#btn-explode');
function setExplode(v) {
  app.explode.apply(v);
  slider.value = Math.round(v * 100);
  $('#explode-value').value = `${Math.round(v * 100)}%`;
  explodeButton.textContent = v > 0.5 ? 'Assemble' : 'Explode';
  applyVisibility();
}
slider.addEventListener('input', () => { explodeGoal = null; setExplode(slider.value / 100); });
explodeButton.addEventListener('click', () => { explodeGoal = app.explode.amount > 0.5 ? 0 : 1; invalidate(); });
app.setExplode = setExplode;
app.assemble = () => {
  explodeGoal = null;
  if (app.explode.amount > 0) setExplode(0);
};

// ---- selection and highlight
let highlighted = [];
const glow = new Map();
app.highlight = (object) => {
  for (const [mesh, material] of highlighted) mesh.material = material;
  highlighted = [];
  object?.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material.emissive) return;
    if (!glow.has(o.material)) {
      const m = o.material.clone();
      m.onBeforeCompile = o.material.onBeforeCompile; // clone() drops it
      m.emissive = new THREE.Color(0xffb020);
      m.emissiveIntensity = 0.65;
      m.transparent = false;
      m.opacity = 1;
      m.depthWrite = true;
      glow.set(o.material, m);
    }
    highlighted.push([o, o.material]);
    o.material = glow.get(o.material);
  });
  invalidate();
};

let flight = null;
function flyTo(target, position) {
  flight = { t: 0, p0: camera.position.clone(), q0: controls.target.clone(), p1: position, q1: target };
  invalidate();
}
function focus(object) {
  robot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const centre = box.getCenter(new THREE.Vector3());
  const size = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
  const meta = object.userData.part;
  // look from outside the robot: tray parts from behind, everything else from the current side
  const dir = meta?.assembly === 'electronics-tray' ? new THREE.Vector3(0.35, 0.3, -1) : camera.position.clone().sub(controls.target);
  flyTo(centre, centre.clone().add(dir.normalize().multiplyScalar(size * 2.1 + 0.8)));
}

app.select = (object, fly = false) => {
  app.tab('3d');
  const m = object.userData.part;
  layers[m.layer] = true;
  const box = document.querySelector(`[data-layer="${m.layer}"]`);
  if (box) box.checked = true;
  if (isolated && !isolated.includes(group(m))) isolated = null;
  if (fly && m.assembly === 'electronics-tray') setXray(true);
  if (m.layer === 'wiring') app.assemble();
  applyVisibility();
  app.highlight(object);
  app.panel.part(object);
  if (fly) focus(object);
};
app.selectId = (id, fly) => {
  const o = parts.find((p) => p.userData.part.id === id);
  if (o) app.select(o, fly);
};
app.selectBom = (bom) => {
  const o = parts.find((p) => p.userData.part.bom === bom);
  if (o) app.select(o, true);
};
app.selectTarget = (marker, fly) => {
  app.tab('3d');
  layers.targets = true;
  document.querySelector('[data-layer="targets"]').checked = true;
  app.assemble();
  isolated = null;
  applyVisibility();
  app.highlight(null);
  app.panel.target(marker);
  if (fly) focus(marker);
};

app.panel = setupPanel(app);

// ---- X-ray
const xrayButton = $('#btn-xray');
function setXray(on) {
  for (const m of [MAT.pla, MAT.plaAccent, MAT.skin, MAT.face]) {
    m.transparent = on;
    m.opacity = on ? 0.2 : 1;
    m.depthWrite = !on;
    m.needsUpdate = true;
  }
  xrayButton.setAttribute('aria-pressed', on);
  placeLabels();
  invalidate(true);
}
xrayButton.addEventListener('click', () => setXray(xrayButton.getAttribute('aria-pressed') !== 'true'));

// ---- layers
for (const box of document.querySelectorAll('[data-layer]'))
  box.addEventListener('change', () => {
    layers[box.dataset.layer] = box.checked;
    applyVisibility();
  });
$('#btn-showall').addEventListener('click', () => { isolated = null; applyVisibility(); view('home'); });

// ---- camera views
const mid = Y.torsoTop * 0.72;
const VIEWS = {
  home: { target: [0, mid, 40], offset: [900, 480, 1450] },
  front: { target: [0, mid, 40], offset: [0, 90, 1750] },
  side: { target: [0, mid, 20], offset: [1750, 90, 0] },
  back: { target: [0, mid, 20], offset: [0, 330, -1700] },
  face: { target: [0, Y.headCentre, 100], offset: [190, 40, 520] },
};
function view(name, instant = false) {
  const v = VIEWS[name];
  const spread = 1 + app.explode.amount * 0.95;
  const fit = name === 'face' ? 1 : Math.max(1, 1.15 / camera.aspect) * spread;
  const target = new THREE.Vector3(...v.target).multiplyScalar(S);
  const position = new THREE.Vector3(...v.offset).multiplyScalar(S * fit).add(target);
  if (!instant) return flyTo(target, position);
  camera.position.copy(position);
  controls.target.copy(target);
  controls.update();
}
// with a group isolated, a view button frames that group from that side instead of the whole robot
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => (isolated ? fitVisible(false, new THREE.Vector3(...VIEWS[b.dataset.view].offset)) : view(b.dataset.view)));
controls.addEventListener('start', () => (flight = null));

// ---- picking
const ray = new THREE.Raycaster();
const tooltip = $('#tooltip');
function pick(event) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2), camera);
  const xray = xrayButton.getAttribute('aria-pressed') === 'true';
  const hits = ray.intersectObject(robot, true);
  let fallback = null;
  for (const hit of hits) {
    let owner = null;
    let visible = true;
    for (let o = hit.object; o && o !== robot; o = o.parent) {
      if (!o.visible) visible = false;
      if (!owner && (o.userData.part || o.userData.target)) owner = o;
    }
    if (!visible || !owner) continue;
    // in X-ray, see through the printed shells to whatever is inside
    if (xray && owner.userData.part?.layer === 'printed') {
      fallback ??= owner;
      continue;
    }
    return owner;
  }
  return fallback;
}
let pointer = null;
let down = null;
const canvas = renderer.domElement;
canvas.addEventListener('pointermove', (e) => { pointer = e.buttons ? null : e; if (e.buttons) tooltip.hidden = true; });
canvas.addEventListener('pointerleave', () => { pointer = null; tooltip.hidden = true; });
canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
canvas.addEventListener('click', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; // that was a drag
  const o = pick(e);
  if (!o) return app.panel.close();
  if (page === 'build') return app.spot(o);
  if (o.userData.target) app.selectTarget(o);
  else app.select(o);
});
canvas.addEventListener('dblclick', (e) => {
  const o = pick(e);
  if (!o?.userData.part) return;
  showGroup([group(o.userData.part)], false);
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || $('#search').open) return;
  isolated = null;
  app.panel.close();
  applyVisibility();
});
function hover() {
  if (!pointer) return;
  const e = pointer;
  pointer = null;
  const o = pick(e);
  tooltip.hidden = !o;
  canvas.style.cursor = o ? 'pointer' : '';
  if (!o) return;
  const t = o.userData.target;
  const m = o.userData.part;
  tooltip.replaceChildren(h('b', {}, t ? t.name : m.name), h('span', {}, t ? `Signs: ${t.signs.join(', ')}` : (m.bracket ?? m.layer)));
  const r = host.getBoundingClientRect();
  tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 270)}px`;
  tooltip.style.top = `${e.clientY - r.top + 14}px`;
}

// ---- theme
let page = '3d'; // which tab is showing
const dark = matchMedia('(prefers-color-scheme: dark)');
const theme = () => document.documentElement.dataset.theme ?? (dark.matches ? 'dark' : 'light');
function applyTheme() {
  // on the front page and in the build guide the page's own gradient shows behind the robot
  scene.background = page === '3d' ? new THREE.Color(theme() === 'dark' ? 0x0d1819 : 0xeaf1f0) : null;
  invalidate();
}
dark.addEventListener('change', applyTheme);
$('#btn-theme').addEventListener('click', () => {
  document.documentElement.dataset.theme = theme() === 'dark' ? 'light' : 'dark';
  applyTheme();
});

// ---- tabs
// There is one live 3D view. It moves between the front page, the build guide and the 3D model tab.
const DOCKS = { home: () => $('#home-live').append(host), build: () => $('#build-live').append(host), '3d': () => $('#panel').before(host) };
const still = matchMedia('(prefers-reduced-motion: reduce)');
function dock(name) {
  if (page === 'build') { isolated = null; setXray(false); app.highlight(null); }
  if (page === 'build' || name === 'home') { applyVisibility(); view('home', name === 'home'); }
  page = name;
  DOCKS[name]();
  controls.autoRotate = name === 'home' && !still.matches && !lowPower;
  controls.autoRotateSpeed = 0.7;
  controls.enableZoom = name !== 'home'; // the wheel scrolls the front page
  canvas.style.touchAction = name === 'home' ? 'pan-y' : 'none';
  targets.visible = name === '3d' && layers.targets && !isolated;
  applyTheme();
  resize();
}
/** Build guide: show only these assemblies, or with `inside` the whole robot see-through from behind. */
app.showStep = (assemblies, inside) => {
  app.assemble();
  app.highlight(null);
  isolated = assemblies ?? null;
  applyVisibility();
  targets.visible = false;
  setXray(!!inside);
  if (assemblies) fitVisible(false, new THREE.Vector3(...(assemblies.includes('electronics-tray') ? [700, 700, -1450] : [-900, 420, 1250])));
  else view(inside ? 'back' : 'home');
};
/** Glow one part without leaving the build guide. */
app.spot = (object) => { app.highlight(object); focus(object); };
app.tab = (name, step) => {
  for (const b of document.querySelectorAll('.tabs [data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === name);
  for (const s of document.querySelectorAll('.page')) s.hidden = s.id !== `tab-${name}`;
  if (name === 'checks') app.checks.render();
  if (name === 'build') app.build.render(step);
  if (DOCKS[name] && page !== name) dock(name);
  if (name === 'home') $('#tab-home').scrollTop = 0;
  if (name === 'build') app.build.show();
  history.replaceState(null, '', name === 'home' ? location.pathname + location.search : `#${name}`);
  invalidate();
};
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => app.tab(b.dataset.tab));
// sidebar accordion: opening one section closes the others
const sections = [...document.querySelectorAll('#sidebar > details')];
for (const d of sections) d.addEventListener('toggle', () => d.open && sections.forEach((o) => o !== d && (o.open = false)));
$('#btn-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

app.poses = setupPoses(app);
setupSearch(app);
setupBom(app);
setupSchematic(app);
app.checks = setupChecks(app);
app.build = setupBuild(app);
setupHome(app);

function resize() {
  const { clientWidth: w, clientHeight: ht } = host;
  if (!w || !ht) return;
  renderer.setSize(w, ht);
  labelRenderer.setSize(w, ht);
  camera.aspect = w / ht;
  camera.updateProjectionMatrix();
  invalidate();
}
new ResizeObserver(resize).observe(host);
resize();
applyVisibility();
view('home', true);
app.tab(document.getElementById(`tab-${location.hash.slice(1)}`) ? location.hash.slice(1) : 'home');
$('#loading').remove();

/** One animation step; also callable by tests when the tab is not painting. */
function frame(dt) {
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / 0.7);
    const k = THREE.MathUtils.smootherstep(flight.t, 0, 1);
    camera.position.lerpVectors(flight.p0, flight.p1, k);
    controls.target.lerpVectors(flight.q0, flight.q1, k);
    if (flight.t === 1) flight = null;
    invalidate();
  }
  if (explodeGoal !== null) {
    const v = app.explode.amount;
    const next = THREE.MathUtils.clamp(v + Math.sign(explodeGoal - v) * dt * 0.55, 0, 1);
    setExplode(next);
    if (next === explodeGoal) {
      explodeGoal = null;
      if (isolated) fitVisible(!!handSide());
      invalidate(true);
    }
  }
  app.poses.step(dt);
  controls.update();
  hover();
  if (dirty > 0) {
    dirty--;
    placeLabels();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  }
}
const clock = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  clock.update(time);
  frame(Math.min(clock.getDelta(), 0.05));
});

if (import.meta.env.DEV) window.__ss = { app, THREE, scene, camera, controls, renderer, frame, view };
