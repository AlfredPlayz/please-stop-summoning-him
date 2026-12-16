// Host-side round state. Pure logic: the host runs it; clients just draw what it sends.
import { rng, pick, makeGhostName, cleanWord, ADJ, makeWhisper, makeRelay, makeEvict, makeShout, fullName, cap, score, saysName,
  collectCrewWords, PASS, NEAR, tokens } from './words.js';
import { CIRCLE, BOOK, SPOTS, SYMBOLS, SPAWN, T, lootTiles, tileAt, solid, cleanLook, DOORS, FRONT_DOOR, CLOSETS, inHouse, inVan,
  WALKIE_SPOTS, FLASH_SPOTS } from './layout.js';
import { PERSONAS, fillLine, replyKind } from './ghostlines.js';

export const OFFERINGS = ['Rubber Duck', 'Casserole', 'Live Laugh Love Sign', 'Garden Gnome', 'Scented Candle', "Realtor's Headshot"];
export const LEVELS = ['Calm', 'Uneasy', 'Disturbed', 'Hunting', 'You made it worse'];
// Steps: 0 prep (deeds + offerings), 1 whisper, 2 relay, 3 call him in, 4 evict him, 5 done.
export const COST = { wrongSpot: 15, loudWhisper: 15, order: 10, photo: 5, mishear: 5, brokeFree: 25 };
// Saying his name by accident gets worse each time: he shows up, then the lights die, then he chases you.
export const SUMMON_COST = [15, 20, 25];
const DECAY = 0.3, HOLD_TIME = 20, CHASE_TIME = 10;
export const ROUND_TIME = 600;
export const CALL_PASS = 0.66; // first name + one surname word is enough to call him in

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Sanity: drains in the house (faster alone, in the dark, near him), comes back in the van.
export const SANITY = { drain: 0.12, alone: 1.8, dark: 1.5, nearGhost: 1.5, van: 0.9, huntCooldown: 40, huntTime: 15 };
export const QUIET = 0.6; // hidden in a closet, he only finds you if you're louder than this (x your normal voice)
// Offerings are placed by saying this out loud at the symbol, e.g. "moon take the casserole".
export const offerLine = (symbol, label) => `${symbol} take the ${label}`.toLowerCase();

