// node test/selftest.mjs — checks the word matching and full rounds of game logic.
import assert from 'node:assert/strict';
import { cleanWord, score, saysName, wordEq, PASS, NEAR, tokens, NOUN, ADJ, PLURAL, VERB, FILLERS } from '../src/words.js';
import { Game, SANITY, QUIET, TYPES, EVIDENCE, DECOR } from '../src/game.js';
import { PERSONAS, replyKind, boxKind } from '../src/ghostlines.js';
import { CIRCLE, blocked, lootTiles, SPAWN, DOORS, CLOSETS, FRONT_DOOR, inVan, inHouse, tileAt } from '../src/layout.js';

// Word lists: big, no duplicates, and never containing a possible first name.
assert.ok(NOUN.length > 200 && ADJ.length > 100 && PLURAL.length > 50 && VERB.length > 40);
for (const list of [NOUN, ADJ, PLURAL, VERB]) for (const f of FILLERS) assert.ok(!list.includes(f), f);
assert.equal(new Set(NOUN).size, NOUN.length, 'duplicate noun');

// Matching is forgiving but not random.
assert.ok(score('by the soggy pickle and the purple waffle we banish the', 'by the soggy pickle and the purple waffle we banish thee') >= PASS);
assert.ok(score('by the soggy pickle and the purple waffle we vanish thee', 'by the soggy pickle and the purple waffle we banish thee') >= PASS);
assert.ok(score('pizza', 'by the soggy pickle and the purple waffle we banish thee') < NEAR);
assert.ok(score('7 sticky spoons refund the kettle of this house', 'seven sticky spoons refund the kettle of this house') >= PASS);
assert.ok(saysName('I literally just got here', 'literally'));
assert.ok(!saysName('I just got here', 'literally'));
assert.ok(saysName('OK guys come here', 'okay'), 'recognizer spells okay as OK');
assert.ok(saysName('wait for me', 'wait'));
assert.ok(!saysName('the waiter is here', 'wait'), 'short names need an exact hit');
assert.ok(wordEq('anyways', 'anyway') && !wordEq('cat', 'hat'));
assert.equal(tokens('Pickle-Lantern!').join(' '), 'pickle lantern');


// Layout sanity.
assert.ok(!blocked(SPAWN.x, SPAWN.z));
assert.ok(!blocked(CIRCLE.x, CIRCLE.z));
assert.ok(lootTiles().length > 40);

// Ghost types: 3 of the 5 evidence each, no two types alike; footprint types have a foot size.
const combos = new Set();
for (const [k, t] of Object.entries(TYPES)) {
  assert.equal(new Set(t.ev).size, 3, k); assert.ok(t.ev.every((e) => EVIDENCE[e]), k);
  combos.add([...t.ev].sort().join()); if (t.ev.includes('prints')) assert.ok(t.foot > 0, k);
}
assert.equal(combos.size, Object.keys(TYPES).length, 'every type has its own evidence set');
const asType = (seed, type, ids = ['A']) => { const x = new Game(seed, ids); x.type = type; x.temps[x.room] = x.has('cold') ? -1 : 8; return x; };
const inRoom = (x, p) => Object.assign(p, { x: x.home[0].x, z: x.home[0].z });
const hold = (x, p, kind) => { const it = x.items.find((i) => i.kind === kind); x.give(p, it); return it; };

// Thermometer: his room is freezing only for cold types.
for (let sd = 0; sd < 20; sd++) { const x = new Game(sd, ['A']); assert.equal(x.temps[x.room] < 0, x.has('cold'), `seed ${sd}`); }

// Spirit box: answers simple questions near him, only for box types. Asking his name makes it say it.
assert.equal(boxKind('where are you'), 'where'); assert.equal(boxKind("what's your name"), 'name'); assert.equal(boxKind('nice kitchen'), null);
for (const type of ['moaner', 'peeper']) {
  const x = asType(2, type), A = x.players.A; x.ghostName.first = 'literally';
  hold(x, A, 'box'); inRoom(x, A); Object.assign(x.ghost, { x: A.x, z: A.z });
  let ok = 0;
  for (let i = 0; i < 12; i++) { x.t += 4; x.say('A', 'where are you', 'normal'); ok += x.flush().filter((e) => e.type === 'box' && e.ok).length; }
  assert.equal(ok > 0, type === 'moaner', `${type} spirit box`);
}
const nb = asType(2, 'moaner'), NA = nb.players.A; nb.ghostName.first = 'literally';
hold(nb, NA, 'box'); inRoom(nb, NA); Object.assign(nb.ghost, { x: NA.x, z: NA.z });
for (let i = 0; i < 12 && !nb.stats.summons; i++) { nb.t += 4; nb.say('A', "what's your name", 'normal'); }
assert.ok(nb.stats.summons === 1 && nb.nameKnown, 'the spirit box saying his name summons him');

