import * as THREE from 'three';
import { buildHouse, buildDoors, itemMesh, ghostMesh, playerMesh, flourMesh } from './house.js';
import { BOOK, CIRCLE, SPAWN, DOORS, CLOSETS, TV, FRONT_DOOR, blocked, tileAt, inVan, LOOKS, cleanLook } from './layout.js';
import { Game, LEVELS, TYPES, EVIDENCE, SHOP, DECOR } from './game.js';
import { MOM_CALLS } from './ghostlines.js';
import { cap, cleanWord, NOUN, ADJ } from './words.js';
const pick = (a) => a[(Math.random() * a.length) | 0];
import { isOffensive } from '../lib/wordfilter.js';
import * as V from './voice.js';
import * as Net from './net.js';
import { createMinimap } from './minimap.js';

const $ = (id) => document.getElementById(id);

// ---------- renderer: low-res canvas scaled up, PS1 style ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x000000, 0.09);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 60);
camera.rotation.order = 'YXZ';
scene.add(camera);
function resize() {
  const w = Math.ceil(innerWidth / 3), h = Math.ceil(innerHeight / 3);
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

scene.add(new THREE.AmbientLight(0x404858, 0.9));
const lamp = new THREE.PointLight(0xffb070, 6, 9, 1.6); // the book's candle glow
lamp.position.set(BOOK.x, 1.6, BOOK.z); scene.add(lamp);
const torch = new THREE.SpotLight(0xfff2d0, 14, 18, 0.5, 0.5, 1.5);
torch.position.set(0.2, -0.15, 0); camera.add(torch); camera.add(torch.target); torch.target.position.set(0, 0, -1);

const house = buildHouse(scene);
const vanBulb = new THREE.PointLight(0xffc080, 3, 6, 1.5); vanBulb.position.set(11.5, 2.1, 42.3); scene.add(vanBulb); // one dying bulb
const streetLamp = new THREE.PointLight(0xffa850, 8, 16, 1.4); streetLamp.position.set(19, 3.9, 40.3); scene.add(streetLamp);
const doors = buildDoors(scene);
const ghost = ghostMesh(); ghost.visible = false; scene.add(ghost);
const minimap = createMinimap($('map'));

// ---------- state ----------
let mode = null;          // 'solo' | 'host' | 'client'
let net = null, myId = 'me', myName = 'Investigator';
let game = null;          // host only
let cfg = null, snap = null;
let started = false, ended = false;
const names = {};         // id -> name (host lobby)
const forms = {};         // id -> Dale's waiver answers (host)
const looks = {};         // id -> { c, h, f } (host)
const me = { x: SPAWN.x, z: SPAWN.z, yaw: 0, pitch: 0 };
const others = new Map(); // id -> { mesh, x, z, ry, down }
const itemMeshes = new Map();
const voices = new Map(); // id -> PannerNode
let held = null;

// ---------- goofy menu dressing ----------
// Title: drawn at low resolution and scaled up pixelated, like the game's 1/3-res PS1 render.
// Each letter wobbles on its own; hard-edged pixels, banded reds, and blood drips that slowly grow.
const TITLE = ['PLEASE STOP', 'SUMMONING HIM'];
const tg = $('titleCanvas').getContext('2d', { willReadFrequently: true });
const REDS = [[255, 70, 40], [214, 30, 26], [160, 16, 20], [104, 8, 14]]; // top to bottom bands
const drips = Array.from({ length: 11 }, () => ({ x: 0, len: 0, max: 0, v: 0 }));
const resetDrip = (d) => Object.assign(d, { x: 24 + Math.random() * 152, len: 0, max: 4 + Math.random() * 14, v: 1.5 + Math.random() * 3 });
drips.forEach((d) => { resetDrip(d); d.len = Math.random() * d.max; });
let lastTitle = 0;
function drawTitle(now) {
  const dt = Math.min(0.1, (now - lastTitle) / 1000); lastTitle = now;
  tg.clearRect(0, 0, 200, 78);
  tg.font = '26px Impact, "Arial Black", sans-serif'; tg.textBaseline = 'alphabetic';
  let k = 0;
  TITLE.forEach((line, row) => {
    const w = tg.measureText(line).width + (line.length - 1) * 0.5;
    let x = 100 - w / 2;
    for (const ch of line) {
      const t = now / 1000 * 2.6 - k++ * 0.55, y = 27 + row * 27 + Math.sin(t) * 1.6;
      tg.save(); tg.translate(x, y); tg.rotate(Math.sin(t * 0.8) * 0.05);
      tg.fillStyle = '#000'; tg.fillText(ch, 2, 2); // hard drop shadow
      tg.fillStyle = '#d61e1a'; tg.fillText(ch, 0, 0);
      tg.restore();
      x += tg.measureText(ch).width + 0.5;
    }
  });
  for (const d of drips) { // drips run down from the bottom line
    d.len += d.v * dt;
    if (d.len > d.max + 6) resetDrip(d);
    const l = Math.min(d.len, d.max);
    tg.fillStyle = '#d61e1a'; tg.fillRect(d.x | 0, 52, 1, l | 0); tg.fillRect((d.x | 0) - 1, (52 + l) | 0, 2, 2);
  }
  // Snap to hard pixels and a few banded reds (no anti-aliasing, no smooth gradients).
  const img = tg.getImageData(0, 0, 200, 78), p = img.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 110) { p[i + 3] = 0; continue; }
    p[i + 3] = 255;
    if (p[i] < 60) { p[i] = p[i + 1] = p[i + 2] = 0; continue; } // shadow stays black
    const px = (i / 4) % 200, yy = ((i / 4) / 200) | 0;
    const band = Math.floor((yy % 27) / 7.5 + ([0, 2, 3, 1][(px & 1) + (yy & 1) * 2] - 1.5) / 4); // 2x2 Bayer dither, only near band edges
    [p[i], p[i + 1], p[i + 2]] = REDS[Math.max(0, Math.min(3, band))];
  }
  tg.putImageData(img, 0, 0);
}
const SPLASHES = ['Now with 40% less ghost!', 'Do NOT say his name!', 'Dale approved! ★★☆☆☆', 'Contains one (1) casserole!', 'Lowest bid guaranteed!',
  'Ghost not included (he lives there)!', 'Literally unplayable! (don\'t say literally)', 'As seen on a bus bench!', 'Now 3D!', 'Smells like a basement!'];
$('splash').textContent = SPLASHES[(Math.random() * SPLASHES.length) | 0];
const firstTouch = () => { V.ctx.resume(); if (!cfg) V.startMenuMusic(); removeEventListener('pointerdown', firstTouch); removeEventListener('keydown', firstTouch); };
addEventListener('pointerdown', firstTouch); addEventListener('keydown', firstTouch); // browsers only allow audio after a click or key
let lastBoing = 0;
document.addEventListener('pointerover', (e) => { if (e.target.closest?.('button') && performance.now() - lastBoing > 120) { lastBoing = performance.now(); V.sfx.boing(); } });
document.addEventListener('click', (e) => { if (e.target.closest?.('button')) V.sfx.click(); });

// ---------- your look: color, hat, face, with a spinning preview ----------
let myLook = cleanLook((() => { try { return JSON.parse(localStorage.psh_look); } catch { return null; } })());
const prev = { r: new THREE.WebGLRenderer({ canvas: $('lookPreview'), antialias: false }), s: new THREE.Scene(), cam: new THREE.PerspectiveCamera(35, 120 / 150, 0.1, 20), m: null };
prev.r.setPixelRatio(0.8); prev.r.setSize(120, 150, false); prev.r.setClearColor(0x2a1d10);
prev.s.add(new THREE.AmbientLight(0xffffff, 1.6)); const pl = new THREE.DirectionalLight(0xffffff, 2); pl.position.set(1, 2, -2); prev.s.add(pl);
prev.cam.position.set(0, 1.5, -3.2); prev.cam.lookAt(0, 1.2, 0);
function showLook() {
  localStorage.psh_look = JSON.stringify(myLook);
  prev.m?.removeFromParent(); prev.m = playerMesh(0, null, myLook); prev.s.add(prev.m);
  $('hatName').textContent = LOOKS.hats[myLook.h]; $('faceName').textContent = LOOKS.faces[myLook.f];
  for (const b of $('lookColors').children) b.setAttribute('aria-pressed', String(+b.dataset.c === myLook.c));
}
LOOKS.colors.forEach((c, i) => {
  const b = document.createElement('button');
  b.className = 'swatch'; b.dataset.c = i; b.style.background = '#' + c.toString(16).padStart(6, '0'); b.setAttribute('aria-label', 'Shirt color ' + (i + 1));
  b.onclick = () => { myLook.c = i; showLook(); };
  $('lookColors').append(b);
});
document.querySelectorAll('.look .arrow').forEach((b) => (b.onclick = () => {
  const k = b.dataset.k, n = (k === 'h' ? LOOKS.hats : LOOKS.faces).length;
  myLook[k] = (myLook[k] + +b.dataset.d + n) % n; showLook();
}));
showLook();