export class Game {
  // forms: { playerId: { words: [up to 4 free words] } } from Dale's waiver. Re-checked here (trust boundary).
  constructor(seed, playerIds, forms = {}) {
    const R = this.R = rng(seed);
    this.seed = seed;
    this.t = 0;
    this.phase = 'play';
    this.forms = {};
    for (const id of playerIds) {
      const raw = Array.isArray(forms[id]?.words) ? forms[id].words.slice(0, 4) : [];
      this.forms[id] = [...new Set(raw.map(cleanWord).filter(Boolean))];
    }
    const all = [...new Set(Object.values(this.forms).flat())];
    // Known adjectives fill adjective slots; every other word is treated as a noun.
    const waiverAdj = all.filter((w) => ADJ.includes(w));
    const waiverNouns = all.filter((w) => !ADJ.includes(w));
    this.ghostName = makeGhostName(R, waiverNouns);
    this.nLines = Math.max(3, playerIds.length);
    // Ritual words are generated when their page unlocks, so they can echo what the crew said.
    // Waiver words are in the crew pool from the start, so they show up often.
    this.crew = { noun: waiverNouns.slice(), adj: waiverAdj.slice() };
    this.whisper = this.lines = this.evict = null;
    this.relayIdx = 0; this.relayLast = null;
    this.whisperDone = new Set();
    this.deeds = 0;
    this.nameKnown = false; // the book reveals his first name after the first summon
    this.anger = 0; this.peakLevel = 0;
    this.stats = { summons: 0, mishears: [], photos: 0, downs: 0 };
    this.emergency = null;
    this.events = [];
    this.parrot = [];
    this.players = {};
    for (const id of playerIds) this.addPlayer(id);

    // Loot: two deed halves in different rooms, three offerings spread out.
    const tiles = lootTiles();
    const spotFor = (avoidRooms) => {
      for (let tries = 0; tries < 50; tries++) {
        const p = pick(R, tiles);
        if (!avoidRooms.includes(p.room)) return p;
      }
      return pick(R, tiles);
    };
    this.items = [];
    const used = [];
    const add = (kind, label, extra = {}) => {
      const p = spotFor(used); used.push(p.room);
      if (used.length >= 5) used.length = 0;
      this.items.push({ id: this.items.length, kind, label, x: p.x + (R() - 0.5), z: p.z + (R() - 0.5), holder: null, spot: null, ...extra });
    };
    add('deed', cap(this.ghostName.sur[0]) + '-', { half: 0 });
    add('deed', '-' + cap(this.ghostName.sur[1]), { half: 1 });
    const pool = OFFERINGS.slice();
    this.wanted = []; // wanted[spotIndex] = item id
    for (let i = 0; i < 3; i++) {
      const label = pool.splice(Math.floor(R() * pool.length), 1)[0];
      this.wanted.push(this.items.length);
      add('offering', label);
    }
    // Crew gear in the van: one flashlight and one walkie each (4 of each), in cardboard boxes.
    for (const [kind, label, spots] of [['flashlight', 'Flashlight', FLASH_SPOTS], ['walkie', 'Walkie-Talkie', WALKIE_SPOTS]])
      for (const [x, z] of spots) this.items.push({ id: this.items.length, kind, label, x, z, holder: null, spot: null });
    // Doors: about half the inner ones start open; the front door starts shut.
    this.open = new Set(DOORS.filter((d) => d.id !== FRONT_DOOR() && R() < 0.5).map((d) => d.id));
    this.blackoutUntil = 0; this.nextSanityHunt = 30;
    this.ghost = { x: 4 * T, z: 4 * T, vis: 0, mode: 'lurk', target: null, until: 0, caller: null };
    this.nextKnock = 25; this.nextParrot = 20;
    this.persona = pick(R, Object.keys(PERSONAS)); // a new comedy flavor every house
    this.nextReply = 0; this.nextTaunt = 0;
    this.seen = new Set(); // items someone has had in their flashlight (shown on the minimap)
  }

  // The ghost talks: voice + subtitle on every client.
  ghostSay(lines, vars) {
    if (!lines?.length) return;
    this.emit('ghostSay', { text: fillLine(pick(this.R, lines), vars) });
  }
  get voice() { return PERSONAS[this.persona]; }
  // Dale reads one player's word out in the intro.
  waiverQuote() {
    const has = Object.keys(this.forms).filter((id) => this.forms[id].length && this.players[id]);
    if (!has.length) return null;
    const id = pick(this.R, has);
    return { name: this.players[id].name, word: pick(this.R, this.forms[id]) };
  }
  // Roast someone with their own waiver answers. Only lines whose blanks they filled in.
  waiverTaunt(p) {
    const words = this.forms[p.id];
    if (!words?.length) return false;
    this.ghostSay(this.voice.waiver, { name: p.name, word: pick(this.R, words) });
    return true;
  }

