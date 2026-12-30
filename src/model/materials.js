import * as THREE from 'three';
import { DIM } from './dimensions.js';

function canvasTexture(w, h, draw) {
  if (typeof document === 'undefined') return null; // node checks
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// deterministic noise so the wood looks the same on every load
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

const woodFace = canvasTexture(1024, 512, (g, w, h) => {
  const r = rng(7);
  g.fillStyle = '#d9bd8c';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 240; i++) {
    const y = r() * h;
    const amp = 2 + r() * 7;
    const phase = r() * 6;
    g.strokeStyle = `rgba(${130 + r() * 50}, ${90 + r() * 35}, ${45 + r() * 25}, ${0.08 + r() * 0.2})`;
    g.lineWidth = 0.5 + r() * 2.5;
    g.beginPath();
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / (90 + amp * 12) + phase) * amp);
    g.stroke();
  }
});

// Baltic birch edge: many thin plies
const woodEdge = canvasTexture(256, 130, (g, w, h) => {
  const r = rng(11);
  const plies = 13;
  for (let i = 0; i < plies; i++) {
    g.fillStyle = i % 2 ? '#b08f5f' : '#dcc293';
    g.fillRect(0, (i * h) / plies, w, h / plies);
    g.fillStyle = 'rgba(70,45,20,0.55)';
    g.fillRect(0, (i * h) / plies, w, 1);
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(80,55,25,${r() * 0.18})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 6, 1);
  }
});

if (woodFace) woodFace.repeat.set(1 / 610, 1 / 305);
if (woodEdge) woodEdge.repeat.set(1 / 200, 1 / 18);

const std = (color, roughness = 0.7, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const SKIN = 0xb97a58;
/** Skin with painted hair, brows and lips. The paint follows head coordinates, so it needs no texture. */
function faceMaterial() {
  const m = std(SKIN, 0.62);
  const f = (n) => Number(n).toFixed(2);
  const { ear } = DIM.head;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hair = { value: new THREE.Color(0x2a1a12) };
    shader.uniforms.lips = { value: new THREE.Color(0x9c4a42) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHead;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHead;\nuniform vec3 hair;\nuniform vec3 lips;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float ax = abs(vHead.x), y = vHead.y, z = vHead.z;
          // hairline: high on the forehead, down past the temple, round behind the ear to the nape
          float line = z > 0.0 ? mix(4.0, 56.0, smoothstep(6.0, 44.0, z)) : mix(4.0, -58.0, smoothstep(0.0, -34.0, z));
          float isEar = step(length(vec2((y - ${f(ear.y)}) / ${f(ear.height / 2 + 2)}, (z - ${f(ear.z)}) / ${f(ear.depth / 2 + 3)})), 1.0) * step(58.0, ax);
          float isHair = smoothstep(-0.8, 0.8, y - line) * (1.0 - isEar);
          float t = clamp((ax - 11.0) / 31.0, 0.0, 1.0);
          float isBrow = step(11.0, ax) * step(ax, 42.0) * step(30.0, z) * (1.0 - smoothstep(2.3 - 1.5 * t, 3.0 - 1.5 * t, abs(y - (14.5 + 5.0 * sin(t * 2.4)))));
          float open = pow(max(0.0, 1.0 - (ax / 25.0) * (ax / 25.0)), 0.6);
          float mid = -48.0 - 1.1 * (ax / 25.0) * (ax / 25.0);
          float isLip = step(ax, 25.0) * step(40.0, z) * smoothstep(-7.4 * open - 0.6, -7.4 * open + 0.6, y - mid) * (1.0 - smoothstep(5.6 * open - 0.6, 5.6 * open + 0.6, y - mid));
          diffuseColor.rgb = mix(diffuseColor.rgb, lips, 0.75 * isLip);
          diffuseColor.rgb = mix(diffuseColor.rgb, hair, max(isHair, 0.9 * isBrow));
        }`);
  };
  return m;
}

export const MAT = {
  // printed parts, coloured like a person: shirt, bare skin, and dark mechanical joints
  pla: std(0x4f7399, 0.85),
  plaAccent: std(0x434a53, 0.7),
  skin: std(SKIN, 0.62),
  face: faceMaterial(),
  plywoodFace: std(woodFace ? 0xffffff : 0xd9bd8c, 0.75, 0, { map: woodFace }),
  plywoodEdge: std(woodEdge ? 0xffffff : 0xc7a877, 0.85, 0, { map: woodEdge }),
  table: std(0x8d959f, 0.85),
  clamp: std(0xc2452d, 0.5, 0.35),
  steel: std(0xb9c0c8, 0.35, 0.85),
  servo: std(0x1b1d21, 0.5, 0.15),
  connector: std(0xe9e7dc, 0.6),
  spring: std(0x9aa3ad, 0.35, 0.8),
  tpu: std(0x8a5a42, 0.75, 0),
  tendon: std(0xd9f06b, 0.6),
  pcbGreen: std(0x14683f, 0.55, 0.1),
  pcbBlue: std(0x1d4e9e, 0.55, 0.1),
  pcbBlack: std(0x16191d, 0.55, 0.1),
  chip: std(0x101214, 0.4, 0.2),
  alu: std(0xc9ced4, 0.4, 0.7),
  gold: std(0xd7b25a, 0.35, 0.85),
  red: std(0xd62828, 0.5),
  yellow: std(0xf2c318, 0.6),
  blackPlastic: std(0x15171a, 0.65),
  eye: std(0xffffff, 0.25, 0, { vertexColors: true }),
  target: std(0x37f5c8, 0.4, 0, { emissive: 0x16d9ad, emissiveIntensity: 1.6 }),
  targetHalo: new THREE.MeshBasicMaterial({ color: 0x37f5c8, transparent: true, opacity: 0.22, depthWrite: false }),
};

const labels = new Map();
/** Printed sticker. `mirrored` compensates for the right arm's mirrored transform. */
export function label(title, sub = '', mirrored = false, bg = '#d9dde2', fg = '#14181d') {
  const key = [title, sub, mirrored, bg].join('|');
  if (!labels.has(key)) {
    const map = canvasTexture(256, 104, (g, w, h) => {
      if (mirrored) g.setTransform(-1, 0, 0, 1, w, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.font = 'bold 46px system-ui, sans-serif';
      g.fillText(title, w / 2, sub ? 52 : 68);
      g.font = '24px system-ui, sans-serif';
      g.fillText(sub, w / 2, 86);
    });
    labels.set(key, std(map ? 0xffffff : 0xd9dde2, 0.6, 0, { map }));
  }
  return labels.get(key);
}