// Flour: footprints only for print types. The ruler measures a footprint for real.
for (const type of ['snacker', 'sulker']) {
  const x = asType(3, type), A = x.players.A;
  hold(x, A, 'flour'); inRoom(x, A); x.useGear('A');
  Object.assign(x.ghost, { x: x.flour[0].x, z: x.flour[0].z }); x.update(0.1);
  assert.equal(x.flour[0].prints, type === 'snacker', `${type} prints`);
  if (type === 'snacker') {
    x.drop('A'); hold(x, A, 'ruler'); x.useGear('A');
    assert.ok(x.flush().some((e) => e.type === 'msg' && e.text.includes('14 in')), 'ruler reads the foot size');
  }
}
// Toy camera: an invisible photo type still shows up as a smudge in front of you.
for (const type of ['peeper', 'moaner']) {
  const x = asType(4, type), A = x.players.A;
  hold(x, A, 'camera'); inRoom(x, A); A.ry = 0; Object.assign(x.ghost, { x: A.x, z: A.z - 1.5, vis: 0 });
  if (blocked(A.x, A.z - 1.5)) continue;
  x.useGear('A');
  assert.equal(x.flush().some((e) => e.type === 'photoGhost'), type === 'peeper', `${type} photo`);
}

// Journal: only from the van.
const j = new Game(5, ['A']);
j.journalEv('A', 'cold', true); assert.ok(j.journal.ev.has('cold'));
j.journalType('A', 'moaner'); assert.equal(j.journal.type, 'moaner');
Object.assign(j.players.A, { x: CIRCLE.x, z: CIRCLE.z }); j.journalType('A', 'sulker');
assert.equal(j.journal.type, 'moaner', 'no journal outside the van');

// Eviction: junk in the circle lures him; the vac on the right setting wins, the wrong one starts a hunt.
function lureAndVac(type, pickType) {
  const x = asType(6, type, ['A', 'B']), A = x.players.A, B = x.players.B;
  if (pickType) x.journal.type = pickType;
  const bait = x.items.find((i) => i.kind === 'offering'); Object.assign(bait, { x: CIRCLE.x, z: CIRCLE.z });
  hold(x, A, 'vac'); Object.assign(A, { x: CIRCLE.x + 2, z: CIRCLE.z });
  for (let i = 0; i < 400 && !x.ghost.until; i++) x.update(0.1);
  assert.ok(x.ghost.mode === 'lured' && x.ghost.vis, 'he came for the junk');
  x.vac('A', true);
  for (let i = 0; i < 40 && x.phase === 'play' && x.ghost.mode === 'lured'; i++) x.update(0.1);
  return x;
}
assert.equal(lureAndVac('sulker', 'sulker').phase, 'won');
const wrongV = lureAndVac('sulker', 'moaner');
assert.ok(wrongV.phase === 'play' && wrongV.ghost.mode === 'chase' && wrongV.stats.wrong === 1, 'wrong type: instant hunt');
const noType = lureAndVac('sulker', null);
assert.ok(noType.phase === 'play' && noType.ghost.mode === 'lured', 'no type picked: the vac does nothing');
assert.ok(lureAndVac('moaner', 'moaner').payout().total > 0);

// Accidental summons escalate: appears, then blackout, then chases the speaker.
const e = new Game(5, ['A', 'B']);
const name = e.ghostName.first;
Object.assign(e.players.A, { x: CIRCLE.x, z: CIRCLE.z }); Object.assign(e.players.B, { x: CIRCLE.x, z: CIRCLE.z - 1 });
e.say('A', `I ${name} love it`, 'normal');
assert.equal(e.ghost.mode, 'summoned');
let ev = e.flush().find((x) => x.type === 'summon'); assert.equal(ev.n, 1);
e.say('B', `${name} no`, 'normal');
ev = e.flush().find((x) => x.type === 'summon'); assert.equal(ev.n, 2);
e.say('B', `${name} again`, 'normal');
assert.equal(e.ghost.mode, 'chase'); assert.equal(e.ghost.target, 'B');
assert.equal(e.anger, 15 + 20 + 25);

