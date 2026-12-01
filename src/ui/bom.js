// Parts list tab: everything in parts.json, with totals.
import { h, $, badge, money } from './dom.js';
import parts from '../data/parts.json' with { type: 'json' };
import { exportZip } from './export.js';

const total = (rows) => rows.reduce((s, r) => s + (r.est_cost ?? 0), 0);
const groupBy = (rows, key) => rows.reduce((m, r) => m.set(r[key], [...(m.get(r[key]) ?? []), r]), new Map());

function table(head, rows) {
  return h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map((c) => h('th', {}, c)))), h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))));
}
const totals = (title, key) =>
  h('div', { class: 'card' }, h('h3', {}, title),
    table([key === 'status' ? 'Status' : 'Section', 'Rows', 'Cost'],
      [...groupBy(parts.bom, key)].map(([k, rows]) => [key === 'status' ? badge(k) : k, rows.length, money(total(rows))])));

export function setupBom(app) {
  const upgrade = parts.bom.filter((r) => r.upgrade === 'two-arm');
  const needed = upgrade.filter((r) => !r.optional);
  const twist = parts.bom.filter((r) => r.upgrade === 'twist');
  const oneArm = total(parts.bom) - total(upgrade) - total(twist);
  const status = h('span', { class: 'hint' });
  $('#tab-bom').replaceChildren(
    h('div', { class: 'callout' },
      h('h2', {}, `Two-arm upgrade: +${money(total(needed))}`),
      h('p', {}, `Needed: ${needed.map((r) => `${r.item} (${money(r.est_cost)})`).join('; ')}. Optional: ${money(total(upgrade) - total(needed))} of extra fuse holders if the first kit runs short.`),
      h('p', {}, `Original one-arm list: ${money(oneArm)}. With both arms: ${money(oneArm + total(needed))}. With both arms and the twist servos: ${money(oneArm + total(needed) + total(twist))} (estimates).`)),
    h('div', { class: 'callout' }, h('h2', {}, `Upper-arm twist upgrade: +${money(total(twist))}`), twist.map((r) => h('p', {}, `${r.item}. ${r.notes}`))),
    h('div', { class: 'cards' }, totals('By status', 'status'), totals('By section', 'section')),
    h('h2', {}, 'Parts list'),
    table(['Item', 'Status', 'Qty', 'Est. cost', 'Section', 'Notes', 'Size source', 'Link'],
      parts.bom.map((r) => [
        r.inModel ? h('button', { class: 'link', onclick: () => app.selectBom(r.id) }, r.item) : r.item,
        badge(r.status), r.qty, money(r.est_cost), r.section, r.notes, r.dimension_source ?? 'not in model',
        r.link ? h('a', { href: r.link, target: '_blank', rel: 'noopener noreferrer' }, 'Link') : '',
      ])),
    h('p', {}, h('b', {}, `Total: ${money(total(parts.bom))}`)),
    h('h2', {}, 'Missing from the list'),
    table(['Item', 'Status', 'Qty', 'Why'], parts.gaps.map((r) => [r.item, badge(r.status), r.qty, r.notes])),
    h('h2', {}, 'Printed parts'),
    h('p', {},
      h('button', { class: 'primary', onclick: async (e) => {
        e.target.disabled = true;
        status.textContent = ' Zipping…';
        status.textContent = ` Saved ${await exportZip(app.parts)} STL files.`;
        e.target.disabled = false;
      } }, 'Export all printed parts (zip)'), status),
    h('p', { class: 'hint' }, 'These STLs are concept-level. Final CAD will be done in Fusion 360.'),
    table(['Part', 'Bracket ID', 'Qty', 'Notes'], parts.printed.map((r) => [r.name, r.bracket.replace('{S}', 'R/L'), r.qty, r.notes])),
  );
}
