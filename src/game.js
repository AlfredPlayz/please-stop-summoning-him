// Host-side round state. Pure logic: the host runs it; clients just draw what it sends.
// The round: find evidence with junk gear, pick his type on the van monitor, lure him into the
// circle with some junk and suck him up with Dale's shop vac. Don't say his name.
import { rng, pick, makeGhostName, cleanWord, ADJ, fullName, cap, saysName } from './words.js';
import { CIRCLE, SPAWN, T, lootTiles, tileAt, solid, cleanLook, DOORS, FRONT_DOOR, CLOSETS, inHouse, inVan,
  WALKIE_SPOTS, FLASH_SPOTS, GEAR_SPOTS, ROOMS } from './layout.js';
import { PERSONAS, BOX, CHAT, CHAT_USERS, fillLine, replyKind, boxKind } from './ghostlines.js';

export const OFFERINGS = ['Rubber Duck', 'Casserole', 'Live Laugh Love Sign', 'Garden Gnome', 'Scented Candle', "Realtor's Headshot"];
export const LEVELS = ['Calm', 'Uneasy', 'Disturbed', 'Hunting', 'You made it worse'];
// Saying his name by accident gets worse each time: he shows up, then the lights die, then he chases you.
export const SUMMON_COST = [15, 20, 25];
export const EVIDENCE = {
  cold: 'Freezing temps (meat thermometer)',
  emf: 'EMF 5 (TV remote goes nuts)',
  box: 'Spirit box answers (car radio)',
  photo: 'Shows up in photos (toy camera)',
  prints: 'Footprints in flour',
};
// Each type has 3 of the 5. foot = footprint size in inches (the ruler's one real use).
export const TYPES = {
  moaner: { name: 'The Moaner', ev: ['cold', 'box', 'prints'], foot: 9, tip: 'Moans. Constantly. You can hear him from the hallway.' },
  peeper: { name: 'The Peeper', ev: ['emf', 'photo', 'prints'], foot: 6, tip: 'Peeks out at you for a second, then gone. Tiny feet.' },
  sulker: { name: 'The Sulker', ev: ['cold', 'emf', 'box'], tip: 'Barely leaves his room. Hunts less, but longer.' },
  clatterer: { name: 'The Clatterer', ev: ['emf', 'box', 'photo'], tip: 'Slams doors and throws junk twice as often.' },
  snacker: { name: 'The Snacker', ev: ['cold', 'photo', 'prints'], foot: 14, tip: 'Always messing with the junk. Huge feet. Loves casserole.' },
  breather: { name: 'The Breather', ev: ['emf', 'box', 'prints'], foot: 11, tip: 'Heavy breathing on the walkies. Ew.' },
};
export const GEAR = [['thermo', 'Meat Thermometer'], ['emf', 'TV Remote "EMF"'], ['box', 'Spirit Box (car radio)'], ['camera', 'Toy Camera'],
  ['flour', 'Bag of Flour'], ['ruler', 'Ruler'], ['vac', "Dale's Shop Vac"], ['ipad', "Dale's iPad (on a stick)"]];