// Intro skip is a vote: more than half.
const sv = new Game(1, ['A', 'B', 'C']);
sv.skip('A'); assert.ok(!sv.flush().some((x) => x.type === 'skipIntro'));
sv.skip('A'); sv.skip('B'); assert.ok(sv.flush().some((x) => x.type === 'skipIntro'));
const solo = new Game(1, ['A']); solo.skip('A'); assert.ok(solo.flush().some((x) => x.type === 'skipIntro'));

// Ghost personalities: every persona has every kind of line, and replies fire on keywords.
for (const [name, p] of Object.entries(PERSONAS)) {
  for (const k of ['summon', 'caught', 'evicted', 'wrongVac']) assert.ok(p[k]?.length, `${name}.${k}`);
  assert.equal(p.summon.length, 3, `${name} has 3 summon tiers`);
  for (const k of ['dontKill', 'myMan', 'scared', 'whoThere', 'love', 'help', 'whatWas', 'ghost', 'hello', 'sorry']) assert.ok(p.replies[k]?.length, `${name}.replies.${k}`);
}
assert.equal(replyKind("that's my man right there"), 'myMan');
assert.equal(replyKind('please dont kill me'), 'dontKill');
assert.equal(replyKind('nice kitchen'), null);
const r = new Game(11, ['A']);
r.ghostName.first = 'literally'; // make sure the test sentence isn't his name
r.say('A', "that's my man", 'normal');
assert.ok(r.flush().some((x) => x.type === 'ghostSay'), 'he answers');
r.say('A', 'who is there', 'normal');
assert.ok(!r.flush().some((x) => x.type === 'ghostSay'), 'replies have a cooldown');
for (let i = 0; i < 600; i++) r.update(0.1);
assert.ok(!r.flush().some((x) => x.type === 'ghostSay'), 'he never talks unprompted');

// Items get spotted only in the flashlight beam with no wall between.
const v = new Game(3, ['A']);
const it = v.items[0];
Object.assign(v.players.A, { x: it.x, z: it.z + 3, ry: 0 }); // 3m south, facing north (-z)
if (!blocked(it.x, it.z + 3)) { v.update(0.1); assert.ok(v.seen.has(it.id), 'seen in the beam'); }
const v2 = new Game(3, ['A']);
Object.assign(v2.players.A, { x: it.x, z: it.z + 3, ry: Math.PI }); // facing away
v2.update(0.1);
assert.ok(!v2.seen.has(it.id), 'not seen behind you');

// Dale's waiver: answers are cleaned, filtered, and show up in the round.
assert.equal(cleanWord('  Pretzels '), 'pretzels');
assert.equal(cleanWord('two words'), null);
assert.equal(cleanWord('sh1t'), null, 'profanity filtered');
assert.equal(cleanWord('literally'), null, 'never one of his possible first names');
assert.equal(cleanWord('x'), null);
const wv = new Game(8, ['A'], { A: { words: ['Takis', 'spiders', 'two words', 'sleepy', 'extra'] } });
assert.deepEqual(wv.forms.A, ['takis', 'spiders', 'sleepy'], 'max 4 words, bad ones dropped');
const bad = new Game(8, ['A'], { A: { words: ['fuck', 'shit'] } });
assert.deepEqual(bad.forms.A, [], 'host re-checks the waiver');
assert.equal(new Game(8, ['A'], { A: 'junk' }).forms.A.length, 0, 'malformed form ignored');
assert.ok(wv.config().waiverQuote.word);

// Player looks from the menu are untrusted: clamped on the host.
const lk = new Game(1, ['A']);
lk.addPlayer('B', 'Bo', { c: 99, h: 4, f: -1, evil: '<script>' });
assert.deepEqual(lk.players.B.look, { c: 1, h: 4, f: 0 });
assert.deepEqual(lk.snapshot().players.find((p) => p.id === 'B').look, { c: 1, h: 4, f: 0 });
assert.equal(lk.config().crew.length, 2);

// The crew starts in the van, outside the house. Gear is in the van; loot never spawns outside.
const vg = new Game(5, ['A', 'B']);
assert.ok(inVan(vg.players.A) && !inHouse(vg.players.A));
assert.ok(lootTiles().every(inHouse));
assert.equal(vg.items.filter((i) => i.kind === 'flashlight').length, 4);
assert.ok(vg.items.filter((i) => i.kind !== 'nametag' && i.kind !== 'offering').every(inVan), 'gear starts in the van');
for (const k of ['thermo', 'emf', 'box', 'camera', 'flour', 'ruler', 'vac']) assert.equal(vg.items.filter((i) => i.kind === k).length, 1, k);