// ---------- settings (menu button, or Esc in a round) ----------
const SET_KEYS = { sMaster: 'master', sMusic: 'music', sVoices: 'voices', sTeam: 'team' };
const settings = Object.assign({ master: 100, music: 70, voices: 100, team: 100, sens: 100, invert: false },
  (() => { try { return JSON.parse(localStorage.psh_settings); } catch { return {}; } })());
function applySettings() {
  localStorage.psh_settings = JSON.stringify(settings);
  V.setVolumes({ master: settings.master / 100, music: settings.music / 100, voices: settings.voices / 100, team: settings.team / 100 });
  for (const [id, k] of [...Object.entries(SET_KEYS), ['sSens', 'sens']]) { $(id).value = settings[k]; $(id).nextElementSibling.textContent = settings[k] + '%'; }
  $('sInvert').checked = settings.invert;
}
for (const [id, k] of [...Object.entries(SET_KEYS), ['sSens', 'sens']]) $(id).oninput = () => { settings[k] = +$(id).value; applySettings(); };
$('sInvert').onchange = () => { settings.invert = $('sInvert').checked; applySettings(); };
applySettings();
const inRound = () => cfg && !ended;
function openSettings() { $('sQuit').classList.toggle('hide', !inRound()); $('sNote').classList.toggle('hide', !inRound()); $('settings').classList.remove('hide'); keys.clear(); $('sClose').focus(); }
function closeSettings() { $('settings').classList.add('hide'); if (inRound() && !introOn) canvas.requestPointerLock?.()?.catch?.(() => {}); }
const settingsOpen = () => !$('settings').classList.contains('hide');
$('setBtn').onclick = openSettings;
$('sClose').onclick = closeSettings;
$('sQuit').onclick = () => location.reload();
// The browser eats Esc to release the mouse, so losing the mouse mid-round is our cue.
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) freeMouse = false;
  else if (inRound() && !typing && !introOn && !freeMouse) openSettings();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && settingsOpen()) { closeSettings(); e.stopImmediatePropagation(); } }, true);

// ---------- lobby ----------
$('name').value = localStorage.psh_name || '';
function levelLoop() {
  const l = V.level();
  for (const m of [$('lobbyMeter'), $('hudMeter')]) {
    m.querySelector('i').style.width = Math.min(100, (l / (V.cal.normal * 2.5)) * 100) + '%';
    m.querySelector('.z1').style.left = (0.45 / 2.5) * 100 + '%';
    m.querySelector('.z2').style.left = (1.9 / 2.5) * 100 + '%';
  }
  requestAnimationFrame(levelLoop);
}
$('micBtn').onclick = async () => {
  try {
    await V.ctx.resume();
    await V.startMic();
    $('micBtn').textContent = 'Mic on'; $('micBtn').disabled = true; $('calBtn').disabled = false;
    $('srInfo').textContent = V.canRecognize
      ? 'Speech recognition: available. The ghost will hear what you say.'
      : 'This browser has no speech recognition (Firefox). Press Enter in game to type your lines.';
    levelLoop();
  } catch (e) { $('srInfo').textContent = 'Mic blocked: ' + e.message + '. You can still play by typing (Enter).'; }
};
$('calBtn').onclick = async () => {
  $('calBtn').disabled = true; $('calInfo').textContent = 'Talk normally now...';
  const p = await V.calibrate(3);
  $('calInfo').textContent = p > 0.01 ? 'Got it. Left red line = whisper, right red line = shout.' : 'Heard nothing. Using defaults.';
  $('calBtn').disabled = false;
};
function setName() { myName = ($('name').value.trim() || 'Investigator').slice(0, 14); localStorage.psh_name = myName; }

// ---------- Dale's liability waiver: each player's words, filtered, fed into the round ----------
let myForm = null;
function askWaiver() {
  if (myForm) return Promise.resolve(myForm);
  $('wSig').textContent = myName;
  // Last time's words come back pre-filled, so signing again is one Enter press.
  const saved = (() => { try { return JSON.parse(localStorage.psh_words) || []; } catch { return []; } })();
  ['w1', 'w2', 'w3', 'w4'].forEach((id, i) => ($(id).value = saved[i] || ''));
  $('waiver').classList.remove('hide');
  (saved.length ? $('wGo') : $('w1')).focus();
  return new Promise((done) => {
    $('wDice').onclick = () => ['w1', 'w2', 'w3', 'w4'].forEach((id, i) => ($(id).value = pick(i === 3 ? ADJ : NOUN)));
    $('waiver').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); $('wGo').click(); } };
    $('wNoName').onchange = () => { if (!$('wNoName').checked) { $('wNoName').checked = true; $('wErr').textContent = 'Dale re-checked that box for you.'; } };
    $('wGo').onclick = () => {
      const words = [];
      for (const id of ['w1', 'w2', 'w3', 'w4']) {
        const raw = $(id).value.trim();
        if (!raw) continue; // blanks are fine: Dale fills them in himself
        const w = cleanWord(raw);
        if (!w) {
          $('wErr').textContent = isOffensive(raw) ? `Dale's lawyer said absolutely not to "${raw}".` : `"${raw}" isn't one normal word. Letters only, please.`;
          $(id).focus(); V.sfx.knock(0.4); return;
        }
        words.push(w);
      }
      const form = { words };
      localStorage.psh_words = JSON.stringify(words);
      V.sfx.click();
      $('waiver').classList.add('hide');
      myForm = form; done(form);
    };
  });
}

// Once you pick solo/host/join, the other choices lock, so double clicks can't open extra rooms.
function lockLobby(on) { for (const id of ['soloBtn', 'hostBtn', 'joinBtn', 'code']) $(id).disabled = on; }
$('soloBtn').onclick = async () => { if (mode) return; lockLobby(true); setName(); mode = 'solo'; myId = 'me'; names[myId] = myName; looks[myId] = myLook; forms[myId] = await askWaiver(); startRound(); };
$('hostBtn').onclick = async () => {
  if (mode || $('hostBtn').disabled) return;
  lockLobby(true); setName();
  const code = Math.random().toString(36).slice(2, 6).toUpperCase();
  $('netInfo').textContent = 'Opening room...';
  try {
    net = await Net.host(code, V.micStream, { onMessage: hostOnMessage, onLeave: hostOnLeave, onStream: addVoice });
  } catch (e) { $('netInfo').textContent = 'Could not open a room: ' + e.message; lockLobby(false); return; }
  mode = 'host'; myId = net.id; names[myId] = myName; looks[myId] = myLook;
  forms[myId] = await askWaiver();
  $('netInfo').textContent = ''; $('codeShow').textContent = code; $('room').textContent = 'Room ' + code;
  $('waiting').classList.remove('hide'); $('startBtn').classList.remove('hide');
  showRoster();
};
$('joinBtn').onclick = async () => {
  if (mode || $('joinBtn').disabled) return;
  setName();
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) { $('netInfo').textContent = 'Room codes are 4 letters.'; return; }
  $('netInfo').textContent = 'Knocking...'; lockLobby(true);
  try {
    net = await Net.join(code, V.micStream, { onMessage: clientOnMessage, onLeave: () => log('The host left. The house is quiet now.'), onStream: addVoice });
  } catch (e) { $('netInfo').textContent = 'Could not join: ' + (e.message || e.type); lockLobby(false); return; }
  mode = 'client'; myId = net.id;
  net.send({ t: 'hello', name: myName, look: myLook, form: await askWaiver() });
  $('netInfo').textContent = 'In the room. Waiting for the host to start.';
  $('room').textContent = 'Room ' + code;
};
$('startBtn').onclick = () => startRound();
$('againBtn').onclick = () => { if (mode !== 'client') startRound(); };
function showRoster() { $('roster').textContent = Object.values(names).map((n) => n + ' ✓').join(', '); }

// ---------- host ----------
function hostOnMessage(from, m) {
  if (m.t === 'hello') {
    names[from] = String(m.name || 'Investigator').slice(0, 14);
    forms[from] = m.form && typeof m.form === 'object' ? m.form : {}; // Game re-checks every word
    looks[from] = cleanLook(m.look);
    showRoster();
    net.roster(Object.keys(names));
    net.broadcast({ t: 'roster', ids: Object.keys(names) });
    if (game) { game.addPlayer(from, names[from], looks[from]); net.send(from, { t: 'cfg', cfg: game.config() }); }
    return;
  }
  if (!game) return;
  if (m.t === 'pos') game.move(from, +m.x, +m.z, +m.ry, +m.loud || 0);
  else if (m.t === 'use') game.use(from);
  else if (m.t === 'gear') game.useGear(from);
  else if (m.t === 'vac') game.vac(from, !!m.on);
  else if (m.t === 'skip') game.skip(from);
  else if (m.t === 'petty') game.petty(from, String(m.k));
  else if (m.t === 'jev') game.journalEv(from, String(m.k), !!m.on);
  else if (m.t === 'jtype') game.journalType(from, m.k == null ? null : String(m.k));
  else if (m.t === 'drop') game.drop(from);
  else if (m.t === 'slot') game.slot(from, m.i === 1 ? 1 : 0);
  else if (m.t === 'radio') game.radio(from, !!m.on);
  else if (m.t === 'say') game.say(from, String(m.text).slice(0, 200), ['whisper', 'normal', 'shout'].includes(m.vol) ? m.vol : 'normal');
}
function hostOnLeave(id) {
  delete names[id]; showRoster();
  game?.removePlayer(id);
  others.get(id)?.mesh.removeFromParent(); others.delete(id);
}

