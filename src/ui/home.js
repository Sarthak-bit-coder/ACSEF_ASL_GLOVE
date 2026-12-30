// Front page: the live robot, a word box that makes it sign, and ways into the rest of the site.
import { h, $ } from './dom.js';
import { STEPS } from './build.js';
import parts from '../data/parts.json' with { type: 'json' };
import wiring from '../data/wiring.json' with { type: 'json' };

const TRY = ['hello', 'what\'s up', 'thank you', 'nice to meet you', 'where is the bathroom', 'I don\'t understand'];

export function setupHome(app) {
  const word = $('#home-word');
  const sign = (text) => text.trim() && app.poses.speak(text);
  $('#home-form').addEventListener('submit', (e) => { e.preventDefault(); sign(word.value); });
  $('#home-try').append(...TRY.map((w) => h('button', { type: 'button', onclick: () => { word.value = w; sign(word.value); } }, w)));
  // the pose panel already says what the robot is doing: repeat it here
  const repeat = new MutationObserver(() => { $('#home-plan').textContent = app.poses.heard.textContent; $('#home-said').textContent = app.poses.note.textContent; });
  for (const from of [app.poses.heard, app.poses.note]) repeat.observe(from, { childList: true, characterData: true, subtree: true });

  $('#home-steps').append(...STEPS.map((s, n) => h('li', {}, h('button', { onclick: () => app.tab('build', n) }, h('span', { class: 'n' }, String(n + 1)), s.title))));
  const printed = app.parts.filter((o) => o.userData.part.printable).length;
  const facts = { 'fact-bom': `${printed} printed pieces and ${parts.bom.length + parts.gaps.length} things to buy or borrow, with sizes, prices and what is still missing.`,
    'fact-wiring': `${wiring.wires.length} wires, each with its two ends, colour and thickness.` };
  for (const [id, text] of Object.entries(facts)) $(`#${id}`).textContent = text;
}
