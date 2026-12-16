// node test/selftest.mjs — checks the word matching and full rounds of game logic.
import assert from 'node:assert/strict';
import { cleanWord, score, saysName, wordEq, PASS, NEAR, rng, makeRelay, tokens, collectCrewWords,
  NOUN, ADJ, PLURAL, VERB, FILLERS, fullName } from '../src/words.js';
import { Game, offerLine, STUCK_DOORS } from '../src/game.js';
import { PERSONAS, replyKind } from '../src/ghostlines.js';
import { SPOTS, BOOK, CIRCLE, blocked, lootTiles, SPAWN, SYMBOLS, DOORS } from '../src/layout.js';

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

// Stuck doors: say the sticky-note password next to the door. Far away or wrong words do nothing.
const dg = new Game(5, ['A']);
assert.equal(dg.stuck.size, STUCK_DOORS);
const di = [...dg.stuck][0], door = DOORS[di];
assert.ok(blocked(door.x, door.z, dg.stuck), 'a stuck door blocks players');
assert.ok(!blocked(door.x, door.z, new Set()), 'an open door does not');
dg.players.A.x = SPAWN.x; dg.players.A.z = SPAWN.z;
if (Math.hypot(door.x - SPAWN.x, door.z - SPAWN.z) > 3) { dg.say('A', dg.doorLines[di], 'normal'); assert.ok(dg.stuck.has(di), 'too far away'); }
Object.assign(dg.players.A, { x: door.x, z: door.z + 1 });
dg.say('A', 'banana', 'normal'); assert.ok(dg.stuck.has(di));
dg.say('A', dg.doorLines[di], 'normal');
assert.ok(!dg.stuck.has(di) && dg.flush().some((e) => e.type === 'door' && e.id === di));
assert.equal(dg.anger, 0, 'door talk costs nothing');
assert.ok(dg.config().doorLines.length === DOORS.length && dg.snapshot().stuck.length === STUCK_DOORS - 1);
for (const l of dg.doorLines) assert.ok(!FILLERS.some((f) => tokens(l).includes(f)), 'no door password contains a possible ghost name: ' + l);

console.log('selftest ok');