function startRound() {
  const ids = Object.keys(names);
  game = new Game((Math.random() * 2 ** 31) | 0, ids, forms, bank().up);
  for (const id of ids) { game.addPlayer(id, names[id], looks[id]); game.players[id].name = names[id]; }
  applyCfg(game.config());
  if (mode === 'host') net.broadcast({ t: 'cfg', cfg: game.config() });
}

// Host: route an action to the game directly; client: send it.
const act = (m) => (game ? hostOnMessage(myId, m) : net?.send(m));

// ---------- client ----------
function clientOnMessage(_, m) {
  if (m.t === 'cfg') applyCfg(m.cfg);
  else if (m.t === 'snap') snap = m.s;
  else if (m.t === 'ev') m.ev.forEach(onEvent);
  else if (m.t === 'roster') net.roster(m.ids);
}

// ---------- round setup ----------
function applyCfg(c) {
  cfg = c; ended = false; snap = null;
  for (const m of itemMeshes.values()) m.removeFromParent();
  itemMeshes.clear(); held = null;
  for (const it of cfg.items) { const m = itemMesh(it); scene.add(m); itemMeshes.set(it.id, m); }
  Object.assign(me, { x: SPAWN.x + (Math.random() - 0.5) * 1.2, z: SPAWN.z, yaw: Math.PI / 2, pitch: 0 }); // in the van, facing out the back doors
  $('lobby').classList.add('hide'); $('end').classList.add('hide'); $('hud').classList.remove('hide');
  minimap.resetFog(); house.sign.rotation.set(0, Math.PI, 0); house.sign.position.y = 1.6; signDown = false; $('chatLines').innerHTML = ''; myBody = null;
  flourMeshes.forEach((m) => m.removeFromParent()); flourMeshes.length = 0;
  doors.forEach((d) => (d.pivot.rotation.y = 0));
  V.stopMenuMusic(); V.startAmbience();
  buildIntroCrew(c.crew || []);
  playIntro(started ? INTRO_AGAIN : introScript(c));
  if (!started) {
    started = true;
    if (V.canRecognize && V.micStream) V.startRecognition(onSpeech, (s) => { if (s === 'not-allowed') log('Speech recognition was blocked. Press Enter to type.'); });
  }
}

// ---------- intro: Dale's call sets up the story ----------
// Camera shots: [from, to, lookAt]. The camera drifts from 'from' to 'to' while Dale talks.
const SHOTS = {
  door: [[16.5, 1.7, 31.6], [14.2, 1.65, 29.4], [12.5, 0.9, 26.25]],
  crew: [[5.8, 1.75, 42.6], [7.2, 1.65, 42.4], [11.5, 1.0, 42.3]],    // looking into the van's open back doors
  crew2: [[13.0, 1.95, 43.2], [12.8, 1.9, 42.9], [9.5, 0.9, 42.0]],   // from the front of the van, back at the crew
  sign: [[16.6, 1.55, 30.2], [17.6, 1.6, 31.0], [18.25, 1.6, 32.5]],
  hall: [[4.5, 1.6, 16.25], [19, 1.6, 16.25], [40, 1.4, 16.25]],
  book: [[13.6, 1.45, 27.8], [12.9, 1.25, 27.1], [12.5, 0.9, 26.0]],
  kitchen: [[19.5, 1.7, 11], [26.5, 1.7, 10.5], [29, 1.1, 3.75]],
  front: [[8, 1.5, 40], [12, 1.6, 38.5], [16.25, 1.6, 32.5]],        // the house, from the street
  peek: [[31, 1.6, 16.6], [36, 1.6, 16.9], [36.25, 1.3, 11]], // ends square in the bedroom doorway
};
// The crew goofs off by the front door while Dale talks. Everyone gets a different bit.
const ANTICS = ['spin', 'hop', 'faceplant', 'dance', 'bonk', 'corner'];
const CREW_SPOTS = [[10.0, 42.0], [11.3, 42.9], [12.4, 42.0], [10.9, 41.6]]; // inside the van
let introCrew = [];
function buildIntroCrew(crew) {
  introCrew.forEach((c) => c.mesh.removeFromParent());
  const bits = ANTICS.slice().sort(() => Math.random() - 0.5);
  introCrew = crew.slice(0, 4).map((p, i) => {
    const mesh = playerMesh(i, p.name, p.look), [x, z] = CREW_SPOTS[i];
    mesh.position.set(x, 0, z); scene.add(mesh);
    return { mesh, x, z, bit: bits[i], ph: Math.random() * 6 };
  });
}
function animateIntroCrew(t) {
  for (const c of introCrew) {
    const m = c.mesh, k = t + c.ph;
    m.visible = introOn;
    m.position.set(c.x, 0.15, c.z); m.rotation.set(0, Math.PI / 2, 0); // van floor; facing out the back
    if (c.bit === 'spin') m.rotation.y = k * 9;
    if (c.bit === 'hop') m.position.y = 0.15 + Math.abs(Math.sin(k * 5)) * 0.3; // low roof
    if (c.bit === 'faceplant') { m.rotation.x = -Math.PI / 2; m.position.y = 0.45 + (Math.sin(k * 13) > 0.97 ? 0.08 : 0); } // occasional twitch
    if (c.bit === 'dance') { m.rotation.z = Math.sin(k * 6) * 0.35; m.rotation.y = Math.PI * 0.8 + Math.sin(k * 3) * 0.8; m.position.y = 0.15 + Math.abs(Math.sin(k * 6)) * 0.1; }
    if (c.bit === 'bonk') { m.rotation.y = Math.PI; m.position.x = 10.5; m.position.z = 42.0 + Math.max(0, Math.sin(k * 3)) * 1.0; } // walks into the van wall, again
    if (c.bit === 'corner') { m.rotation.y = -Math.PI / 2; m.position.set(12.7, 0.15, 41.6); } // staring at the static on the monitor
  }
}
function introScript(c) {
  const q = c.waiverQuote;
  return [
    ['crew', "Hi! Dale, Dream Key Realty! Thanks for taking this one. You were the cheapest crew online. By a lot."],
    ['crew2', c.crew?.length > 1 ? "I can hear you all goofing around. Love the energy. Please don't touch anything. Or each other." : "Just you, huh? The website said 'a full crew'. Sure. Great. Love that."],
    ['sign', "Your website said, quote, ghosts removed or your money back, maybe. Love the confidence."],
    ['hall', 'So! Thirteen Maple Court. Great bones. The previous owner died here and never fully moved out.'],
    ['book', "I left you some gear in the van. A meat thermometer, a TV remote, my car radio. Ghost stuff, basically."],
    q && ['kitchen', `Also, ${q.name}, I read your waiver. You wrote "${q.word}". Just "${q.word}". I've been thinking about it all day.`],
    ['front', "Figure out what kind of ghost he is, set my shop vac to it, and suck him up. Do not break my vac."],
    ['peek', "Oh, and he gets really upset when people say his name. Nobody knows his name. Good luck! Mwah!"],
  ].filter(Boolean);
}
const INTRO_AGAIN = [['crew', "Dale! Another house, same problem. Gear's in the van. Vac's in the van. Don't say his name."]];
let introOn = false, introSkip = null, cine = null;
// Dale's caller ID photo: a tiny pixel realtor with too many teeth.
(function drawDale() {
  const g = $('dalePic').getContext('2d');
  g.fillStyle = '#7ab0e0'; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#e0b088'; g.fillRect(9, 7, 14, 17);
  g.fillStyle = '#3a2410'; g.fillRect(8, 4, 16, 5); g.fillRect(8, 4, 3, 9); g.fillRect(20, 3, 5, 3);
  g.fillStyle = '#111'; g.fillRect(11, 12, 4, 2); g.fillRect(17, 12, 4, 2);
  g.fillStyle = '#fff'; g.fillRect(11, 18, 10, 3); g.fillStyle = '#bbb'; for (let x = 12; x < 21; x += 2) g.fillRect(x, 18, 1, 3);
  g.fillStyle = '#203060'; g.fillRect(5, 25, 22, 7); g.fillStyle = '#c8202a'; g.fillRect(15, 25, 2, 7);
})();
async function playIntro(lines) {
  introOn = true; $('intro').classList.remove('hide');
  $('hud').classList.add('hide');
  let skipped = false;
  const skip = new Promise((r) => (introSkip = () => { skipped = true; r(); }));
  const callStart = performance.now();
  const clock = setInterval(() => { const sec = ((performance.now() - callStart) / 1000) | 0; $('callTime').textContent = `00:${String(sec).padStart(2, '0')}`; }, 250);
  $('introLine').textContent = ''; $('introVotes').textContent = 'Space or click: vote to skip';
  cine = { shot: SHOTS[lines[0][0]], t0: performance.now(), dur: 2500 };
  await Promise.race([new Promise((r) => setTimeout(r, 900)), skip]);
  V.sfx.pickupPhone();
  for (const [shot, line] of lines) {
    if (skipped) break;
    const dur = 2000 + line.length * 70;
    cine = { shot: SHOTS[shot], t0: performance.now(), dur, peek: shot === 'peek' };
    $('introLine').textContent = line;
    // Some browsers never report the end of speech (or have no voice), so cap the wait by length.
    await Promise.race([new Promise((r) => V.speak(line, 'realtor', () => setTimeout(r, 500))), skip]);
    if (shot === 'peek' && !skipped) { V.sfx.sting(); await new Promise((r) => setTimeout(r, 700)); }
  }
  clearInterval(clock);
  introOn = false; introSkip = null; cine = null; $('intro').classList.add('hide'); $('hud').classList.remove('hide');
  log('Grab gear from the van. Find out what he is. The van monitor has the journal.');
  canvas.requestPointerLock?.()?.catch?.(() => {});
}
// Skipping is a vote: more than half the crew has to want it.
const voteSkip = () => { if (introOn) act({ t: 'skip' }); };
$('intro').addEventListener('click', voteSkip);
addEventListener('keydown', (e) => { if (introOn && e.code === 'Space' && !e.repeat) voteSkip(); });

