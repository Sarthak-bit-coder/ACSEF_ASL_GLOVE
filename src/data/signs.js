// Hand shapes, one-arm signs and two-arm signs. Plain data: used by the pose panel and by scripts/export-final.mjs.
// Finger values are [thumb curl, index, middle, ring, pinky, thumb swing, thumb rotation], 0 to 100.
export const hand = (f1, f2, f3, f4, f5, f6, f7) => ({ f1, f2, f3, f4, f5, f6, f7 });
export const SPELL = { J1: 15, J2: 8, J2T: 0, J3: 125, J4: 0, J5: 0 };

// shortcut: each hand has seven finger servos and no sideways spread or wrist-orientation
// presets, so look-alikes (H/R/U/V, G/Q, K/P) share a shape, and J and Z (which move) show
// only their start shape. Upgrade by adding wrist angles per letter once the hand is built.
const FLAT = hand(75, 0, 0, 0, 0, 96, 45);
const FIST = hand(70, 100, 100, 100, 100, 90, 60);
const POINT = hand(65, 0, 100, 100, 100, 82, 55);
const TWO = hand(70, 0, 0, 100, 100, 88, 60);
const OKAY = hand(45, 60, 0, 0, 0, 70, 80);
const CLAW = hand(30, 42, 42, 42, 42, 45, 60);
const FLAT_O = hand(40, 62, 64, 66, 68, 62, 85);

export const LETTERS = {
  A: hand(0, 100, 100, 100, 100, 64, 6),
  B: FLAT,
  C: CLAW,
  D: hand(55, 0, 78, 82, 85, 72, 70),
  E: hand(60, 85, 85, 85, 85, 85, 70),
  F: OKAY,
  G: hand(0, 0, 100, 100, 100, 20, 10),
  H: TWO,
  I: hand(65, 100, 100, 100, 0, 82, 55),
  J: hand(65, 100, 100, 100, 0, 82, 55),
  K: hand(20, 0, 0, 100, 100, 40, 30),
  L: hand(0, 0, 100, 100, 100, 0, 0),
  M: hand(75, 90, 90, 90, 100, 90, 80),
  N: hand(75, 90, 90, 100, 100, 90, 80),
  O: FLAT_O,
  P: hand(20, 0, 0, 100, 100, 40, 30),
  Q: hand(0, 0, 100, 100, 100, 20, 10),
  R: TWO,
  S: FIST,
  T: hand(55, 95, 100, 100, 100, 80, 50),
  U: TWO,
  V: TWO,
  W: hand(70, 0, 0, 0, 100, 88, 60),
  X: hand(65, 60, 100, 100, 100, 82, 55),
  Y: hand(0, 100, 100, 100, 0, 0, 0),
  Z: POINT,
};
export const NUMBERS = {
  0: FLAT_O,
  1: POINT,
  2: TWO,
  3: hand(0, 0, 0, 100, 100, 0, 0),
  4: FLAT,
  5: hand(0, 0, 0, 0, 0, 0, 0),
  6: hand(50, 0, 0, 0, 70, 70, 80),
  7: hand(50, 0, 0, 70, 0, 70, 80),
  8: hand(50, 0, 70, 0, 0, 70, 80),
  9: OKAY,
};
/** Words that are a hand shape held in the air (no face contact). */
export const WORDS = {
  YES: FIST,
  NO: hand(35, 0, 0, 100, 100, 55, 45),
  YOU: POINT,
  OK: OKAY,
  ILY: hand(0, 0, 100, 100, 0, 0, 0),
};
export const SHAPES = { ...LETTERS, ...NUMBERS, ...WORDS };

/** One-arm touch signs: which digit goes to which target. Right hand is dominant. */
export const SIGNS = {
  MOTHER: { target: 'chin', digit: 'thumb', hand: hand(0, 0, 0, 0, 0, 5, 10) },
  FATHER: { target: 'forehead', digit: 'thumb', hand: hand(0, 0, 0, 0, 0, 5, 10) },
  EAT: { target: 'mouth', digit: 'middle', hand: hand(35, 45, 45, 48, 52, 66, 80) },
  THINK: { target: 'temple-R', digit: 'index', hand: hand(65, 0, 100, 100, 100, 80, 55) },
  HELLO: { target: 'temple-R', digit: 'index', hand: FLAT },
  'THANK-YOU': { target: 'chin', digit: 'middle', hand: FLAT },
  PLEASE: { target: 'chest', digit: 'middle', hand: FLAT },
  SORRY: { target: 'chest', digit: 'thumb', hand: FIST },
  HUNGRY: { target: 'chest', digit: 'thumb', hand: CLAW },
  DRINK: { target: 'mouth', digit: 'thumb', hand: CLAW },
  HOME: { target: 'mouth', digit: 'middle', hand: FLAT_O },
  WATER: { target: 'mouth', digit: 'index', hand: hand(70, 0, 0, 0, 100, 88, 60) },
  ME: { target: 'chest', digit: 'index', hand: POINT },
  SMART: { target: 'forehead', digit: 'index', hand: POINT },
  SEE: { target: 'eyes', digit: 'index', hand: TWO },
  DEAF: { target: 'ear-R', digit: 'index', hand: POINT },
  GIRL: { target: 'cheek-R', digit: 'thumb', hand: hand(0, 100, 100, 100, 100, 64, 6) },
};

