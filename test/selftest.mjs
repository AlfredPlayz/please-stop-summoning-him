// node test/selftest.mjs — checks the word matching and full rounds of game logic.
import assert from 'node:assert/strict';
import { cleanWord, score, saysName, wordEq, PASS, NEAR, rng, makeRelay, tokens, collectCrewWords,
  NOUN, ADJ, PLURAL, VERB, FILLERS, fullName } from '../src/words.js';
import { Game, offerLine, SANITY, QUIET } from '../src/game.js';
import { PERSONAS, replyKind } from '../src/ghostlines.js';
import { SPOTS, BOOK, CIRCLE, blocked, lootTiles, SPAWN, SYMBOLS, DOORS, CLOSETS, FRONT_DOOR, inVan, inHouse } from '../src/layout.js';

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

// Lines vary a lot: 20 rounds of relay lines are nearly all different.
const seen = new Set();
for (let s = 0; s < 20; s++) for (const l of makeRelay(rng(s), 3, {})) seen.add(l.text);
assert.ok(seen.size >= 58, `only ${seen.size} distinct lines`);

// Crew words come back: what players said shows up in later lines.
const crew = collectCrewWords('this house has a creepy toaster and a soggy sandwich', {});
assert.deepEqual(crew.noun.sort(), ['sandwich', 'toaster']);
const echo = makeRelay(rng(1), 6, crew);
assert.ok(echo.some((l) => l.fromCrew.length), 'some crew words echoed');

// Layout sanity.
assert.ok(!blocked(SPAWN.x, SPAWN.z));
for (const s of SPOTS) assert.ok(!blocked(s.x, s.z));
assert.ok(lootTiles().length > 40);

// A full round, played perfectly by two players.
const g = new Game(1234, ['A', 'B']);
const P = g.players;
const goTo = (id, pt) => { P[id].x = pt.x; P[id].z = pt.z; };
g.update(0.1);
assert.equal(g.whisper, null, 'whisper page not written yet');
for (const it of g.items.filter((i) => i.kind === 'deed')) { goTo('A', it); g.use('A'); goTo('A', BOOK); g.use('A'); }
g.wanted.forEach((id, s) => { goTo('A', g.items[id]); g.use('A'); goTo('A', SPOTS[s]); g.use('A'); assert.equal(g.items[id].spot, null, 'E alone does not place'); g.say('A', offerLine(SYMBOLS[s], g.items[id].label), 'normal'); });
assert.equal(g.step, 1);
g.update(0.1);
assert.ok(g.whisper && !g.lines);

goTo('A', CIRCLE); goTo('B', CIRCLE);
const before = g.anger;
g.say('A', g.whisper.text, 'normal');
assert.ok(g.anger > before && g.whisperDone.size === 0, 'loud whisper is punished');
g.say('A', g.whisper.text, 'whisper'); g.say('B', g.whisper.text, 'whisper');
assert.equal(g.step, 2);
assert.ok(g.lines.length === 3 && g.lines.every((l) => !saysName(l.text, g.ghostName.first)));

g.say('A', g.lines[0].text, 'normal');
const angry = g.anger;
g.say('A', g.lines[1].text, 'normal');
assert.ok(g.anger > angry && g.relayIdx === 1, 'two lines in a row is punished');
g.say('B', g.lines[1].text, 'normal');
g.say('A', g.lines[2].text, 'normal');
assert.equal(g.step, 3);

// Calling him in with someone outside the circle counts as an accidental summon.
goTo('B', SPAWN);
g.say('A', fullName(g.ghostName), 'normal');
assert.equal(g.step, 3); assert.equal(g.stats.summons, 1);
goTo('B', CIRCLE);
g.say('A', fullName(g.ghostName), 'normal');
assert.equal(g.step, 4, 'everyone in the circle: he is held');
assert.equal(g.stats.summons, 1, 'calling him on purpose is not a summon');
g.update(0.1);
assert.ok(g.evict);
g.say('B', g.evict.text, 'normal');
assert.equal(g.phase, 'won');
assert.ok(g.payout().total > 0);

// Too slow to evict: he breaks free and chases the caller.
const k = new Game(77, ['A']);
k.deeds = 2; k.wanted.forEach((id, s) => Object.assign(k.items[id], { spot: s }));
k.whisperDone.add('A'); k.update(0.1); k.relayIdx = k.lines.length; k.update(0.1);
k.players.A.x = CIRCLE.x; k.players.A.z = CIRCLE.z;
k.say('A', fullName(k.ghostName), 'normal');
assert.equal(k.ghost.mode, 'held');
for (let i = 0; i < 205; i++) k.update(0.1);
assert.equal(k.ghost.mode, 'chase'); assert.equal(k.step, 3);

// Accidental summons escalate: appears, then blackout, then chases the speaker.
const e = new Game(5, ['A', 'B']);
const name = e.ghostName.first;
e.say('A', `I ${name} love it`, 'normal');
assert.equal(e.ghost.mode, 'summoned');
let ev = e.flush().find((x) => x.type === 'summon'); assert.equal(ev.n, 1);
e.say('B', `${name} no`, 'normal');
ev = e.flush().find((x) => x.type === 'summon'); assert.equal(ev.n, 2);
e.say('B', `${name} again`, 'normal');
assert.equal(e.ghost.mode, 'chase'); assert.equal(e.ghost.target, 'B');
assert.equal(e.anger, 15 + 20 + 25);

// Wrong offering spot throws it away and angers him.
const h = new Game(99, ['A']);
const wrong = h.wanted[1];
h.players.A.x = h.items[wrong].x; h.players.A.z = h.items[wrong].z; h.use('A');
h.players.A.x = SPOTS[0].x; h.players.A.z = SPOTS[0].z; h.say('A', offerLine(SYMBOLS[0], h.items[wrong].label), 'normal');
assert.equal(h.items[wrong].spot, null);
assert.equal(h.anger, 15);