// Two slots: pick up a flashlight and a walkie; a third item won't fit; G drops the active one.
const A = vg.players.A, gear = (k, n = 0) => vg.items.filter((i) => i.kind === k)[n];
const grab = (p, item) => { Object.assign(p, { x: item.x, z: item.z }); vg.use(p.id); };
grab(A, gear('flashlight')); grab(A, gear('walkie'));
assert.deepEqual(A.inv, [gear('flashlight').id, gear('walkie').id]);
assert.equal(A.active, 1, 'the new item goes to hand');
grab(A, gear('flashlight', 1)); assert.equal(gear('flashlight', 1).holder, null, 'hands full');
vg.radio('A', true); assert.ok(A.radio, 'walkie in any slot works');
vg.drop('A'); assert.equal(gear('walkie').holder, null); assert.deepEqual(A.inv, [gear('flashlight').id, null]);
vg.radio('A', true); assert.ok(!A.radio, 'no walkie, no radio');

// Doors: E toggles the nearest one; closed doors block players.
const fd = DOORS[FRONT_DOOR()];
assert.ok(!vg.open.has(fd.id) && blocked(fd.x, fd.z, new Set([fd.id])));
Object.assign(A, { x: fd.x, z: fd.z + 1.6 }); vg.use('A');
assert.ok(vg.open.has(fd.id), 'E opens the front door'); vg.use('A'); assert.ok(!vg.open.has(fd.id), 'and closes it');

// Sanity: drains alone in the dark house, slower with a flashlight in hand, comes back in the van.
const sg = new Game(6, ['A', 'B']), sa = sg.players.A, sb = sg.players.B;
sg.type = 'sulker'; sg.nextQuirk = sg.nextAct = sg.nextCall = sg.nextHunt = 1e9; // keep him out of it
Object.assign(sa, { x: CIRCLE.x, z: CIRCLE.z - 2.5 }); Object.assign(sb, { x: SPAWN.x, z: SPAWN.z });
sa.sanity = sb.sanity = 50;
for (let i = 0; i < 100; i++) sg.update(0.1);
const darkLoss = 50 - sa.sanity;
assert.ok(darkLoss > 2 && sb.sanity > 55, 'house drains, van restores');
const fl = sg.items.find((i) => i.kind === 'flashlight'); sg.give(sa, fl); sa.sanity = 50;
for (let i = 0; i < 100; i++) sg.update(0.1);
assert.ok(50 - sa.sanity < darkLoss, 'a flashlight in hand slows the drain');

// Low sanity: he hunts (the lowest-sanity player in the house). The front door locks.
// The van is safe; so is a closet, if you keep quiet.
const hg = new Game(7, ['A']), ha = hg.players.A;
Object.assign(ha, { x: CIRCLE.x, z: CIRCLE.z - 2.5, sanity: 0 }); hg.t = SANITY.grace + 1;
let hunted = false;
for (let i = 0; i < 600 && !hunted; i++) { ha.sanity = 0; hunted = hg.update(0.1).some((e) => e.type === 'hunt'); }
assert.ok(hunted && hg.ghost.target === 'A', 'low sanity starts a hunt');
assert.ok(hg.locked, 'front door locks during a hunt');
const fdoor = DOORS[FRONT_DOOR()]; const keep = { x: ha.x, z: ha.z };
Object.assign(ha, { x: fdoor.x, z: fdoor.z - 1.6 }); hg.use('A'); assert.ok(!hg.open.has(fdoor.id), 'locked');
Object.assign(ha, keep);
const c0 = CLOSETS[0]; Object.assign(ha, { x: c0.fx, z: c0.fz }); hg.use('A');
assert.equal(ha.hidden, 0);
ha.loud = 0.2; Object.assign(hg.ghost, { x: c0.x + 0.5, z: c0.z, mode: 'chase', target: 'A', until: hg.t + 10 });
for (let i = 0; i < 20; i++) hg.update(0.1);
assert.ok(!ha.down, 'quiet in a closet: safe'); assert.notEqual(hg.ghost.mode, 'chase'); assert.ok(!hg.locked, 'unlocks after');
ha.sanity = 100; ha.loud = QUIET + 0.5; Object.assign(hg.ghost, { x: c0.x + 1.5, z: c0.z, mode: 'chase', target: 'A', until: hg.t + 10 });
for (let i = 0; i < 20; i++) hg.update(0.1);
assert.ok(ha.down && ha.hidden === -1, 'loud in a closet: found');
const vg2 = new Game(8, ['A']); vg2.anger = 80; vg2.players.A.loud = 2; vg2.t = 100;
for (let i = 0; i < 100; i++) vg2.update(0.1);
assert.notEqual(vg2.ghost.mode, 'chase', 'he never hunts someone in the van');

