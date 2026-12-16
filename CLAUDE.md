# PLEASE STOP SUMMONING HIM

A co-op browser horror comedy for 3–4 friends (works solo for testing). An incompetent
paranormal crew has to evict a ghost from a house that's for sale. The ghost's first name is an
everyday filler word, so saying it out loud summons him. Original game: never copy another
game's name, characters, art or levels.

## Run
- `python3 -m http.server 8765` in this folder, then open http://localhost:8765
  (`.claude/launch.json` → "summoning").
- No build step. Three.js and PeerJS are vendored in `lib/` and loaded with an import map.
- Speech recognition needs Chrome, Edge or Safari. Firefox players press Enter and type their lines.
- Play with headphones; otherwise teammates' voices leak into your mic and speech recognition.

## Online
- Live at https://alfredplayz.github.io/please-stop-summoning-him/ (GitHub Pages, public repo
  AlfredPlayz/please-stop-summoning-him, branch main, root). `git push` updates it in about a minute.
- **Before every push, bump the `?v=` stamps in index.html** (all of them, same value):
  `sed -i '' -E "s/\?v=[0-9]+/?v=$(date +%s)/g" index.html`. Pages lets browsers cache files for
  10 min; without new stamps a player can get new HTML with old JS (that broke the 🎲 button once).
  Every module in src/ (and lib/wordfilter.js) needs an entry in the import map for this to work.
