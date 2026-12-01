// SignSense Explorer: scene, renderer, lighting, controls.
// Phase 1: empty stage that loads the data files. The robot is added in Phase 2+.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import parts from './data/parts.json';
import wiring from './data/wiring.json';

const host = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// 1 unit = 1 mm
const camera = new THREE.PerspectiveCamera(40, 1, 5, 20000);
camera.position.set(900, 700, 1100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 350, 0);
controls.enableDamping = true;

const grid = new THREE.GridHelper(1200, 24, 0x8899aa, 0xc5ccd6);
scene.add(grid);

function setBg() {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  scene.background = new THREE.Color(dark ? 0x0f141b : 0xf4f6f9);
}
setBg();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setBg);

function resize() {
  const { clientWidth: w, clientHeight: h } = host;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

console.info(`SignSense data: ${parts.bom.length} BOM rows, ${parts.instances.length} servo instances, ${wiring.wires.length} wires`);