// Dale's iPad: streaming while it stands in the house; chat talks; he shows up on camera = a clip.
const st = new Game(9, ['A']), SA = st.players.A, ipad = st.items.find((i) => i.kind === 'ipad');
assert.ok(inVan(ipad) && !st.streaming, 'iPad starts in the van, off');
Object.assign(ipad, { x: CIRCLE.x, z: CIRCLE.z }); Object.assign(SA, { x: CIRCLE.x + 1, z: CIRCLE.z });
st.nextCall = st.nextHunt = 1e9;
let chats = 0; for (let i = 0; i < 300; i++) chats += st.update(0.1).filter((e) => e.type === 'chat').length;
assert.ok(st.streaming && chats >= 2 && st.snapshot().stream >= 3, 'chat while streaming');
Object.assign(st.ghost, { x: CIRCLE.x, z: CIRCLE.z - 2, mode: 'summoned', until: st.t + 2 }); st.update(0.1);
assert.equal(st.stream.clips, 1, 'he showed up on stream: a clip');
assert.ok(st.payout().rows.find((r) => r[0] === 'Viral clips')[1] === 50);
SA.x = ipad.x; SA.z = ipad.z; st.use('A'); assert.ok(!st.streaming, 'picking it up ends the stream');

// His mom calls: he stops, shows himself, and can be vacuumed anywhere.
const mc = new Game(10, ['A']), MA = mc.players.A; mc.type = 'clatterer'; mc.journal.type = 'clatterer';
mc.nextCall = 0; mc.nextHunt = 1e9; mc.update(0.1);
assert.ok(mc.ghost.mode === 'phone' && mc.ghost.vis, 'on the phone');
const mvac = mc.items.find((i) => i.kind === 'vac'); mc.give(MA, mvac); Object.assign(MA, { x: mc.ghost.x + 1, z: mc.ghost.z }); mc.vac('A', true);
for (let i = 0; i < 35 && mc.phase === 'play'; i++) mc.update(0.1);
assert.equal(mc.phase, 'won', 'vacuumed mid-call');

// Redecorating: each thing once.
const rd = new Game(12, ['A']); rd.t = 100; const decor = new Set();
for (let i = 0; i < 200; i++) { rd.ghost.mode = 'lurk'; rd.interact(); for (const e of rd.flush()) if (e.type === 'decor') { assert.ok(!decor.has(e.k)); decor.add(e.k); } }
assert.equal(decor.size, Object.keys(DECOR).length, 'all redecorations happen eventually, once each');

// Downed: you float around as a petty ghost; teammates revive your body where you fell.
const pg = new Game(13, ['A', 'B']), PA = pg.players.A, PB = pg.players.B;
Object.assign(PA, { x: CIRCLE.x, z: CIRCLE.z }); Object.assign(PB, { x: CIRCLE.x + 3, z: CIRCLE.z });
Object.assign(pg.ghost, { x: PA.x + 0.5, z: PA.z, mode: 'chase', target: 'A', until: pg.t + 5 }); pg.update(0.1);
assert.ok(PA.down && PA.body, 'caught: body stays');
pg.move('A', PA.x + 1, PA.z, 0, 0); assert.equal(PA.x, CIRCLE.x + 1, 'petty ghost moves');
pg.petty('A', 'flick'); assert.ok(pg.flush().some((e) => e.type === 'flick'));
pg.petty('A', 'moan'); assert.ok(!pg.flush().some((e) => e.type === 'moan'), 'petty cooldown');
pg.petty('B', 'flick'); assert.ok(!pg.flush().some((e) => e.type === 'flick'), 'the living can\'t do petty stuff');
Object.assign(PB, { x: PA.body.x + 1, z: PA.body.z }); pg.use('B');
assert.ok(!PA.down && PA.x === CIRCLE.x, 'revived at the body');

// Garage sale upgrades: unknown keys ignored, the vac upgrade is faster, more flour.
const ug = new Game(14, ['A'], {}, ['vac', 'flour2', 'hack', 7]);
assert.deepEqual([...ug.up].sort(), ['flour2', 'vac']); assert.equal(ug.suckTime, 2);
assert.deepEqual(ug.config().upgrades.sort(), ['flour2', 'vac']);

console.log('selftest ok');
