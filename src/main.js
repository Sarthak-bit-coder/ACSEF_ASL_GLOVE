// SignSense Explorer: scene, renderer, lighting, controls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DIM, Y } from './model/dimensions.js';
import { buildBase } from './model/base.js';
import { buildTorso } from './model/torso.js';
import { buildHead, buildNeck } from './model/head.js';
import { buildTouchTargets } from './model/touchTargets.js';

const $ = (s) => document.querySelector(s);
const host = $('#viewport');
const S = DIM.sceneScale;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
host.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

const sun = new THREE.DirectionalLight(0xfff4e6, 2.1);
sun.position.set(5, 11, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 9, bottom: -5, near: 1, far: 30 });
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
const fill = new THREE.DirectionalLight(0xbfd4ff, 1.1);
fill.position.set(-6, 6, -9);
scene.add(sun, fill);

// ---- robot (built in mm, then scaled once)
// let the page paint the loading message before the geometry work blocks it
await new Promise((resolve) => setTimeout(resolve, 30));
const t0 = performance.now();
const robot = new THREE.Group();
const base = buildBase();
const torso = buildTorso();
const neck = buildNeck();
const head = buildHead();
robot.add(base, torso, neck, head);
const targets = buildTouchTargets({ head, torso });
robot.add(targets);
robot.scale.setScalar(S);
scene.add(robot);
console.info(`model built in ${Math.round(performance.now() - t0)} ms`);

// ---- camera
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.8;
controls.maxDistance = 40;

const mid = Y.torsoTop * 0.82;
const VIEWS = {
  home: { target: [0, mid, 40], offset: [820, 420, 1180] },
  front: { target: [0, mid, 40], offset: [0, 90, 1450] },
  side: { target: [0, mid, 20], offset: [1450, 90, 0] },
  back: { target: [0, mid, 20], offset: [0, 260, -1420] },
  face: { target: [0, Y.headCentre, 100], offset: [190, 40, 520] },
};
let flight = null;
function view(name, instant = false) {
  const v = VIEWS[name];
  // keep the whole robot in frame on tall, narrow screens
  const fit = name === 'face' ? 1 : Math.max(1, 1.25 / camera.aspect);
  const target = new THREE.Vector3(...v.target).multiplyScalar(S);
  const position = new THREE.Vector3(...v.offset).multiplyScalar(S * fit).add(target);
  if (instant) {
    camera.position.copy(position);
    controls.target.copy(target);
    flight = null;
  } else {
    flight = { t: 0, p0: camera.position.clone(), q0: controls.target.clone(), p1: position, q1: target };
  }
}
controls.addEventListener('start', () => (flight = null));

// ---- theme
const dark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const theme = document.documentElement.dataset.theme ?? (dark.matches ? 'dark' : 'light');
  scene.background = new THREE.Color(theme === 'dark' ? 0x0f141b : 0xeef1f5);
}
dark.addEventListener('change', applyTheme);
$('#btn-theme').addEventListener('click', () => {
  const current = document.documentElement.dataset.theme ?? (dark.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = current === 'dark' ? 'light' : 'dark';
  applyTheme();
});
applyTheme();

// ---- toolbar
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => view(b.dataset.view));
const toggle = (id, fn) =>
  $(id).addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', on);
    fn(on);
  });
toggle('#btn-targets', (on) => (targets.visible = on));
let openGoal = 0;
let openNow = 0;
const movable = [];
robot.traverse((o) => o.userData.open && movable.push({ o, home: o.position.clone() }));
toggle('#btn-open', (on) => {
  openGoal = on ? 1 : 0;
  if (on) $('#btn-targets').getAttribute('aria-pressed') === 'true' && $('#btn-targets').click();
});

// ---- hover labels
const tooltip = $('#tooltip');
const ray = new THREE.Raycaster();
let pointer = null;
renderer.domElement.addEventListener('pointermove', (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  pointer = e.buttons ? null : { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  if (!pointer) tooltip.hidden = true;
});
renderer.domElement.addEventListener('pointerleave', () => { pointer = null; tooltip.hidden = true; });
function hover() {
  if (!pointer) return;
  const { x, y, w, h } = pointer;
  pointer = null; // raycast only when the pointer moved
  ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera);
  const hit = ray.intersectObject(robot, true).find((i) => {
    for (let o = i.object; o; o = o.parent) if (!o.visible) return false;
    return true;
  });
  const data = hit?.object.userData;
  if (!data?.target && !data?.part) return (tooltip.hidden = true);
  tooltip.replaceChildren();
  const title = document.createElement('b');
  const sub = document.createElement('span');
  title.textContent = data.target ? data.target.name : data.part.name;
  sub.textContent = data.target ? `Signs: ${data.target.signs.join(', ')}` : data.part.bracket ?? data.part.layer;
  tooltip.append(title, sub);
  tooltip.hidden = false;
  tooltip.style.left = `${Math.min(x + 14, w - 270)}px`;
  tooltip.style.top = `${y + 14}px`;
}

function resize() {
  const { clientWidth: w, clientHeight: h } = host;
  if (!w || !h) return;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
resize();
view('home', true);

const clock = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  clock.update(time);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / 0.7);
    const k = THREE.MathUtils.smootherstep(flight.t, 0, 1);
    camera.position.lerpVectors(flight.p0, flight.p1, k);
    controls.target.lerpVectors(flight.q0, flight.q1, k);
    if (flight.t === 1) flight = null;
  }
  if (openNow !== openGoal) {
    openNow = THREE.MathUtils.clamp(openNow + Math.sign(openGoal - openNow) * dt * 1.4, 0, 1);
    const k = THREE.MathUtils.smootherstep(openNow, 0, 1);
    for (const m of movable) m.o.position.copy(m.home).addScaledVector(m.o.userData.open, k);
  }
  controls.update();
  hover();
  renderer.render(scene, camera);
});

$('#loading').remove();

if (import.meta.env.DEV) window.__ss = { THREE, scene, robot, camera, controls, renderer, view };
