// Bunyi disintesis WebAudio: enjin V6 hibrid (ikut RPM), tayar berdecit, angin, dan kesan UI. Tiada fail audio.
let ctx = null, master = null, musicBus = null, on = true, sfxVol = 0.85, musVol = 0.6, musOn = true;
let eng = null, skid = null, wind = null;

export function audioOn(v) { on = v; applyVol(); }
// kelantangan: kesan bunyi (enjin/SFX) & muzik berasingan
export function setVolumes(o) { if (o.sfxVol !== undefined) sfxVol = o.sfxVol; if (o.musicVol !== undefined) musVol = o.musicVol; if (o.music !== undefined) musOn = o.music; if (o.sound !== undefined) on = o.sound; applyVol(); }
function applyVol() { if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(on ? sfxVol : 0, t, 0.05); musicBus.gain.setTargetAtTime(on && musOn ? musVol * 0.55 : 0, t, 0.3); }
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ctx.createGain(); musicBus = ctx.createGain(); master.gain.value = 0; musicBus.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); musicBus.connect(comp); comp.connect(ctx.destination);
  applyVol(); if (wantMusic) musicStart();
}

// ---------- MUZIK MENU (synthwave disintesis, 4 bar berulang) ----------
let wantMusic = false, mTimer = 0, mStep = 0, mNext = 0, mDuck = null;
const BPM = 112, STEP = 60 / BPM / 4; // 1/16
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const BASS = [45, 41, 36, 43];
const ARP = [0, 1, 2, 1, 2, 0, 2, 1];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function mNote(freq, t, dur, type, vol, cut = 2000, dest = mDuck) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function mKick(t) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g).connect(musicBus); o.start(t); o.stop(t + 0.3); }
function mHat(t, v = 0.08) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(0.1); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f).connect(g).connect(musicBus); s.start(t); s.stop(t + 0.1); }
function mSnare(t) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(0.3); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); s.connect(f).connect(g).connect(musicBus); s.start(t); s.stop(t + 0.3); }
function schedule() {
  while (mNext < ctx.currentTime + 0.15) {
    const st = mStep % 64, bar = Math.floor(st / 16), b16 = st % 16, t = mNext; const ch = CHORDS[bar];
    if (b16 % 4 === 0) mKick(t); if (b16 === 4 || b16 === 12) mSnare(t); if (b16 % 2 === 1) mHat(t);
    if (b16 % 2 === 0) mNote(mtof(BASS[bar] - 12 + (b16 % 4 === 2 ? 12 : 0)), t, STEP * 1.8, 'sawtooth', 0.22, 600);
    mNote(mtof(ch[ARP[b16 % 8]] + 12), t, STEP * 1.6, 'square', 0.05, 2500);
    if (b16 === 0) for (const n of ch) mNote(mtof(n), t, STEP * 15, 'sawtooth', 0.045, 1200);
    mNext += STEP; mStep++;
  }
}
export function musicStart() {
  wantMusic = true; if (!ctx || mTimer) return;
  if (!mDuck) { mDuck = ctx.createGain(); mDuck.gain.value = 1; mDuck.connect(musicBus); }
  mNext = ctx.currentTime + 0.1; mStep = 0; applyVol(); mTimer = setInterval(schedule, 40);
}
export function musicStop() { wantMusic = false; if (mTimer) { clearInterval(mTimer); mTimer = 0; } }
function noiseBuf(sec = 2) {
  if (!noiseCache[sec]) noiseCache[sec] = makeNoise(sec); return noiseCache[sec];
}
const noiseCache = {};
function makeNoise(sec) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
}

