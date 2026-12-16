// Mic level, speech recognition, text-to-speech and synthesized sound effects.
export const ctx = new (window.AudioContext || window.webkitAudioContext)();
export let micStream = null;
let analyser = null;
const buf = new Float32Array(1024);

// Loudness calibration: "normal" is the peak level measured while talking normally.
export const cal = { normal: 0.08 };
const recent = []; // [time, rms] for the last few seconds

export async function startMic() {
  // No auto gain: it would flatten whispers and shouts to the same level.
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
  analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(micStream).connect(analyser);
  return micStream;
}

export function level() {
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(buf);
  let s = 0;
  for (const v of buf) s += v * v;
  const rms = Math.sqrt(s / buf.length);
  const now = performance.now();
  recent.push([now, rms]);
  while (recent.length && recent[0][0] < now - 4000) recent.shift();
  return rms;
}
// Typical speaking level: the 75th percentile of frames above the noise gate.
// (The single loudest frame is a spike, a 'p' or a desk bump, and made normal talk read as a whisper.)
const GATE = 0.006;
export function speechLevel(values) {
  const v = values.filter((x) => x > GATE).sort((a, b) => a - b);
  return v.length < 5 ? 0 : v[Math.floor(v.length * 0.75)];
}
// How loud the sentence just recognized was (recognition reports a second or two late).
export const recentLevel = (ms = 4000) => speechLevel(recent.filter((r) => r[0] > performance.now() - ms).map((r) => r[1]));
export const volClass = (rms) => (rms < cal.normal * 0.45 ? 'whisper' : rms > cal.normal * 1.9 ? 'shout' : 'normal');

export async function calibrate(seconds = 3) {
  const end = performance.now() + seconds * 1000, vals = [];
  while (performance.now() < end) { vals.push(level()); await new Promise((r) => setTimeout(r, 20)); }
  const lv = speechLevel(vals);
  if (lv > 0.01) cal.normal = lv;
  return lv;
}

// Speech recognition (Chrome, Edge, Safari). Calls onText(text) for each finished sentence.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canRecognize = !!SR;
let rec = null, wanted = false;
export function startRecognition(onText, onState) {
  if (!SR) return false;
  rec = new SR();
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = false;
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++)
      if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim());
  };
  rec.onerror = (e) => onState?.(e.error);
  rec.onend = () => { if (wanted) setTimeout(() => { try { rec.start(); } catch {} }, 200); }; // Chrome stops after silence
  wanted = true;
  rec.start();
  onState?.('listening');
  return true;
}
export function stopRecognition() { wanted = false; try { rec?.stop(); } catch {} }