- Commits use the GitHub noreply email (set in this repo's git config), not the personal one.
- Matchmaking uses the free public PeerJS server; no TURN relay yet (user: "not yet"). Add one if a
  friend on strict Wi-Fi can't join.

## Files
- `index.html`: UI overlays (lobby, HUD, book panel, payout screen) and the import map.
- `src/main.js`: render loop, input, HUD, applies the host's state.
- `src/layout.js`: the house tile grid, ritual circle, symbols, furniture, collision. Pure data.
- `src/house.js`: geometry, PS1 textures, props, item models, the ghost and player models.
- `src/words.js`: word lists, name and phrase generators, fuzzy matching, `cleanWord`. Pure, self-tested.
- `lib/wordfilter.js`: slur/profanity filter (`isOffensive`), the `obscenity` library bundled with esbuild.
- `src/game.js`: host-side round state (steps, anger, ghost AI). Pure logic, no Three.js.
- `src/voice.js`: mic level, speech recognition, text-to-speech.
- `src/net.js`: PeerJS rooms, state sync, proximity voice calls.
- `src/ghostlines.js`: ghost personalities (Gen Z, boomer, corporate, theatre kid) and reply triggers.
- `src/minimap.js`: corner minimap.
- `test/selftest.mjs`: `node test/selftest.mjs` runs the logic checks.

## Design pillars (user decisions, 2026-12-15)
- **Easy to understand, hard to execute.** Rules fit on one book page; doing them together is the hard part.
- **Togetherness over secrets.** Info is mostly shared: everyone can read the book, but only
  standing next to it, so the crew huddles. Clues found elsewhere must be carried back to the book.
- **Roles come from items**, not classes: whoever carries something is the one using it.
- **Show, don't tell.** Players learn the name rule by accidentally summoning him.
- **Mistakes make things worse, never instantly fail.** Anger meter with 4 levels.
- **Speech recognition never loses you a round on its own.** A mishear costs a little anger at most,
  and the game prints what it heard ("YOU SAID: squeaky tune"); that's the joke.
- Not every step is spoken. Speaking is the climax; the rest is fetching, placing, standing still.

## Story and pacing (user decisions, 2026-12-15, round 2)
- Each round opens with Dale's phone call (voiced + on-screen text, skippable): cheapest crew,
  13 Maple Court, the owner never moved out, buyers at nine, use the book, "he hates his name".
- In-world clock: 8:50 PM → 9:00 PM (10 min). At 8:58 headlights sweep the house; at 9:00 the
  doorbell rings, the front door opens, the buyers walk in and you lose the listing.
- Book pages unlock in order ("stuck together"), so nobody can recite lines ahead of time.
- No phone calls during the round (removed: the hints were vague). Dale only does the intro.
  All game voices (Dale, ghost) have subtitles.
- While the game itself is speaking, speech recognition results are ignored (speakers → mic loop).
- Mic levels: calibration and each sentence use the 75th-percentile speaking level, not the peak.
  Whisper < 0.45× normal, shout > 1.9× normal.

## Words (round 3 decisions)
- Hand-picked lists in words.js (~250 nouns, ~150 adjectives, ~70 plurals, ~50 verbs) and 16 relay
  templates + whisper/evict/shout templates. Not a downloaded dictionary: rare words get misheard
  and a huge list can't be checked for slurs. Keep every word common, concrete and inoffensive.
- Words the crew says that are in the lists get reused in later ritual lines (about half the slots).
  Pages are written the moment they unlock, so they can echo the crew. The book underlines them.

## The ghost
- Name = random filler or everyday word (literally, okay, sorry, wait, dude, bro, guys…) + a
  two-noun surname ("Pickle-Lantern"). New every round. 'like' is excluded (too constant).
- Saying the first name by accident escalates per round: 1st he appears in front of the speaker,
  2nd all lights die for 6s, 3rd+ he chases the speaker for 10s. He never steals held items (user: too annoying).
- The book only shows the name as blanks with one letter; the first slip reveals it.
- The one time you say it on purpose: step V, everyone inside the circle, someone says his full
  name → he's held in the circle for 20s; step VI: say the evict line before he breaks free.
  Calling with someone outside the circle counts as a slip. Breaking free = he chases the caller.
- At anger level 2+ he parrots things players said earlier, via text-to-speech.

## Round flow (first playable version)
1. Find the two torn halves of the house deed (his surname) and bring them to the book.
2. Put the 3 offerings (random household junk) on the 3 floor symbols, as the book's diagram says.
3. Everyone stands in the circle and whispers the whisper line.
4. Relay invocation: one line each, in order, and no one says two lines in a row (with 2+ players).
5. Call him in by full name, everyone in the circle. 6. Say the evict line while he's held.
7. Evicted → payout screen. Pay is based on time, ghost photos (F) and how angry he got.

## Anger (0–100, 4 levels)
- 25 **Uneasy**: flicker, knocks. 50 **Disturbed**: knocks placed offerings off, parrots you.
- 75 **Hunting**: the ghost chases the loudest player; a touch downs them. A teammate revives them by holding E.
- 100 **You made it worse**: an emergency line everyone must SHOUT within 20s, or the crew is wiped.
- Costs: slips +15/+20/+25, wrong offering spot +15, too loud in the whisper +15, line out of
  order +10, photo flash +5, near-miss mishear +5, he breaks free +25. Decays slowly.

## Ghost personality & minimap (round 4 decisions)
- Each house rolls a personality. He talks (voice + subtitle, labeled '???' until his name is known) when:
  someone slips (roast per slip tier), players say trigger phrases ("that's my man", "don't kill me",
  "who's there"...; 6s cooldown), during chases (taunts every 5–8s), on mistakes, when called in,
  breaking free, downing someone, and last words on eviction (end screen waits 3.5s for them).
- Lines punch up, never down: no slurs or identity jokes. The user's "that's my man" → "that's gay"
  idea was swapped for "ayo?? your MAN? 👀 say less".
- Minimap (bottom right), styled after the user's reference: top-down floor rotating with you, red
  arrow at center, walls black, rooms nobody visited dimmed, crew dots, items once someone's flashlight
  has seen them (host tracks `seen`).

## Waiver, sound, menu, cutscene (round 5 decisions, 2026-12-15)
- **Dale's liability waiver (Form 13-B)** after picking solo/host/join: "write any four words". No
  prompts (user: just let them write whatever). Blanks allowed. `cleanWord` rejects non-words, fillers
  (his possible first names) and anything `isOffensive` flags (the `obscenity` library, MIT, bundled in
  `lib/wordfilter.js`). The client checks for a friendly error; the host's `Game` re-checks everything.
- Waiver words seed the crew word pool from the start (known adjectives fill adjective slots, the rest
  noun slots), may become half his surname, and fuel persona `waiver` roasts ({word}) in ~40% of chase
  taunts. Dale's intro reads one player's word out. The "I will not say his name" box re-checks itself.
- Words are saved in localStorage and pre-filled next time; Enter signs, 🎲 fills random list words
  (user found re-thinking words every time annoying).
- **Sound**: brown-noise air + fridge hum ambience, a sour two-tone that rises with anger, footsteps by
  floor (carpet/tile/wood/concrete), random creaks (more when angry), heartbeat when he's near and
  visible, pickup/drop, page flip at the book, menu boing/click, phone pickup, a scare sting on the
  cutscene peek and when he starts hunting. All synthesized in `voice.js`, no audio files.
- **Menu**: live 3D living room behind it with the ghost by the book, wobbling Impact title with
  blood drips, a rotating splash line, badges, a yard-sign sign-up sheet, and an original kazoo
  tune (`startMenuMusic`, starts on first click because browsers block autoplay).
- **Player looks**: shirt color (8), hat (cap, party hat, beanie, traffic cone, cooking pot, paper
  crown), face (sunglasses, mustache, clown nose), with a spinning preview in the menu. Saved in
  localStorage, sent in `hello`, clamped by `cleanLook` on the host, carried in snapshots.
- **Settings** (menu button, or Esc in a round, detected as losing pointer lock): master, music,
  Dale/ghost voices, teammates' voice chat, mouse sensitivity, invert Y. Saved in localStorage.
  The round doesn't pause (it's co-op).
- **Intro crew**: every player's model goofs off by the front door during Dale's call (spin, hop,
  faceplant, dance, bonking into the door, staring into a corner), one bit each. Solo gets a
  "just you, huh?" line. `__psh.crew([...])` + `__psh.intro(true)` + `__psh.shot('crew')` to check.
