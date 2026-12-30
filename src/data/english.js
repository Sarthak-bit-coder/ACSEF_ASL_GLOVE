// English text -> a list of signs the robot knows, in roughly ASL order. Plain rules, no AI, no network.
// This is an approximation of ASL grammar and has not been checked by a fluent signer.

/** Whole phrases first: they are signed by meaning, not word by word. */
export const PHRASES = {
  'WHATS UP': 'HOW YOU', SUP: 'HOW YOU', 'WHATS NEW': 'NEW WHAT', 'WHATS HAPPENING': 'NOW WHAT', 'WHATS GOING ON': 'NOW WHAT',
  'HOW ARE YOU': 'HOW YOU', 'HOW ARE YOU DOING': 'HOW YOU', 'HOW HAVE YOU BEEN': 'HOW YOU', 'HOW IS IT GOING': 'HOW YOU', 'HOWS IT GOING': 'HOW YOU',
  'WHAT IS YOUR NAME': 'YOU NAME WHAT', 'WHATS YOUR NAME': 'YOU NAME WHAT', 'WHAT TIME IS IT': 'TIME WHAT', 'WHAT DO YOU DO': 'YOU WORK WHAT',
  'HOW OLD ARE YOU': 'YOU OLD HOW', 'WHERE ARE YOU FROM': 'YOU HOME WHERE', 'NICE TO MEET YOU': 'NICE MEET YOU', 'GOOD TO SEE YOU': 'GOOD SEE YOU',
  'I LOVE YOU': 'ILY', 'LOVE YOU': 'ILY', 'THANK YOU': 'THANK-YOU', 'THANK YOU VERY MUCH': 'THANK-YOU', 'THANKS A LOT': 'THANK-YOU',
  'EXCUSE ME': 'EXCUSE-ME', 'GOOD BYE': 'GOODBYE', 'SEE YOU LATER': 'SEE YOU LATER', 'SEE YA': 'SEE YOU LATER', 'SEE YOU SOON': 'SEE YOU LATER',
  'TAKE CARE': 'GOODBYE', 'GOOD MORNING': 'GOOD MORNING', 'GOOD NIGHT': 'GOOD NIGHT', 'GOOD LUCK': 'GOOD', 'NO PROBLEM': 'FINE', 'NO WORRIES': 'FINE',
  'YOURE WELCOME': 'WELCOME', 'YOU ARE WELCOME': 'WELCOME', 'OF COURSE': 'YES', 'NEVER MIND': 'NO', 'HOLD ON': 'WAIT', 'HANG ON': 'WAIT',
  'SHUT DOWN': 'CLOSE', 'WAKE UP': 'MORNING OPEN', 'SIT DOWN': 'SIT', 'STAND UP': 'STAND', 'COME ON': 'COME', 'LOOK AT': 'LOOK', 'LISTEN TO': 'LISTEN',
  'A LOT': 'MORE', 'LOTS OF': 'MORE', 'RIGHT NOW': 'NOW', 'I DO NOT KNOW': 'ME KNOW NO', 'I DONT KNOW': 'ME KNOW NO', 'I DUNNO': 'ME KNOW NO',
  'I AM SORRY': 'SORRY', 'IM SORRY': 'SORRY', 'CALL 911': 'HELP PHONE 9 1 1', 'CELL PHONE': 'PHONE', 'WOULD LIKE': 'WANT', 'HAVE TO': 'NEED', 'HAS TO': 'NEED', 'GOT TO': 'NEED',
  'GOING TO': 'WILL', 'GOING TO SCHOOL': 'GO SCHOOL', 'GOING TO WORK': 'GO WORK', 'GOING TO CLASS': 'GO CLASS', 'GOING TO BED': 'GO BED', 'GOING TO THE': 'GO', 'GOING TO MY': 'GO MY', 'GOING TO A': 'GO', 'EVERY ONE': 'ALL', 'MOM AND DAD': 'MOTHER FATHER', 'ICE CREAM': 'COLD MILK',
};

/** Contractions, written without the apostrophe. */
const SPLIT = {
  IM: 'I', IVE: 'I', ILL: 'I WILL', ID: 'I WANT', YOURE: 'YOU', YOUVE: 'YOU', YOULL: 'YOU WILL', YOUD: 'YOU', HES: 'HE', SHES: 'SHE', ITS: 'IT', WERE: 'WE', WEVE: 'WE', WELL: 'GOOD',
  THEYRE: 'THEY', THEYLL: 'THEY WILL', THATS: 'THAT', THERES: 'THERE', HERES: 'HERE', WHATS: 'WHAT', WHOS: 'WHO', WHERES: 'WHERE', HOWS: 'HOW', WHENS: 'WHEN', LETS: 'WE',
  DONT: 'NOT', DOESNT: 'NOT', DIDNT: 'NOT', ISNT: 'NOT', ARENT: 'NOT', WASNT: 'NOT', WERENT: 'NOT', HAVENT: 'NOT', HASNT: 'NOT', WONT: 'WILL NOT', CANT: 'CAN NOT', CANNOT: 'CAN NOT',
  COULDNT: 'CAN NOT', SHOULDNT: 'NOT', WOULDNT: 'NOT', GONNA: 'WILL', WANNA: 'WANT', GOTTA: 'NEED', GIMME: 'GIVE ME', LEMME: 'ME', TONIGHT: 'TODAY NIGHT', NOBODY: 'NO WHO', NOTHING: 'NO',
};

