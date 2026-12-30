// Ctrl+K / Cmd+K search over parts, wires and touch targets.
import { h, $ } from './dom.js';
import parts from '../data/parts.json' with { type: 'json' };

export function setupSearch(app) {
  const dialog = $('#search');
  const input = dialog.querySelector('input');
  const results = dialog.querySelector('ul');
  let matches = [];
  let active = 0;

  function entries() {
    const out = app.parts
      .filter((o) => o.userData.part.layer !== 'fastener' || o.userData.part.bom?.startsWith('bearing'))
      .map((o) => {
        const m = o.userData.part;
        return { label: m.name, rank: m.layer === 'electronics' ? 0 : 1, hint: m.bracket ?? m.id, words: `${m.name} ${m.id} ${m.bracket ?? ''} ${m.bom ?? ''}`, go: () => app.select(o, true) };
      });
    for (const m of app.targets.children) {
      const t = m.userData.target;
      out.push({ label: t.name, hint: `touch target · ${t.signs.join(', ')}`, words: `${t.name} ${t.signs.join(' ')} target`, go: () => app.selectTarget(m, true) });
    }
    for (const r of [...parts.bom, ...parts.gaps])
      if (!app.parts.some((o) => o.userData.part.bom === r.id))
        out.push({ label: r.item, hint: 'parts list only', words: `${r.item} ${r.id}`, go: () => app.tab('bom') });
    return out;
  }

  let all = [];
  function render() {
    const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    matches = all.filter((e) => terms.every((t) => e.words.toLowerCase().includes(t)))
      .sort((p, q) => (p.rank ?? 1) - (q.rank ?? 1)) // bought parts before their brackets
      .slice(0, 40);
    active = Math.min(active, Math.max(matches.length - 1, 0));
    results.replaceChildren(...matches.map((e, i) =>
      h('li', { class: i === active ? 'active' : '', onclick: () => pick(i) }, h('b', {}, e.label), h('span', {}, e.hint))));
    if (!matches.length) results.append(h('li', {}, 'Nothing found'));
    results.children[active]?.scrollIntoView({ block: 'nearest' });
  }
  function pick(i) {
    const e = matches[i];
    if (!e) return;
    dialog.close();
    e.go();
  }
  function open() {
    all = entries();
    input.value = '';
    active = 0;
    render();
    dialog.showModal();
    input.focus();
  }

  input.addEventListener('input', () => { active = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % Math.max(matches.length, 1);
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape') {
      e.preventDefault(); // the browser would only clear the text
      dialog.close();
    }
  });
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      dialog.open ? dialog.close() : open();
    }
  });
  $('#btn-search').addEventListener('click', open);
}