// The ghost talks back: babble from where he is, subtitle only if you're close enough to hear.
// He's '???' until someone slips and the crew learns his name.
const HEAR = 14;
function ghostTalk(text, at, who = 'ghost') {
  V.speak(text, who, null, at);
  if (at && Math.hypot(at.x - me.x, at.z - me.z) > HEAR) return;
  subtitle(who === 'box' ? '📻 SPIRIT BOX' : snap?.nameKnown ? cap(cfg.ghostName.first) : '???', text, 'ghost');
}

// ---------- subtitles ----------
let subT = 0;
function subtitle(who, text, cls = '') {
  $('sub').className = cls;
  $('sub').innerHTML = `<b>${who}:</b> ${esc(text)}`;
  clearTimeout(subT);
  subT = setTimeout(() => ($('sub').innerHTML = ''), Math.max(3000, text.length * 75));
}

// ---------- input ----------
const keys = new Set();
let typing = false;
addEventListener('keydown', (e) => {
  if (typing) {
    if (e.key === 'Escape') closeType();
    return;
  }
  if (!cfg || ended || introOn || settingsOpen()) return;
  keys.add(e.code);
  if (e.code === 'Enter') { openType(); e.preventDefault(); }
  const ghostly = !!snap?.players.find((p) => p.id === myId)?.down; // downed: petty ghost controls
  if (ghostly) {
    if (e.code === 'KeyE') act({ t: 'petty', k: 'knock' });
    if (e.code === 'KeyF') act({ t: 'petty', k: 'moan' });
    return;
  }
  if (e.code === 'KeyE') {
    if (crtOpen) closeCrt();
    else if (nearTV() && tvStatic) smackTV();
    else if (nearTV()) openCrt();
    else act({ t: 'use' });
  }
  if (e.code === 'KeyG') act({ t: 'drop' });
  if (e.code === 'Digit1' || e.code === 'Digit2') act({ t: 'slot', i: e.code === 'Digit1' ? 0 : 1 });
  if (e.code === 'KeyV' && !e.repeat) setRadio(true);
  if (e.code === 'KeyL') { freeMouse = true; document.exitPointerLock?.(); }
  if (e.code === 'KeyF' && !e.repeat) gearDown();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyV') setRadio(false); if (e.code === 'KeyF') gearUp(); });
canvas.addEventListener('mousedown', (e) => { if (e.button === 0 && document.pointerLockElement === canvas && cfg && !ended && !introOn) gearDown(); });
addEventListener('mouseup', (e) => { if (e.button === 0) gearUp(); });
addEventListener('wheel', (e) => { if (cfg && !ended && document.pointerLockElement === canvas) { const p = snap?.players.find((q) => q.id === myId); if (p) act({ t: 'slot', i: 1 - p.active }); } });
let freeMouse = false; // L frees the mouse to click the player list without opening settings
canvas.addEventListener('click', () => { if (cfg && !ended) canvas.requestPointerLock?.()?.catch?.(() => {}); });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const k = 0.0025 * settings.sens / 100;
  me.yaw -= e.movementX * k;
  me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - e.movementY * k * (settings.invert ? -1 : 1)));
});
function openType() { typing = true; keys.clear(); $('typebox').classList.remove('hide'); $('typed').value = ''; $('typed').focus(); document.exitPointerLock?.(); }
function closeType() { typing = false; $('typebox').classList.add('hide'); $('typed').blur(); }
$('typed').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.stopPropagation(); // otherwise the window handler sees Enter and reopens the box
  let text = $('typed').value.trim();
  closeType();
  canvas.requestPointerLock?.()?.catch?.(() => {});
  if (!text) return;
  let vol = 'normal';
  if (/^\(.*\)$/.test(text)) { vol = 'whisper'; text = text.slice(1, -1); }
  else if (text === text.toUpperCase() && /[A-Z]/.test(text)) vol = 'shout';
  sendSpeech(text, vol);
});

function onSpeech(text) {
  if (performance.now() < V.ttsUntil) return; // that was the game's own voice coming out of the speakers
  if (introOn) return;
  sendSpeech(text, V.volClass(V.recentLevel()));
}
function sendSpeech(text, vol) {
  $('heardMe').textContent = `you (${vol}): "${text}"`;
  act({ t: 'say', text, vol });
}

// Click / F: use the gear in your hand. The vac is held down; everything else is one click.
let lastGear = 0, vacOn = false;
function gearDown() {
  if (snap?.players.find((p) => p.id === myId)?.down) return act({ t: 'petty', k: 'flick' });
  if (!snap || !held) return;
  if (held.kind === 'vac') { vacOn = true; return act({ t: 'vac', on: true }); }
  if (!['camera', 'flour', 'ruler'].includes(held.kind)) return;
  const now = performance.now();
  if (now - lastGear < (held.kind === 'camera' ? 2500 : 800)) return;
  lastGear = now;
  act({ t: 'gear' });
}
function gearUp() { if (vacOn) { vacOn = false; act({ t: 'vac', on: false }); } }
function cameraFlash() {
  $('flash').style.transition = 'none'; $('flash').style.opacity = 0.9;
  requestAnimationFrame(() => { $('flash').style.transition = 'opacity .6s'; $('flash').style.opacity = 0; });
}

// ---------- events from the host ----------
function onEvent(e) {
  if (e.to && e.to !== myId) return;
  switch (e.type) {
    case 'msg': log(e.text); break;
    case 'chime': V.sfx.chime(); break;
    case 'throw': V.sfx.thud(); break;
    case 'flash': V.sfx.flash(); if (e.id === myId) cameraFlash(); break;
    case 'summon': // gets worse every time someone slips
      V.sfx.summon(); flicker = 1.2;
      setTimeout(() => ghostTalk(e.text, e), 600);
      if (e.n === 2) { blackout = 6; log(`${e.name} said it again. The lights went with it.`); }
      if (e.n === 3) { toast(e.id === myId ? 'HE IS COMING FOR YOU' : `HE'S AFTER ${e.name.toUpperCase()}`, 2500); }
      break;
    case 'ghostSay': ghostTalk(e.text, e); break;
    case 'box': if (e.ok) ghostTalk(e.text, e, 'box'); else V.sfx.boxStatic(e); break;
    case 'moan': V.sfx.moan(e); if (e.petty && Math.hypot(e.x - me.x, e.z - me.z) < HEAR) subtitle('👻 a petty ghost', 'oooOOOooo', 'ghost'); break;
    case 'breath': { const p = snap?.players.find((q) => q.id === myId); if (p?.inv.some((id) => id != null && cfg.items[id].kind === 'walkie')) { V.sfx.breath(); log('Someone is breathing on the walkies. It\'s not any of you.'); } break; }
    case 'photoGhost': V.sfx.sting(); toast('THERE\'S SOMETHING IN THE PHOTO', 2200); log('A blurry smudge with a face. That counts as evidence.'); break;
    case 'flour': V.sfx.poof(); break;
    case 'prints': if (Math.hypot(e.x - me.x, e.z - me.z) < 10) V.sfx.creak(); break;
    case 'lured': V.sfx.summon(); toast("HE'S IN THE CIRCLE. VAC HIM.", 2200); break;
    case 'spat': V.sfx.knock(1.5); V.sfx.sting(); toast('WRONG SETTING', 2000); break;
    case 'pizza': V.sfx.doorbell(); log('Doorbell. Nobody there. Six pizzas on the porch, charged to Dale\'s card.'); break;
    case 'sign': V.sfx.thud(); signDown = true; log('Something knocked the OPEN HOUSE sign over.'); break;
    case 'door': if (e.slam) { V.sfx.thud(); V.sfx.knock(0.6); } else V.sfx.creak(); break;
    case 'skipVotes': $('introVotes').textContent = `Skip votes: ${e.n}/${e.need}`; break;
    case 'skipIntro': introSkip?.(); break;
    case 'hunt': toast('RUN', 1200); V.sfx.sting(); break;
    case 'chat': addChat(e.user, e.text); break;
    case 'flick': if (Math.hypot(e.x - me.x, e.z - me.z) < 8) { flicker = 0.8; V.sfx.creak(); } break;
    case 'decor': decorate(e); break;
    case 'call': momCall(e); break;
    case 'closet': if (e.id === myId) { V.sfx.creak(); if (e.out) canvas.requestPointerLock?.()?.catch?.(() => {}); } break;
    case 'won': ended = true; V.sfx.slurp(); setTimeout(() => showEnd(e), 3500); break; // let his last words land
    case 'lost': ended = true; setTimeout(() => showEnd(e), 800); break;
  }
}