// Dale's garage sale, between houses: barely-better gear, bought with the crew's pay (saved on the host).
export const SHOP = [
  { k: 'celsius', name: 'Thermometer with Celsius on it', price: 150, what: 'No more "MEDIUM RARE".' },
  { k: 'batteries', name: 'Fresh AA batteries (for the remote)', price: 100, what: 'The "EMF" picks up from further away.' },
  { k: 'flour2', name: 'Second bag of flour', price: 80, what: 'Twice the flour.' },
  { k: 'walkies', name: 'Walkie batteries (used, once)', price: 120, what: 'Walkies cut out half as much.' },
  { k: 'vac', name: 'Shop vac, fewer holes', price: 250, what: 'Sucks him up in 2 seconds instead of 3.' },
  { k: 'ruler12', name: 'A ruler with all 12 inches', price: 60, what: 'Does nothing. Feels amazing.' },
];
export const COST = { photo: 2, insult: 5, wrongType: 30 };
const DECAY = 0.25, CHASE_TIME = 10, LURE_TIME = 25, CALL_TIME = 12;
// He redecorates (once each): flips Dale's doorway signs, microwaves fish, puts the toilet seat up, infomercials on the TV.
export const DECOR = { signs: 'flipped all of Dale\'s signs upside down', fish: 'microwaved fish. The whole house smells.', seat: 'put the toilet seat up. It was down.', tv: 'turned on the TV. Infomercials. Loud.' };
// Sanity: drains in the house (faster alone, in the dark, near him), comes back in the van.
// Below 50 average, he starts hunting; the lower it gets, the more often.
export const SANITY = { drain: 0.12, alone: 1.8, dark: 1.5, nearGhost: 1.5, van: 0.9, huntBelow: 50, huntRate: 0.05, huntTime: 15, huntCooldown: 25, grace: 45 };
export const QUIET = 0.6; // hidden in a closet, he only finds you if you're louder than this (x your normal voice)

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Game {
  // forms: { playerId: { words: [up to 4 free words] } } from Dale's waiver. Re-checked here (trust boundary).
  // upgrades: keys from SHOP the crew owns (from the host's save). Unknown keys are ignored.
  constructor(seed, playerIds, forms = {}, upgrades = []) {
    const R = this.R = rng(seed);
    this.up = new Set((Array.isArray(upgrades) ? upgrades : []).filter((k) => SHOP.some((x) => x.k === k)));
    this.suckTime = this.up.has('vac') ? 2 : 3;
    this.seed = seed;
    this.t = 0;
    this.phase = 'play';
    this.forms = {};
    for (const id of playerIds) {
      const raw = Array.isArray(forms[id]?.words) ? forms[id].words.slice(0, 4) : [];
      this.forms[id] = [...new Set(raw.map(cleanWord).filter(Boolean))];
    }
    const waiverNouns = [...new Set(Object.values(this.forms).flat())].filter((w) => !ADJ.includes(w));
    this.ghostName = makeGhostName(R, waiverNouns);
    this.type = pick(R, Object.keys(TYPES));
    const tiles = lootTiles();
    this.room = pick(R, [...new Set(tiles.map((t) => t.room))]); // his favorite room: where the evidence is
    this.home = tiles.filter((t) => t.room === this.room);
    // Thermometer readings per room (°C). His room is freezing only if he's a cold type.
    this.temps = {};
    for (const ch of new Set(tiles.map((t) => t.room).concat(['L', 'H']))) this.temps[ch] = 16 + Math.round(R() * 4);
    this.temps[this.room] = this.has('cold') ? -4 + Math.round(R() * 3) : 7 + Math.round(R() * 3);

    this.nameKnown = false; // the monitor shows his first name after the first slip
    this.anger = 0; this.peakLevel = 0;
    this.stats = { summons: 0, photos: 0, downs: 0, wrong: 0, calls: 0 };
    this.events = [];
    this.players = {};
    for (const id of playerIds) this.addPlayer(id);

    this.items = [];
    const add = (kind, label, x, z) => this.items.push({ id: this.items.length, kind, label, x, z, holder: null });
    // Junk to lure him with, and his scratched-out name tag, around the house (not all in one room).
    const spots = tiles.slice().sort(() => R() - 0.5);
    const pool = OFFERINGS.slice().sort(() => R() - 0.5);
    for (let i = 0; i < 3; i++) add('offering', pool[i], spots[i].x + (R() - 0.5), spots[i].z + (R() - 0.5));
    add('nametag', 'Name Tag', spots[3].x, spots[3].z);
    // Crew gear in the van.
    for (const [x, z] of FLASH_SPOTS) add('flashlight', 'Flashlight', x, z);
    for (const [x, z] of WALKIE_SPOTS) add('walkie', 'Walkie-Talkie', x, z);
    GEAR.forEach(([kind, label], i) => add(kind, label, ...GEAR_SPOTS[i]));

    this.open = new Set(DOORS.filter((d) => d.id !== FRONT_DOOR() && R() < 0.5).map((d) => d.id));
    this.journal = { ev: new Set(), type: null };
    this.flour = []; // [{x, z, prints}]
    this.emf = [];   // recent spikes [{x, z, lvl, until}]
    this.blackoutUntil = 0;
    this.locked = false; // front door, during hunts
    this.sign = false; this.pizza = false;
    this.skipVotes = new Set();
    this.decor = new Set();
    this.stream = { viewers: 0, peak: 0, clips: 0, nextChat: 0, nextClip: 0 }; // Dale's iPad livestream
    this.nextCall = 70 + R() * 50; // his mom
    const h = pick(R, this.home);
    this.ghost = { x: h.x, z: h.z, vis: 0, mode: 'lurk', target: null, until: 0, to: null, wander: 0, suck: 0 };
    this.nextHunt = SANITY.grace; this.nextAct = 20; this.nextQuirk = 12; this.nextLure = 0;
    this.persona = pick(R, Object.keys(PERSONAS)); // a new comedy flavor every house
    this.nextReply = 0; this.nextBox = 0;
    this.seen = new Set(); // items someone has had in their flashlight (shown on the minimap)
  }

  has(ev) { return TYPES[this.type].ev.includes(ev); }
  get voice() { return PERSONAS[this.persona]; }
  // The ghost talks back (voice is positional on clients: from x, z).
  ghostSay(lines, vars = {}, at = this.ghost) {
    if (!lines?.length) return;
    this.emit('ghostSay', { text: fillLine(pick(this.R, lines), vars), x: at.x, z: at.z });
  }
  // Dale reads one player's word out in the intro.
  waiverQuote() {
    const has = Object.keys(this.forms).filter((id) => this.forms[id].length && this.players[id]);
    if (!has.length) return null;
    const id = pick(this.R, has);
    return { name: this.players[id].name, word: pick(this.R, this.forms[id]) };
  }

  addPlayer(id, name = id, look) {
    const n = Object.keys(this.players).length;
    this.players[id] ??= { id, name, x: SPAWN.x + (n - 1.5) * 0.6, z: SPAWN.z, ry: Math.PI / 2, down: false, loud: 0,
      inv: [null, null], active: 0, sanity: 100, hidden: -1, radio: false, vac: false, body: null, nextPetty: 0 };
    this.players[id].look = cleanLook(look ?? this.players[id].look, n); // untrusted: clamped
  }
  removePlayer(id) {
    if (this.players[id]) this.dropAll(this.players[id]);
    delete this.players[id];
    this.skipVotes.delete(id);
  }
  alive() { return Object.values(this.players).filter((p) => !p.down); }
  get level() { return Math.min(4, Math.floor(this.anger / 25)); }
  get hunting() { return this.ghost.mode === 'chase'; }
  emit(type, data = {}) { this.events.push({ type, ...data }); this.streamReact(type, data); }
  // --- Dale's iPad livestream: on while it stands somewhere in the house (not in someone's hand) ---
  get ipad() { return this.items.find((i) => i.kind === 'ipad'); }
  get streaming() { const i = this.ipad; return !!i && !i.holder && inHouse(i) && this.phase === 'play'; }
  chat(kind, vars = {}) {
    if (!CHAT[kind]) return;
    this.events.push({ type: 'chat', user: pick(this.R, CHAT_USERS), text: fillLine(pick(this.R, CHAT[kind]), vars) });
  }
  streamReact(type, data) {
    if (!this.stream || !CHAT[type] || !this.streaming || this.R() > 0.8) return;
    const bump = { hunt: 12, summon: 6, spat: 10, won: 30, lost: 5 }[type] ?? 2;
    this.stream.viewers += bump; this.stream.peak = Math.max(this.stream.peak, this.stream.viewers);
    this.chat(type, { name: data.name || pick(this.R, Object.values(this.players))?.name || 'someone' });
  }
  msg(text, to) { this.emit('msg', { text, to }); }
  rage(n, why) {
    this.anger = Math.min(100, this.anger + n);
    this.peakLevel = Math.max(this.peakLevel, this.level);
    if (why) this.msg(why);
  }
  spike(x, z) { // an "EMF" reading where he just did something
    this.emf.push({ x, z, lvl: this.has('emf') && this.R() < 0.5 ? 5 : 2 + Math.floor(this.R() * 3), until: this.t + 8 });
  }

  // --- inventory: two slots each; the active one is what's in your hand ---
  activeItem(p) { const id = p.inv[p.active]; return id == null ? null : this.items[id]; }
  hasKind(p, kind) { return p.inv.some((id) => id != null && this.items[id].kind === kind); }
  give(p, it) {
    const slot = p.inv[p.active] == null ? p.active : p.inv.indexOf(null);
    if (slot < 0) return false;
    p.inv[slot] = it.id; p.active = slot; it.holder = p.id;
    return true;
  }
  takeFrom(p, it) { p.inv = p.inv.map((id) => (id === it.id ? null : id)); it.holder = null; p.radio &&= this.hasKind(p, 'walkie'); p.vac &&= this.hasKind(p, 'vac'); }
  dropAll(p) { for (const id of p.inv) if (id != null) Object.assign(this.items[id], { holder: null, x: p.x, z: p.z }); p.inv = [null, null]; p.radio = p.vac = false; }

  // --- player actions ---
  move(id, x, z, ry, loud) {
    const p = this.players[id];
    if (!p) return; // downed players float around as petty ghosts
    p.loud = loud; // relative to their calibrated normal voice
    if (p.hidden >= 0) return; // stays put inside the closet
    if (Math.hypot(x - p.x, z - p.z) > 3) return; // ignore teleports
    Object.assign(p, { x, z, ry });
  }
  // Intro: more than half the crew votes to skip Dale's call.
  skip(id) {
    if (!this.players[id] || this.skipVotes.has(id)) return;
    this.skipVotes.add(id);
    const n = this.skipVotes.size, all = Object.keys(this.players).length;
    this.emit('skipVotes', { n, need: Math.floor(all / 2) + 1 });
    if (n * 2 > all) this.emit('skipIntro');
  }

  // E: whatever makes sense here. Order: leave closet, revive, pick up, hide in closet, open/close a door.
  use(id) {
    const p = this.players[id];
    if (!p || p.down || this.phase !== 'play') return;
    if (p.hidden >= 0) {
      const c = CLOSETS[p.hidden];
      Object.assign(p, { hidden: -1, x: c.fx, z: c.fz });
      return this.emit('closet', { id, c: c.id, out: true });
    }
    const downed = Object.values(this.players).find((q) => q.down && q.id !== id && q.body && dist(p, q.body) < 1.6);
    if (downed) { Object.assign(downed, { down: false, x: downed.body.x, z: downed.body.z, body: null, sanity: Math.max(downed.sanity, 30) }); this.msg(`${p.name} slapped ${downed.name} awake.`); return; }
    let best = null, bd = 1.6;
    for (const it of this.items) {
      if (it.holder) continue;
      const d = dist(p, it);
      if (d < bd) { bd = d; best = it; }
    }
    if (best) return this.give(p, best) ? undefined : this.msg('Both hands are full. G drops what you\'re holding.', id);
    const c = CLOSETS.find((c) => dist(p, { x: c.fx, z: c.fz }) < 1.1 && !Object.values(this.players).some((q) => q.hidden === c.id));
    if (c) { Object.assign(p, { hidden: c.id, x: c.x, z: c.z }); return this.emit('closet', { id, c: c.id }); }
    const door = DOORS.map((d) => [d, dist(p, d)]).filter(([, dd]) => dd < 2.2).sort((a, b) => a[1] - b[1])[0]?.[0];
    if (door) {
      if (door.id === FRONT_DOOR() && this.locked) return this.msg("The front door is locked. Of course it is.", id);
      if (this.open.has(door.id)) this.open.delete(door.id); else this.open.add(door.id);
      this.emit('door', { id: door.id, open: this.open.has(door.id) });
    }
  }
  drop(id) {
    const p = this.players[id], it = p && this.activeItem(p);
    if (!it || p.down || p.hidden >= 0) return;
    this.takeFrom(p, it);
    Object.assign(it, { x: p.x - Math.sin(p.ry) * 0.6, z: p.z - Math.cos(p.ry) * 0.6 });
  }
  // Downed = a petty little ghost: flick lights, knock stuff over, moan at your friends.
  petty(id, k) {
    const p = this.players[id];
    if (!p?.down || this.phase !== 'play' || this.t < p.nextPetty) return;
    p.nextPetty = this.t + 3;
    if (k === 'flick') this.emit('flick', { x: p.x, z: p.z, name: p.name });
    if (k === 'moan') this.emit('moan', { x: p.x, z: p.z, petty: true });
    if (k === 'knock') {
      const it = this.items.filter((i) => !i.holder && dist(i, p) < 1.6).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (!it) return;
      const a = this.R() * Math.PI * 2, nx = it.x + Math.cos(a), nz = it.z + Math.sin(a);
      if (!solid(tileAt(nx, nz))) Object.assign(it, { x: nx, z: nz });
      this.emit('throw', { x: it.x, z: it.z });
    }
  }
  slot(id, i) { const p = this.players[id]; if (p && (i === 0 || i === 1)) p.active = i; }
  radio(id, on) { const p = this.players[id]; if (p) p.radio = !!on && !p.down && this.hasKind(p, 'walkie'); }
  vac(id, on) { const p = this.players[id]; if (p) p.vac = !!on && !p.down && this.activeItem(p)?.kind === 'vac'; }
  // Scare: knock some sanity off everyone in the house (or just one person).
  startle(n, who) { for (const p of who ? [who] : this.alive().filter(inHouse)) p.sanity = Math.max(0, p.sanity - n); }

  // Left click / F: use the gear in your hand.
  useGear(id) {
    const p = this.players[id], it = p && this.activeItem(p);
    if (!it || p.down || p.hidden >= 0 || this.phase !== 'play') return;
    if (it.kind === 'camera') return this.photo(p);
    if (it.kind === 'ruler') return this.measure(p);
    if (it.kind === 'flour') {
      if (this.flour.length >= (this.up.has('flour2') ? 12 : 6)) return this.msg('The flour bag is empty. Dale bought the small one.', id);
      this.flour.push({ x: p.x - Math.sin(p.ry) * 0.9, z: p.z - Math.cos(p.ry) * 0.9, prints: false });
      return this.emit('flour', { id });
    }
  }
  // He's in the shot if he's in front of you, close and not behind a wall.
  inShot(p, maxD) {
    const g = this.ghost, dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz);
    if (d > maxD || d < 0.01 || (dx * -Math.sin(p.ry) + dz * -Math.cos(p.ry)) / d < 0.75) return false;
    for (let k = 0.3; k < d; k += 0.3) if (solid(tileAt(p.x + (dx / d) * k, p.z + (dz / d) * k))) return false;
    return true;
  }
  photo(p) {
    this.rage(COST.photo);
    this.emit('flash', { id: p.id });
    if (this.ghost.vis && this.inShot(p, 9)) {
      if (this.stats.photos < 3) this.stats.photos++;
      return this.msg('Got him on camera. Blurry, but that\'s him. +$100', p.id);
    }
    if (this.has('photo') && this.inShot(p, 6)) return this.emit('photoGhost', { to: p.id }); // a smudge with a face
    this.msg(pick(this.R, ['Photo of: a wall.', 'Photo of: your thumb.', 'Photo of: nothing. Very artistic.', 'The toy camera says CHEESE! out loud.']), p.id);
  }
  measure(p) {
    const fp = this.flour.find((f) => f.prints && dist(f, p) < 1.6);
    const say = (t) => this.msg(`📏 ${t}`, p.id);
    if (fp) return say(`Footprint: ${TYPES[this.type].foot} in. ${TYPES[this.type].foot > 10 ? 'Big fella.' : 'Dainty.'}`);
    const mate = this.alive().find((q) => q !== p && dist(q, p) < 2);
    if (this.ghost.vis && dist(this.ghost, p) < 4) return say('Ghost: unmeasurable. He keeps floating. Rude.');
    if (mate) return say(`${mate.name}: 5'11". They said 6'. Liar.`);
    if (DOORS.some((d) => dist(d, p) < 2)) return say('Door: exactly 1 door tall. Checks out.');
    if (inVan(p)) return say('Van: too long to parallel park. Proven.');
    if (this.up.has('ruler12')) return say('12 inches. All of them. Finally.');
    say(pick(this.R, ['This ruler is 11 inches. Someone snapped an inch off.', 'Floor: yep, that\'s floor.', 'Your own hand: 7 in. Ok.', 'Wall: tall. Science.', 'Air: 0 in. Hm.']));
  }
  // The van monitor's journal: anyone in the van can tick evidence and pick his type.
  journalEv(id, k, on) { const p = this.players[id]; if (p && inVan(p) && EVIDENCE[k]) on ? this.journal.ev.add(k) : this.journal.ev.delete(k); }
  journalType(id, k) { const p = this.players[id]; if (p && inVan(p) && (k === null || TYPES[k])) this.journal.type = k; }

  // What a player said, as recognized on their own machine. vol: 'whisper' | 'normal' | 'shout'.
  say(id, text, vol) {
    const p = this.players[id];
    if (!p || p.down || this.phase !== 'play') return;
    if (saysName(text, this.ghostName.first)) return this.summon(p);
    if (this.activeItem(p)?.kind === 'box' && this.spiritBox(p, text)) return;
    const kind = this.t >= this.nextReply && replyKind(text);
    if (kind) { this.nextReply = this.t + 6; this.ghostSay(this.voice.replies[kind]); }
  }
  // The car radio "spirit box". Simple questions only. Answers if he's a box type and close.
  spiritBox(p, text) {
    const k = boxKind(text);
    if (!k || this.t < this.nextBox) return false;
    this.nextBox = this.t + 3;
    const close = dist(p, this.ghost) < 8 || tileAt(p.x, p.z) === this.room;
    if (!this.has('box') || !close || !inHouse(p) || this.R() < 0.25) { this.emit('box', { x: p.x, z: p.z, ok: false }); return true; }
    if (k === 'insult') { this.rage(COST.insult); const d = DOORS.find((d) => dist(d, p) < 8); if (d) { this.open.delete(d.id); this.emit('door', { id: d.id, open: false, slam: true }); } }
    if (k === 'name') { // the gear says it for you. That counts.
      this.emit('box', { x: p.x, z: p.z, ok: true, text: `${this.ghostName.first}... ${this.ghostName.first}!` });
      this.msg('The spirit box said his name. Out loud. That counts, apparently.');
      this.summon(p);
      return true;
    }
    this.emit('box', { x: p.x, z: p.z, ok: true, text: fillLine(pick(this.R, BOX[k]), { room: ROOMS[this.room].toLowerCase() }) });
    return true;
  }

  // Said his name (or the gear did). Each slip in a round is worse than the last.
  summon(p) {
    const n = Math.min(3, ++this.stats.summons);
    const first = !this.nameKnown;
    this.nameKnown = true;
    this.rage(SUMMON_COST[n - 1]);
    const g = this.ghost;
    if (n === 1 && g.mode === 'lurk') // right in front of whoever said it
      Object.assign(g, { mode: 'summoned', x: p.x - Math.sin(p.ry) * 1.8, z: p.z - Math.cos(p.ry) * 1.8, until: this.t + 4 });
    this.startle(12, p);
    for (const q of this.alive()) if (q !== p && inHouse(q) && dist(q, p) < 8) this.startle(6, q);
    if (n === 2) { this.blackoutUntil = this.t + 6; this.startle(8); }
    if (n === 3 && !this.hunting) this.startHunt(p, CHASE_TIME);
    // He answers from wherever he is now; the second slip he whispers right next to you.
    const at = n === 2 ? p : g;
    this.emit('summon', { id: p.id, name: p.name, word: this.ghostName.first, first, n,
      text: fillLine(pick(this.R, this.voice.summon[n - 1]), { name: p.name }), x: at.x, z: at.z });
  }

  // A hunt: he shows up away from the target and comes for them. The front door locks.
  startHunt(target, time = SANITY.huntTime) {
    const g = this.ghost;
    const far = lootTiles().filter((tl) => dist(tl, target) > 8);
    const f = far.length ? pick(this.R, far) : g;
    Object.assign(g, { mode: 'chase', target: target.id, until: this.t + time, x: f.x, z: f.z, suck: 0 });
    const front = FRONT_DOOR();
    if (this.open.has(front)) { this.open.delete(front); this.emit('door', { id: front, open: false, slam: true }); }
    this.locked = true;
    this.emit('hunt'); this.startle(8);
  }
  endHunt() {
    Object.assign(this.ghost, { mode: 'lurk', target: null });
    this.locked = false;
    this.nextHunt = this.t + SANITY.huntCooldown;
    this.emit('huntOver');
  }

  win() {
    this.ghostSay(this.voice.evicted); // last words
    this.phase = 'won';
    for (const p of Object.values(this.players)) this.dropAll(p);
    this.emit('won');
  }
  lose(why, reason) { this.phase = 'lost'; this.why = why; this.emit('lost', { why, reason }); }

  payout() {
    const won = this.phase === 'won';
    const rows = [
      ['Eviction fee', won ? 300 : 0],
      ['Ghost photos', this.stats.photos * 100],
      ['Speed bonus', won ? Math.max(0, Math.round((900 - this.t) * 0.4)) : 0],
      ['Stream donations', Math.round(this.stream.peak * 1.5)],
      ['Viral clips', this.stream.clips * 50],
      ['Wrong ghost type', -this.stats.wrong * 75],
      ['Property damage', -this.peakLevel * 50],
    ];
    return { rows, total: Math.max(0, rows.reduce((a, r) => a + r[1], 0)) };
  }

  // --- tick ---
  update(dt) {
    if (this.phase !== 'play') return this.flush();
    this.t += dt;
    const lvl = this.level, g = this.ghost, R = this.R, ty = TYPES[this.type];
    this.anger = Math.max(0, this.anger - DECAY * dt);
    this.emf = this.emf.filter((e) => e.until > this.t);
    const alive = this.alive();
    // He only goes after people inside the house, and can't find you in a closet unless you're loud.
    const findable = (q) => !q.down && inHouse(q) && (q.hidden < 0 || q.loud > QUIET);
    const prey = alive.filter(findable);
    const lowest = (list) => list.reduce((a, b) => (b.sanity < a.sanity ? b : a));

    // Too angry: an instant hunt, then he simmers down a bit.
    if (lvl >= 4 && !this.hunting && prey.length) { this.startHunt(lowest(prey)); this.anger = 70; this.msg('You made it worse.'); }
    // Sanity hunts: the lower the crew's average sanity, the more likely each second.
    if (!this.hunting && g.mode !== 'lured' && g.mode !== 'phone' && this.t > this.nextHunt && prey.length && alive.length) {
      const avg = alive.reduce((a, q) => a + q.sanity, 0) / alive.length;
      const rate = Math.max(0, (SANITY.huntBelow - avg) / SANITY.huntBelow) * SANITY.huntRate * (this.type === 'sulker' ? 0.5 : 1) + (lvl >= 3 ? 0.03 : 0);
      if (R() < rate * dt) this.startHunt(lowest(prey), this.type === 'sulker' ? 22 : SANITY.huntTime);
    }

    if (g.mode === 'chase') {
      let target = this.players[g.target];
      if (!target || !findable(target)) {
        if (target && !target.down) this.msg(target.hidden >= 0 ? `He lost ${target.name}. Stay quiet in there.` : `${target.name} made it out. He won't leave the house.`);
        target = prey.length ? lowest(prey) : null;
        g.target = target?.id ?? null;
      }
      if (this.t > g.until || !target) this.endHunt();
      else {
        const d = Math.max(0.001, dist(g, target)), sp = 2.1 + Math.max(0, lvl - 3) * 0.6;
        g.x += (target.x - g.x) / d * Math.min(d, sp * dt);
        g.z += (target.z - g.z) / d * Math.min(d, sp * dt);
        if (d < 0.8) {
          if (target.hidden >= 0) { const c = CLOSETS[target.hidden]; Object.assign(target, { hidden: -1, x: c.fx, z: c.fz }); this.emit('closet', { id: target.id, c: c.id, out: true }); }
          target.down = true; target.body = { x: target.x, z: target.z }; this.stats.downs++;
          this.dropAll(target);
          this.msg(`${target.name} got got.`);
          this.ghostSay(this.voice.caught);
          this.endHunt();
          const h = pick(R, this.home); Object.assign(g, { x: h.x, z: h.z });
        }
      }
    } else if (g.mode === 'summoned' && this.t > g.until) g.mode = 'lurk';
    else if (g.mode === 'peek' && this.t > g.until) g.mode = 'lurk';
    else if (g.mode === 'phone' && this.t > g.until) { g.mode = 'lurk'; this.emit('hangup'); }

    // His mom calls. He stops everything to argue with her: the one time he's easy to vac.
    if (g.mode === 'lurk' && this.t > this.nextCall) {
      this.nextCall = this.t + 120 + R() * 60; this.stats.calls++;
      Object.assign(g, { mode: 'phone', until: this.t + CALL_TIME, to: null });
      this.emit('call', { x: g.x, z: g.z });
    }

    // Lure: junk dropped in the circle. He can't resist; he comes and sniffs it for a while.
    const bait = this.items.find((it) => it.kind === 'offering' && !it.holder && dist(it, CIRCLE) < CIRCLE.r);
    if (bait && g.mode === 'lurk' && this.t > this.nextLure) { Object.assign(g, { mode: 'lured', until: 0, bait: bait.id }); this.msg(`Something wants the ${bait.label.toLowerCase()}.`); }
    if (g.mode === 'lured') {
      const it = this.items[g.bait];
      if (it.holder || dist(it, CIRCLE) >= CIRCLE.r) { g.mode = 'lurk'; g.suck = 0; }
      else if (!g.until) { // on his way
        const d = Math.max(0.001, dist(g, CIRCLE));
        g.x += (CIRCLE.x - g.x) / d * Math.min(d, 1.6 * dt); g.z += (CIRCLE.z - g.z) / d * Math.min(d, 1.6 * dt);
        if (d < 0.5) { g.until = this.t + LURE_TIME; this.emit('lured'); }
      } else if (this.t > g.until) { // bored: yeets the junk
        const tl = pick(R, lootTiles());
        Object.assign(it, { x: tl.x, z: tl.z });
        this.emit('throw', { x: g.x, z: g.z }); this.spike(g.x, g.z);
        this.msg(`He got bored and threw the ${it.label.toLowerCase()} across the house.`);
        g.mode = 'lurk'; g.suck = 0; this.nextLure = this.t + 20;
      }
    }
    // Shop vac: hold it on him while he's in the circle.
    const sucking = ((g.mode === 'lured' && g.until) || g.mode === 'phone') && alive.some((p) => p.vac && this.activeItem(p)?.kind === 'vac' && dist(p, g) < 3.5);
    g.suck = sucking ? g.suck + dt : Math.max(0, g.suck - dt);
    if (sucking && !this.journal.type) { g.suck = 0; if (this.t > (this.nextNag || 0)) { this.nextNag = this.t + 4; this.msg('The vac has a dial with ghost types on it. Pick his type on the van monitor first.'); } }
    if (g.suck >= this.suckTime) {
      if (this.journal.type === this.type) return this.win(), this.flush();
      // Wrong setting: the vac coughs him back out, angrier, and he goes straight for whoever was holding it.
      const vacer = alive.find((p) => p.vac) || prey[0];
      const picked = TYPES[this.journal.type].name;
      this.stats.wrong++; this.journal.type = null; g.suck = 0; g.mode = 'lurk';
      this.rage(COST.wrongType, `Wrong setting. The vac coughed him back out. He's not ${picked}.`);
      this.ghostSay(this.voice.wrongVac);
      this.emit('spat');
      if (vacer) this.startHunt(vacer, SANITY.huntTime);
    }

    // Wandering around his favorite room, now and then somewhere else. Invisible.
    if (g.mode === 'lurk') {
      if (!g.to || this.t > g.wander) {
        g.wander = this.t + 4 + R() * 5;
        const flourHome = this.flour.filter((f) => tileAt(f.x, f.z) === this.room);
        const roam = this.type === 'sulker' ? 0.03 : 0.2;
        g.to = flourHome.length && R() < 0.35 ? pick(R, flourHome) : R() < roam ? pick(R, lootTiles()) : pick(R, this.home);
      }
      const d = Math.max(0.001, dist(g, g.to));
      g.x += (g.to.x - g.x) / d * Math.min(d, 0.9 * dt); g.z += (g.to.z - g.z) / d * Math.min(d, 0.9 * dt);
    }
    // Footprints in flour he floats through (he has feet, apparently).
    if (this.has('prints')) for (const f of this.flour) if (!f.prints && dist(f, g) < 0.9) { f.prints = true; this.emit('prints', { x: f.x, z: f.z }); }

    // He messes with the sale: slams doors, throws junk, knocks the sign over, orders pizza.
    if (g.mode === 'lurk' && this.t > this.nextAct) {
      this.nextAct = this.t + (18 + R() * 17) / (this.type === 'clatterer' ? 2 : 1);
      this.interact();
    }
    // Type quirks you can notice.
    if (this.t > this.nextQuirk) {
      this.nextQuirk = this.t + 10 + R() * 10;
      if (this.type === 'moaner') this.emit('moan', { x: g.x, z: g.z });
      if (this.type === 'peeper' && g.mode === 'lurk') {
        const q = prey.find((q) => dist(q, g) < 10);
        if (q && R() < 0.5) { Object.assign(g, { mode: 'peek', until: this.t + 1.4 }); this.startle(4, q); }
      }
      if (this.type === 'breather' && alive.some((p) => p.radio)) this.emit('breath');
    }

    g.vis = g.mode === 'lurk' || (g.mode === 'lured' && !g.until) ? 0 : 1;

    // The stream: idle chat, and clips when he shows up in front of the iPad.
    if (this.streaming) {
      const ip = this.ipad;
      if (!this.stream.viewers) { this.stream.viewers = 3; this.stream.peak = 3; this.chat('start'); }
      if (this.t > this.stream.nextChat) { this.stream.nextChat = this.t + 7 + R() * 7; this.chat('idle', { name: pick(R, Object.values(this.players)).name }); }
      if (g.vis && this.t > this.stream.nextClip && this.inShot({ ...ip, ry: Math.atan2(-(g.x - ip.x), -(g.z - ip.z)) }, 8)) {
        this.stream.nextClip = this.t + 10;
        if (this.stream.clips < 3) this.stream.clips++;
        this.stream.viewers += 25; this.stream.peak = Math.max(this.stream.peak, this.stream.viewers);
        this.chat('clip');
      }
    }
    this.spot();

    // Sanity.
    for (const p of alive) {
      if (inVan(p)) { p.sanity = Math.min(100, p.sanity + SANITY.van * dt); continue; }
      if (!inHouse(p)) continue;
      const near = alive.some((q) => q !== p && dist(q, p) < 4);
      const lit = this.activeItem(p)?.kind === 'flashlight' && this.t > this.blackoutUntil;
      let d = SANITY.drain * (near ? 1 : SANITY.alone) * (lit ? 1 : SANITY.dark) * (1 + lvl * 0.25);
      if (g.vis && dist(g, p) < 6) d += SANITY.nearGhost;
      p.sanity = Math.max(0, p.sanity - d * dt);
    }

    if (Object.keys(this.players).length && !alive.length) this.lose('Everyone got got. Dale is not paying for this.');
    return this.flush();
  }

  interact() {
    const g = this.ghost, R = this.R;
    const roll = R();
    if (!this.pizza && this.t > 60 && roll < 0.12) {
      this.pizza = true; this.emit('pizza'); this.spike(DOORS[FRONT_DOOR()].x, DOORS[FRONT_DOOR()].z);
      return;
    }
    if (!this.sign && roll < 0.24) { this.sign = true; this.emit('sign'); return; }
    const left = Object.keys(DECOR).filter((k) => !this.decor.has(k));
    if (left.length && roll < 0.42) {
      const k = pick(R, left), where = { fish: 'K', seat: 'A' }[k];
      const at = (where && lootTiles().find((t) => t.room === where)) || (k === 'tv' ? CIRCLE : g);
      this.decor.add(k);
      this.emit('decor', { k, x: at.x, z: at.z }); this.spike(at.x, at.z);
      return;
    }
    const junk = this.items.filter((it) => !it.holder && inHouse(it) && dist(it, g) < 6 && !(it.kind === 'offering' && dist(it, CIRCLE) < CIRCLE.r));
    if (junk.length && (roll < 0.6 || this.type === 'snacker')) {
      const it = junk.find((j) => this.type === 'snacker' && j.label === 'Casserole') || pick(R, junk);
      const a = R() * Math.PI * 2, nx = it.x + Math.cos(a) * 1.5, nz = it.z + Math.sin(a) * 1.5;
      if (!solid(tileAt(nx, nz))) Object.assign(it, { x: nx, z: nz });
      this.emit('throw', { x: it.x, z: it.z }); this.spike(it.x, it.z);
      return;
    }
    const d = DOORS.filter((d) => d.id !== FRONT_DOOR() && dist(d, g) < 8)[0];
    if (d) {
      if (this.open.has(d.id)) this.open.delete(d.id); else this.open.add(d.id);
      this.emit('door', { id: d.id, open: this.open.has(d.id), slam: true }); this.spike(d.x, d.z);
    }
  }

  // Mark items that are in someone's flashlight: close, in front of them, no wall between.
  spot() {
    for (const p of this.alive()) for (const it of this.items) {
      if (this.seen.has(it.id)) continue;
      const dx = it.x - p.x, dz = it.z - p.z, d = Math.hypot(dx, dz);
      if (d > 7) continue;
      const fx = -Math.sin(p.ry), fz = -Math.cos(p.ry);
      if (d > 1.2 && (dx * fx + dz * fz) / d < 0.8) continue; // outside the ~35 degree beam
      let clear = true;
      for (let k = 0.3; k < d && clear; k += 0.3) if (solid(tileAt(p.x + (dx / d) * k, p.z + (dz / d) * k))) clear = false;
      if (clear) this.seen.add(it.id);
    }
  }
  flush() { const e = this.events; this.events = []; return e; }

  // What clients need to draw. Sent 10 times a second.
  snapshot() {
    const g = this.ghost;
    return {
      t: Math.round(this.t * 10) / 10, phase: this.phase, anger: Math.round(this.anger), nameKnown: this.nameKnown,
      seen: [...this.seen], ghost: { x: +g.x.toFixed(2), z: +g.z.toFixed(2), vis: g.vis, mode: g.mode, suck: +(g.suck / this.suckTime).toFixed(2) },
      doors: [...this.open], locked: this.locked, blackout: this.t < this.blackoutUntil, sign: this.sign, decor: [...this.decor],
      stream: this.streaming ? this.stream.viewers : 0,
      journal: { ev: [...this.journal.ev], type: this.journal.type },
      flour: this.flour.map((f) => ({ x: +f.x.toFixed(2), z: +f.z.toFixed(2), prints: f.prints })),
      emf: this.emf.map((e) => ({ x: +e.x.toFixed(1), z: +e.z.toFixed(1), lvl: e.lvl })),
      players: Object.values(this.players).map((p) => ({ id: p.id, name: p.name, look: p.look, sanity: Math.round(p.sanity), vac: p.vac,
        inv: p.inv, active: p.active, hidden: p.hidden, radio: p.radio, x: +p.x.toFixed(2), z: +p.z.toFixed(2), ry: +p.ry.toFixed(2), down: p.down, body: p.body })),
      items: this.items.map((it) => ({ id: it.id, holder: it.holder, x: +it.x.toFixed(2), z: +it.z.toFixed(2) })),
    };
  }
  // Sent once per round: everything that doesn't change.
  config() {
    return {
      seed: this.seed, ghostName: this.ghostName, full: fullName(this.ghostName), temps: this.temps, upgrades: [...this.up],
      waiverQuote: this.waiverQuote(),
      crew: Object.values(this.players).map((p) => ({ name: p.name, look: p.look })),
      items: this.items.map(({ id, kind, label }) => ({ id, kind, label })),
    };
  }
}
