/** h('div', {class: 'x', onclick}, child, 'text') — text is always set safely. */
export function h(tag, props = {}, ...children) {
  const ns = ['svg', 'path', 'rect', 'text', 'g', 'circle', 'line', 'title'].includes(tag);
  const e = ns ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}
export const $ = (s) => document.querySelector(s);
export const STATUS_CLASS = { Have: 'have', Ordered: 'ordered', TBD: 'tbd', 'Needed for arm 2': 'arm2' };
export const badge = (status) => h('span', { class: `badge ${STATUS_CLASS[status] ?? ''}` }, status);
export const money = (v) => (v === null || v === undefined ? '—' : `$${v.toFixed(2)}`);