  addPlayer(id, name = id, look) {
    const n = Object.keys(this.players).length;
    this.players[id] ??= { id, name, x: SPAWN.x + (n - 1.5) * 0.6, z: SPAWN.z, ry: Math.PI / 2, down: false, loud: 0,
      inv: [null, null], active: 0, sanity: 100, hidden: -1, radio: false };
    this.players[id].look = cleanLook(look ?? this.players[id].look, n); // untrusted: clamped
  }
  removePlayer(id) {
    if (this.players[id]) this.dropAll(this.players[id]);
    delete this.players[id];
    this.whisperDone.delete(id);
  }
  alive() { return Object.values(this.players).filter((p) => !p.down); }
  allInCircle() { const a = this.alive(); return a.length > 0 && a.every((p) => dist(p, CIRCLE) <= CIRCLE.r); }
  get level() { return Math.min(4, Math.floor(this.anger / 25)); }
  get step() {
    if (this.phase === 'won') return 5;
    if (this.deeds < 2 || this.wanted.some((id, s) => this.items[id].spot !== s)) return 0;
    if (!this.whisperDone.size || this.whisperDone.size < this.alive().length) return 1;
    if (!this.lines || this.relayIdx < this.lines.length) return 2;
    return this.ghost.mode === 'held' ? 4 : 3;
  }
  // Generate each page's words the moment it unlocks.
  ensureWords() {
    const s = this.step;
    if (s >= 1 && !this.whisper) this.whisper = makeWhisper(this.R, this.crew);
    if (s >= 2 && !this.lines) this.lines = makeRelay(this.R, this.nLines, this.crew);
    if (s >= 3 && !this.evict) this.evict = makeEvict(this.R, this.crew);
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  msg(text, to) { this.emit('msg', { text, to }); }
  rage(n, why) {
    this.anger = Math.min(100, this.anger + n);
    this.peakLevel = Math.max(this.peakLevel, this.level);
    if (why) this.msg(why);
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
  takeFrom(p, it) { p.inv = p.inv.map((id) => (id === it.id ? null : id)); it.holder = null; if (it.kind === 'walkie') p.radio = this.hasKind(p, 'walkie') && p.radio; }
  dropAll(p) { for (const id of p.inv) if (id != null) Object.assign(this.items[id], { holder: null, x: p.x, z: p.z }); p.inv = [null, null]; p.radio = false; }

  // --- player actions ---
  move(id, x, z, ry, loud) {
    const p = this.players[id];
    if (!p || p.down) return;
    p.loud = loud; // relative to their calibrated normal voice
    if (p.hidden >= 0) return; // stays put inside the closet
    if (Math.hypot(x - p.x, z - p.z) > 3) return; // ignore teleports
    Object.assign(p, { x, z, ry });
  }

  // E: whatever makes sense here. Order: leave closet, revive, deed into book, offering hint,
  // pick up, hide in closet, open/close a door.
  use(id) {
    const p = this.players[id];
    if (!p || p.down || this.phase !== 'play') return;
    if (p.hidden >= 0) {
      const c = CLOSETS[p.hidden];
      Object.assign(p, { hidden: -1, x: c.fx, z: c.fz });
      return this.emit('closet', { id, c: c.id, out: true });
    }
    const downed = Object.values(this.players).find((q) => q.down && q.id !== id && dist(p, q) < 1.6);
    if (downed) { downed.down = false; downed.sanity = Math.max(downed.sanity, 30); this.msg(`${p.name} slapped ${downed.name} awake.`); return; }
    const held = this.activeItem(p);
    if (held?.kind === 'deed' && dist(p, BOOK) < 2.2) {
      this.takeFrom(p, held); held.inBook = true; held.x = held.z = -99;
      this.deeds++;
      return this.emit('chime');
    }
    if (held?.kind === 'offering') {
      const s = this.freeSpotNear(p);
      if (s >= 0) return this.msg(`Say it out loud: "${offerLine(SYMBOLS[s], held.label)}"`, id);
    }
    let best = null, bd = 1.6;
    for (const it of this.items) {
      if (it.holder || it.inBook || it.spot !== null) continue;
      const d = dist(p, it);
      if (d < bd) { bd = d; best = it; }
    }
    if (best) return this.give(p, best) ? undefined : this.msg('Both hands are full. G drops what you\'re holding.', id);
    const c = CLOSETS.find((c) => dist(p, { x: c.fx, z: c.fz }) < 1.1 && !Object.values(this.players).some((q) => q.hidden === c.id));
    if (c) { Object.assign(p, { hidden: c.id, x: c.x, z: c.z }); return this.emit('closet', { id, c: c.id }); }
    const door = DOORS.map((d) => [d, dist(p, d)]).filter(([, dd]) => dd < 2.2).sort((a, b) => a[1] - b[1])[0]?.[0];
    if (door) {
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
  slot(id, i) { const p = this.players[id]; if (p && (i === 0 || i === 1)) p.active = i; }
  radio(id, on) { const p = this.players[id]; if (p) p.radio = !!on && !p.down && this.hasKind(p, 'walkie'); }
  // Scare: knock some sanity off everyone in the house (or just one person).
  startle(n, who) { for (const p of who ? [who] : this.alive().filter(inHouse)) p.sanity = Math.max(0, p.sanity - n); }

  freeSpotNear(p) { return SPOTS.findIndex((sp, i) => dist(p, sp) < 1.4 && !this.items.some((it) => it.spot === i)); }
  placeOffering(p, held, s) {
    if (this.wanted[s] === held.id) {
      this.takeFrom(p, held);
      Object.assign(held, { spot: s, x: SPOTS[s].x, z: SPOTS[s].z });
      this.emit('chime');
    } else {
      const t = pick(this.R, lootTiles());
      this.takeFrom(p, held);
      Object.assign(held, { x: t.x, z: t.z });
      this.emit('throw', { x: p.x, z: p.z });
      this.rage(COST.wrongSpot, `The ${SYMBOLS[s]} spat out the ${held.label}. It flew somewhere.`);
      this.ghostSay(this.voice.wrongSpot, { item: held.label.toLowerCase(), symbol: SYMBOLS[s].toLowerCase() });
    }
  }
  // Offer an item by saying it at the symbol. A near-miss just shows what it heard (no anger here).
  spokenAction(p, text) {
    const held = [this.activeItem(p), ...p.inv.map((id) => id != null && this.items[id])].find((it) => it?.kind === 'offering');
    const s = held ? this.freeSpotNear(p) : -1;
    if (s < 0) return false;
    const sc = score(text, offerLine(SYMBOLS[s], held.label));
    if (sc >= PASS) { this.placeOffering(p, held, s); return true; }
    if (sc >= NEAR) { this.emit('heard', { to: p.id, text }); return true; }
    return false;
  }

  photo(id, hit) {
    if (this.phase !== 'play') return;
    this.rage(COST.photo);
    this.emit('flash', { id });
    if (hit && this.stats.photos < 3) { this.stats.photos++; this.msg('Evidence captured. Payout +$100.', id); }
  }

  // What a player said, as recognized on their own machine. vol: 'whisper' | 'normal' | 'shout'.
  say(id, text, vol) {
    const p = this.players[id];
    if (!p || this.phase !== 'play') return;
    this.ensureWords();
    collectCrewWords(text, this.crew);
    if (tokens(text).length >= 3) { this.parrot.push(text); if (this.parrot.length > 12) this.parrot.shift(); }

    // Emergency: everyone shouts the line.
    if (this.emergency && score(text, this.emergency.line) >= PASS) {
      if (vol === 'shout') { this.emergency.done.add(id); this.msg(`${p.name}: LOUD ENOUGH.`); }
      else this.msg(`${p.name}: louder.`, id);
      return;
    }

    const step = this.step;
    // Step 3 is the one time you say his name on purpose: his full name, with everyone in the circle.
    if (step === 3 && !p.down && score(text, fullName(this.ghostName)) >= CALL_PASS) {
      if (this.allInCircle()) return this.callIn(p);
      this.msg('Not everyone was in the circle. He came anyway, just not where you wanted.');
      return this.summon(p);
    }
    const slipped = !p.down && step !== 4 && saysName(text, this.ghostName.first);
    if (slipped) this.summon(p);
    if (!p.down && this.spokenAction(p, text)) return;

    if (step === 1) {
      const s = score(text, this.whisper.text);
      if (s >= PASS) {
        if (dist(p, CIRCLE) > CIRCLE.r) return this.msg('You have to stand in the circle.', id);
        if (vol !== 'whisper') { this.ghostSay(this.voice.loudWhisper); return this.rage(COST.loudWhisper, `${p.name} whispered at full volume. He heard that.`); }
        this.whisperDone.add(id);
        this.msg(`${p.name} whispered it right.`);
        if (this.step === 2) { this.ensureWords(); this.emit('chime'); }
        return;
      }
      if (s >= NEAR) return this.mishear(p, text);
    }
    if (step === 2) {
      const want = this.lines[this.relayIdx].text;
      const s = score(text, want);
      if (s >= PASS) {
        if (this.alive().length > 1 && this.relayLast === id) return this.rage(COST.order, `${p.name} said two lines in a row. Pass it on.`);
        this.relayIdx++; this.relayLast = id;
        this.emit('chime');
        if (this.step === 3) this.ensureWords();
        return;
      }
      for (let i = this.relayIdx + 1; i < this.lines.length; i++)
        if (score(text, this.lines[i].text) >= PASS) return this.rage(COST.order, `${p.name} skipped ahead. Line ${this.relayIdx + 1} comes first.`);
      if (s >= NEAR) return this.mishear(p, text);
    }
    if (step === 4) {
      const s = score(text, this.evict.text);
      if (s >= PASS) return this.win();
      if (s >= NEAR) return this.mishear(p, text);
    }

    // Not ritual talk: he might answer it.
    const kind = !slipped && this.t >= this.nextReply && replyKind(text);
    if (kind) { this.nextReply = this.t + 6; this.ghostSay(this.voice.replies[kind]); }
  }

  mishear(p, text) {
    this.stats.mishears.push(text);
    this.emit('heard', { to: p.id, text });
    this.rage(COST.mishear);
  }

  // Said his name by accident. Each slip in a round is worse than the last.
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
    if (n === 3) {
      const tiles = lootTiles().filter((tl) => dist(tl, p) > 8);
      const far = tiles.length ? pick(this.R, tiles) : g;
      Object.assign(g, { mode: 'chase', target: p.id, until: this.t + CHASE_TIME, x: far.x, z: far.z });
    }
    this.emit('summon', { id: p.id, name: p.name, word: this.ghostName.first, first, n,
      text: fillLine(pick(this.R, this.voice.summon[n - 1]), { name: p.name }) });
  }

  callIn(p) {
    Object.assign(this.ghost, { mode: 'held', x: CIRCLE.x, z: CIRCLE.z, until: this.t + HOLD_TIME, caller: p.id });
    this.ensureWords();
    this.emit('called', { name: p.name });
    this.ghostSay(this.voice.called);
    this.msg(`${p.name} called him in. He's in the circle. Read the last line, fast.`);
  }

  win() {
    this.ghostSay(this.voice.evicted); // last words
    this.phase = 'won';
    for (const p of Object.values(this.players)) this.dropAll(p);
    this.emit('won');
  }
  lose(why, reason) { this.phase = 'lost'; this.why = why; this.emit('lost', { why, reason }); }

  payout() {
    const time = Math.max(0, Math.round((ROUND_TIME - this.t) * 0.5));
    const rows = [
      ['Eviction fee', this.phase === 'won' ? 300 : 0],
      ['Ghost photos', this.stats.photos * 100],
      ['Speed bonus', this.phase === 'won' ? time : 0],
      ['Property damage', -this.peakLevel * 50],
    ];
    return { rows, total: Math.max(0, rows.reduce((a, r) => a + r[1], 0)) };
  }

  // --- tick ---
  update(dt) {
    if (this.phase !== 'play') return this.flush();
    this.t += dt;
    this.ensureWords();
    const lvl = this.level, g = this.ghost, R = this.R;
    this.anger = Math.max(0, this.anger - DECAY * dt); // after reading the level, so 100 can trigger the emergency

    // Level 2: knock a placed offering off its symbol; parrot what someone said earlier.
    if (lvl >= 2 && this.t > this.nextKnock && this.step === 0) {
      this.nextKnock = this.t + 40 + R() * 10;
      const placed = this.items.filter((it) => it.spot !== null);
      if (placed.length) {
        const it = pick(R, placed), tile = pick(R, lootTiles());
        Object.assign(it, { spot: null, x: tile.x, z: tile.z });
        this.emit('knock', { x: CIRCLE.x, z: CIRCLE.z });
      }
    }
    if (lvl >= 2 && this.parrot.length && this.t > this.nextParrot) {
      this.nextParrot = this.t + 18 + R() * 10;
      this.emit('parrot', { text: pick(R, this.parrot) });
    }

    // Level 4: emergency shout.
    if (lvl >= 4 && !this.emergency && g.mode !== 'held') {
      this.emergency = { line: makeShout(R), until: this.t + 20, done: new Set() };
      this.emit('emergency', { line: this.emergency.line });
    }
    if (this.emergency) {
      const need = this.alive();
      if (need.length && need.every((p) => this.emergency.done.has(p.id))) {
        this.emergency = null; this.anger = 60;
        this.msg('He backed off. For now.');
      } else if (this.t > this.emergency.until) {
        for (const p of Object.values(this.players)) p.down = true;
        this.emergency = null;
      }
    }

    // Ghost.
    const alive = this.alive();
    if (g.mode === 'held' && this.t > g.until) {
      const caller = this.players[g.caller];
      this.rage(COST.brokeFree, 'Too slow. He broke out of the circle. Call him in again.');
      // Reappear a few rooms away first: chasing from inside the circle would down the caller instantly.
      const far = lootTiles().filter((tl) => dist(tl, CIRCLE) > 10);
      const f = far.length ? pick(R, far) : g;
      Object.assign(g, { mode: 'chase', target: caller && !caller.down ? caller.id : alive[0]?.id, until: this.t + CHASE_TIME, x: f.x, z: f.z });
      this.emit('broke');
      this.ghostSay(this.voice.broke);
    }
    if (g.mode === 'held') {
      g.x = CIRCLE.x; g.z = CIRCLE.z;
    } else {
      // He only goes after people inside the house, and can't find you in a closet unless you're loud.
      const findable = (q) => !q.down && inHouse(q) && (q.hidden < 0 || q.loud > QUIET);
      const prey = alive.filter(findable);
      // Someone ran out of sanity: he hunts the most rattled person in the house.
      const broken = prey.filter((q) => q.sanity <= 0);
      if (broken.length && g.mode !== 'chase' && g.mode !== 'hunt' && this.t > this.nextSanityHunt) {
        const victim = broken.reduce((a, b) => (b.sanity < a.sanity ? b : a));
        const tiles = lootTiles().filter((tl) => dist(tl, victim) > 8);
        const far = tiles.length ? pick(R, tiles) : g;
        Object.assign(g, { mode: 'chase', target: victim.id, until: this.t + SANITY.huntTime, x: far.x, z: far.z });
        this.nextSanityHunt = this.t + SANITY.huntCooldown;
        this.emit('hunt'); this.startle(8);
        this.msg(`${victim.name} is losing it. He can smell it.`);
      }
      let target;
      const chased = this.players[g.target];
      if (g.mode === 'chase' && this.t < g.until && chased && findable(chased)) target = chased;
      else if (lvl >= 3 && prey.length) target = prey.reduce((a, b) => (b.loud > a.loud + 0.05 ? b : a.loud > b.loud + 0.05 ? a : dist(b, g) < dist(a, g) ? b : a));
      if (g.mode === 'chase' && chased && !findable(chased) && this.t < g.until && !chased.down)
        this.msg(chased.hidden >= 0 ? `He lost ${chased.name}. Stay quiet in there.` : `${chased.name} made it out. He won't leave the house.`);
      if (target) {
        if (g.mode !== 'chase' && g.mode !== 'hunt') { this.emit('hunt'); this.startle(8); }
        if (g.mode !== 'chase' || this.t >= g.until) g.mode = 'hunt';
        g.target = target.id;
        const d = Math.max(0.001, dist(g, target)), sp = 2.1 + Math.max(0, lvl - 3) * 0.6;
        if (this.t > this.nextTaunt) { this.nextTaunt = this.t + 5 + R() * 3; if (R() >= 0.4 || !this.waiverTaunt(target)) this.ghostSay(this.voice.chase); }
        g.x += (target.x - g.x) / d * Math.min(d, sp * dt);
        g.z += (target.z - g.z) / d * Math.min(d, sp * dt);
        if (d < 0.8) {
          if (target.hidden >= 0) { const c = CLOSETS[target.hidden]; Object.assign(target, { hidden: -1, x: c.fx, z: c.fz }); this.emit('closet', { id: target.id, c: c.id, out: true }); }
          target.down = true; this.stats.downs++;
          this.dropAll(target);
          this.anger = Math.max(0, this.anger - 15);
          this.msg(`${target.name} got got.`);
          this.ghostSay(this.voice.caught);
          const far = pick(R, lootTiles());
          Object.assign(g, { x: far.x, z: far.z, mode: 'lurk' });
        }
      } else if (g.mode === 'hunt' || g.mode === 'chase' || (g.mode === 'summoned' && this.t > g.until)) g.mode = 'lurk';
    }
    g.vis = g.mode === 'lurk' ? 0 : 1;
    this.spot();

    // Sanity.
    for (const p of alive) {
      if (inVan(p)) { p.sanity = Math.min(100, p.sanity + SANITY.van * dt); continue; }
      if (!inHouse(p)) continue;
      const alone = !alive.some((q) => q !== p && dist(q, p) < 4);
      const lit = this.activeItem(p)?.kind === 'flashlight' && this.t > this.blackoutUntil;
      let d = SANITY.drain * (alone ? SANITY.alone : 1) * (lit ? 1 : SANITY.dark) * (1 + lvl * 0.25);
      if (g.vis && dist(g, p) < 6) d += SANITY.nearGhost;
      p.sanity = Math.max(0, p.sanity - d * dt);
    }

    if (Object.keys(this.players).length && !alive.length) this.lose('Everyone got got.');
    if (this.t > ROUND_TIME) this.lose('Ding dong. The buyers walked in. He was in the kitchen, making eye contact.', 'buyers');
    return this.flush();
  }
  // Mark items that are in someone's flashlight: close, in front of them, no wall between.
  spot() {
    for (const p of this.alive()) for (const it of this.items) {
      if (this.seen.has(it.id) || it.inBook) continue;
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
      t: Math.round(this.t * 10) / 10, phase: this.phase, anger: Math.round(this.anger), step: this.step,
      deeds: this.deeds, nameKnown: this.nameKnown, relayIdx: this.relayIdx, whisperDone: [...this.whisperDone],
      whisper: this.whisper?.text, lines: this.lines?.map((l) => l.text), evict: this.evict?.text,
      crewWords: [this.whisper, ...(this.lines || []), this.evict].flatMap((l) => l?.fromCrew || []),
      held: g.mode === 'held' ? Math.ceil(g.until - this.t) : 0, seen: [...this.seen],
      emergency: this.emergency && { line: this.emergency.line, left: Math.ceil(this.emergency.until - this.t), done: [...this.emergency.done] },
      ghost: { x: +g.x.toFixed(2), z: +g.z.toFixed(2), vis: g.vis, mode: g.mode },
      doors: [...this.open], blackout: this.t < this.blackoutUntil,
      players: Object.values(this.players).map((p) => ({ id: p.id, name: p.name, look: p.look, sanity: Math.round(p.sanity),
        inv: p.inv, active: p.active, hidden: p.hidden, radio: p.radio, x: +p.x.toFixed(2), z: +p.z.toFixed(2), ry: +p.ry.toFixed(2), down: p.down })),
      items: this.items.map((it) => ({ id: it.id, holder: it.holder, spot: it.spot, inBook: !!it.inBook, x: +it.x.toFixed(2), z: +it.z.toFixed(2) })),
    };
  }
  // Sent once per round: everything that doesn't change.
  config() {
    return {
      seed: this.seed, ghostName: this.ghostName, full: fullName(this.ghostName),
      waiverQuote: this.waiverQuote(),
      crew: Object.values(this.players).map((p) => ({ name: p.name, look: p.look })),
      wanted: this.wanted, items: this.items.map(({ id, kind, label, half }) => ({ id, kind, label, half })),
    };
  }
}