// Voices are gibberish babble, not text-to-speech (user: TTS sounded way too robotic). The words
// are in the subtitles. Dale: fast and chipper through a crackly phone. Ghost: low, wobbly, echoey,
// coming from where he is. Spirit box: the ghost through a car radio.
// While the game itself is talking, ignore what the mic hears (no headphones = it hears itself).
export let ttsUntil = 0;
// Player volume settings (0..1), set from the settings menu.
export const vol = { master: 1, music: 1, voices: 1, team: 1 };
export function setVolumes(v) {
  Object.assign(vol, v);
  out.gain.setTargetAtTime(0.6 * vol.master, ctx.currentTime, 0.05);
  team.gain.setTargetAtTime(vol.master * vol.team, ctx.currentTime, 0.05);
  voiceBus.gain.setTargetAtTime(vol.master * vol.voices, ctx.currentTime, 0.05);
  music?.bus.gain.setTargetAtTime(0.16 * vol.music, ctx.currentTime, 0.05);
}
const VOWELS = [[800, 1200], [400, 2000], [300, 2300], [450, 800], [325, 700]]; // a e i o u formants
const VOICES = {
  realtor: { base: 210, syl: 0.085, wave: 'sawtooth', spread: 0.35 },
  mom: { base: 290, syl: 0.1, wave: 'triangle', spread: 0.4, wobble: 4 },
  ghost: { base: 92, syl: 0.17, wave: 'triangle', spread: 0.25, wobble: 6 },
  box: { base: 130, syl: 0.13, wave: 'sawtooth', spread: 0.3 },
};
// at: { x, z } makes it positional (the ghost). Returns how long it talks, in seconds.
export function speak(text, who, onEnd, at) {
  const v = VOICES[who] || VOICES.ghost, t0 = ctx.currentTime + 0.05;
  const words = text.replace(/\p{Extended_Pictographic}/gu, '').split(/\s+/).filter(Boolean).length;
  const n = Math.max(2, Math.min(40, Math.round(words * 1.6)));
  // The chain: syllables -> character filter -> (positional) -> voice volume.
  const bus = ctx.createGain(); bus.gain.value = 0.5;
  let end = bus;
  if (who === 'realtor' || who === 'box' || who === 'mom') { // phone / car radio band
    const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = who === 'box' ? 600 : 450; lp.type = 'lowpass'; lp.frequency.value = who === 'box' ? 2200 : 3200;
    end.connect(hp).connect(lp); end = lp;
  }
  if (who === 'ghost') { // echo in an empty house
    const d = ctx.createDelay(1), fb = ctx.createGain(), mix = ctx.createGain();
    d.delayTime.value = 0.23; fb.gain.value = 0.35;
    end.connect(mix); end.connect(d).connect(fb).connect(d); d.connect(mix); end = mix;
  }
  if (at) {
    const pan = ctx.createPanner();
    Object.assign(pan, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1.2, maxDistance: 40 });
    pan.positionX.value = at.x; pan.positionY.value = 1.4; pan.positionZ.value = at.z;
    end.connect(pan); end = pan;
  }
  end.connect(voiceBus);
  let t = t0;
  for (let i = 0; i < n; i++) {
    const len = v.syl * (0.7 + Math.random() * 0.6), [f1, f2] = VOWELS[(Math.random() * 5) | 0];
    const o = ctx.createOscillator(); o.type = v.wave;
    const f = v.base * (1 - v.spread / 2 + Math.random() * v.spread) * (i === n - 1 && /\?$/.test(text) ? 1.3 : 1); // questions go up
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.2), t + len);
    if (v.wobble) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = v.wobble; lg.gain.value = f * 0.04; lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + len); }
    const g = ctx.createGain();
    for (const [ff, q] of [[f1, 6], [f2, 9]]) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; o.connect(bp).connect(g); }
    env(g, t, 0.015, 1.4, len).connect(bus);
    o.start(t); o.stop(t + len + 0.02);
    t += len + (Math.random() < 0.15 ? 0.09 : 0.012); // little pauses between "words"
  }
  if (who === 'box' || who === 'realtor' || who === 'mom') { const s = noise(t - t0 + 0.2), g = ctx.createGain(); g.gain.value = who === 'box' ? 0.08 : 0.025; s.connect(g).connect(end === bus ? bus : voiceBus); s.start(t0); }
  const dur = t - t0;
  ttsUntil = Math.max(ttsUntil, performance.now() + dur * 1000 + 600);
  if (onEnd) setTimeout(onEnd, dur * 1000 + 150);
  return dur;
}