/**
 * Words that use both arms, each arm doing a different job. `shape` is a key of SHAPES.
 * The pose shown is the end position; `steps` describe the whole real sign for a person.
 */
export const TWO_ARM = {
  LOVE: {
    gloss: 'Crossed arms hugging the chest',
    right: { shape: 'S', target: 'shoulder-L', digit: 'index', job: 'Fist goes across the body to the left shoulder; this arm ends on top.' },
    left: { shape: 'S', target: 'shoulder-R', digit: 'index', job: 'Fist goes across the body to the right shoulder; this arm ends underneath.' },
    steps: ['Make a fist with each hand.', 'Bring the right fist to the left shoulder.', 'Bring the left fist to the right shoulder, crossing under the right arm.', 'Hold for a moment, pressing the fists in toward the chest.'],
  },
  HELP: {
    gloss: 'One fist lifted on an open palm',
    right: { shape: 'A', target: 'chest', digit: 'thumb', job: 'Fist with thumb up; it rides up on the left palm.' },
    left: { shape: 'B', target: 'stomach', digit: 'middle', job: 'Flat palm held out in front as the platform.' },
    steps: ['Hold the left hand flat, palm up, in front of the stomach.', 'Make a right fist with the thumb up and set it on the left palm.', 'Lift both hands together, as if raising someone.'],
  },
  MORE: {
    gloss: 'Fingertips tapping together',
    right: { shape: 'O', target: 'chest', digit: 'middle', job: 'Flat-O fingertips tap the left fingertips.' },
    left: { shape: 'O', target: 'chest', digit: 'middle', job: 'Flat-O fingertips tap the right fingertips.' },
    steps: ['Shape both hands into a flat O (fingertips and thumb together).', 'Hold them in front of the chest, fingertips facing each other.', 'Tap the fingertips together twice.'],
  },
  SCHOOL: {
    gloss: 'Two flat hands clapping',
    right: { shape: 'B', target: 'chest', digit: 'middle', job: 'Flat palm claps down onto the left palm.' },
    left: { shape: 'B', target: 'stomach', digit: 'middle', job: 'Flat palm stays steady and is clapped onto.' },
    steps: ['Hold the left hand flat, palm up.', 'Hold the right hand flat, palm down, above it.', 'Clap the right palm down onto the left twice.'],
  },
  CRY: {
    gloss: 'Tears running down both cheeks',
    right: { shape: '1', target: 'cheek-R', digit: 'index', job: 'Index finger traces down the right cheek.' },
    left: { shape: '1', target: 'cheek-L', digit: 'index', job: 'Index finger traces down the left cheek.' },
    steps: ['Point both index fingers and bring them to just under the eyes.', 'Draw both fingers down the cheeks together.', 'Repeat the stroke once more.'],
  },
  TIRED: {
    gloss: 'Bent hands drooping on the shoulders',
    right: { shape: 'C', target: 'shoulder-R', digit: 'middle', job: 'Bent hand rests on the right shoulder and droops.' },
    left: { shape: 'C', target: 'shoulder-L', digit: 'middle', job: 'Bent hand rests on the left shoulder and droops.' },
    steps: ['Bend the fingers of both hands.', 'Rest the fingertips on the upper chest at each shoulder.', 'Let the hands droop down as the shoulders slump.'],
  },
  BABY: {
    gloss: 'Cradling a baby',
    right: { shape: 'B', target: 'stomach', digit: 'middle', job: 'Forearm is the upper half of the cradle.' },
    left: { shape: 'B', target: 'stomach', digit: 'middle', job: 'Forearm is the lower half of the cradle.' },
    steps: ['Lay the right forearm across the left forearm in front of the stomach.', 'Keep both hands flat.', 'Rock the arms gently side to side.'],
  },
  FRIEND: {
    gloss: 'Hooked index fingers',
    right: { shape: 'X', target: 'chest', digit: 'index', job: 'Hooked index finger hooks over the left one.' },
    left: { shape: 'X', target: 'chest', digit: 'index', job: 'Hooked index finger hooks under the right one.' },
    steps: ['Hook the right index finger and the left index finger.', 'Bring them together in front of the chest.', 'Link them, right over left, then swap so left is over right.'],
  },
};