export function engineStart() {
  if (!ctx || eng) return;
  const g = ctx.createGain(); g.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = 3;
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
  const o2 = ctx.createOscillator(); o2.type = 'square';
  const o3 = ctx.createOscillator(); o3.type = 'sawtooth';
  const g2 = ctx.createGain(); g2.gain.value = 0.35; const g3 = ctx.createGain(); g3.gain.value = 0.25;
  o1.connect(lp); o2.connect(g2).connect(lp); o3.connect(g3).connect(lp); lp.connect(g).connect(master);
  o1.start(); o2.start(); o3.start();
  // decit tayar
  const ns = ctx.createBufferSource(); ns.buffer = noiseBuf(); ns.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 6;
  const sg = ctx.createGain(); sg.gain.value = 0; ns.connect(bp).connect(sg).connect(master); ns.start();
  // angin
  const wn = ctx.createBufferSource(); wn.buffer = noiseBuf(); wn.loop = true;
  const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 500;
  const wg = ctx.createGain(); wg.gain.value = 0; wn.connect(wl).connect(wg).connect(master); wn.start();
  eng = { g, lp, o1, o2, o3 }; skid = sg; wind = { g: wg, f: wl };
}
export function engineStop() {
  if (!eng) return;
  const t = ctx.currentTime;
  eng.g.gain.setTargetAtTime(0, t, 0.08); skid.gain.setTargetAtTime(0, t, 0.05); wind.g.gain.setTargetAtTime(0, t, 0.1);
  const e = eng; eng = null;
  setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.o3.stop(); } catch (er) { } }, 400);
}
// rpm 0..1, load 0..1 (pendikit), slip 0..1, speed01 0..1
export function engineUpdate(rpm, load, slip, speed01, boost) {
  if (!eng) return;
  const t = ctx.currentTime;
  const f = 70 + rpm * 260 + (boost ? 25 : 0);
  eng.o1.frequency.setTargetAtTime(f, t, 0.03); eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03); eng.o3.frequency.setTargetAtTime(f * 2.01, t, 0.03);
  eng.lp.frequency.setTargetAtTime(700 + load * 2600 + rpm * 1200, t, 0.05);
  eng.g.gain.setTargetAtTime(0.09 + load * 0.11 + rpm * 0.05, t, 0.05);
  skid.gain.setTargetAtTime(Math.min(0.22, slip * 0.25), t, 0.05);
  wind.g.gain.setTargetAtTime(speed01 * speed01 * 0.18, t, 0.1); wind.f.frequency.setTargetAtTime(300 + speed01 * 900, t, 0.1);
}

function tone(freq, dur, type = 'sine', vol = 0.2, slide = 0) {
  if (!ctx || !on) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function burst(dur, freq, vol = 0.4, q = 1) {
  if (!ctx || !on) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(dur + 0.1);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05);
}
export const sfx = {
  light: () => tone(520, 0.25, 'square', 0.12),
  go: () => { tone(880, 0.5, 'square', 0.14); tone(1320, 0.5, 'sine', 0.08); },
  crash: (k = 1) => { burst(0.35, 400, 0.5 * k, 0.8); tone(90, 0.3, 'triangle', 0.3 * k, -40); },
  bump: () => burst(0.15, 700, 0.25, 1.2),
  boost: () => { burst(0.6, 2500, 0.18, 0.6); tone(300, 0.5, 'sawtooth', 0.06, 500); },
  shift: () => burst(0.06, 3000, 0.08, 2),
  click: () => tone(1200, 0.06, 'square', 0.05),
  coin: () => { tone(1320, 0.08, 'square', 0.08); setTimeout(() => tone(1760, 0.12, 'square', 0.08), 70); },
  lap: () => { tone(660, 0.12, 'sine', 0.15); setTimeout(() => tone(990, 0.2, 'sine', 0.15), 120); },
  open: () => { burst(0.5, 900, 0.3, 0.7); tone(200, 0.6, 'sawtooth', 0.08, 600); },
  reveal: (r = 0) => { const b = [660, 784, 988, 1318][r] || 660; tone(b, 0.25, 'triangle', 0.15); setTimeout(() => tone(b * 1.5, 0.35, 'triangle', 0.12), 110); },
  fanfare: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.15), i * 140)),
  error: () => tone(160, 0.2, 'square', 0.1),
};