// --- sound effects ---
const out = ctx.createGain(); out.gain.value = 0.6; out.connect(ctx.destination);
export const team = ctx.createGain(); team.connect(ctx.destination); // teammates' voice chat
const voiceBus = ctx.createGain(); voiceBus.connect(ctx.destination); // Dale, the ghost, the spirit box
function noise(sec) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function env(node, t0, a, peak, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  node.connect(g); return g;
}
export const sfx = {
  smack() { // open palm on a CRT: slap, plastic thunk, a rattle, then the tube buzzes back to life
    const t = ctx.currentTime;
    const slap = noise(0.1), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    slap.connect(hp); env(hp, t, 0.002, 2.2, 0.08).connect(out); slap.start(t);
    const thunk = noise(0.25), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    thunk.connect(lp); env(lp, t, 0.004, 2.5, 0.22).connect(out); thunk.start(t);
    for (let i = 1; i < 4; i++) { // loose parts rattling inside
      const r = noise(0.04), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500 + i * 700;
      r.connect(bp); env(bp, t + i * 0.05, 0.002, 0.6 / i, 0.04).connect(out); r.start(t + i * 0.05);
    }
    const buzz = ctx.createOscillator(); buzz.type = 'sawtooth'; buzz.frequency.setValueAtTime(90, t + 0.15); buzz.frequency.linearRampToValueAtTime(60, t + 0.5);
    env(buzz, t + 0.15, 0.01, 0.12, 0.5).connect(out); buzz.start(t + 0.15); buzz.stop(t + 0.55);
    const whine = ctx.createOscillator(); whine.frequency.value = 7800; // the tube warming up
    env(whine, t + 0.3, 0.05, 0.03, 0.9).connect(out); whine.start(t + 0.3); whine.stop(t + 0.95);
  },
  knock(gain = 1) {
    for (let i = 0; i < 3; i++) {
      const t = ctx.currentTime + i * 0.22, n = noise(0.2), f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 220; n.connect(f);
      env(f, t, 0.005, 1.6 * gain, 0.18).connect(out); n.start(t);
    }
  },
  chime() {
    [660, 990].forEach((hz, i) => {
      const o = ctx.createOscillator(), t = ctx.currentTime + i * 0.12;
      o.type = 'triangle'; o.frequency.value = hz;
      env(o, t, 0.01, 0.25, 0.9).connect(out); o.start(t); o.stop(t + 1);
    });
  },
  summon() {
    const n = noise(2.5), f = ctx.createBiquadFilter(), t = ctx.currentTime;
    f.type = 'bandpass'; f.Q.value = 4;
    f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(120, t + 2.4);
    n.connect(f); env(f, t, 0.05, 1.4, 2.4).connect(out); n.start(t);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(55, t);
    o.frequency.linearRampToValueAtTime(41, t + 2.4);
    env(o, t, 0.3, 0.25, 2.5).connect(out); o.start(t); o.stop(t + 2.6);
  },
  flash() {
    const n = noise(0.08), t = ctx.currentTime;
    env(n, t, 0.001, 0.5, 0.07).connect(out); n.start(t);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(3000, t); o.frequency.exponentialRampToValueAtTime(8000, t + 0.6);
    env(o, t + 0.05, 0.05, 0.03, 0.7).connect(out); o.start(t); o.stop(t + 0.8);
  },
  ring(at) { // his flip phone, ringing somewhere in the house
    const t = ctx.currentTime;
    for (let i = 0; i < 6; i++) { const o = ctx.createOscillator(), s0 = t + i * 0.18 + Math.floor(i / 2) * 0.5; o.type = 'square'; o.frequency.value = i % 2 ? 1320 : 1760; env(o, s0, 0.005, 0.12, 0.15).connect(placed(at)); o.start(s0); o.stop(s0 + 0.16); }
  },
  microwave(at) { // beep beep beep. fish.
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 2000; env(o, t + i * 0.4, 0.005, 0.15, 0.25).connect(placed(at)); o.start(t + i * 0.4); o.stop(t + i * 0.4 + 0.26); }
  },
  doorbell() {
    [784, 622].forEach((hz, i) => {
      const o = ctx.createOscillator(), t = ctx.currentTime + i * 0.55;
      o.type = 'sine'; o.frequency.value = hz;
      env(o, t, 0.01, 0.5, 1.4).connect(out); o.start(t); o.stop(t + 1.5);
    });
  },
  // Footsteps: a short filtered tap, different per floor.
  step(surface, run) {
    const f = { carpet: [260, 0.25], tile: [2200, 0.35], wood: [700, 0.4], concrete: [1300, 0.3] }[surface] || [700, 0.35];
    const n = noise(0.08), bp = ctx.createBiquadFilter(), t = ctx.currentTime;
    bp.type = 'bandpass'; bp.frequency.value = f[0] * (0.9 + Math.random() * 0.2); bp.Q.value = 1.2;
    n.connect(bp); env(bp, t, 0.002, f[1] * (run ? 1.4 : 1), 0.07).connect(out); n.start(t);
  },
  creak() {
    const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), t = ctx.currentTime, d = 0.6 + Math.random() * 0.9;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70 + Math.random() * 40, t);
    for (let i = 1; i < 8; i++) o.frequency.linearRampToValueAtTime(60 + Math.random() * 90, t + (d * i) / 8);
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 9;
    o.connect(bp); env(bp, t, 0.1, 0.35, d).connect(out); o.start(t); o.stop(t + d + 0.1);
  },
  heartbeat(gain = 1) {
    [0, 0.18].forEach((dt, i) => {
      const o = ctx.createOscillator(), t = ctx.currentTime + dt;
      o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.15);
      env(o, t, 0.005, (i ? 0.6 : 0.9) * gain, 0.18).connect(out); o.start(t); o.stop(t + 0.2);
    });
  },
  pickup() {
    const n = noise(0.15), hp = ctx.createBiquadFilter(), t = ctx.currentTime;
    hp.type = 'highpass'; hp.frequency.value = 2500; n.connect(hp); env(hp, t, 0.01, 0.35, 0.14).connect(out); n.start(t);
  },
  page() {
    const n = noise(0.35), bp = ctx.createBiquadFilter(), t = ctx.currentTime;
    bp.type = 'bandpass'; bp.Q.value = 0.8; bp.frequency.setValueAtTime(1200, t); bp.frequency.exponentialRampToValueAtTime(4000, t + 0.3);
    n.connect(bp); env(bp, t, 0.04, 0.3, 0.32).connect(out); n.start(t);
  },
  click() {
    const o = ctx.createOscillator(), t = ctx.currentTime;
    o.type = 'square'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(440, t + 0.06);
    env(o, t, 0.002, 0.12, 0.08).connect(out); o.start(t); o.stop(t + 0.1);
  },
  boing() { // menu hover: cheap cartoon spring
    const o = ctx.createOscillator(), t = ctx.currentTime;
    o.type = 'triangle'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.08); o.frequency.exponentialRampToValueAtTime(400, t + 0.18);
    env(o, t, 0.005, 0.08, 0.2).connect(out); o.start(t); o.stop(t + 0.22);
  },
  pickupPhone() {
    const n = noise(0.05), t = ctx.currentTime;
    env(n, t, 0.001, 0.4, 0.04).connect(out); n.start(t);
    const o = ctx.createOscillator(); o.frequency.value = 350; env(o, t + 0.08, 0.01, 0.04, 0.3).connect(out); o.start(t); o.stop(t + 0.4);
  },
  sting() { // big scare
    const t = ctx.currentTime;
    [311, 330, 349, 370].forEach((hz) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz;
      const g = env(o, t, 0.01, 0.12, 1.6); g.connect(out); o.start(t); o.stop(t + 1.7);
    });
    sfx.knock(1.2);
  },
  squelch() { // walkie key-up / key-down
    const n = noise(0.12), bp = ctx.createBiquadFilter(), t = ctx.currentTime;
    bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.5;
    n.connect(bp); env(bp, t, 0.005, 0.3, 0.12).connect(out); n.start(t);
  },
  moan(at) { // The Moaner, from wherever he is
    const t = ctx.currentTime, o = ctx.createOscillator(), lp = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.linearRampToValueAtTime(70, t + 2.2);
    lp.type = 'lowpass'; lp.frequency.value = 500; o.connect(lp);
    env(lp, t, 0.6, 0.5, 2.4).connect(placed(at)); o.start(t); o.stop(t + 2.5);
  },
  breath() { // over the walkies. Gross.
    const t = ctx.currentTime;
    for (const [d, f] of [[0, 900], [1.1, 700]]) {
      const n = noise(1), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.8;
      n.connect(bp); env(bp, t + d, 0.35, 0.5, 0.9).connect(out); n.start(t + d);
    }
  },
  boxStatic(at) { // car radio sweeping stations: kssh-kssh
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const n = noise(0.2), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 2000;
      n.connect(bp); env(bp, t + i * 0.18, 0.01, 0.35, 0.15).connect(placed(at)); n.start(t + i * 0.18);
    }
  },
  beep(hz = 1800, gain = 0.15) { // thermometer / remote
    const t = ctx.currentTime, o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz;
    env(o, t, 0.003, gain, 0.07).connect(out); o.start(t); o.stop(t + 0.08);
  },
  poof() { // flour
    const t = ctx.currentTime, n = noise(0.4), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    n.connect(lp); env(lp, t, 0.02, 0.8, 0.35).connect(out); n.start(t);
  },
  slurp() { // he goes into the vac
    const t = ctx.currentTime, o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(600, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.9);
    env(o, t, 0.02, 0.5, 1).connect(out); o.start(t); o.stop(t + 1);
  },
  thud() {
    const o = ctx.createOscillator(), t = ctx.currentTime;
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    env(o, t, 0.005, 1, 0.35).connect(out); o.start(t); o.stop(t + 0.4);
  },
};