// Full anger: emergency, then the crew is wiped if nobody shouts.
h.anger = 100; h.update(0.1);
assert.ok(h.emergency);
for (let i = 0; i < 250 && h.phase === 'play'; i++) h.update(0.1);
assert.equal(h.phase, 'lost');

// Ghost personalities: every persona has every kind of line, and replies fire on keywords.
const kinds = ['summon', 'chase', 'caught', 'called', 'broke', 'evicted', 'wrongSpot', 'loudWhisper'];
for (const [name, p] of Object.entries(PERSONAS)) {
  for (const k of kinds) assert.ok(p[k]?.length, `${name}.${k}`);
  assert.equal(p.summon.length, 3, `${name} has 3 summon tiers`);
  for (const k of ['dontKill', 'myMan', 'scared', 'whoThere', 'love', 'help', 'whatWas', 'ghost', 'hello', 'sorry']) assert.ok(p.replies[k]?.length, `${name}.replies.${k}`);
}
assert.equal(replyKind("that's my man right there"), 'myMan');
assert.equal(replyKind('please dont kill me'), 'dontKill');
assert.equal(replyKind('nice kitchen'), null);
assert.equal(replyKind('who is there'), 'whoThere'); assert.equal(replyKind("who's that"), 'whoThere');
const r = new Game(11, ['A']);
r.ghostName.first = 'literally'; // make sure the test sentence isn't his name
r.say('A', "that's my man", 'normal');
assert.ok(r.flush().some((x) => x.type === 'ghostSay'), 'he answers');
r.say('A', 'who is there', 'normal');
assert.ok(!r.flush().some((x) => x.type === 'ghostSay'), 'replies have a cooldown');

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
assert.ok(wv.crew.noun.includes('spiders') && wv.crew.adj.includes('sleepy'), 'known adjectives go to adjective slots');
const bad = new Game(8, ['A'], { A: { words: ['fuck', 'shit'] } });
assert.deepEqual(bad.forms.A, [], 'host re-checks the waiver');
assert.equal(new Game(8, ['A'], { A: 'junk' }).forms.A.length, 0, 'malformed form ignored');
let used = 0;
for (let sd = 0; sd < 30; sd++) {
  const x = new Game(sd, ['A'], { A: { words: ['takis', 'spiders', 'laptop', 'sleepy'] } });
  x.deeds = 2; x.wanted.forEach((id, s) => Object.assign(x.items[id], { spot: s })); x.update(0.1);
  x.whisperDone.add('A'); x.update(0.1);
  const all = [x.whisper.text, ...x.lines.map((l) => l.text), ...x.ghostName.sur].join(' ');
  if (/takis|spiders|laptop|sleepy/.test(all)) used++;
}
assert.ok(used >= 25, `waiver words used in only ${used}/30 rounds`);
wv.players.A.name = 'Alex';
assert.ok(wv.waiverTaunt(wv.players.A));
assert.ok(/takis|spiders|sleepy/.test(wv.flush().find((e) => e.type === 'ghostSay').text), 'roast uses their word');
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
assert.ok(vg.items.filter((i) => i.kind !== 'deed' && i.kind !== 'offering').every(inVan), 'gear starts in the van');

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
Object.assign(sa, { x: CIRCLE.x, z: CIRCLE.z - 2.5 }); Object.assign(sb, { x: SPAWN.x, z: SPAWN.z });
sa.sanity = sb.sanity = 50;
for (let i = 0; i < 100; i++) sg.update(0.1);
const darkLoss = 50 - sa.sanity;
assert.ok(darkLoss > 2 && sb.sanity > 55, 'house drains, van restores');
const fl = sg.items.find((i) => i.kind === 'flashlight'); sg.give(sa, fl); sa.sanity = 50;
for (let i = 0; i < 100; i++) sg.update(0.1);
assert.ok(50 - sa.sanity < darkLoss, 'a flashlight in hand slows the drain');

// Out of sanity: he hunts that player. The van is safe; so is a closet, if you keep quiet.
const hg = new Game(7, ['A']), ha = hg.players.A;
Object.assign(ha, { x: CIRCLE.x, z: CIRCLE.z - 2.5, sanity: 0 }); hg.t = 31;
const hev = hg.update(0.1);
assert.equal(hg.ghost.mode, 'chase'); assert.equal(hg.ghost.target, 'A');
assert.ok(hev.some((e) => e.type === 'hunt'));
const c0 = CLOSETS[0]; Object.assign(ha, { x: c0.fx, z: c0.fz }); hg.use('A');
assert.equal(ha.hidden, 0);
ha.loud = 0.2; Object.assign(hg.ghost, { x: c0.x + 0.5, z: c0.z, mode: 'chase', target: 'A', until: hg.t + 10 });
for (let i = 0; i < 20; i++) hg.update(0.1);
assert.ok(!ha.down, 'quiet in a closet: safe'); assert.notEqual(hg.ghost.mode, 'chase');
ha.loud = QUIET + 0.5; Object.assign(hg.ghost, { x: c0.x + 1.5, z: c0.z, mode: 'chase', target: 'A', until: hg.t + 10 });
for (let i = 0; i < 20; i++) hg.update(0.1);
assert.ok(ha.down && ha.hidden === -1, 'loud in a closet: found');
const vg2 = new Game(8, ['A']); vg2.anger = 80; vg2.players.A.loud = 2;
vg2.update(0.1); assert.notEqual(vg2.ghost.mode, 'hunt', 'he never hunts someone in the van');

console.log('selftest ok');
