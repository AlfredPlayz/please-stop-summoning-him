// Word lists, generators and fuzzy matching. Pure: no DOM, no Three.js.
import { isOffensive } from '../lib/wordfilter.js';
// The lists are hand-picked: common, concrete words that speech recognition hears reliably,
// and nothing offensive. A huge downloaded dictionary would be full of rare words that get
// misheard, and can't be checked for slurs.

// His first name. Fillers and everyday game-chat words: the more common, the harder to avoid.
// 'like' is left out on purpose: speech recognition catches it in almost every sentence.
export const FILLERS = ['literally', 'basically', 'honestly', 'actually', 'seriously', 'totally',
  'obviously', 'technically', 'definitely', 'whatever', 'anyway',
  'okay', 'sorry', 'wait', 'dude', 'bro', 'yeah', 'guys'];
// How speech recognition may spell them.
const ALIASES = { okay: ['ok'], yeah: ['yea', 'ya', 'yep'], guys: ['guy'], bro: ['bruh'] };

const W = (s) => s.trim().split(/\s+/);
export const NOUN = W(`
  apple anchor attic badger bagel balloon banana banjo basket bathtub beard bedsheet biscuit blanket
  blender bonnet boot bucket bumblebee bunny butter button cabbage cactus candle canoe carpet carrot
  casserole castle cauliflower chandelier cheese chimney chowder clock cloud coconut coffin compass
  cookie corduroy cowboy crayon cricket crown crumpet cupboard curtain cushion dandelion denture
  dishwasher doorbell doorknob dragon drawer dumpling eggplant elbow envelope fiddle flamingo flannel
  fork fountain frog furnace gargoyle garlic gazebo giraffe goblet goose gravy guitar hamster hammock
  harmonica hedgehog helmet honey hotdog iceberg igloo jelly kazoo kettle ladder ladle lantern lasagna
  lemon lighthouse lobster locket mailbox mango mattress meatball mitten moose mortgage muffin
  mushroom mustache napkin necklace noodle nugget oatmeal octopus omelet onion orchestra ostrich
  oven owl paddle pancake panda parrot pasta peanut pebble pelican pencil penguin pepper pickle pillow
  pineapple pizza plunger porcupine porridge potato pretzel pudding puddle pumpkin raccoon radish
  raisin recliner robot rooster sandal sandwich sardine saxophone scarecrow sausage shovel skateboard
  slipper snowman sock spaghetti spatula sponge spoon squirrel staircase stapler submarine suitcase
  sunflower sweater taco teapot teaspoon telescope thimble toaster toboggan tomato toothbrush tractor
  trampoline treasure trombone trumpet tuba tulip turnip turtle tuxedo umbrella unicorn vacuum velvet
  violin volcano waffle wagon walrus wardrobe watermelon weasel wheelbarrow whistle windmill wizard
  yogurt zebra zucchini`);
export const PLURAL = W(`
  spoons candles raccoons pigeons mittens buttons napkins potatoes pickles noodles teapots crumpets
  pancakes ducks geese sardines turnips pebbles slippers socks onions muffins pretzels biscuits
  lanterns pillows kettles ladders umbrellas trumpets kazoos goblets crayons cookies dumplings
  hedgehogs walruses penguins squirrels owls frogs toasters meatballs radishes coconuts
  tulips sunflowers saxophones wizards robots unicorns pelicans parrots lobsters noodle-bowls
  doorknobs curtains cushions envelopes thimbles whistles fiddles banjos tubas violins`).filter((w) => !w.includes('-'));
export const ADJ = W(`
  soggy ancient crispy lukewarm gentle furious purple sticky humble enormous rusty frozen polite
  crooked moist haunted grumpy sleepy squeaky fuzzy greasy dusty shiny wobbly lumpy crunchy chunky
  spicy salty sour bitter sweet golden silver velvet woolly feathery slimy smelly stinky fancy shabby
  elegant tiny gigantic hollow heavy hairy bald sneaky noisy silent nervous jolly gloomy cheerful
  sinister musty mouldy damp soggy toasted burnt boiled pickled frosted glazed hungry thirsty lonely
  forgotten borrowed stolen cursed blessed sacred wicked ghostly ghastly gruesome curious suspicious
  majestic ridiculous magnificent tremendous delicious invisible mysterious disgusting confused
  dramatic emotional jealous lazy sassy smug tired upset overdue expired discounted haunted beige`);