/** Words ASL normally leaves out. */
const DROP = new Set('A AN THE IS ARE AM WAS BE BEEN BEING TO OF DO DOES DID AT BY AS SO JUST REALLY VERY PLEASED WOULD SHOULD ANY SOME UM UH LIKE_ OH WELL_ HAS_BEEN'.split(' '));

/** Close enough in meaning to use the sign we have. Left: English. Right: sign name. */
const SAME = Object.fromEntries(Object.entries({
  ME: 'I MYSELF', MY: 'MINE', YOU: 'YOUR YOURS YOURSELF U YA', HE: 'HIS', HER: 'HERS', WE: 'US OUR OURS', THEY: 'THEM THEIR THEIRS', IT: '',
  HELLO: 'HEY GREETINGS YO', GOODBYE: 'FAREWELL', YES: 'YEAH YEP YUP SURE CORRECT RIGHT TRUE', NO: 'NOPE NAH NOT NEVER NONE WRONG FALSE', OK: 'OKAY ALRIGHT', MAYBE: 'PERHAPS POSSIBLY MIGHT PROBABLY',
  MOTHER: 'MOM MOMMY MAMA MUM', FATHER: 'DAD DADDY PAPA', CHILD: 'KID KIDS CHILDREN', BABY: 'INFANT', FRIEND: 'BUDDY PAL', MAN: 'GUY MEN HUSBAND', WOMAN: 'LADY WOMEN WIFE', FAMILY: 'PARENTS RELATIVES', BOY: 'SON', GIRL: 'DAUGHTER',
  EAT: 'LUNCH DINNER BREAKFAST MEAL ATE', FOOD: 'SNACK', DRINK: 'BEVERAGE THIRSTY SODA JUICE DRANK', HUNGRY: 'STARVING', BATHROOM: 'TOILET RESTROOM WASHROOM', HOME: 'APARTMENT', HOUSE: 'BUILDING', SCHOOL: 'COLLEGE UNIVERSITY', CLASS: 'LESSON',
  BIG: 'LARGE HUGE GIANT TALL', SMALL: 'LITTLE TINY SHORT', GOOD: 'GREAT AWESOME AMAZING EXCELLENT WONDERFUL', BAD: 'TERRIBLE AWFUL HORRIBLE', BEST: 'FAVORITE', HAPPY: 'GLAD EXCITED JOY', SAD: 'UPSET UNHAPPY', TIRED: 'SLEEPY EXHAUSTED', SICK: 'ILL_ UNWELL', HURT: 'INJURED ACHE SORE', PAIN: 'HEADACHE', DOCTOR: 'NURSE HOSPITAL',
  SMART: 'CLEVER INTELLIGENT', BEAUTIFUL: 'GORGEOUS LOVELY', PRETTY: 'CUTE', FUN: 'FUNNY', FAST: 'QUICK QUICKLY HURRY', SLOW: 'SLOWLY', HOT: 'WARM', COLD: 'FREEZING CHILLY WINTER', SAME: 'EQUAL ALSO TOO', DIFFERENT: 'OTHER ANOTHER', ALL: 'EVERY EVERYONE EVERYBODY EVERYTHING WHOLE', MORE: 'MANY MUCH EXTRA',
  WANT: 'WISH HOPE', NEED: 'MUST REQUIRE', LIKE: 'ENJOY', HAVE: 'HAS HAD OWN', GO: 'WENT GONE LEAVE LEFT', COME: 'CAME ARRIVE', SEE: 'SAW SEEN', LOOK: '', WATCH: '', HEAR: 'HEARD', KNOW: 'KNEW KNOWN', THINK: 'THOUGHT BELIEVE GUESS', UNDERSTAND: 'UNDERSTOOD', LEARN: 'STUDY LEARNED LEARNT', FEEL: 'FELT', TALK: 'CHAT CONVERSATION', SPEAK: 'SPOKE SAY SAID TELL TOLD', PHONE: 'CALL TELEPHONE TEXT', HELP: 'ASSIST SUPPORT', GIVE: 'GAVE GIVEN', TAKE: 'TOOK GET GOT GRAB', MAKE: 'MADE BUILD BUILT CREATE COOK', WORK: 'JOB', TRY: 'TRIED ATTEMPT', FINISH: 'END COMPLETE FINISHED', STOP: 'QUIT', BEGIN_: '', RUN: 'RAN', SLEEP: 'SLEPT NAP', WRITE: 'WROTE WRITTEN', CAN: 'COULD ABLE', WILL: 'SHALL GONNA', MEET: 'MET', STAY: 'KEEP REMAIN', CLOSE: 'SHUT', CRY: 'CRIED', LOVE: 'LOVED',
  TODAY: '', NOW: 'IMMEDIATELY CURRENTLY', LATER: 'SOON AFTER', AGAIN: 'REPEAT', DAY: 'DAILY AFTERNOON', NIGHT: 'EVENING', TIME: 'CLOCK HOUR', HERE: '', CAR: 'VEHICLE DRIVE DROVE', MONEY: 'CASH DOLLAR DOLLARS COST PAY PAID BUY BOUGHT', BED: '', COFFEE: '', CAT: 'KITTY', FLOWER: 'ROSE PLANT', SUN: 'SUNNY SUMMER', COOL: '', NICE: 'KIND FRIENDLY', SORRY: 'APOLOGIZE', PLEASE: 'PLS PLZ', 'THANK-YOU': 'THANK THX TY',
}).flatMap(([sign, words]) => words.split(' ').filter(Boolean).map((w) => [w, sign])));