function log(text) {
  const d = document.createElement('div'); d.textContent = text; $('log').prepend(d);
  setTimeout(() => (d.style.opacity = 0), 6000); setTimeout(() => d.remove(), 7000);
  while ($('log').children.length > 6) $('log').lastChild.remove();
}
let toastT = 0;
function toast(text, ms) { $('toast').textContent = text; clearTimeout(toastT); toastT = setTimeout(() => ($('toast').textContent = ''), ms); }

const REVIEWS = [
  '"They screamed the whole time but the casserole survived." — Dale, Dream Key Realty',
  '"My shop vac makes a new noise now." — Dale',
  '"Four stars. The ghost is gone. So is the banister." — Dale',
  '"I asked for an eviction, not a seance." — Dale',
  '"Would hire again, legally I have to say that." — Dale',
];
// ---------- Dale's garage sale: the crew's money and upgrades live on the host's computer ----------
function bank() {
  try { const b = JSON.parse(localStorage.psh_bank); if (Number.isFinite(b.cash) && Array.isArray(b.up)) return b; } catch {}
  return { cash: 0, up: [] };
}
function saveBank(b) { localStorage.psh_bank = JSON.stringify(b); return b; }
function drawShop(b) {
  const host = mode !== 'client';
  $('shop').innerHTML = `<b>DALE'S GARAGE SALE</b> <span class="small">(crew money: $${b.cash}${host ? '' : ' · only the host can buy, go yell at them'})</span>`
    + SHOP.map((x) => `<button data-buy="${x.k}" ${!host || b.up.includes(x.k) || b.cash < x.price ? 'disabled' : ''}>${b.up.includes(x.k) ? '✓ ' : `$${x.price} · `}${esc(x.name)} <span class="small">${esc(x.what)}</span></button>`).join('');
}
$('shop').addEventListener('click', (e) => {
  const k = e.target.closest('[data-buy]')?.dataset.buy, x = SHOP.find((s) => s.k === k), b = bank();
  if (!x || mode === 'client' || b.up.includes(k) || b.cash < x.price) return;
  V.sfx.chime();
  drawShop(saveBank({ cash: b.cash - x.price, up: [...b.up, k] }));
});
function showEnd(e) {
  ended = true; V.setDrone(0);
  document.exitPointerLock?.();
  $('endTitle').textContent = e.type === 'won' ? 'VACUUMED.' : 'YOU LOST THE LISTING.';
  $('endWhy').textContent = e.type === 'won' ? `${cap(e.full)} is in Dale's shop vac now.` : e.why;
  $('endRows').innerHTML = e.pay.rows.map(([k, v]) => `<tr><td>${k}</td><td>${v < 0 ? '-' : ''}$${Math.abs(v)}</td></tr>`).join('')
    + `<tr><td><b>Paid</b></td><td><b>$${e.pay.total}</b></td></tr>`;
  $('endStats').textContent = `He was ${e.typeName}. You summoned him ${e.stats.summons} time${e.stats.summons === 1 ? '' : 's'}. He answered to "${e.first}".`;
  $('endReview').textContent = REVIEWS[(Math.random() * REVIEWS.length) | 0];
  drawShop(e.bank || bank());
  $('againBtn').classList.toggle('hide', mode === 'client');
  $('endWait').textContent = mode === 'client' ? 'Waiting for the host to pick the next house.' : '';
  $('end').classList.remove('hide');
}

// ---------- voice chat in 3D ----------
function addVoice(id, stream) {
  const a = new Audio(); a.srcObject = stream; a.muted = true; a.play().catch(() => {}); // Chrome won't pipe WebRTC into WebAudio without this
  const src = V.ctx.createMediaStreamSource(stream);
  const pan = V.ctx.createPanner(), gain = V.ctx.createGain();
  Object.assign(pan, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1.3, maxDistance: 40 });
  src.connect(pan).connect(gain).connect(V.team);
  // Walkie path: tinny band-pass + a bit of distortion, off until they key the radio.
  const radio = V.ctx.createGain(); radio.gain.value = 0;
  const wf = V.walkieFilter(); src.connect(wf.input); wf.output.connect(radio).connect(gain);
  voices.set(id, { pan, gain, radio });
}

