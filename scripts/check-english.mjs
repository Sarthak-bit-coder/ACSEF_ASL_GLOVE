// English -> sign order: a few sentences with the answer we expect, and every phrase must land on real signs.
import assert from 'node:assert/strict';
import { PHRASES, toSigns } from '../src/data/english.js';
import { SHAPES, SIGNS, TWO_ARM } from '../src/data/signs.js';

const library = { ...TWO_ARM, ...SIGNS, ...SHAPES };
const has = (s) => Object.hasOwn(library, s ?? '');
const gloss = (t) => toSigns(t, has).map((s) => (s.spelled ? `#${s.word}` : s.word)).join(' ');
const cases = {
  'whats up': 'HOW YOU', "What's up?": 'HOW YOU', 'Where is the bathroom?': 'BATHROOM WHERE', "I don't understand": 'ME UNDERSTAND NO',
  "I'm going to school tomorrow": 'TOMORROW ME GO SCHOOL', 'My mom is eating apples': 'MY MOTHER EAT APPLE', 'thank you': 'THANK-YOU', a: 'A', 7: '7',
  'I love you': 'ILY', 'can you help me please': 'CAN YOU HELP ME PLEASE', "What's your name? My name is Sam.": 'YOU #NAME WHAT MY #NAME #SAM', 'call 911': 'HELP PHONE 9 1 1', '': '', '!!!': '', constructor: '#CONSTRUCTOR',
};
for (const [text, want] of Object.entries(cases)) assert.equal(gloss(text), want, text);
const spelled = new Set(Object.keys(PHRASES).flatMap((p) => toSigns(p, has)).filter((s) => s.spelled).map((s) => s.word));
assert.deepEqual([...spelled], ['NAME'], 'phrases that use a sign the library does not have');
console.log(`English OK: ${Object.keys(cases).length} sentences, ${Object.keys(PHRASES).length} phrases`);
