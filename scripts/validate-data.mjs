// Checks parts.json and wiring.json for consistency. Run: npm run check-data
import { readFileSync } from 'node:fs';

const parts = JSON.parse(readFileSync(new URL('../src/data/parts.json', import.meta.url)));
const wiring = JSON.parse(readFileSync(new URL('../src/data/wiring.json', import.meta.url)));
const errors = [];
const STATUSES = Object.keys(parts.meta.status_colours);
const REQUIRED = ['id', 'item', 'status', 'qty', 'est_cost', 'link', 'section', 'notes', 'inModel'];

const ids = new Set();
for (const p of [...parts.bom, ...parts.gaps, ...parts.instances]) {
  if (ids.has(p.id)) errors.push(`duplicate id ${p.id}`);
  ids.add(p.id);
}
for (const p of parts.bom) {
  for (const f of REQUIRED) if (!(f in p)) errors.push(`${p.id}: missing ${f}`);
  if (!STATUSES.includes(p.status)) errors.push(`${p.id}: bad status ${p.status}`);
  if (p.inModel) {
    for (const f of ['dimension_source', 'quantity_in_model', 'assembly', 'bracket'])
      if (!(f in p)) errors.push(`${p.id}: inModel part missing ${f}`);
    if (p.dimension_source && !['datasheet', 'approx'].includes(p.dimension_source))
      errors.push(`${p.id}: dimension_source must be datasheet|approx`);
  }
}
for (const i of parts.instances) if (!ids.has(i.bom)) errors.push(`instance ${i.id}: unknown bom ${i.bom}`);

const virt = new Set(Object.keys(wiring.meta.virtual_parts));
const wireIds = new Set();
for (const w of wiring.wires) {
  if (wireIds.has(w.id)) errors.push(`duplicate wire ${w.id}`);
  wireIds.add(w.id);
  for (const end of [w.from, w.to]) {
    const part = end.split(':')[0];
    if (!ids.has(part) && !virt.has(part)) errors.push(`wire ${w.id}: unknown endpoint part ${part}`);
  }
}
// every model servo must be wired
for (const i of parts.instances) {
  if (!wiring.wires.some((w) => w.from.startsWith(i.id + ':') || w.to.startsWith(i.id + ':')))
    errors.push(`instance ${i.id} has no wire`);
}

const sum = (rows) => rows.reduce((s, r) => s + (r.est_cost ?? 0), 0);
const byStatus = {};
for (const r of parts.bom) byStatus[r.status] = (byStatus[r.status] ?? 0) + r.est_cost;
console.log('BOM rows:', parts.bom.length, ' total $' + sum(parts.bom).toFixed(2));
for (const [s, v] of Object.entries(byStatus)) console.log(`  ${s.padEnd(18)} $${v.toFixed(2)}`);
console.log('Approx dimensions:', parts.bom.filter((p) => p.dimension_source === 'approx').map((p) => p.id).join(', '));
console.log('Wires:', wiring.wires.length);
if (errors.length) { console.error('\nERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('\nData OK');