const DIGITS = Object.fromEntries('ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE'.split(' ').map((w, i) => [w, String(i)]));
const QUESTION = new Set(['WHAT', 'WHERE', 'WHEN', 'WHO', 'WHY', 'HOW']);
const TIMES = new Set(['TOMORROW', 'YESTERDAY', 'TODAY', 'NOW', 'LATER']);
const LONGEST = Math.max(...Object.keys(PHRASES).map((p) => p.split(' ').length));

/** eating -> EAT, stopped -> STOP, babies -> BABY: the first form the library has. */
function base(w, has) {
  if (w === 'I') return 'ME'; // the pronoun, not the letter
  const forms = [w];
  if (/IES$/.test(w)) forms.push(w.replace(/IES$/, 'Y'));
  if (/ES$/.test(w)) forms.push(w.slice(0, -2));
  if (/S$/.test(w)) forms.push(w.slice(0, -1));
  for (const end of ['ING', 'ED', 'ER', 'EST', 'LY'])
    if (w.endsWith(end) && w.length > end.length + 2) {
      const stem = w.slice(0, -end.length);
      forms.push(stem, `${stem}E`, stem.replace(/(.)\1$/, '$1'), stem.replace(/I$/, 'Y'));
    }
  for (const f of forms) {
    if (has(f)) return f;
    if (SAME[f] && has(SAME[f])) return SAME[f];
  }
  return null;
}

/**
 * @param {string} text what was said or typed
 * @param {(sign: string) => boolean} has does the library have this sign?
 * @returns {{ word: string, spelled: boolean }[]} signs in order; `spelled` words are fingerspelled
 */
export function toSigns(text, has) {
  const out = [];
  for (const sentence of text.toUpperCase().replace(/[’'`]/g, '').split(/[.!?;\n]+/)) {
    let words = sentence.replace(/[^A-Z0-9 -]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    if (words.length === 1 && has(words[0]) && !SAME[words[0]]) {
      out.push({ word: words[0], spelled: false }); // a lone letter, digit or library word
      continue;
    }
    const signs = [];
    const add = (w, fixed = false) => {
      const sign = has(DIGITS[w]) ? DIGITS[w] : base(w, has);
      signs.push({ word: sign ?? w, spelled: !sign, fixed });
    };
    for (let i = 0; i < words.length;) {
      let n = Math.min(LONGEST, words.length - i);
      while (n > 0 && !Object.hasOwn(PHRASES, words.slice(i, i + n).join(' '))) n--;
      if (n) PHRASES[words.slice(i, i + n).join(' ')].split(' ').forEach((w) => add(w, true)); // a phrase keeps its own order
      else {
        n = 1;
        const w = words[i];
        const split = words.length > 1 && Object.hasOwn(SPLIT, w) ? SPLIT[w].split(' ') : [w];
        for (const s of split) if (!DROP.has(s) || words.length === 1) add(s);
      }
      i += n;
    }
    // ASL order: when first, then the rest, with "no" and the question word at the end
    const at = (s) => (s.spelled || s.fixed ? 1 : TIMES.has(s.word) && signs.length > 2 ? 0 : QUESTION.has(s.word) ? 3 : s.word === 'NO' && signs[0] !== s ? 2 : 1);
    const ordered = signs.map((s, i) => [at(s), i, s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((r) => r[2]);
    // "I want, I need": the same sign twice in a row is signed once (digits may repeat)
    out.push(...ordered.filter((s, i) => i === 0 || s.word !== ordered[i - 1].word || /^\d$/.test(s.word)).map(({ word, spelled }) => ({ word, spelled })));
  }
  return out;
}