// Hunt drone: a low growl whose volume follows how close the ghost is.
let drone = null;
export function setDrone(v) {
  if (!drone) {
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 46; f.type = 'lowpass'; f.frequency.value = 300;
    lfo.frequency.value = 5; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.value = 0; o.connect(f); f.connect(g); g.connect(out); o.start(); lfo.start();
    drone = g;
  }
  drone.gain.setTargetAtTime(v * 0.5, ctx.currentTime, 0.2);
}

// Old-house ambience: rumbling air, a fridge hum, and a sour note that rises with his anger.
let amb = null;
export function startAmbience() {
  if (amb) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; } // brown noise
  const air = ctx.createBufferSource(); air.buffer = b; air.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
  const ag = ctx.createGain(); ag.gain.value = 0.35;
  air.connect(lp).connect(ag).connect(out); air.start();
  const hum = ctx.createOscillator(); hum.frequency.value = 120; const hg = ctx.createGain(); hg.gain.value = 0.012;
  hum.connect(hg).connect(out); hum.start();
  const sour = ctx.createOscillator(), sour2 = ctx.createOscillator(), sg = ctx.createGain();
  sour.type = sour2.type = 'triangle'; sour.frequency.value = 98; sour2.frequency.value = 104;
  sg.gain.value = 0; sour.connect(sg); sour2.connect(sg); sg.connect(out); sour.start(); sour2.start();
  amb = { ag, sg };
}
export function setAmbience(level, on = true) {
  if (!amb) return;
  amb.ag.gain.setTargetAtTime(on ? 0.35 + level * 0.1 : 0, ctx.currentTime, 0.5);
  amb.sg.gain.setTargetAtTime(on ? [0, 0.01, 0.025, 0.04, 0.06][level] : 0, ctx.currentTime, 0.8);
}