// ---------- the van monitor ("GHOST-O-METER 3000", refurbished) ----------
const nearTV = () => Math.hypot(me.x - TV.x, me.z - TV.z) < 1.3;
// Smack: a hand swings in from the right, connects at ~0.12s, the monitor wobbles and comes back.
const hand = new THREE.Group(), sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.3), new THREE.MeshLambertMaterial({ color: 0x6a6a6a }));
sleeve.position.set(0.02, 0, 0.2);
hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.16), new THREE.MeshLambertMaterial({ color: 0xd9a77a })), sleeve); // palm + sleeve
hand.scale.setScalar(0.8); hand.visible = false; camera.add(hand);
let smackT = 0, shakeT = 0;
function smackTV() {
  if (smackT > 0) return;
  smackT = 0.35;
  setTimeout(() => { V.sfx.smack(); shakeT = 0.5; tvStatic = 0; log('You smacked the monitor. It works now. Somehow.'); }, 120);
}
function animateSmack(dt) {
  if (smackT > 0) {
    smackT -= dt;
    const p = 1 - Math.max(0, smackT) / 0.35, swing = Math.sin(Math.min(1, p * 2.8) * Math.PI / 2); // fast in, slow out
    hand.visible = smackT > 0;
    hand.position.set(0.5 - swing * 0.5, -0.3 + swing * 0.12, -0.7);
    hand.rotation.set(0.2, 0.5 - swing * 0.7, -0.9 + swing * 0.6);
  }
  const crt = house.tv.crt;
  if (shakeT > 0) { shakeT -= dt; const k = Math.max(0, shakeT) * 0.06; crt.position.set((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
  else crt.position.set(0, 0, 0);
}
let crtOpen = false; // the close-up + journal, only after pressing E at the monitor
function openCrt() {
  crtOpen = true; drawTV(Math.min(4, Math.floor(snap.anger / 25)));
  freeMouse = true; document.exitPointerLock?.(); // you click the journal
}
function closeCrt() { crtOpen = false; canvas.requestPointerLock?.()?.catch?.(() => {}); }
const angerHist = [];
function drawTV(lvl) {
  const g = house.tv.canvas.getContext('2d'), W = 160, H = 120;
  angerHist.push(snap.anger); if (angerHist.length > 60) angerHist.shift();
  g.fillStyle = '#061006'; g.fillRect(0, 0, W, H);
  if (tvStatic) {
    for (let i = 0; i < 1400; i++) { const v = (Math.random() * 200) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((Math.random() * W) | 0, (Math.random() * H) | 0, 2, 1); }
    g.fillStyle = '#000'; g.fillRect(30, 52, 100, 16); g.fillStyle = '#ddd'; g.font = '8px monospace'; g.fillText('NO SIGNAL - SMACK IT (E)', 34, 63);
  } else {
    g.fillStyle = '#5f5'; g.font = '8px monospace';
    g.fillText('GHOST-O-METER 3000', 4, 10); g.fillStyle = '#3a3'; g.fillText('(refurb)', 100, 10);
    const hunting = snap.ghost.mode === 'chase';
    g.fillStyle = hunting && Date.now() % 1000 < 500 ? '#f55' : '#5f5'; g.fillText(hunting ? 'MOOD: HUNTING!!!' : `MOOD: ${LEVELS[lvl].toUpperCase()}`, 4, 22);
    g.strokeStyle = '#3a3'; g.strokeRect(4, 25, 152, 22);
    g.beginPath(); angerHist.forEach((a, i) => g.lineTo(4 + i * 2.55, 46 - a * 0.2)); g.strokeStyle = '#9f9'; g.stroke();
    g.fillStyle = '#5f5'; g.fillText(snap.nameKnown ? `DO NOT SAY: ${cfg.ghostName.first.toUpperCase()}` : 'NAME: ??? (find his name tag)', 4, 58);
    const dec = snap.decor || [];
    if (dec.length) { g.fillStyle = '#ff5'; g.fillText([dec.includes('fish') && 'SMELL: FISH', dec.includes('seat') && 'SEAT: UP', dec.includes('tv') && 'TV: ON'].filter(Boolean).join(' · '), 4, 116); }
    g.fillText('CREW SANITY', 4, 70);
    snap.players.slice(0, 4).forEach((p, i) => {
      const y = 76 + i * 11;
      g.fillStyle = '#3a3'; g.fillText(p.name.slice(0, 9), 4, y + 7);
      g.strokeStyle = '#3a3'; g.strokeRect(62, y, 70, 7);
      g.fillStyle = p.sanity < 25 ? '#f55' : '#5f5'; g.fillRect(63, y + 1, (p.sanity / 100) * 68, 5);
      g.fillStyle = '#5f5'; g.fillText(p.down ? 'X' : String(p.sanity), 136, y + 7);
    });
  }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1); // scanlines
  house.tv.tex.needsUpdate = true;
  if (crtOpen) $('crt').getContext('2d').drawImage(house.tv.canvas, 0, 0, 320, 240);
}

// ---------- walkie-talkies: hold V, everyone with a walkie hears you, crackly ----------
function setRadio(on) {
  if (!cfg || ended || radioOn === on) return;
  const p = snap?.players.find((q) => q.id === myId);
  if (on && !p?.inv.some((id) => id != null && cfg.items[id].kind === 'walkie')) return log('You need a walkie for that. They\'re in the van.');
  radioOn = on; V.sfx.squelch(); act({ t: 'radio', on });
}
function radioTick(mine, lvl) {
  const iHave = mine?.inv.some((id) => id != null && cfg.items[id].kind === 'walkie');
  let anyone = false;
  for (const p of snap.players) {
    const v = voices.get(p.id);
    if (!v || p.id === myId) continue;
    const on = p.radio && iHave && !muted.has(p.id);
    const cut = Math.random() < (0.01 + lvl * 0.03) * (cfg.upgrades?.includes('walkies') ? 0.5 : 1); // it cuts out more when he's angry
    if (on !== !!v.was) { V.sfx.squelch(); v.was = on; }
    v.radio.gain.value = on && !cut ? 1 : 0;
    anyone ||= on;
  }
  V.setHiss(anyone ? 0.04 : 0);
}

// ---------- player list (with mute) ----------
const muted = new Set();
function drawPlayers() {
  const rows = snap.players.map((p) => {
    const self = p.id === myId, c = '#' + LOOKS.colors[p.look?.c ?? 0].toString(16).padStart(6, '0');
    const state = p.down ? ' 💀' : p.radio ? ' 📻' : p.hidden >= 0 ? ' 🚪' : '';
    const btn = self || !voices.has(p.id) ? '' : `<button data-mute="${esc(p.id)}" aria-label="${muted.has(p.id) ? 'Unmute' : 'Mute'} ${esc(p.name)}">${muted.has(p.id) ? '🔇' : '🔊'}</button>`;
    return `<div class="pl"><i style="background:${c}"></i>${esc(p.name)}${self ? ' (you)' : ''}${state}${btn}</div>`;
  }).join('');
  if ($('players').dataset.h !== rows) { $('players').innerHTML = rows; $('players').dataset.h = rows; }
}
$('players').addEventListener('click', (e) => {
  const id = e.target.closest('[data-mute]')?.dataset.mute;
  if (!id) return;
  if (muted.has(id)) muted.delete(id); else muted.add(id);
  const v = voices.get(id); if (v) v.gain.gain.value = muted.has(id) ? 0 : 1;
  $('players').dataset.h = '';
});

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- Dale's iPad livestream chat ----------
function addChat(user, text) {
  const d = document.createElement('div'); d.innerHTML = `<b>${esc(user)}:</b> ${esc(text)}`;
  $('chatLines').append(d);
  while ($('chatLines').children.length > 7) $('chatLines').firstChild.remove();
}

// ---------- he redecorates ----------
function decorate(e) {
  log(`Somebody ${DECOR[e.k]}`);
  if (e.k === 'fish') V.sfx.microwave(e);
  if (e.k === 'seat') V.sfx.knock(0.5);
  if (e.k === 'tv') V.speak("BUT WAIT! THERE'S MORE! CALL NOW AND GET A SECOND ONE FREE!", 'realtor', null, e);
  if (e.k === 'signs') V.sfx.thud();
}

// ---------- his mom calls ----------
function momCall(e) {
  V.sfx.ring(e);
  const convo = MOM_CALLS[(Math.random() * MOM_CALLS.length) | 0];
  let t = 2200;
  for (const [who, line] of convo) {
    setTimeout(() => {
      if (ended) return;
      V.speak(line, who === 'mom' ? 'mom' : 'ghost', null, e);
      if (Math.hypot(e.x - me.x, e.z - me.z) < HEAR) subtitle(who === 'mom' ? '📱 His mom' : snap?.nameKnown ? cap(cfg.ghostName.first) : '???', line, 'ghost');
    }, t);
    t += 600 + line.length * 70;
  }
  log("A phone is ringing somewhere in the house. He's distracted.");
}

// ---------- the evidence journal (next to the van monitor; anyone in the van can edit it) ----------
function journalHtml() {
  const ev = new Set(snap.journal.ev), pickd = snap.journal.type;
  const fits = (t) => [...ev].every((k) => TYPES[t].ev.includes(k));
  return `<h3>EVIDENCE JOURNAL</h3><div class="sub">property of the last crew. some pages missing.</div>
    <div><b>What we found</b> (click to tick):</div>
    ${Object.entries(EVIDENCE).map(([k, label]) => `<button data-ev="${k}" aria-pressed="${ev.has(k)}">${ev.has(k) ? '☑' : '☐'} ${esc(label)}</button>`).join('')}
    <div style="margin-top:10px"><b>So he's...</b> (sets the shop vac's dial):</div>
    ${Object.entries(TYPES).map(([k, t]) => `<button data-type="${k}" aria-pressed="${pickd === k}" class="${fits(k) ? '' : 'no'}">${pickd === k ? '◉' : '○'} ${esc(t.name)}: ${t.ev.map((e) => e === 'prints' ? 'prints' : e).join(', ')}${t.foot ? ` · feet ${t.foot} in.` : ''}</button>
      <div class="tip">${esc(t.tip)}</div>`).join('')}
    <div class="tip">E to close. Wrong setting = he gets spat back out, angry.</div>`;
}
$('book').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ev) act({ t: 'jev', k: b.dataset.ev, on: b.getAttribute('aria-pressed') !== 'true' });
  if (b.dataset.type) act({ t: 'jtype', k: b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.type });
});

// ---------- main loop ----------
let blackout = 0, signDown = false, myBody = null, signsFlipped = false;
const flourMeshes = []; // one per flour pile, rebuilt when footprints show up
let flicker = 0, sendT = 0, lastT = performance.now(), bob = 0;
let lastHidden = null, closed = new Set(), tvStatic = 0, tvT = 0, radioOn = false, readT = 0, reading = '';
const activeOf = (p) => (p && p.inv[p.active] != null ? cfg.items[p.inv[p.active]] : null);
let stepDist = 0, nextCreak = 12, nextBeat = 0, lastHeld = null, nextBeep = 0;
const lerp = (a, b, t) => a + (b - a) * t;