- **Title** is drawn on a 200×78 canvas and scaled up pixelated (hard pixels, 4 banded reds with
  Bayer dither, hard shadow, growing pixel drips) so it matches the PS1 render. User liked the
  wobble but said the smooth Impact text didn't fit. A hidden h1 keeps it readable for screen readers.
- Solo/host/join lock after one is picked (double-clicking host used to open extra rooms).
- **Intro cutscene**: letterbox, Dale's pixel caller ID with call timer, one camera shot per line
  (door, OPEN HOUSE sign, hallway, book + the last crew's one shoe, kitchen, front door, ghost
  peeking from the bedroom with a sting). `__psh.shot('peek')` freezes a shot for checking.

## Talking more (round 6 decisions, 2026-12-16)
- Problem (user): a silent crew could fetch everything and only talk at the end. Chosen fix:
  **spoken actions** and environmental stuff, because rooms all looked alike.
- ~~Stuck doors with spoken passwords~~: removed in round 7 (user: the van/walkie system gives enough
  reasons to talk). Doors are plain E open/close doors now.
- **Offerings are spoken**: E at a free symbol only tells you the line; saying `offerLine()`
  ("moon take the casserole") places it. Wrong symbol still costs anger. Deeds still use E.
- **Room identity**: every room has its own wallpaper (wall-face planes per room) and floor
  (checker kitchen, blue-carpet bedroom, cinderblock garage, wood-panel hall, green study, blue-tile
  bath), and Dale's yellow sign over each doorway names the room on the other side ("KITCHEN (chef's
  dream!)") so people can call out where they are.
- Ideas the user passed on for now: silence feeding the ghost, decoy look-alike items, two-person lifts.

## The van, sanity, slots, walkies, closets (round 7 decisions, 2026-12-16; inspired by co-op ghost-hunting games, but cheap)
- **Start in the van** on the street (rows Y yard / R street / X fence below the house in MAP). Rusty
  "SPOOK-AWAY budget ghost removal" van, back doors open, one dying bulb. Dale's intro shows the crew
  goofing off in the van. The front door (F) is a normal door now (DOORS id 8, `FRONT_DOOR()`).
- **Sanity** per player, plus anger (user picked both). Drains in the house (faster alone, without a
  lit flashlight, at higher anger, with the ghost visible nearby), scares take chunks, the van restores
  it. Sanity 0 → he hunts the lowest-sanity player for 15s (40s cooldown). Shown ONLY on the van monitor: no HUD bar, no vignette (user).
- **The busted monitor** in the van (GHOST-O-METER 3000, refurb): his mood + anger graph, last room he
  pinged, everyone's sanity. Goes to static more as he gets angry; E to smack it. Full-screen close-up
  only after pressing E at it (user: auto pop-up blocked the intro); E again or walking away closes it. The HUD anger bar is gone: you have to go to the van to see it.
- **Two inventory slots** (1/2 or wheel to switch, G drop). Only the active slot is in your hand.
  The van has 4 flashlights and 4 walkies. The flashlight only lights when it's the active item.
- **Walkies**: hold V; anyone holding a walkie hears you, band-passed and crunchy, cutting out more at
  higher anger. Without a walkie, voice chat is proximity only.
- **Closets** (CLOSET_DEFS in layout.js, slatted doors): E to hide. He only finds you in there if your
  mic is loud (> `QUIET` × your normal level); then he drags you out.
- **Player list** top left (color, name, 📻/💀/🚪) with a client-side mute button per teammate.
  **L** frees the mouse without opening settings (click the game to re-lock). Key hints bottom left.
- Clients send loudness relative to their own calibration (`V.level() / V.cal.normal`).

## Parody bits
- The ghost is a classic bedsheet ghost wearing a "HELLO my name is" sticker that's scratched out.
- The offerings are open-house junk: a "Live Laugh Love" sign, a casserole, a rubber duck…

## Tech notes
- Host is authoritative for the round state. Clients own their own position and send it at 10 Hz.
- Each client runs speech recognition on its own mic and sends only the text (+ peak volume) to the host.
- Chrome needs a remote WebRTC stream attached to a muted `<audio>` element before WebAudio will play it.
- The preview pane blocks WebRTC, so co-op and voice can only be tested in real browsers.
- The host sends the round config once (`cfg`) and snapshots at 10 Hz; clients never simulate the round.
- `window.__psh` exposes `me`, `game` and `snap` for console debugging.
- The hidden preview pane runs at ~1 fps, so UI checks there lag; logic is covered by the self-test.

## Not built yet (ideas the user liked)
- Damaged/misleading book pages, cross-checked against clues in the house.
- More ghosts with their own rules (Shy One, Copycat, Attention Seeker), built from shared parts.
- Ghost imitating players' real voices (currently: text-to-speech parroting of transcripts).
- Downed players as ghosts who haunt the living; a shop between houses.