// Menu music: an original cheesy-spooky kazoo tune (sawtooth + vibrato through a nasal band-pass).
let music = null;
export function startMenuMusic() {
  if (music) return;
  const bus = ctx.createGain(); bus.gain.value = 0.16 * vol.music; bus.connect(out);
  const kazoo = ctx.createBiquadFilter(); kazoo.type = 'bandpass'; kazoo.frequency.value = 1100; kazoo.Q.value = 2.5; kazoo.connect(bus);
  const N = (n) => 440 * 2 ** ((n - 69) / 12);
  // D minor-ish: dun dun DUN, a goofy chromatic slide, and a "ta-da" that misses.
  const melody = [62, 65, 69, 68, 69, 65, 62, null, 61, 64, 67, 66, 67, 64, 61, null,
                  62, 65, 69, 72, 71, 70, 69, 65, 67, 64, 61, 62, null, 74, 73, null];
  const bass = [38, null, 45, null, 38, null, 45, null, 37, null, 45, null, 37, null, 45, null];
  const beat = 60 / 150 / 2;
  let i = 0, on = true;
  const tick = () => {
    if (!on) return;
    const t = ctx.currentTime + 0.05, m = melody[i % melody.length], bn = bass[i % bass.length];
    if (m) {
      const o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = N(m); vib.frequency.value = 6; vg.gain.value = 6;
      vib.connect(vg).connect(o.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.02); g.gain.setTargetAtTime(0, t + beat * 0.8, 0.03);
      o.connect(g).connect(kazoo); o.start(t); vib.start(t); o.stop(t + beat + 0.2); vib.stop(t + beat + 0.2);
    }
    if (bn) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = N(bn);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + beat * 1.6);
      o.connect(g).connect(bus); o.start(t); o.stop(t + beat * 1.7);
    }
    i++;
    music.timer = setTimeout(tick, beat * 1000);
  };
  music = { bus, stop() { on = false; clearTimeout(music.timer); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.2); music = null; } };
  tick();
}
export const stopMenuMusic = () => music?.stop();

// Walkie sound: phone-band filter and a little clipping. One chain per teammate.
export function walkieFilter() {
  const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), sh = ctx.createWaveShaper();
  hp.type = 'highpass'; hp.frequency.value = 500; lp.type = 'lowpass'; lp.frequency.value = 2600;
  const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 3); }
  sh.curve = c; hp.connect(lp).connect(sh);
  return { input: hp, output: sh };
}
// Radio hiss while anyone's transmitting.
let hiss = null;
export function setHiss(level) {
  if (!hiss) {
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000;
    hiss = ctx.createGain(); hiss.gain.value = 0;
    src.connect(bp).connect(hiss).connect(out); src.start();
  }
  hiss.gain.setTargetAtTime(level, ctx.currentTime, 0.05);
}

// A sound that comes from somewhere in the house.
function placed(at) {
  if (!at) return out;
  const pan = ctx.createPanner();
  Object.assign(pan, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1.2, maxDistance: 40 });
  pan.positionX.value = at.x; pan.positionY.value = 1.4; pan.positionZ.value = at.z;
  pan.connect(out); return pan;
}
// Dale's shop vac: a whiny motor while you hold it on. Pitch climbs while it's sucking something.
let vacNode = null;
export function setVac(on, sucking = 0) {
  if (on && !vacNode) {
    const o = ctx.createOscillator(), n = noise(2), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 140; n.loop = true; lp.type = 'lowpass'; lp.frequency.value = 1400;
    o.connect(lp); n.connect(lp); lp.connect(g).connect(out); g.gain.value = 0;
    g.gain.setTargetAtTime(0.18, ctx.currentTime, 0.1); o.start(); n.start();
    vacNode = { o, n, g };
  }
  if (!on && vacNode) { const v = vacNode; vacNode = null; v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => { v.o.stop(); v.n.stop(); }, 400); }
  if (vacNode) vacNode.o.frequency.setTargetAtTime(140 + sucking * 260, ctx.currentTime, 0.1);
}