// Menu background: the camera drifts around the living room while he waits by the book.
function menuFrame(now) {
  drawTitle(now);
  if (prev.m) { prev.m.rotation.y = now / 900; prev.r.render(prev.s, prev.cam); }
  const a = now * 0.00007;
  camera.position.set(BOOK.x + Math.cos(a) * 4.6, 1.7, BOOK.z + Math.sin(a) * 4.6);
  camera.lookAt(BOOK.x, 1.3, BOOK.z);
  ghost.visible = true;
  ghost.position.set(BOOK.x + 1.4, 0.1 + Math.sin(now / 400) * 0.08, BOOK.z - 1.3);
  ghost.rotation.y = Math.atan2(camera.position.x - ghost.position.x, camera.position.z - ghost.position.z);
  torch.intensity = 10;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (!cfg) { menuFrame(now); renderer.render(scene, camera); return; }

  const loud = V.level() / V.cal.normal; // relative to your own calibrated voice
  // Host runs the game and shares it.
  if (game) {
    game.move(myId, me.x, me.z, me.yaw, loud);
    const evs = game.update(dt);
    for (const e of evs) if (e.type === 'won' || e.type === 'lost') { Object.assign(e, { pay: game.payout(), stats: game.stats, full: cfg.full, first: cfg.ghostName.first, typeName: TYPES[game.type].name }); e.bank = saveBank({ ...bank(), cash: bank().cash + e.pay.total }); }
    evs.forEach(onEvent);
    snap = game.snapshot();
    sendT -= dt;
    if (mode === 'host') {
      if (evs.length) net.broadcast({ t: 'ev', ev: evs });
      if (sendT <= 0) { net.broadcast({ t: 'snap', s: snap }); sendT = 0.1; }
    }
  } else if (net) {
    sendT -= dt;
    if (sendT <= 0) { net.send({ t: 'pos', x: me.x, z: me.z, ry: me.yaw, loud }); sendT = 0.1; }
  }
  if (!snap) { renderer.render(scene, camera); return; }

  const open = new Set(snap.doors || []);
  closed = new Set(DOORS.map((d) => d.id).filter((i) => !open.has(i)));
  doors.forEach((d, i) => { const want = open.has(i) ? -1.7 : 0; d.pivot.rotation.y += (want - d.pivot.rotation.y) * Math.min(1, dt * 4); }); // swing
  const mine = snap.players.find((p) => p.id === myId);
  const hiddenIn = mine && mine.hidden >= 0 ? CLOSETS[mine.hidden] : null;
  if (lastHidden && !hiddenIn) { me.x = lastHidden.fx; me.z = lastHidden.fz; } // stepped out (or got dragged out)
  lastHidden = hiddenIn;
  $('slats').classList.toggle('hide', !hiddenIn);
  const down = !!mine?.down;
  $('down').classList.toggle('hide', !down || ended);
  if (down) myBody = mine.body; else if (myBody) { me.x = myBody.x; me.z = myBody.z; myBody = null; } // revived: back in your body

  // Move.
  if (hiddenIn) { me.x = hiddenIn.x; me.z = hiddenIn.z; }
  else if (!typing && !ended && !introOn) {
    const sp = down ? 3.6 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5.2 : 3.2;
    let mx = 0, mz = 0;
    if (keys.has('KeyW')) mz -= 1; if (keys.has('KeyS')) mz += 1;
    if (keys.has('KeyA')) mx -= 1; if (keys.has('KeyD')) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len) {
      const s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      const dx = (mx * c + mz * s) / len * sp * dt, dz = (-mx * s + mz * c) / len * sp * dt;
      const ox = me.x, oz = me.z;
      const shut = down ? null : closed; // petty ghosts float through doors
      if (!blocked(me.x + dx, me.z, shut)) me.x += dx;
      if (!blocked(me.x, me.z + dz, shut)) me.z += dz;
      bob += dt * sp * 2.2;
      // Footsteps, by floor type.
      stepDist += Math.hypot(me.x - ox, me.z - oz);
      if (!down && stepDist > (sp > 4 ? 0.95 : 0.75)) {
        stepDist = 0;
        const ch = tileAt(me.x, me.z);
        V.sfx.step({ L: 'carpet', B: 'carpet', K: 'tile', A: 'tile', G: 'concrete', R: 'concrete', Y: 'carpet' }[ch] || 'wood', sp > 4);
      }
    }
  }
  camera.position.set(me.x, (down ? 1.2 + Math.sin(now / 500) * 0.1 : 1.6) + Math.sin(bob) * 0.04, me.z);
  if (hiddenIn) camera.position.set(hiddenIn.x + hiddenIn.face[0] * 0.15, 1.55, hiddenIn.z + hiddenIn.face[1] * 0.15); // peeking through the slats
  camera.rotation.set(me.pitch, me.yaw, down ? Math.sin(now / 700) * 0.06 : 0);
  if (cine) { // intro cutscene camera
    const t = Math.min(1, (now - cine.t0) / cine.dur), e = t * t * (3 - 2 * t), [a, b, look] = cine.shot;
    camera.position.set(lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e));
    camera.lookAt(...look);
  }

  // Other players.
  for (const p of snap.players) {
    if (p.id === myId) continue;
    let o = others.get(p.id);
    if (!o) { o = { mesh: playerMesh(snap.players.indexOf(p), p.name, p.look), x: p.x, z: p.z }; scene.add(o.mesh); others.set(p.id, o); }
    o.x += (p.x - o.x) * Math.min(1, dt * 12); o.z += (p.z - o.z) * Math.min(1, dt * 12);
    o.mesh.position.set(o.x, 0, o.z); o.mesh.rotation.set(0, p.ry, 0);
    o.mesh.visible = !introOn && p.hidden < 0; // the intro has its own goofing-off copies
    o.mesh.getObjectByName('torch').visible = activeOf(p)?.kind === 'flashlight';
    if (p.down && p.body) { o.mesh.position.set(p.body.x, 0.3, p.body.z); o.mesh.rotation.set(Math.PI / 2, p.ry, 0); } // the body
    if (p.down && !o.petty) { o.petty = ghostMesh(); o.petty.scale.setScalar(0.45); scene.add(o.petty); }
    if (o.petty) { o.petty.visible = !!p.down && !introOn; o.petty.position.set(o.x, 0.6 + Math.sin(now / 300) * 0.1, o.z); o.petty.rotation.y = p.ry + Math.PI; }
    const pan = voices.get(p.id)?.pan;
    if (pan) { pan.positionX.value = o.x; pan.positionY.value = 1.6; pan.positionZ.value = o.z; }
  }
  for (const [id, o] of others) if (!snap.players.some((p) => p.id === id)) { o.mesh.removeFromParent(); o.petty?.removeFromParent(); others.delete(id); }
  const L = V.ctx.listener;
  if (L.positionX) {
    L.positionX.value = me.x; L.positionY.value = 1.6; L.positionZ.value = me.z;
    L.forwardX.value = -Math.sin(me.yaw); L.forwardY.value = 0; L.forwardZ.value = -Math.cos(me.yaw);
  }

  // Items.
  // Only the item in your active slot is in your hand; the other one is in your pocket.
  held = activeOf(mine);
  for (const it of snap.items) {
    const m = itemMeshes.get(it.id), h = it.holder && snap.players.find((p) => p.id === it.holder);
    m.visible = !h || (h.inv[h.active] === it.id && h.hidden < 0);
    if (it.holder === myId) {
      if (m.parent !== camera) { camera.add(m); m.position.set(0.32, -0.38, -0.6); m.rotation.set(0.3, -0.4, 0); }
      if (cfg.items[it.id].kind === 'flashlight') m.rotation.set(0.05, 0, 0); // pointing where you look
    } else {
      if (m.parent !== scene) { scene.add(m); m.rotation.set(0, 0, 0); }
      if (h) { m.position.set(h.x - Math.sin(h.ry) * 0.45, 0.9, h.z - Math.cos(h.ry) * 0.45); m.rotation.y = h.ry; }
      else m.position.set(it.x, inVan(it) ? 0.24 : 0, it.z); // van gear sits on its plank, above the raised van floor
    }
  }

  // Flour piles (and his footprints in them), the knocked-over sign.
  (snap.flour || []).forEach((f, i) => {
    const m = flourMeshes[i];
    if (m && m.userData.prints === f.prints) return;
    m?.removeFromParent();
    flourMeshes[i] = Object.assign(flourMesh(f.prints), { userData: { prints: f.prints } });
    flourMeshes[i].position.x = f.x; flourMeshes[i].position.z = f.z; scene.add(flourMeshes[i]);
  });
  const flip = (snap.decor || []).includes('signs');
  if (flip !== signsFlipped) { signsFlipped = flip; house.roomSigns.forEach((m) => (m.rotation.z = flip ? Math.PI : 0)); }
  $('chat').classList.toggle('hide', !snap.stream || ended);
  if (snap.stream) $('chatLive').textContent = `● LIVE · ${snap.stream} watching`;
  if ((snap.sign || signDown) && house.sign.position.y > 0.1) { house.sign.position.y = 0.05; house.sign.rotation.set(-Math.PI / 2, 0, 0.4); }

  // Ghost.
  animateIntroCrew(now / 1000);
  const g = snap.ghost;
  ghost.visible = !!g.vis && !introOn;
  if (cine?.peek) { // he peeks out of the bedroom doorway at the end of Dale's call
    ghost.visible = true;
    ghost.position.set(36.25, 0.1 + Math.sin(now / 400) * 0.08, 11.6);
    ghost.rotation.y = Math.atan2(camera.position.x - 36.25, camera.position.z - 11.6);
  } else if (ghost.visible) {
    ghost.position.x += (g.x - ghost.position.x) * Math.min(1, dt * 8);
    ghost.position.z += (g.z - ghost.position.z) * Math.min(1, dt * 8);
    if (Math.hypot(g.x - ghost.position.x, g.z - ghost.position.z) > 3) ghost.position.set(g.x, 0, g.z);
    ghost.position.y = 0.1 + Math.sin(now / 400) * 0.08;
    ghost.rotation.y = Math.atan2(me.x - ghost.position.x, me.z - ghost.position.z);
  }
  const gd = Math.hypot(g.x - me.x, g.z - me.z);
  V.setDrone((g.mode === 'hunt' || g.mode === 'chase') && !ended ? Math.max(0, 1 - gd / 14) : 0);
  // Heartbeat when he's visible and close.
  if (g.vis && !ended && gd < 9 && now / 1000 > nextBeat) { nextBeat = now / 1000 + 0.35 + gd * 0.09; V.sfx.heartbeat(1 - gd / 10); }

  // Flashlight flicker grows with his anger.
  const lvl = Math.min(4, Math.floor(snap.anger / 25));
  V.setAmbience(lvl, !ended);
  nextCreak -= dt;
  if (nextCreak <= 0) { nextCreak = (8 + Math.random() * 14) / (1 + lvl * 0.6); V.sfx.creak(); }
  const heldId = held ? cfg.items.indexOf(held) : null;
  if (heldId !== lastHeld) { if (heldId !== null) V.sfx.pickup(); else V.sfx.thud(); lastHeld = heldId; }
  if (flicker <= 0 && Math.random() < dt * [0, 0.08, 0.2, 0.5, 0.9][lvl]) flicker = 0.1 + Math.random() * 0.35;
  flicker -= dt;
  blackout -= dt;
  const lit = held?.kind === 'flashlight'; // no flashlight in hand, no light
  const strobe = g.mode === 'chase' && !ended && (now / 90 | 0) % 2 === 0; // hunting: every light flashes nonstop
  torch.intensity = !lit || blackout > 0 || strobe ? 0 : flicker > 0 ? (Math.random() < 0.5 ? 0 : 3) : 14;
  lamp.intensity = blackout > 0 || strobe ? 0 : flicker > 0 ? 1 : 6;
  vanBulb.intensity = strobe ? 0 : Math.random() < 0.03 ? 0.4 : 3; // it's been dying since 2009
  streetLamp.intensity = strobe ? 1 : 8;
  // Your gear's readout: thermometer, remote, vac.
  gearTick(now, held, g);
  // The van monitor: redraw twice a second; it goes to static more when he's angry (E on it to smack it).
  if (now > tvT) { tvT = now + 500; if (!tvStatic && Math.random() < 0.02 + lvl * 0.03) tvStatic = 1; drawTV(lvl); }
  radioTick(mine, lvl);
  animateSmack(dt);

  updateHud(lvl, loud, down);
  minimap.draw(me, snap, cfg, myId);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