export const VERB = W(`
  banish evict dismiss reject refund unplug bless butter fold season defrost reheat microwave
  vacuum polish sweep scrub iron shampoo knit tickle hug serenade audit invoice cancel unsubscribe
  repossess reupholster sanitize marinate garnish whisk sprinkle bury forgive summon unfriend mute
  block report delete recycle compost`);
export const NUM = W('three four five six seven nine eleven twelve thirteen forty ninety hundred');
const ALL = { noun: NOUN, plural: PLURAL, adj: ADJ, verb: VERB, num: NUM };

// Fixed sentence shapes (the versatile base), filled with random words each round.
const LINE_TEMPLATES = [
  'by the {adj} {noun} and the {adj} {noun} we {verb} thee',
  '{num} {adj} {plural} {verb} the {noun} of this house',
  'let the {noun} grow {adj} and the {noun} grow {adj}',
  'no {noun} shall {verb} us and no {plural} shall weep',
  'we return the {adj} {noun} to the {adj} {noun}',
  'as the {noun} is {adj} so shall the {noun} be {adj}',
  'we {verb} the {plural} and we {verb} the {noun}',
  'what the {noun} has {adj} the {noun} shall make {adj}',
  'from the {noun} to the {noun} let all {plural} be {adj}',
  '{num} {plural} for the {noun} and {num} {plural} for thee',
  'hear us {adj} one we bring the {noun} and the {noun}',
  'the {noun} remembers the {noun} remembers the {adj} {noun}',
  'we were never here said the {adj} {noun} to the {noun}',
  'unto the {noun} we {verb} and unto the {noun} we {verb}',
  'neither {noun} nor {noun} nor {adj} {plural} shall keep thee',
  'take thy {adj} {noun} and thy {num} {plural} and go',
];
const WHISPER_TEMPLATES = [
  'hush now {adj} {noun} the {plural} are sleeping',
  'quiet {noun} quiet {noun} the {adj} {plural} can hear you',
  'soft as a {noun} we {verb} thee {adj} one',
  'shh the {noun} is {adj} and so are the {plural}',
  'sleep {adj} {noun} sleep among the {plural}',
];
// Said while he stands in the circle, after he's been called in.
const EVICT_TEMPLATES = [
  'begone for the {noun} is {adj}',
  'out of this house and into the {noun}',
  'take your {plural} and leave this {adj} house',
  'this house is sold and the {noun} is {adj}',
];
const SHOUT_TEMPLATES = [
  '{adj} {noun} {adj} {noun} get out',
  'get out of the {noun} you {adj} {noun}',
  '{num} {plural} say get out',
];

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (R, arr) => arr[Math.floor(R() * arr.length)];

// Fill a template. crew = words the crew said this round, by part of speech: about half of the
// slots reuse them when there are any. Returns the line and which words came from the crew.
export function fill(R, tpl, crew = {}, used = new Set()) {
  const fromCrew = [];
  const text = tpl.replace(/\{(\w+)\}/g, (_, k) => {
    const own = (crew[k] || []).filter((w) => !used.has(w));
    let w;
    if (own.length && R() < 0.5) { w = pick(R, own); fromCrew.push(w); }
    else { let tries = 0; do w = pick(R, ALL[k]); while (used.has(w) && tries++ < 20); }
    used.add(w);
    return w;
  });
  return { text, fromCrew };
}
export const fillFrom = (R, list, crew, used) => fill(R, pick(R, list), crew, used);
// Stuck doors open when someone near them says the password on the sticky note.
const DOOR_TEMPLATES = [
  'open up {adj} {noun}',
  '{noun} {noun} let me in',
  'knock knock its the {adj} {noun}',
  '{adj} {noun} open sesame',
  'please door i brought a {noun}',
  'door of {plural} let the {noun} through',
  'the {noun} is {adj} open up',
];
export const makeDoorLine = (R, crew) => fillFrom(R, DOOR_TEMPLATES, crew).text;
export const makeWhisper = (R, crew) => fillFrom(R, WHISPER_TEMPLATES, crew);
export const makeEvict = (R, crew) => fillFrom(R, EVICT_TEMPLATES, crew);
export const makeShout = (R) => fillFrom(R, SHOUT_TEMPLATES).text;
export function makeRelay(R, n, crew) {
  const pool = LINE_TEMPLATES.slice(), used = new Set(), out = [];
  for (let i = 0; i < n; i++) out.push(fill(R, pool.splice(Math.floor(R() * pool.length), 1)[0], crew, used));
  return out;
}

