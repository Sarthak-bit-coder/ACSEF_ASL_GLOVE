// 2D schematic (SVG) drawn from the same wiring.json as the 3D wires.
import { h, $ } from './dom.js';
import wiring from '../data/wiring.json' with { type: 'json' };

const W = 132;
const ROW = 15;
const COL = [20, 230, 440, 650, 860, 1110, 1330];
const PLACE = {
  'ac-cord': [0, 40], 'rpi4-psu': [0, 600], 'usb-mic': [0, 690],
  psu: [1, 40], estop: [1, 300],
  'fuse-F1': [2, 40], 'fuse-F2': [2, 170], relay: [2, 290], 'bus-gnd': [2, 440],
  'bus-12v': [3, 190], 'fuse-F3': [3, 330], 'fuse-F4': [3, 440], rpi4: [3, 580],
  'bus-driver': [4, 120], 'buck-5v': [4, 360], pca9685: [4, 500],
};
['R', 'L'].forEach((S, s) => {
  ['J1', 'J2', 'J2T', 'J3', 'J4', 'J5'].forEach((j, k) => (PLACE[`st-${S}-${j}`] = [5 + s, 20 + k * 62]));
  for (let n = 1; n <= 7; n++) PLACE[`mg-${S}-${n}`] = [5 + s, 400 + (n - 1) * 42];
});
const NAMES = { 'ac-cord': 'AC cord', 'rpi4-psu': 'Pi USB-C supply', 'usb-mic': 'USB mic', psu: 'PSU 12 V', estop: 'E-stop (NC)', relay: 'Relay', 'bus-gnd': 'GND bus',
  'bus-12v': '12 V bus', rpi4: 'Raspberry Pi 4', 'bus-driver': 'Servo driver', 'buck-5v': 'Buck 5 V', pca9685: 'PCA9685' };

export function setupSchematic(app) {
  const terminals = new Map();
  for (const w of wiring.wires)
    for (const end of [w.from, w.to]) {
      const [part, term] = end.split(':');
      if (!terminals.has(part)) terminals.set(part, []);
      if (!terminals.get(part).includes(term)) terminals.get(part).push(term);
    }
  const point = (end, otherEnd) => {
    const [part, term] = end.split(':');
    const [col, y] = PLACE[part];
    const [oc] = PLACE[otherEnd.split(':')[0]];
    const right = oc >= col;
    return { x: COL[col] + (right ? W : 0), y: y + 24 + terminals.get(part).indexOf(term) * ROW, right, col };
  };

  const info = h('div', { class: 'card', id: 'wire-info' }, 'Click a wire to see its signal, gauge and both ends.');
  const groups = new Map();
  function pick(w) {
    for (const [id, g] of groups) g.classList.toggle('active', id === w.id);
    info.replaceChildren(
      h('b', {}, h('i', { class: 'swatch', style: `background:${w.color}` }), `${w.id} · ${w.signal}`),
      h('span', {}, ` — ${w.gauge}. From ${w.from} to ${w.to}.${w.note ? ` ${w.note}` : ''} `),
      h('button', { onclick: () => app.selectId(`wire-${w.id}`, true) }, 'Show in 3D'));
  }

  const paths = wiring.wires.map((w, i) => {
    const a = point(w.from, w.to);
    const b = point(w.to, w.from);
    let d;
    if (a.col === b.col) {
      const x = a.x + 12;
      d = `M${a.x} ${a.y}H${x}V${b.y}H${b.x}`;
    } else {
      // spread the vertical runs across the gap next to the destination
      const mid = b.x + (b.right ? 1 : -1) * (8 + ((i * 7) % 62));
      d = `M${a.x} ${a.y}H${mid}V${b.y}H${b.x}`;
    }
    const g = h('g', { class: 'wire', tabindex: 0, role: 'button', onclick: () => pick(w), onkeydown: (e) => e.key === 'Enter' && pick(w) },
      h('title', {}, `${w.id}: ${w.signal}`),
      h('path', { d, class: 'hit' }), h('path', { d, class: 'casing' }), h('path', { d, class: 'line', stroke: w.color }),
      w.stripe ? h('path', { d, class: 'line', stroke: w.stripe, 'stroke-dasharray': '6 6' }) : null);
    groups.set(w.id, g);
    return g;
  });

  const boxes = [...terminals].map(([part, terms]) => {
    const [col, y] = PLACE[part];
    const x = COL[col];
    return h('g', {},
      h('rect', { x, y, width: W, height: 20 + terms.length * ROW, rx: 6, class: 'box' }),
      h('text', { x: x + W / 2, y: y + 13, class: 'name' }, NAMES[part] ?? part),
      ...terms.map((t, i) => h('text', { x: x + W / 2, y: y + 28 + i * ROW, class: 'term' }, t)));
  });

  const key = Object.entries(wiring.meta.colour_key).map(([name, c]) =>
    h('span', {}, h('i', { class: 'swatch', style: `background:${c.startsWith('#') ? c : c.includes('green') ? 'linear-gradient(90deg,#9acd32 50%,#ffd400 50%)' : 'linear-gradient(90deg,#e6194b,#3cb44b,#4363d8)'}` }), name));

  $('#tab-schematic').replaceChildren(
    h('h2', {}, 'Wiring schematic'),
    h('p', { class: 'callout' }, 'Mains side (cord to PSU): an adult wires this. Set the PSU switch to 115 V and connect the ground wire.'),
    h('div', { class: 'key' }, key),
    info,
    h('div', { class: 'scroll' }, h('svg', { viewBox: '0 0 1480 770', width: 1480, height: 770, class: 'schematic' }, ...boxes, ...paths)),
  );
}