window.__psh = { me, get game() { return game; }, get snap() { return snap; }, shot: (k) => (cine = k && { shot: SHOTS[k], t0: 0, dur: 1, peek: k === 'peek' }), crew: buildIntroCrew, intro: (on) => (introOn = on) }; // console debugging; shot('peek') freezes a cutscene shot

// What your gear says. Junk-tier: the thermometer sometimes just says how done the meat is.
function gearTick(now, held, g) {
  const want = held?.kind === 'vac' && vacOn && !ended;
  V.setVac(want, g.suck || 0);
  const led = held && itemMeshes.get(cfg.items.indexOf(held))?.getObjectByName('led');
  if (now < readT) return;
  readT = now + 500;
  reading = '';
  if (!held) return;
  const d = (o) => Math.hypot(o.x - me.x, o.z - me.z);
  if (held.kind === 'thermo') {
    const room = tileAt(me.x, me.z), base = cfg.temps[room] ?? (inVan(me) ? 21 : 9);
    const t = (base + (Math.random() - 0.5)).toFixed(1);
    reading = Math.random() < (cfg.upgrades?.includes('celsius') ? 0 : 0.08) ? '🌡 MEDIUM RARE' : `🌡 ${t}°C${base < 0 ? ' ❄ brrr' : ''}`;
    if (base < 0) V.sfx.beep(2400, 0.06);
  }
  if (held.kind === 'emf') {
    let lvl = 1;
    const range = cfg.upgrades?.includes('batteries') ? 3.8 : 2.5;
    for (const e of snap.emf || []) if (d(e) < range) lvl = Math.max(lvl, e.lvl);
    if (g.mode !== 'lurk' && d(g) < 3) lvl = Math.max(lvl, 3);
    reading = `📺 "EMF" ${'▮'.repeat(lvl)}${'▯'.repeat(5 - lvl)} ${lvl}${lvl === 5 ? '  !!!!!' : ''}`;
    if (led) led.material.emissive.setHex(lvl >= 5 ? 0xff2020 : lvl >= 2 ? 0x801010 : 0x000000);
    if (lvl >= 2) V.sfx.beep(900 + lvl * 300, 0.04 + lvl * 0.02);
  }
  if (held.kind === 'box') reading = '📻 Spirit box on. Ask out loud: "where are you?" "how old are you?" "what do you want?"';
  if (held.kind === 'camera') reading = '📷 Click: photo. He might show up even when you can\'t see him.';
  if (held.kind === 'flour') reading = '🥖 Click: dump flour on the floor. Check it later for footprints.';
  if (held.kind === 'ruler') reading = '📏 Click: measure whatever is in front of you.';
  if (held.kind === 'vac') reading = `🌀 Hold click: vacuum. Dial set to: ${snap.journal.type ? TYPES[snap.journal.type].name : '??? (set it in the journal)'}`;
  if (held.kind === 'offering') reading = `Drop it (G) inside the ritual circle in the living room to lure him.`;
  if (held.kind === 'ipad') reading = '📱 Drop it (G) somewhere in the house to go live. Chat helps. Probably.';
  if (held.kind === 'nametag') { // HELLO my name is: half the letters scratched out
    const n = cfg.ghostName.first;
    reading = `🏷 HELLO my name is: ${snap.nameKnown ? n.toUpperCase() : [...n.toUpperCase()].map((c, i) => (i % 2 ? '#' : c)).join(' ')}`;
  }
}

function updateHud(lvl, loud, down) {
  const mine = snap.players.find((p) => p.id === myId); // sanity is only shown on the van monitor (user decision)
  drawPlayers();
  [0, 1].forEach((i) => {
    const id = mine?.inv[i], it = id != null ? cfg.items[id] : null, el = $('slot' + i);
    el.classList.toggle('on', mine?.active === i);
    el.textContent = `${i + 1}: ${it ? it.label : '(empty)'}`;
  });
  if (!nearTV() || ended || introOn) crtOpen = false;
  $('crt').classList.toggle('hide', !crtOpen);
  $('book').classList.toggle('hide', !crtOpen);
  if (crtOpen) { const h = journalHtml(); if ($('book').dataset.h !== h) { $('book').innerHTML = h; $('book').dataset.h = h; } }
  // In-world clock, just for the mood. No deadline anymore.
  const m = 50 + Math.floor(snap.t / 60);
  $('timer').textContent = `${m >= 60 ? Math.floor(m / 60) + 8 : 8}:${String(m % 60).padStart(2, '0')} PM · 13 Maple Court`;
  const lv = V.recentLevel(700);
  $('volWord').textContent = V.micStream ? `mic: ${lv ? V.volClass(lv) : 'quiet'}` : 'mic off: press Enter to type';
  // Vacuuming him: a progress bar while he's in the circle and someone's on him.
  const suck = snap.ghost.suck || 0;
  $('emerg').classList.toggle('hide', !(suck > 0) || ended);
  if (suck > 0) $('emerg').textContent = `SUCKING HIM UP... ${'█'.repeat(Math.round(suck * 10))}${'░'.repeat(10 - Math.round(suck * 10))}`;

  // Mirrors what E does on the host (game.use): same order.
  let prompt = '';
  const d2 = (o) => Math.hypot(o.x - me.x, o.z - me.z);
  if (!down && !ended && mine) {
    const hid = mine.hidden >= 0;
    const downed = snap.players.find((p) => p.down && p.id !== myId && p.body && d2(p.body) < 1.6);
    const it = snap.items.find((i) => !i.holder && d2(i) < 1.6);
    const closet = CLOSETS.find((c) => Math.hypot(c.fx - me.x, c.fz - me.z) < 1.1 && !snap.players.some((p) => p.hidden === c.id));
    const door = DOORS.map((d) => [d, d2(d)]).filter(([, dd]) => dd < 2.2).sort((a, b) => a[1] - b[1])[0]?.[0];
    const full = mine.inv.every((id) => id != null);
    if (hid) prompt = 'E: get out · stay quiet in here, he hears you';
    else if (crtOpen) prompt = 'E: close the monitor';
    else if (tvStatic && nearTV()) prompt = 'E: smack the monitor';
    else if (nearTV()) prompt = 'E: look at the monitor + journal';
    else if (downed) prompt = `E: wake up ${downed.name}`;
    else if (it) prompt = full ? 'Both hands full. G drops what you\'re holding.' : `E: pick up ${cfg.items[it.id].label}`;
    else if (held?.kind === 'offering' && d2(CIRCLE) < CIRCLE.r) prompt = 'G: drop it here to lure him';
    else if (closet) prompt = 'E: hide in the closet';
    else if (door) prompt = door.id === FRONT_DOOR() && snap.locked ? 'Locked. He locked it.' : `E: ${closed.has(door.id) ? 'open' : 'close'} the door`;
    else if (inVan(me) && !mine.inv.some((id) => id != null)) prompt = 'Grab a flashlight and some ghost gear.';
  }
  $('prompt').textContent = prompt;
  $('held').textContent = reading;
}
