// Right-hand info panel for a part, wire or touch target.
import * as THREE from 'three';
import { h, $, badge, money } from './dom.js';
import parts from '../data/parts.json' with { type: 'json' };
import wiring from '../data/wiring.json' with { type: 'json' };
import { exportSTL } from './export.js';

const rows = new Map([...parts.bom, ...parts.gaps].map((r) => [r.id, r]));

const list = (pairs) =>
  h('dl', {}, pairs.filter(([, v]) => v !== undefined && v !== null && v !== '').flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
const text = (v) => (Array.isArray(v) ? v.join(' × ') : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}: ${text(x)}`).join('; ') : String(v));

export function setupPanel(app) {
  const panel = $('#panel');
  const close = () => {
    panel.hidden = true;
    app.highlight(null);
  };

  function show(title, ...content) {
    panel.replaceChildren(h('button', { class: 'close', 'aria-label': 'Close', onclick: close }, '×'), h('h2', {}, title), ...content.filter(Boolean));
    panel.hidden = false;
  }

  function wireButton(w) {
    return h('li', {}, h('button', { class: 'link', onclick: () => app.selectId(`wire-${w.id}`, true) },
      h('i', { class: 'swatch', style: `background:${w.color}` }), `${w.id}: ${w.signal}`));
  }

  function part(object) {
    const meta = object.userData.part;
    if (meta.wire) {
      const w = meta.wire;
      return show(meta.name, list([['Signal', w.signal], ['Gauge', w.gauge], ['Colour', h('span', {}, h('i', { class: 'swatch', style: `background:${w.color}` }), w.color)],
        ['From', w.from], ['To', w.to], ['Note', w.note]]));
    }
    const row = rows.get(meta.bom);
    const spec = row?.see ? rows.get(row.see) : row; // second-arm rows borrow sizes from the first
    const count = app.parts.filter((o) => o.userData.part.bom === meta.bom).reduce((n, o) => n + (o.userData.part.count ?? 1), 0);
    let size = null;
    if (meta.printable) {
      object.geometry.computeBoundingBox();
      size = `${object.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(1)).join(' × ')} mm`;
    }
    const holder = meta.bracket && !meta.printable ? app.parts.find((o) => o.userData.part.printable && o.userData.part.bracket === meta.bracket) : null;
    const ids = [meta.id];
    const wires = wiring.wires.filter((w) => ids.includes(w.from.split(':')[0]) || ids.includes(w.to.split(':')[0]));

    show(
      meta.name,
      row ? h('p', {}, badge(row.status)) : meta.printable ? h('p', {}, h('span', { class: 'badge printed' }, 'Printed part')) : null,
      list([
        ['Quantity', row ? `${row.qty ?? ''}${count > 1 ? ` (${count} in the model)` : ''}` : undefined],
        ['Est. cost', row ? money(row.est_cost) : undefined],
        ['Section', row?.section],
        ['Link', row?.link ? h('a', { href: row.link, target: '_blank', rel: 'noopener noreferrer' }, 'Product page') : undefined],
        ['Size', size],
        ['Dimensions (mm)', spec?.dimensions_mm ? text(spec.dimensions_mm).replaceAll('_', ' ') : undefined],
        ['Source', spec?.dimension_source ? h('span', { class: `badge ${spec.dimension_source}` }, spec.dimension_source === 'datasheet' ? 'datasheet' : 'approximate, measure it') : undefined],
        ['About the size', spec?.dimension_notes],
        ['Electrical', spec?.electrical ? text(spec.electrical).replaceAll('_', ' ') : undefined],
        ['Servo ID', parts.instances.find((i) => i.id === meta.id)?.servo_id],
        ['PCA9685 channel', parts.instances.find((i) => i.id === meta.id)?.pca_channel],
        ['Bracket', meta.bracket ? (holder ? h('button', { class: 'link', onclick: () => app.select(holder, true) }, `${meta.bracket} (show)`) : meta.bracket) : undefined],
        ['Assembly', meta.assembly],
        ['Notes', [meta.notes, row?.notes].filter(Boolean).join(' ')],
      ]),
      wires.length ? h('div', {}, h('h3', {}, 'Wires'), h('ul', { class: 'wires' }, wires.map(wireButton))) : null,
      meta.printable
        ? h('div', {}, h('button', { class: 'primary', onclick: () => exportSTL(object) }, 'Export STL'),
            h('p', { class: 'hint' }, 'Concept-level STL. Final CAD will be done in Fusion 360.'))
        : null,
    );
  }

  function target(marker) {
    const t = marker.userData.target;
    show(t.name, list([['Signs', t.signs.join(', ')], ['Position (mm)', t.position.toArray().map((v) => v.toFixed(0)).join(', ')]]),
      h('div', { class: 'row' },
        h('button', { onclick: () => app.poses.sendTo(-1, t.id) }, 'Right index here'),
        h('button', { onclick: () => app.poses.sendTo(1, t.id) }, 'Left index here')));
  }

  return { part, target, close };
}