// His surname halves can come from the crew's waiver answers ("Basically Pretzels-Spiders").
export function makeGhostName(R, waiverNouns = []) {
  const first = pick(R, FILLERS);
  const half = () => (waiverNouns.length && R() < 0.5 ? pick(R, waiverNouns) : pick(R, NOUN));
  let a = half(), b = half(), tries = 0;
  while (b === a && tries++ < 20) b = pick(R, NOUN);
  return { first, sur: [a, b] }; // "Okay Velvet-Lasagna"
}
export const fullName = (g) => `${g.first} ${g.sur[0]}-${g.sur[1]}`;
export const cap = (s) => s.replace(/(^|[\s-])\w/g, (m) => m.toUpperCase());

// A waiver answer: one plain word, no slurs or profanity, and never a word that could be his
// first name (it would end up in ritual lines). Returns the cleaned word, or null if rejected.
export function cleanWord(raw) {
  const w = String(raw ?? '').trim().toLowerCase();
  if (!/^[a-z]{2,14}$/.test(w)) return null;
  if (isOffensive(w) || FILLERS.includes(w) || Object.values(ALIASES).flat().includes(w)) return null;
  return w;
}

// Remember which list words the crew said, so rituals can echo them back.
export function collectCrewWords(text, crew) {
  for (const w of tokens(text)) for (const k of ['noun', 'plural', 'adj', 'verb'])
    if (ALL[k].includes(w) && !(crew[k] ||= []).includes(w)) crew[k].push(w);
  return crew;
}

const DIGITS = { 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 9: 'nine', 11: 'eleven', 12: 'twelve', 13: 'thirteen', 40: 'forty', 90: 'ninety', 100: 'hundred' };
export function tokens(s) {
  return s.toLowerCase().replace(/[-_]/g, ' ').replace(/[^a-z0-9\s']/g, ' ').replace(/'/g, '')
    .split(/\s+/).filter(Boolean).map((w) => DIGITS[w] ?? w);
}

function lev(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}
// Forgiving word equality: long words may be off by a letter or two ("thee"/"the" counts too).
export function wordEq(a, b) {
  if (a === b) return true;
  const n = Math.max(a.length, b.length);
  if (n <= 3) return (a === 'the' && b === 'thee') || (a === 'thee' && b === 'the');
  return lev(a, b) <= (n >= 7 ? 2 : 1);
}

// Fraction of the target's words heard in order (longest common subsequence).
export function score(heard, target) {
  const h = tokens(heard), t = tokens(target);
  if (!t.length) return 0;
  const dp = Array.from({ length: h.length + 1 }, () => new Array(t.length + 1).fill(0));
  for (let i = 1; i <= h.length; i++)
    for (let j = 1; j <= t.length; j++)
      dp[i][j] = wordEq(h[i - 1], t[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[h.length][t.length] / t.length;
}
export const PASS = 0.7, NEAR = 0.35;

// Short names need an exact hit (or a known spelling); long ones can be off by a letter.
export function saysName(heard, first) {
  const forms = [first, ...(ALIASES[first] || [])];
  return tokens(heard).some((w) => forms.some((f) => (f.length <= 4 ? w === f || w === f + 's' : wordEq(w, f))));
}

// Book hint for the first name before he's been summoned: "L _ _ _ _ _ _ _ _".
export const nameHint = (first) => first[0].toUpperCase() + ' _'.repeat(first.length - 1);
