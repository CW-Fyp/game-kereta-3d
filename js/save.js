// Simpanan progres (localStorage) + ekonomi asas.
import { CARS, UPGRADES, START_COINS, QUEST_POOL, ACHIEVEMENTS } from './data.js';

export const SAVE_KEY = 'apexFormula.v1', SET_KEY = 'apexFormula.set';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

const freshCar = () => ({ owned: false, up: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])), livery: 'std', liveries: ['std'] });

export function newSave() {
  const cars = {};
  for (const c of CARS) cars[c.id] = freshCar();
  cars.garuda.owned = true;
  return {
    v: 1, coins: START_COINS, xp: 0, level: 1, current: 'garuda', cars,
    parts: Object.fromEntries(UPGRADES.map((u) => [u.id, 2])),
    crates: { bronze: 1, silver: 0, gold: 0 },
    unlocked: 1, // bilangan litar terbuka
    career: { season: 1, round: 0, points: {}, results: [] },
    records: {}, // trackId -> { bestLap, bestPos }
    stats: { races: 0, wins: 0, podiums: 0, laps: 0, overtakes: 0, boosts: 0, crates: 0, upgrades: 0, clean: 0, fastest: 0, titles: 0, carsOwned: 1, maxedUp: 0 },
    daily: null, ach: {}, tutorial: false, name: 'PEMAIN',
  };
}

export function loadSave() {
  const s = load(SAVE_KEY);
  if (!s || s.v !== 1) return newSave();
  const base = newSave();
  // isi medan yang tiada (bila versi game bertambah)
  for (const k in base) if (s[k] === undefined) s[k] = base[k];
  for (const c of CARS) if (!s.cars[c.id]) s.cars[c.id] = freshCar();
  for (const k in base.stats) if (s.stats[k] === undefined) s.stats[k] = 0;
  for (const u of UPGRADES) { if (s.parts[u.id] === undefined) s.parts[u.id] = 0; for (const c of CARS) if (s.cars[c.id].up[u.id] === undefined) s.cars[c.id].up[u.id] = 0; }
  s.name = (String(s.name || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim() || 'PEMAIN').slice(0, 12); // nama selamat untuk dipapar
  return s;
}
export const writeSave = (s) => store(SAVE_KEY, s);
// kekunci lalai papan kekunci (2 slot setiap tindakan)
export const DEFAULT_KEYS = { gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], boost: ['ShiftLeft', 'KeyE'], drift: ['Space', ''], cam: ['KeyC', ''], reset: ['KeyR', ''], pause: ['Escape', 'KeyP'] };
export const loadSettings = () => {
  const st = Object.assign({ quality: 'auto', sound: true, music: true, musicVol: 0.6, sfxVol: 0.85, touchCtl: 'auto', steer: 'buttons', side: 'left', gyroInv: false, autoLand: true, autoGas: false, cam: 0, sens: 1, shake: true, ghost: true }, load(SET_KEY) || {});
  st.keys = Object.assign(JSON.parse(JSON.stringify(DEFAULT_KEYS)), st.keys || {});
  return st;
};
export const writeSettings = (st) => store(SET_KEY, st);

// statistik berkesan sebuah kereta selepas naik taraf (0-100+)
export function carStats(S, id) {
  const def = CARS.find((c) => c.id === id);
  const up = S ? S.cars[id].up : { eng: 0, aero: 0, tyre: 0, brake: 0, ers: 0 };
  const st = { ...def.stats };
  st.speed += up.eng * 2.4; st.accel += up.eng * 1.0 + up.tyre * 2.0;
  st.grip += up.aero * 2.0 + up.tyre * 0.8; st.brake += up.brake * 2.4; st.ers += up.ers * 2.6;
  for (const k in st) st[k] = Math.min(120, st[k]);
  return st;
}
export const rating = (st) => Math.round(st.speed * 2.2 + st.accel * 2 + st.grip * 2.2 + st.brake * 1.6 + st.ers * 1.5);

// Tukar statistik 0-100 kepada parameter fizik
export function physFromStats(st) {
  return {
    vmax: 70 + st.speed * 0.26,          // m/s  (≈ 300-360 km/h)
    acc: 9 + st.accel * 0.085,           // m/s² pada kelajuan rendah
    grip: 13 + st.grip * 0.11,           // had pecutan sisi asas (m/s²)
    aero: 0.0016 + st.grip * 0.000018,   // tambahan cengkaman ikut v²
    brake: 20 + st.brake * 0.16,         // m/s²
    ersCap: 4 + st.ers * 0.045,          // saat boost
    ersPow: 1.1 + st.ers * 0.0022,       // pengganda tujahan
  };
}

export const xpNeed = (lvl) => 400 + (lvl - 1) * 250;

// Misi harian: 3 misi ikut tarikh tempatan
export function ensureDaily(S) {
  const d = new Date(); const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  if (S.daily && S.daily.date === key) return S.daily;
  let seed = 0; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = QUEST_POOL.map((q) => q.id); const ids = [];
  while (ids.length < 3) { seed = (seed * 1664525 + 1013904223) >>> 0; const id = pool.splice(seed % pool.length, 1)[0]; ids.push(id); }
  S.daily = { date: key, ids, base: Object.fromEntries(ids.map((id) => { const q = QUEST_POOL.find((x) => x.id === id); return [id, S.stats[q.stat] || 0]; })), claimed: [] };
  return S.daily;
}
export function questProgress(S, id) {
  const q = QUEST_POOL.find((x) => x.id === id);
  return Math.min(q.need, (S.stats[q.stat] || 0) - (S.daily.base[id] || 0));
}
export function achProgress(S, a) { return Math.min(a.need, S.stats[a.stat] || 0); }
export const ACH = ACHIEVEMENTS;
