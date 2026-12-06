// Apex Formula 3D — aliran game: renderer, menu, garaj, crates, naik taraf, perlumbaan, HUD, kamera, kawalan, simpanan.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { CARS, LIVERIES, TRACKS, DIFFS, DRIVERS, POINTS, UPGRADES, MAX_UP, upCost, CRATES, RARITY, QUEST_POOL } from './data.js';
import { DEFAULT_KEYS, loadSave, writeSave, newSave, loadSettings, writeSettings, carStats, rating, physFromStats, xpNeed, ensureDaily, questProgress, achProgress, ACH } from './save.js';
import { Track, makeSky, THEMES, HALF_W } from './track.js';
import { CarModel, PlayerCar, AICar, aiProfile } from './car.js';
import { Particles, Skids } from './fx.js';
import { Garage } from './garage.js';
import { sfx, unlockAudio, audioOn, setVolumes, musicStart, musicStop, engineStart, engineStop, engineUpdate } from './audio.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const touchOn = () => ST.touchCtl === 'on' || (ST.touchCtl === 'auto' && isTouch);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const fmtT = (t) => { if (!isFinite(t) || t <= 0) return '--:--.---'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`; };
const fmtN = (n) => Math.round(n).toLocaleString('en-US');
const rnd = (a, b) => a + Math.random() * (b - a), rndI = (a, b) => Math.floor(rnd(a, b + 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let S = loadSave(); const ST = loadSettings(); setVolumes(ST);
const persist = () => writeSave(S);
const resolveQ = () => (ST.quality === 'auto' ? (window.__forceLow ? 'low' : 'high') : ST.quality);
let quality = resolveQ();

// ---------- RENDERER ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera()); composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.45, 0.93); composer.addPass(bloom);
const blurPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, strength: { value: 0 }, center: { value: new THREE.Vector2(0.5, 0.52) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; uniform vec2 center; varying vec2 vUv;
    void main(){ vec2 d = vUv - center; float r = length(d); vec4 c = vec4(0.0); float w = 0.0;
      for (int i = 0; i < 8; i++) { float f = float(i) / 7.0; float k = 1.0 - f * 0.5; c += texture2D(tDiffuse, vUv - d * strength * f * smoothstep(0.08, 0.6, r)) * k; w += k; }
      c /= w; vec3 col = c.rgb; float l = dot(col, vec3(0.299, 0.587, 0.114)); col = mix(vec3(l), col, 1.12); col = (col - 0.5) * 1.05 + 0.5;
      col *= 1.0 - 0.32 * smoothstep(0.45, 0.95, r); gl_FragColor = vec4(col, c.a); }`,
});
composer.addPass(blurPass); composer.addPass(new OutputPass());

function applyQuality() {
  const hi = quality === 'high'; const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(hi ? Math.min(dpr, isTouch ? 1.6 : 2) : Math.min(dpr, 1) * (isTouch ? 0.8 : 1));
  renderer.shadowMap.enabled = hi; bloom.enabled = hi;
  for (const sc of [garage?.scene, R?.scene]) if (sc) sc.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); });
  if (R?.sun) R.sun.castShadow = hi;
  resize();
}
function setQuality(q, auto = false) { if (q === quality) return; quality = q; applyQuality(); if (auto) toast('⚙️ Grafik diturunkan ke RENDAH (FPS rendah)'); }

// ---------- GARAJ (latar menu) ----------
let garage = null;
let mode = 'menu', screen = 'menu', paused = false;
let R = null; // keadaan perlumbaan

// ---------- LANDSKAP AUTOMATIK (semasa lumba) ----------
let forced = false; // true = paparan diputar 90° dengan CSS (iPhone tidak benarkan kunci orientasi)
const gameW = () => (forced ? innerHeight : innerWidth), gameH = () => (forced ? innerWidth : innerHeight);
function updateOrient() {
  const want = mode === 'race' && ST.autoLand && isTouch && innerHeight > innerWidth;
  document.documentElement.style.setProperty('--gw', innerWidth + 'px'); document.documentElement.style.setProperty('--gh', innerHeight + 'px');
  if (want !== forced) { forced = want; document.documentElement.classList.toggle('forceland', forced); }
}
async function lockLandscape() { // Android/Chrome: skrin penuh + kunci landskap (perlu ketikan pengguna)
  if (!ST.autoLand || !isTouch) return;
  try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { }
  try { await screen.orientation.lock('landscape'); } catch (e) { }
  setTimeout(resize, 300);
}
function unlockOrient() { try { screen.orientation.unlock(); } catch (e) { } try { if (document.fullscreenElement && !standalone()) document.exitFullscreen(); } catch (e) { } }
// vektor penunjuk relatif ke tengah elemen, dalam koordinat game (ambil kira putaran)
function ptrVec(e, el) { const r = el.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); if (forced) [dx, dy] = [dy, -dx]; return [dx, dy, r.width]; }

function resize() {
  updateOrient(); const w = gameW(), h = gameH(); renderer.setSize(w, h, false); composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  garage?.resize(w, h);
  if (R) { R.camera.aspect = w / h; R.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------- UI ASAS ----------
let toastT = 0;
function toast(t, ms = 2200) { const el = $('toast'); el.innerHTML = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms); }
function confirmBox(title, text, yes = 'YA') {
  return new Promise((res) => {
    $('mTitle').textContent = title; $('mText').innerHTML = text; $('mYes').textContent = yes; $('modal').classList.remove('hidden');
    const done = (v) => { $('modal').classList.add('hidden'); $('mYes').onclick = $('mNo').onclick = null; sfx.click(); res(v); };
    $('mYes').onclick = () => done(true); $('mNo').onclick = () => done(false);
  });
}
const TITLES = { garage: 'GARAJ', upgrade: 'NAIK TARAF', shop: 'KEDAI', crates: 'CRATES', raceSel: 'PILIH PERLUMBAAN', missions: 'MISI & PENCAPAIAN', settings: 'TETAPAN' };
function go(name) {
  screen = name; sfx.click();
  for (const el of document.querySelectorAll('.screen')) el.classList.add('hidden');
  $(name).classList.remove('hidden');
  $('topbar').classList.remove('hidden'); $('backBtn').classList.toggle('hidden', name === 'menu'); $('tbTitle').textContent = TITLES[name] || '';
  if (name === 'menu') { viewCar = S.current; showGarageCar(); renderMenu(); musicStart(); }
  if (name === 'garage') { viewCar = S.current; renderGarage(); }
  if (name === 'upgrade') { viewCar = S.current; showGarageCar(); renderUpgrade(); }
  if (name === 'shop') renderShop();
  if (name === 'crates') renderCrates();
  if (name === 'raceSel') renderRaceSel();
  if (name === 'missions') renderMissions();
  if (name === 'settings') renderSettings();
  updateTop();
}
function updateTop() {
  $('tbCoins').textContent = fmtN(S.coins); $('tbLvl').textContent = S.level; $('tbXp').style.width = (S.xp / xpNeed(S.level) * 100) + '%';
  const cn = S.crates.bronze + S.crates.silver + S.crates.gold; $('tbCrateN').textContent = cn; $('crBadge').textContent = cn || '';
  ensureDaily(S); let claim = 0; for (const id of S.daily.ids) { const q = QUEST_POOL.find((x) => x.id === id); if (questProgress(S, id) >= q.need && !S.daily.claimed.includes(id)) claim++; }
  for (const a of ACH) if (!S.ach[a.id] && achProgress(S, a) >= a.need) claim++;
  $('msBadge').textContent = claim || '';
}
$('backBtn').onclick = () => go('menu');
$('tbCrates').onclick = () => go('crates');
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => {
  unlockAudio(); const g = b.dataset.go;
  if (g.startsWith('race-')) { selMode = g.slice(5); go('raceSel'); } else go(g);
};

// ---------- MENU ----------
function renderMenu() {
  const c = S.career; $('careerSub').textContent = `Musim ${c.season} · Pusingan ${Math.min(5, c.round + 1)}/5 · ${TRACKS[Math.min(4, c.round)].name}`;
}
let viewCar = S.current;
function liveryOf(id) { const lv = LIVERIES.find((l) => l.id === S.cars[id].livery); return lv && lv.c1 ? lv : null; }
function showGarageCar() { const def = CARS.find((c) => c.id === viewCar); garage.setCar(def, liveryOf(viewCar), CARS.indexOf(def) + 2); }

// ---------- GARAJ ----------
function statBars(el, id) {
  const def = CARS.find((c) => c.id === id); const st = carStats(S, id), base = def.stats;
  const names = { speed: 'LAJU', accel: 'PECUTAN', grip: 'CENGKAMAN', brake: 'BREK', ers: 'ERS BOOST' };
  el.innerHTML = Object.keys(names).map((k) => `<div class="stat"><span>${names[k]}</span><div class="bar" style="position:relative"><i style="width:${Math.min(100, st[k] / 1.2)}%" class="up"></i><i style="width:${Math.min(100, base[k] / 1.2)}%;position:absolute;top:0;left:0"></i></div><b>${Math.round(st[k])}</b></div>`).join('');
}
function renderGarage() {
  const def = CARS.find((c) => c.id === viewCar), own = S.cars[viewCar].owned;
  $('gTeam').textContent = def.team; $('gName').textContent = def.name; $('gRating').textContent = rating(carStats(S, viewCar)); $('gDesc').textContent = def.desc;
  statBars($('gStats'), viewCar);
  const car = S.cars[viewCar];
  $('gLiv').innerHTML = LIVERIES.map((l) => { const c1 = l.c1 || def.c1, c2 = l.c2 || def.c2; const has = car.liveries.includes(l.id);
    return `<button class="liv ${car.livery === l.id ? 'sel' : ''}" data-l="${l.id}" title="${l.name}" style="background:linear-gradient(135deg,${c1} 55%,${c2} 55%)">${has ? '' : `<span class="lk">${fmtN(l.price)}</span>`}</button>`; }).join('');
  for (const b of $('gLiv').querySelectorAll('.liv')) b.onclick = async () => {
    const l = LIVERIES.find((x) => x.id === b.dataset.l);
    if (!own) { toast('Beli kereta ini dahulu'); return; }
    if (!car.liveries.includes(l.id)) {
      if (S.coins < l.price) { sfx.error(); toast('Syiling tidak cukup'); return; }
      if (!(await confirmBox('Beli liveri?', `${l.name} untuk ${def.name}<br><span class="coin"></span> ${fmtN(l.price)}`, 'BELI'))) return;
      S.coins -= l.price; car.liveries.push(l.id); sfx.coin();
    }
    car.livery = l.id; persist(); showGarageCar(); renderGarage(); updateTop();
  };
  const btn = $('gAction');
  if (own) { btn.textContent = S.current === viewCar ? '✔ DIPANDU' : 'PILIH KERETA INI'; btn.disabled = S.current === viewCar; }
  else { btn.innerHTML = `BELI · <span class="coin"></span> ${fmtN(def.price)}`; btn.disabled = false; }
  showGarageCar();
}
$('carPrev').onclick = () => { const i = CARS.findIndex((c) => c.id === viewCar); viewCar = CARS[(i - 1 + CARS.length) % CARS.length].id; sfx.click(); renderGarage(); };
$('carNext').onclick = () => { const i = CARS.findIndex((c) => c.id === viewCar); viewCar = CARS[(i + 1) % CARS.length].id; sfx.click(); renderGarage(); };
$('gAction').onclick = async () => {
  const def = CARS.find((c) => c.id === viewCar);
  if (S.cars[viewCar].owned) { S.current = viewCar; persist(); sfx.click(); toast(`${def.name} dipilih`); renderGarage(); return; }
  if (S.coins < def.price) { sfx.error(); toast(`Perlu <span class="coin"></span> ${fmtN(def.price - S.coins)} lagi`); return; }
  if (!(await confirmBox('Beli kereta?', `${def.name}<br><span class="coin"></span> ${fmtN(def.price)}`, 'BELI'))) return;
  S.coins -= def.price; S.cars[viewCar].owned = true; S.current = viewCar; S.stats.carsOwned = CARS.filter((c) => S.cars[c.id].owned).length;
  persist(); sfx.fanfare(); toast(`🎉 ${def.name} kini milik anda!`); renderGarage(); updateTop();
};

// ---------- NAIK TARAF ----------
function renderUpgrade() {
  const id = S.current, def = CARS.find((c) => c.id === id), car = S.cars[id];
  $('uTeam').textContent = def.team; $('uName').textContent = def.name; $('uRating').textContent = rating(carStats(S, id));
  $('uList').innerHTML = UPGRADES.map((u) => {
    const lv = car.up[u.id], max = lv >= MAX_UP, c = upCost(lv); const ok = !max && S.coins >= c.coins && S.parts[u.id] >= c.parts;
    return `<div class="uprow"><div class="ic">${u.icon}</div><div><b>${u.name}</b> <small>${u.desc}</small><div class="pips">${Array.from({ length: MAX_UP }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>
      <button class="upbtn" data-u="${u.id}" ${ok ? '' : 'disabled'}>${max ? 'MAKS' : `<span class="coin"></span> ${fmtN(c.coins)}<span class="need">🔧 ${S.parts[u.id]}/${c.parts}</span>`}</button></div>`;
  }).join('');
  for (const b of $('uList').querySelectorAll('.upbtn')) b.onclick = () => {
    const u = b.dataset.u, lv = car.up[u], c = upCost(lv);
    if (lv >= MAX_UP || S.coins < c.coins || S.parts[u] < c.parts) return;
    S.coins -= c.coins; S.parts[u] -= c.parts; car.up[u]++; S.stats.upgrades++; if (car.up[u] >= MAX_UP) S.stats.maxedUp++;
    persist(); sfx.reveal(1); garage.pop = 0.4; toast(`${UPGRADES.find((x) => x.id === u).name} → Tahap ${car.up[u]}`); renderUpgrade(); updateTop();
  };
}

// ---------- KEDAI & CRATES ----------
const crateArt = (c) => `<div class="art" style="background:radial-gradient(circle,${c.color}55,transparent 70%)"><div class="cbox" style="background:${c.color}"></div></div>`;
function renderShop() {
  $('shopCrates').innerHTML = CRATES.map((c) => `<div class="ccard">${crateArt(c)}<b>${c.name}</b><small>${c.rolls} ganjaran · peluang ${c.odds[2] + c.odds[3] > 0.2 ? 'tinggi' : c.odds[2] > 0.1 ? 'sederhana' : 'rendah'} item Epik/Legenda</small>
    <div class="row"><span><span class="coin"></span> ${fmtN(c.price)}</span><button class="btn" data-c="${c.id}" ${S.coins < c.price ? 'disabled' : ''}>BELI</button></div></div>`).join('');
  for (const b of $('shopCrates').querySelectorAll('.btn')) b.onclick = () => {
    const c = CRATES.find((x) => x.id === b.dataset.c); if (S.coins < c.price) return;
    S.coins -= c.price; S.crates[c.id]++; persist(); sfx.coin(); toast(`${c.name} ditambah ke inventori`); renderShop(); updateTop();
  };
  $('shopCars').innerHTML = CARS.map((c) => { const own = S.cars[c.id].owned;
    return `<div class="ccard"><div class="art" style="background:linear-gradient(135deg,${c.c1},${c.c2})">🏎️</div><b>${c.name}</b><small>${c.team} · PR ${rating(carStats(S, c.id))}</small>
      <div class="row"><span>${own ? '✔ Dimiliki' : `<span class="coin"></span> ${fmtN(c.price)}`}</span><button class="btn" data-car="${c.id}">${own ? 'LIHAT' : 'BELI'}</button></div></div>`; }).join('');
  for (const b of $('shopCars').querySelectorAll('.btn')) b.onclick = () => { go('garage'); viewCar = b.dataset.car; renderGarage(); };
}
function renderCrates() {
  $('myCrates').innerHTML = CRATES.map((c) => `<div class="ccard">${crateArt(c)}<div class="row"><b>${c.name}</b><span class="cnt">×${S.crates[c.id]}</span></div>
    <button class="btn" data-c="${c.id}" ${S.crates[c.id] ? '' : 'disabled'}>BUKA</button></div>`).join('');
  for (const b of $('myCrates').querySelectorAll('.btn')) b.onclick = () => openCrate(b.dataset.c);
  $('myParts').innerHTML = UPGRADES.map((u) => `<div class="part"><span>${u.icon}</span><b>${S.parts[u.id]}</b><small>${u.name}</small></div>`).join('');
}
function rollCrate(c) {
  const items = [];
  for (let i = 0; i < c.rolls; i++) {
    let r = Math.random(), ri = 0; for (; ri < 3; ri++) { if (r < c.odds[ri]) break; r -= c.odds[ri]; }
    const rar = RARITY[ri];
    if (Math.random() < 0.68) { const u = UPGRADES[rndI(0, UPGRADES.length - 1)]; items.push({ kind: 'part', id: u.id, icon: u.icon, n: rndI(rar.parts[0], rar.parts[1]), label: u.name, ri }); }
    else items.push({ kind: 'coins', icon: '🪙', n: Math.round(rndI(rar.coins[0], rar.coins[1]) / 10) * 10, label: 'Syiling', ri });
  }
  if (c.id === 'gold' && !items.some((x) => x.ri >= 2)) items[0].ri = 2, items[0].n = items[0].kind === 'part' ? rndI(4, 7) : 1200;
  return items.sort((a, b) => a.ri - b.ri);
}
function openCrate(id) {
  const c = CRATES.find((x) => x.id === id); if (!S.crates[id]) return;
  S.crates[id]--; S.stats.crates++; const items = rollCrate(c);
  for (const it of items) { if (it.kind === 'part') S.parts[it.id] += it.n; else S.coins += it.n; }
  persist(); updateTop();
  const ov = $('crateOpen'), box = $('crateBox'); ov.classList.remove('hidden'); box.className = 'crate3d'; box.style.setProperty('--cc', c.color);
  $('coItems').innerHTML = ''; $('coHint').classList.remove('hidden'); $('coDone').classList.add('hidden');
  let opened = false;
  const open = async () => {
    if (opened) return; opened = true; unlockAudio(); $('coHint').classList.add('hidden');
    box.classList.add('shake'); sfx.open(); await sleep(800); box.classList.remove('shake'); box.classList.add('open');
    for (const it of items) {
      await sleep(380); const r = RARITY[it.ri]; const el = document.createElement('div'); el.className = 'item'; el.style.setProperty('--rc', r.color);
      el.innerHTML = `<span>${it.icon}</span><b>${it.kind === 'coins' ? fmtN(it.n) : '×' + it.n}</b><small>${r.name.toUpperCase()}</small><div style="font-size:11px">${it.label}</div>`; $('coItems').appendChild(el); sfx.reveal(it.ri);
    }
    $('coDone').classList.remove('hidden');
  };
  $('crateBox').parentElement.onclick = open; $('coHint').onclick = open;
  $('coDone').onclick = () => { ov.classList.add('hidden'); sfx.click(); if (screen === 'crates') renderCrates(); if (R && R.resultsOpen) renderRewardsCrateBtn(); };
}

// ---------- MISI ----------
function renderMissions() {
  const D = ensureDaily(S);
  $('dailyReset').textContent = '· baharu setiap hari';
  $('dailyList').innerHTML = D.ids.map((id) => { const q = QUEST_POOL.find((x) => x.id === id), p = questProgress(S, id), done = D.claimed.includes(id);
    return `<div class="quest ${done ? 'done' : ''}"><div><b>${q.text}</b><small>Ganjaran <span class="coin"></span> ${fmtN(q.reward)} · ${p}/${q.need}</small><div class="qbar"><i style="width:${p / q.need * 100}%"></i></div></div>
      <button data-q="${id}" ${p >= q.need && !done ? '' : 'disabled'}>${done ? '✔' : 'TUNTUT'}</button></div>`; }).join('');
  for (const b of $('dailyList').querySelectorAll('button')) b.onclick = () => { const q = QUEST_POOL.find((x) => x.id === b.dataset.q); S.daily.claimed.push(q.id); S.coins += q.reward; persist(); sfx.coin(); toast(`+${fmtN(q.reward)} syiling`); renderMissions(); updateTop(); };
  $('achList').innerHTML = ACH.map((a) => { const p = achProgress(S, a), done = !!S.ach[a.id];
    return `<div class="quest ${done ? 'done' : ''}"><div><b>🏅 ${a.text}</b><small>${a.desc} · <span class="coin"></span> ${fmtN(a.reward)} · ${p}/${a.need}</small><div class="qbar"><i style="width:${p / a.need * 100}%"></i></div></div>
      <button data-a="${a.id}" ${p >= a.need && !done ? '' : 'disabled'}>${done ? '✔' : 'TUNTUT'}</button></div>`; }).join('');
  for (const b of $('achList').querySelectorAll('button')) b.onclick = () => { const a = ACH.find((x) => x.id === b.dataset.a); S.ach[a.id] = 1; S.coins += a.reward; persist(); sfx.fanfare(); toast(`🏅 ${a.text}: +${fmtN(a.reward)}`); renderMissions(); updateTop(); };
  const st = S.stats; const best = Object.entries(S.records).map(([k, v]) => `${TRACKS.find((t) => t.id === k)?.name}: ${fmtT(v.bestLap)}`).join('<br>');
  $('statList').innerHTML = [['Perlumbaan', st.races], ['Kemenangan', st.wins], ['Podium', st.podiums], ['Pusingan', st.laps], ['Potongan', st.overtakes], ['Crates dibuka', st.crates], ['Kejuaraan', st.titles], ['Kereta', st.carsOwned]]
    .map(([a, b]) => `<div><b>${fmtN(b)}</b><small>${a}</small></div>`).join('') + (best ? `<div style="grid-column:1/-1"><small>Pusingan terpantas</small><div style="font-size:12px;margin-top:4px">${best}</div></div>` : '');
}

// ---------- TETAPAN ----------
function seg(id, val, set) {
  const el = $(id); for (const b of el.querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === String(val)); b.onclick = () => { set(b.dataset.v); writeSettings(ST); sfx.click(); renderSettings(); }; }
}
function renderSettings() {
  $('sName').value = S.name; $('sName').onchange = () => { S.name = ($('sName').value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim() || 'PEMAIN').slice(0, 12); $('sName').value = S.name; persist(); };
  seg('sQual', ST.quality, (v) => { ST.quality = v; setQuality(resolveQ()); });
  seg('sSound', ST.sound ? 1 : 0, (v) => { ST.sound = v === '1'; setVolumes(ST); });
  seg('sMusic', ST.music ? 1 : 0, (v) => { ST.music = v === '1'; setVolumes(ST); });
  seg('sTouch', ST.touchCtl, (v) => (ST.touchCtl = v));
  seg('sGhost', ST.ghost ? 1 : 0, (v) => (ST.ghost = v === '1'));
  for (const [id, k] of [['sMusVol', 'musicVol'], ['sSfxVol', 'sfxVol']]) { $(id).value = ST[k]; $(id).oninput = () => { ST[k] = +$(id).value; setVolumes(ST); writeSettings(ST); }; }
  renderKeys(); $('installNote').innerHTML = installHint();
  seg('sSteer', ST.steer, (v) => { ST.steer = v; if (v === 'gyro') enableGyro(true); });
  seg('sSide', ST.side, (v) => (ST.side = v));
  seg('sAuto', ST.autoGas ? 1 : 0, (v) => (ST.autoGas = v === '1'));
  seg('sGyroInv', ST.gyroInv ? 1 : 0, (v) => (ST.gyroInv = v === '1'));
  seg('sLand', ST.autoLand ? 1 : 0, (v) => (ST.autoLand = v === '1'));
  seg('sCam', ST.cam, (v) => (ST.cam = +v));
  seg('sShake', ST.shake ? 1 : 0, (v) => (ST.shake = v === '1'));
  $('sSens').value = ST.sens; $('sSens').oninput = () => { ST.sens = +$('sSens').value; writeSettings(ST); };
  $('sInfo').textContent = `Grafik semasa: ${quality === 'high' ? 'TINGGI' : 'RENDAH'} · FPS ~${Math.round(fpsAvg)} · ${isTouch ? 'Skrin sentuh' : 'PC'}`;
}
$('resetBtn').onclick = async () => {
  if (!(await confirmBox('Padam progres?', 'Semua syiling, kereta, naik taraf dan pencapaian akan hilang.', 'PADAM'))) return;
  S = newSave(); persist(); toast('Progres dipadam'); go('menu');
};

// ---------- PILIH LUMBA ----------
let selMode = 'career', selTrack = 0, selDiff = S.lastDiff ?? 0;
function trackThumb(cv, def) {
  const g = cv.getContext('2d'); const w = cv.width = 220, h = cv.height = 100; g.clearRect(0, 0, w, h);
  const th = THEMES[def.theme]; const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, th.skyTop); gr.addColorStop(1, th.skyHor); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const curve = new THREE.CatmullRomCurve3(def.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal'); const P = curve.getSpacedPoints(160);
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  const sc = Math.min((w - 24) / (b - a), (h - 20) / (d - c)); const ox = (w - (b - a) * sc) / 2 - a * sc, oz = (h - (d - c) * sc) / 2 - c * sc;
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#0008'; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ox + p.x * sc, oz + p.z * sc)); g.closePath(); g.stroke();
  g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#ff1e38'; g.beginPath(); g.arc(ox + P[0].x * sc, oz + P[0].z * sc, 4, 0, 7); g.fill();
}
function renderRaceSel() {
  for (const b of $('modeTabs').querySelectorAll('button')) { b.classList.toggle('on', b.dataset.m === selMode); b.onclick = () => { selMode = b.dataset.m; sfx.click(); renderRaceSel(); }; }
  const C = S.career; const careerTrack = Math.min(4, C.round);
  if (selMode === 'career') {
    selTrack = careerTrack;
    const rows = standings();
    $('careerBox').innerHTML = `<div class="cinfo"><b>MUSIM ${C.season} · PUSINGAN ${C.round + 1}/5</b><small class="hint">Mata: ${POINTS.join('-')}</small></div><div class="standings">${rows.map((r, i) => `<div class="${r.me ? 'me' : ''}"><span>${i + 1}.</span><span>${r.name}</span><span>${r.pts}</span></div>`).join('')}</div>`;
    $('careerBox').classList.remove('hidden');
  } else { $('careerBox').classList.add('hidden'); if (selTrack >= S.unlocked) selTrack = S.unlocked - 1; }
  $('trackCards').innerHTML = TRACKS.map((t, i) => {
    const lock = selMode === 'career' ? i !== careerTrack : i >= S.unlocked; const rec = S.records[t.id];
    return `<button class="tcard ${i === selTrack ? 'sel' : ''} ${lock ? 'lock' : ''}" data-i="${i}"><canvas></canvas><span class="laps">${t.laps} PUS</span><b>${i + 1}. ${t.name}</b><small>${t.country} · ${(new Track(t, 'low').L / 1000).toFixed(2)} km</small><small>${t.desc}</small>${rec ? `<small class="rec">⏱ ${fmtT(rec.bestLap)}${rec.bestPos ? ' · terbaik P' + rec.bestPos : ''}</small>` : ''}</button>`;
  }).join('');
  $('trackCards').querySelectorAll('.tcard').forEach((el, i) => {
    trackThumb(el.querySelector('canvas'), TRACKS[i]);
    el.onclick = () => { if (el.classList.contains('lock')) { sfx.error(); toast(selMode === 'career' ? 'Kerjaya mengikut urutan pusingan' : 'Habiskan litar sebelumnya untuk buka'); return; } selTrack = i; sfx.click(); renderRaceSel(); };
  });
  $('diffRow').classList.toggle('hidden', selMode === 'tt');
  $('diffSeg').innerHTML = DIFFS.map((d, i) => `<button class="lvl ${i === selDiff ? 'on' : ''}" data-i="${i}"><b>${d.icon} ${d.name}</b><em>Ganjaran ×${d.mult}</em><small>${d.desc}</small></button>`).join('');
  for (const b of $('diffSeg').querySelectorAll('button')) b.onclick = () => { selDiff = +b.dataset.i; S.lastDiff = selDiff; persist(); sfx.click(); renderRaceSel(); };
}
function standings() {
  const pts = S.career.points; const rows = [{ name: S.name, pts: pts.ME || 0, me: true }, ...DRIVERS.map((d) => ({ name: d.name, pts: pts[d.code] || 0 }))];
  return rows.sort((a, b) => b.pts - a.pts);
}
$('startRace').onclick = () => { unlockAudio(); startRace({ mode: selMode, track: selTrack, diff: selDiff }); };

// ---------- INPUT ----------
const keys = {};
const inp = { gas: 0, brake: 0, steer: 0, hand: false, boost: false };
const touchSt = { l: false, r: false, gas: false, brake: false, hand: false, boost: false, joy: 0 };
const isKey = (act, code) => ST.keys[act].includes(code);
let rebind = null; // { act, slot } semasa menunggu kekunci baharu
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return; unlockAudio();
  if (rebind) { e.preventDefault(); const { act, slot } = rebind; rebind = null;
    if (e.code !== 'Escape' || act === 'pause') { for (const a in ST.keys) ST.keys[a] = ST.keys[a].map((c) => (c === e.code ? '' : c)); ST.keys[act][slot] = e.code; writeSettings(ST); sfx.click(); }
    renderKeys(); return; }
  keys[e.code] = true;
  if (mode === 'race') {
    if (isKey('cam', e.code)) cycleCam(); if (isKey('reset', e.code)) R?.player.reset();
    if (isKey('pause', e.code)) togglePause();
    if (Object.values(ST.keys).flat().includes(e.code) || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  }
});
const KEY_NAMES = { gas: 'Gas / pecut', brake: 'Brek / undur', left: 'Belok kiri', right: 'Belok kanan', boost: '⚡ ERS boost', drift: 'Drift (brek tangan)', cam: 'Tukar kamera', reset: 'Letak semula kereta', pause: 'Jeda' };
function keyLabel(c) {
  if (!c) return '—'; const m = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift K', ControlLeft: 'Ctrl', ControlRight: 'Ctrl K', AltLeft: 'Alt', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫' };
  return m[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
const keyTxt = (act) => ST.keys[act].filter(Boolean).map((c) => `<kbd>${keyLabel(c)}</kbd>`).join(' / ');
function renderKeys() {
  const el = $('keyList'); if (!el) return;
  el.innerHTML = Object.keys(KEY_NAMES).map((a) => `<div class="krow"><span>${KEY_NAMES[a]}</span>${[0, 1].map((i) => `<button class="kbtn ${rebind && rebind.act === a && rebind.slot === i ? 'wait' : ''}" data-a="${a}" data-i="${i}">${rebind && rebind.act === a && rebind.slot === i ? 'Tekan…' : keyLabel(ST.keys[a][i])}</button>`).join('')}</div>`).join('');
  for (const b of el.querySelectorAll('.kbtn')) b.onclick = () => { rebind = { act: b.dataset.a, slot: +b.dataset.i }; sfx.click(); renderKeys(); };
}
$('keyReset').onclick = () => { ST.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS)); rebind = null; writeSettings(ST); sfx.click(); renderKeys(); toast('Kekunci asal dipulihkan'); };
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('wheel', (e) => { if (mode === 'race' && !paused) cycleCam(e.deltaY > 0 ? 1 : -1); }, { passive: true });
function bindHold(id, k) {
  const el = $(id);
  const on = (e) => { e.preventDefault(); unlockAudio(); touchSt[k] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (er) { } };
  const off = () => { touchSt[k] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
}
bindHold('tL', 'l'); bindHold('tR', 'r'); bindHold('tGas', 'gas'); bindHold('tBrake', 'brake'); bindHold('tDrift', 'hand'); bindHold('tErs', 'boost');
$('tReset').onclick = () => R?.player.reset();
(() => { // joystick
  const joy = $('joy'), knob = $('knob'); let id = null;
  const mv = (e) => { const [vx, , rw] = ptrVec(e, joy); const dx = clamp(vx / (rw / 2), -1, 1); const r = { width: rw }; touchSt.joy = Math.abs(dx) < 0.08 ? 0 : dx; knob.style.transform = `translateX(${dx * r.width * 0.32}px)`; };
  joy.addEventListener('pointerdown', (e) => { id = e.pointerId; joy.setPointerCapture(id); mv(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); });
  const end = () => { id = null; touchSt.joy = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
})();
function readInput() {
  const any = (act) => ST.keys[act].some((c) => c && keys[c]);
  let steer = (any('right') ? 1 : 0) - (any('left') ? 1 : 0);
  if (touchOn()) { if (ST.steer === 'wheel') { wheelTick(); steer += touchSt.wheel; } else if (ST.steer === 'gyro') { gyroTick(); steer += touchSt.gyro; } }
  steer += (touchSt.r ? 1 : 0) - (touchSt.l ? 1 : 0) + touchSt.joy;
  inp.steer = clamp(steer, -1, 1) * ST.sens; inp.steer = clamp(inp.steer, -1, 1);
  inp.gas = (any('gas') || touchSt.gas) ? 1 : 0;
  inp.brake = (any('brake') || touchSt.brake) ? 1 : 0;
  if (ST.autoGas && !inp.brake) inp.gas = 1;
  inp.hand = !!(any('drift') || touchSt.hand);
  inp.boost = !!(any('boost') || touchSt.boost);
  if (window.__autoDrive && R) autopilot(window.__autoDrive);
  return inp;
}
function autopilot(target = 45) {
  const p = R.player, t = R.track; const ahead = t.pointAt(p.s + 14 + Math.max(0, p.v) * 0.45, 0); const want = Math.atan2(ahead.x - p.x, ahead.z - p.z);
  inp.steer = clamp(wrapA(p.h - want) * 2.6, -1, 1); const k = Math.abs(t.k[t.sampleAt(p.s + 30 + p.v * 0.8)]);
  const R0 = 1 / Math.max(k, 1e-4), den = 1 - R0 * p.p.aero; const vt = Math.min(target, k > 0.003 ? (den > 0.05 ? Math.sqrt(R0 * p.p.grip / den) : 999) * 0.97 : target);
  inp.gas = p.v < vt ? 1 : 0; inp.brake = p.v > vt + 3 ? 1 : 0; inp.hand = false; inp.boost = target > 100 && k < 0.002 && p.v < vt - 5;
}

// ---------- GARISAN LUMBA (Pemula: penuh, Amatur: zon brek sahaja) ----------
function racingLine(track, prof, vmax, mode) {
  if (!mode || mode === 'none') return null;
  const N = track.N, pos = [], col = [], idx = []; const c = new THREE.Color(); const W = 0.22;
  for (let i = 0; i < N; i++) {
    const v0 = prof.v[i], v1 = prof.v[(i + 12) % N]; const brake = v0 - v1 > 1.5; const slow = v0 < vmax * 0.8;
    if (mode === 'brake' && !brake) continue;
    c.set(brake ? '#ff2b2b' : slow ? '#ffc531' : '#2bd9ff'); if (track.theme.night) c.multiplyScalar(0.55);
    const base = pos.length / 3;
    for (const k of [i, (i + 1) % N]) {
      const d = prof.line[k] * 0.8; const rx = -track.tz[k], rz = track.tx[k];
      for (const sd of [-W, W]) { pos.push(track.px[k] + rx * (d + sd), track.py[k] + 0.05, track.pz[k] + rz * (d + sd)); col.push(c.r, c.g, c.b); }
    }
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: track.theme.night ? 0.3 : 0.45, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.renderOrder = 2; return m;
}

// ---------- STERENG ATAS SKRIN & GYRO ----------
let wheelId = null, wheelRot = 0, wheelA0 = 0, wheelBase = 0; touchSt.wheel = 0; touchSt.gyro = 0;
(() => {
  const w = $('wheel');
  const ang = (e) => { const [dx, dy] = ptrVec(e, w); return Math.atan2(dy, dx) * 180 / Math.PI; };
  w.addEventListener('pointerdown', (e) => { e.preventDefault(); wheelId = e.pointerId; try { w.setPointerCapture(wheelId); } catch (er) { } wheelA0 = ang(e); wheelBase = wheelRot; unlockAudio(); });
  w.addEventListener('pointermove', (e) => { if (e.pointerId !== wheelId) return; let d = ang(e) - wheelA0; d = ((d + 540) % 360) - 180; wheelRot = clamp(wheelBase + d, -150, 150); });
  const end = () => { wheelId = null; }; w.addEventListener('pointerup', end); w.addEventListener('pointercancel', end); w.addEventListener('lostpointercapture', end);
})();
function wheelTick() {
  if (wheelId === null) wheelRot *= 0.8; // spring balik ke tengah
  touchSt.wheel = clamp(wheelRot / 110, -1, 1); $('wheel').firstElementChild.style.transform = `rotate(${wheelRot}deg)`;
}
const gyro = { v: 0, zero: 0, ok: false, on: false };
function onMotion(e) {
  const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
  const ang = forced ? 90 : ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0);
  let t = ang === 90 ? -g.y : (ang === -90 || ang === 270) ? g.y : g.x; t /= 9.81; if (isIOS) t = -t;
  gyro.v = gyro.v * 0.6 + t * 0.4; gyro.ok = true;
}
async function enableGyro(fromTap) {
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const r = await DeviceMotionEvent.requestPermission(); if (r !== 'granted') { toast('Izin gyro ditolak — guna anak panah/stereng'); return false; }
    }
  } catch (e) { if (fromTap) toast('Gyro tidak dibenarkan di sini (cuba buka game di pelayar biasa)'); return false; }
  if (!gyro.on) { addEventListener('devicemotion', onMotion); gyro.on = true; }
  return true;
}
function gyroTick() {
  const raw = (gyro.v - gyro.zero) * (ST.gyroInv ? -1 : 1); let st = Math.abs(raw) < 0.03 ? 0 : raw / 0.4;
  touchSt.gyro = clamp(st, -1, 1); $('gyroDot').style.left = `${50 + touchSt.gyro * 42}%`;
}
$('gyroCal').onclick = () => { gyro.zero = gyro.v; sfx.click(); toast('Gyro ditengahkan'); };
function applyCtlLayout() {
  const m = ST.steer;
  $('tArrows').classList.toggle('hidden', m !== 'buttons'); $('joy').classList.toggle('hidden', m !== 'joystick');
  $('wheel').classList.toggle('hidden', m !== 'wheel'); $('gyroBox').classList.toggle('hidden', m !== 'gyro');
  $('tGas').classList.toggle('hidden', !!ST.autoGas); document.body.classList.toggle('ctl-right', ST.side === 'right');
}
// panel kawalan & grafik pantas (menu depan + jeda)
function renderCtlCard() {
  const sg = (id, val, set) => { for (const b of $(id).querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === String(val)); b.onclick = () => { set(b.dataset.v); writeSettings(ST); sfx.click(); renderCtlCard(); if (R) applyCtlLayout(); }; } };
  sg('cSteer', ST.steer, (v) => { ST.steer = v; if (v === 'gyro') enableGyro(true); });
  sg('cSide', ST.side, (v) => (ST.side = v));
  sg('cAuto', ST.autoGas ? 1 : 0, (v) => (ST.autoGas = v === '1'));
  sg('cTouch', ST.touchCtl, (v) => { ST.touchCtl = v; if (R) { $('touch').classList.toggle('hidden', !touchOn()); document.body.classList.toggle('touchui', touchOn()); } });
  sg('cQual', ST.quality, (v) => { ST.quality = v; setQuality(resolveQ()); });
  sg('cLand', ST.autoLand ? 1 : 0, (v) => { ST.autoLand = v === '1'; resize(); });
  const tips = { buttons: 'Tekan ◀ ▶ untuk belok.', wheel: 'Pusing stereng dengan ibu jari — lepas, ia kembali ke tengah.', gyro: 'Condongkan phone macam stereng. Tekan ⟲ TENGAH untuk set kedudukan lurus.', joystick: 'Leret joystick ke kiri/kanan.' };
  $('cHint').textContent = tips[ST.steer] + (ST.autoGas ? ' Gas automatik: kereta pecut sendiri, tekan BREK untuk perlahan.' : ' Gas manual: tekan GAS untuk pecut.');
}
function openCtlCard() { renderCtlCard(); $('ctlCard').classList.remove('hidden'); sfx.click(); }
$('cOk').onclick = () => { $('ctlCard').classList.add('hidden'); sfx.click(); };
$('cKeys').onclick = () => { $('ctlCard').classList.add('hidden'); if (R) { if (!paused) togglePause(true); toast('Tukar kekunci di Menu → Tetapan'); return; } go('settings'); setTimeout(() => $('keyList').scrollIntoView({ block: 'center' }), 50); };

// ---------- GHOST (Ujian Masa) ----------
const GHOST_KEY = 'apexFormula.ghost.';
function loadGhost(id) { try { const g = JSON.parse(localStorage.getItem(GHOST_KEY + id) || 'null'); return g && g.d && g.d.length > 12 ? g : null; } catch (e) { return null; } }
function saveGhost(id, g) { try { localStorage.setItem(GHOST_KEY + id, JSON.stringify(g)); return true; } catch (e) { return false; } }
function makeGhostModel(scene) {
  const m = new CarModel({ quality: 'low' }); const gm = new THREE.MeshBasicMaterial({ color: 0x5fe3ff, transparent: true, opacity: 0.33, depthWrite: false });
  m.group.traverse((o) => { if (o.isMesh) { o.material = gm; o.castShadow = false; o.receiveShadow = false; } });
  m.shadow.visible = false; m.group.visible = false; scene.add(m.group); return m;
}
// rakam satu sampel setiap 0.1 s: [masa pusingan, x, y, z, heading, jarak dalam pusingan]
function ghostRecord(dt) {
  const r = R, p = r.player; if (p.finished) return; r.recT += dt; if (r.recT < 0.1 && r.rec.length) return; r.recT = 0;
  const lt = r.time - p.lapStart, ld = p.dist - p.lapsDone * r.track.L; const q = (v) => Math.round(v * 100) / 100;
  r.rec.push(q(lt), q(p.x), q(p.y), q(p.z), q(p.h), q(ld));
}
function ghostLapDone(lapT, flying) {
  const r = R; const rec = r.rec; r.rec = []; r.recT = 0;
  if (!flying || rec.length < 60) return;
  if (!r.ghost || lapT < r.ghost.t) { r.ghost = { t: lapT, d: rec, car: S.current }; if (saveGhost(r.def.id, r.ghost)) r.ghostSaved = true; side('👻 GHOST BAHARU', '#5fe3ff'); }
}
function ghostUpdate() {
  const r = R, p = r.player, g = r.ghost, m = r.ghostModel; if (!m) return;
  const show = ST.ghost && g && p.lapsDone >= 1 && !p.finished && r.state === 'race';
  const gt = r.time - p.lapStart; const d = g ? g.d : null; const n = d ? d.length / 6 : 0;
  if (!show || gt > g.t) { m.group.visible = false; $('hGhost').classList.add('hidden'); return; }
  let i = Math.min(n - 2, Math.max(0, Math.floor(gt / 0.1) - 1)); while (i < n - 2 && d[(i + 1) * 6] < gt) i++; while (i > 0 && d[i * 6] > gt) i--;
  const a = i * 6, b = a + 6, f = clamp((gt - d[a]) / Math.max(0.001, d[b] - d[a]), 0, 1);
  m.group.visible = true; m.group.position.set(d[a + 1] + (d[b + 1] - d[a + 1]) * f, d[a + 2] + (d[b + 2] - d[a + 2]) * f + 0.03, d[a + 3] + (d[b + 3] - d[a + 3]) * f);
  m.group.rotation.y = d[a + 4] + wrapA(d[b + 4] - d[a + 4]) * f;
  // beza masa pada jarak yang sama
  const ld = p.dist - p.lapsDone * r.track.L; let lo = 0, hi = n - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (d[mid * 6 + 5] < ld) lo = mid + 1; else hi = mid; }
  const delta = gt - d[lo * 6]; const el = $('hGhost'); el.classList.remove('hidden');
  el.textContent = `👻 ${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(2)}  (${fmtT(g.t)})`; el.style.color = delta > 0 ? '#ff6b7a' : '#3dff9a';
}

// ---------- PERLUMBAAN ----------
const GRID = 8;
function aiStatsFor(drvCar, trackIdx, season) {
  const base = CARS.find((c) => c.id === drvCar).stats; const lvl = 40 + trackIdx * 8.5 + (season - 1) * 6;
  const st = {}; for (const k in base) st[k] = Math.min(110, lvl + (base[k] - 65) * 0.25); return st;
}
async function startRace(cfg) {
  lockLandscape(); mode = 'race'; paused = false; musicStop(); hideAllUI(); $('msg').classList.remove('show'); $('toast2').innerHTML = ''; $('wrongWay').classList.add('hidden'); $('lights').classList.add('hidden'); $('loading').classList.remove('hidden'); setLoad(5, 'Menyediakan litar…', TRACKS[cfg.track].desc);
  await sleep(40);
  if (R) disposeRace();
  const def = TRACKS[cfg.track], theme = THEMES[def.theme], diff = DIFFS[cfg.diff];
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(theme.fog, theme.fogD[0], theme.fogD[1]);
  const track = new Track(def, quality); setLoad(20, 'Membina jalan & rupa bumi…'); await sleep(20);
  track.build(scene); setLoad(60, 'Menyusun penonton & lampu…'); await sleep(20);
  const sky = makeSky(theme); scene.add(sky);
  const envScene = new THREE.Scene(); envScene.add(makeSky(theme));
  const pm = new THREE.PMREMGenerator(renderer); const envRT = pm.fromScene(envScene, 0); pm.dispose(); scene.environment = envRT.texture;
  const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2]); scene.add(hemi);
  const sun = new THREE.DirectionalLight(theme.sun, theme.sunI); const sd = new THREE.Vector3(...theme.sunPos).normalize(); sun.userData.dir = sd;
  sun.castShadow = quality === 'high'; sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  let carLight = null; if (theme.night) { carLight = new THREE.PointLight(0xfff0dd, 60, 30, 1.6); scene.add(carLight); } // lampu sorot litar malam ikut kereta
  renderer.toneMappingExposure = theme.exposure;
  setLoad(75, 'Memanaskan tayar…'); await sleep(20);
  // kereta pemain
  const pdef = CARS.find((c) => c.id === S.current); const pliv = liveryOf(S.current);
  const pModel = new CarModel({ quality }); pModel.setLivery(pliv?.c1 || pdef.c1, pliv?.c2 || pdef.c2, 1, pdef.team); scene.add(pModel.group);
  const player = new PlayerCar(track, physFromStats(carStats(S, S.current)), pModel); player.name = S.name; player.code = S.name.slice(0, 3); player.color = pliv?.c1 || pdef.c1; player.isPlayer = true; player.team = pdef.team;
  const cars = [player]; const ais = [];
  if (cfg.mode !== 'tt') {
    const season = S.career.season;
    DRIVERS.forEach((d, i) => {
      const cd = CARS.find((c) => c.id === d.car); const m = new CarModel({ quality: isTouch ? 'low' : quality }); m.setLivery(cd.c1, cd.c2, i + 3, cd.team); scene.add(m.group);
      const ai = new AICar(track, physFromStats(aiStatsFor(d.car, cfg.track, season)), m, d, d.skill * diff.ai);
      ai.name = d.name; ai.code = d.code; ai.color = cd.c1; ai.team = cd.team; cars.push(ai); ais.push(ai);
    });
  }
  // susun grid: pemain di slot ikut kesukaran
  const pSlot = cfg.mode === 'tt' ? 0 : Math.min(GRID - 1, diff.grid - 1); let slot = 0;
  for (const c of cars) {
    const sl = c === player ? pSlot : (slot === pSlot ? ++slot : slot); if (c !== player) slot++;
    const gp = track.gridPos(sl); const dist = -(10 + sl * 8.5);
    c.place(gp, dist); c.slot = sl; c.lapsDone = 0; c.lapStart = 0; c.best = Infinity; c.finished = false; c.finishT = 0; c.lapTimes = [];
  }
  const camera = new THREE.PerspectiveCamera(62, gameW() / gameH(), 0.3, 2800);
  const prof = aiProfile(track, player.p); player.line = prof.line; const lineMesh = racingLine(track, prof, player.p.vmax, diff.line); if (lineMesh) scene.add(lineMesh);
  const smoke = new Particles(scene, quality === 'high' ? 260 : 120, false), sparks = new Particles(scene, 120, true), skids = new Skids(scene, quality === 'high' ? 1600 : 700);
  R = { cfg, def, diff, scene, track, sky, envRT, sun, hemi, carLight, player, cars, ais, camera, smoke, sparks, skids, state: 'intro', t: 0, time: 0, introT: 0, lightN: 0, lightT: 0,
    camMode: ST.cam, camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), shake: 0, fov: 62, lastPos: pSlot + 1, posGrace: 0, skidT: 0, hudT: 0, finishT: 0, fastest: { t: Infinity, car: null },
    tvIdx: -1, msgT: 0, resultsOpen: false };
  if (cfg.mode === 'tt') { R.ghost = loadGhost(def.id); R.ghostModel = makeGhostModel(scene); R.rec = []; R.recT = 0; }
  renderPass.scene = scene; renderPass.camera = camera;
  resize(); buildMinimap();
  player.sync(0, 0); for (const a of ais) a.sync(0, 0);
  setLoad(100, 'Sedia!'); await sleep(120);
  $('loading').classList.add('hidden'); $('hud').classList.remove('hidden'); $('touch').classList.toggle('hidden', !touchOn()); document.body.classList.toggle('touchui', touchOn());
  applyCtlLayout();
  if (touchOn() && ST.steer === 'gyro') { enableGyro(false); setTimeout(() => { if (R && !gyro.ok) { toast('📱 Gyro tidak dikesan — tukar ke anak panah'); ST.steer = 'buttons'; applyCtlLayout(); } else gyro.zero = gyro.v; }, 1800); }
  $('hGhost').classList.add('hidden');
  $('hPosOf').textContent = '/' + cars.length; $('tower').classList.toggle('hidden', cfg.mode === 'tt');
  engineStart();
  if (!ST.autoLand && isTouch && innerHeight > innerWidth && !sessionStorage.rotHint) { $('rotate').classList.remove('hidden'); sessionStorage.rotHint = 1; setTimeout(() => $('rotate').classList.add('hidden'), 4500); }
  if (!S.tutorial) { showTutorial(true); } else R.introT = 0;
}
function disposeRace() {
  engineStop();
  R.track.dispose(); R.smoke.dispose(); R.sparks.dispose(); R.skids.dispose(); R.envRT.dispose();
  R.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); });
  R = null;
}
function setLoad(p, t, tip) { $('ldFill').style.width = p + '%'; if (t) $('ldText').textContent = t; if (tip !== undefined) $('ldTip').textContent = tip; }
function hideAllUI() { for (const id of ['topbar', 'hud', 'pause', 'results', 'tutorial', 'crateOpen', 'rotate']) $(id).classList.add('hidden'); for (const el of document.querySelectorAll('.screen')) el.classList.add('hidden'); }

function flash(text, sub = '', ms = 1400) { const m = $('msg'); m.innerHTML = text + (sub ? `<small>${sub}</small>` : ''); m.classList.add('show'); R.msgT = ms / 1000; }
function side(text, color = '#fff') { const el = document.createElement('div'); el.style.color = color; el.textContent = text; $('toast2').appendChild(el); setTimeout(() => el.remove(), 1800); }

function cycleCam(dir = 1) { if (!R) return; R.camMode = (R.camMode + dir + 4) % 4; R.tvIdx = -1; const n = ['KAMERA BELAKANG', 'KAMERA KOKPIT', 'T-CAM', 'KAMERA TV']; side(n[R.camMode], '#29d3ff'); }
$('camBtn').onclick = () => cycleCam(); $('pCamBtn').onclick = () => cycleCam();
function togglePause(force) {
  if (!R || R.state === 'done') return; paused = force !== undefined ? force : !paused; $('pause').classList.toggle('hidden', !paused);
  $('pSoundBtn').textContent = 'BUNYI: ' + (ST.sound ? 'ON' : 'OFF'); $('pQualBtn').textContent = 'GRAFIK: ' + (ST.quality === 'auto' ? 'AUTO' : ST.quality === 'high' ? 'TINGGI' : 'RENDAH');
  if (paused) engineUpdate(0, 0, 0, 0, false);
}
$('pauseBtn').onclick = () => togglePause(true); $('resumeBtn').onclick = () => togglePause(false);
$('restartBtn').onclick = () => { paused = false; startRace(R.cfg); };
$('quitBtn').onclick = () => quitToMenu();
$('pSoundBtn').onclick = () => { ST.sound = !ST.sound; setVolumes(ST); writeSettings(ST); togglePause(true); };
$('pQualBtn').onclick = () => { ST.quality = { auto: 'high', high: 'low', low: 'auto' }[ST.quality]; writeSettings(ST); setQuality(resolveQ()); togglePause(true); };
$('pHelpBtn').onclick = openCtlCard;
document.addEventListener('visibilitychange', () => { if (document.hidden && R && R.state !== 'done' && mode === 'race') togglePause(true); });
function quitToMenu() { if (R) disposeRace(); mode = 'menu'; unlockOrient(); paused = false; hideAllUI(); renderPass.scene = garage.scene; renderPass.camera = garage.camera; renderer.toneMappingExposure = 1; blurPass.enabled = false; $('speedfx').style.opacity = 0; resize(); go('menu'); }

function showTutorial(beforeRace) {
  $('tutBody').innerHTML = (touchOn() ? `
    <div><b>STERENG (${ST.side === 'right' ? 'kanan' : 'kiri'})</b>${{ joystick: 'Leret joystick ke kiri/kanan.', wheel: 'Pusing stereng dengan ibu jari, lepas untuk lurus.', gyro: 'Condongkan phone macam stereng. ⟲ TENGAH untuk set lurus.' }[ST.steer] || 'Tekan butang ◀ ▶.'}</div>
    <div><b>GAS & BREK</b>${ST.autoGas ? 'Gas AUTOMATIK — kereta pecut sendiri, tekan BREK merah untuk perlahan.' : 'Tekan GAS hijau untuk pecut, BREK merah untuk perlahan/undur.'} Tukar di 🎮 Kawalan.</div>
    <div><b>⚡ ERS BOOST</b>Tekan & tahan untuk kuasa tambahan. Bateri dicas semula bila anda membrek.</div>
    <div><b>DRIFT</b>Tahan DRIFT sambil membelok untuk gelincir di selekoh tajam. ↺ (atas kanan) letak semula kereta.</div>`
    : `
    <div><b>PANDU</b>${keyTxt('gas')} gas · ${keyTxt('brake')} brek/undur · ${keyTxt('left')} kiri · ${keyTxt('right')} kanan</div>
    <div><b>⚡ ERS BOOST</b>${keyTxt('boost')} — kuasa tambahan. Dicas semula semasa membrek.</div>
    <div><b>DRIFT</b>${keyTxt('drift')} brek tangan untuk gelincir di hairpin.</div>
    <div><b>LAIN-LAIN</b>${keyTxt('cam')}/roda tetikus kamera · ${keyTxt('reset')} letak semula · ${keyTxt('pause')} jeda. Tukar kekunci di Tetapan.</div>`) + `
    <div style="grid-column:1/-1"><b>MATLAMAT</b>Tunggu 5 lampu merah padam, kemudian pecut! Habiskan semua pusingan di tempat teratas. Menang = syiling + XP + <b style="display:inline;color:var(--gold)">crate</b> → buka crate untuk alat ganti → naik taraf kereta → jadi Juara Dunia dalam mod Kerjaya.</div>`;
  $('tutorial').classList.remove('hidden'); $('tutOk').textContent = beforeRace ? 'FAHAM, JOM LUMBA!' : 'FAHAM!';
  $('tutOk').onclick = () => { $('tutorial').classList.add('hidden'); sfx.click(); if (!S.tutorial) { S.tutorial = true; persist(); } if (R && beforeRace) R.introT = 0; };
}
$('tutBtn').onclick = () => showTutorial(false);

// ---------- MINIMAP ----------
let mmBase = null, mmMap = null;
function buildMinimap() {
  const size = 220; const t = R.track; const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const mp = t.minimapPath(size, 16); mmMap = mp.map;
  g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= t.N; i += 2) { const k = i % t.N; const [x, y] = mp.map(t.px[k], t.pz[k]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath();
  g.strokeStyle = '#000a'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#e8ecf2'; g.lineWidth = 4.5; g.stroke();
  const [sx, sy] = mp.map(t.px[0], t.pz[0]); g.fillStyle = '#ff1e38'; g.fillRect(sx - 4, sy - 4, 8, 8); mmBase = c;
}
function drawMinimap() {
  const cv = $('minimap'), g = cv.getContext('2d'); g.clearRect(0, 0, 220, 220); g.drawImage(mmBase, 0, 0);
  for (const c of R.cars) { if (c.isPlayer) continue; const [x, y] = mmMap(c.x, c.z); g.fillStyle = c.color; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke(); }
  const p = R.player; const [x, y] = mmMap(p.x, p.z); g.save(); g.translate(x, y); g.rotate(-p.h + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = '#ff1e38'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
}

// ---------- KEMASKINI LUMBA ----------
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
function updateRace(dt) {
  const r = R, p = r.player, t = r.track; r.t += dt;
  readInput();
  if (r.msgT > 0) { r.msgT -= dt; if (r.msgT <= 0) $('msg').classList.remove('show'); }
  // fasa permulaan
  if (r.state === 'intro') {
    if ($('tutorial').classList.contains('hidden')) r.introT += dt;
    if (r.introT > 2.6 || (r.introT > 0.4 && (inp.gas || inp.brake))) { r.state = 'lights'; r.lightT = 0; r.lightN = 0; $('lights').classList.remove('hidden'); }
  } else if (r.state === 'lights') {
    r.lightT += dt;
    const n = Math.min(5, Math.floor(r.lightT / 0.85)); if (n !== r.lightN) { r.lightN = n; sfx.light(); t.setStartLights(n); $('lights').querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < n)); if (n === 5) r.goAt = r.lightT + rnd(0.4, 1.2); }
    if (r.lightN === 5 && r.lightT >= r.goAt) {
      r.state = 'race'; r.time = 0; t.setStartLights(0, true); $('lights').querySelectorAll('i').forEach((el) => el.classList.remove('on'));
      setTimeout(() => $('lights').classList.add('hidden'), 600); sfx.go();
      if (inp.gas) { p.v = 7; flash('PERMULAAN HEBAT!', 'LAMPU PADAM — PECUT!', 1300); } else flash('PECUT!', '', 1000);
      for (const a of r.ais) a.v = rnd(1, 4);
    }
    engineUpdate(inp.gas ? 0.75 + Math.random() * 0.05 : 0.2, inp.gas, 0, 0, false);
  }
  const racing = r.state === 'race' || r.state === 'finish';
  if (racing) {
    r.time += dt;
    if (p.finished) autopilot(42);
    p.update(dt, inp, r.diff.assist);
    if (p.boosts !== r.boostsSeen) { if (p.boosts > (r.boostsSeen || 0)) sfx.boost(); r.boostsSeen = p.boosts; }
    const leaderDist = Math.max(...r.cars.map((c) => c.dist));
    for (const a of r.ais) { const gap = a.dist - p.dist; const rubber = gap > 150 ? 0.97 : gap < -150 ? 1.035 : 1; a.update(dt, r.cars, 1, rubber); }
    collide(dt);
    if (r.ghostModel) ghostRecord(dt);
    for (const c of r.cars) laps(c);
    if (r.ghostModel) ghostUpdate();
    void leaderDist;
    if (p.impact > 3) { sfx.crash(Math.min(1, p.impact / 15)); r.shake = Math.min(1, p.impact / 12); for (let i = 0; i < 18; i++) { const sx = Math.sin(p.h), sz = Math.cos(p.h); r.sparks.emit(p.x + sx * 1.5, p.y + 0.4, p.z + sz * 1.5, rnd(-6, 6), rnd(2, 7), rnd(-6, 6), rnd(0.3, 0.7), rnd(0.12, 0.25), 0, 1, 0.7, 0.25, 14); } }
    if (p.wrong && !p.finished) $('wrongWay').classList.remove('hidden'); else $('wrongWay').classList.add('hidden');
  } else { p.sync(dt, r.t); }
  // kesan tayar
  r.skidT -= dt;
  if (racing && p.v > 6 && (p.slip > 0.32 || (inp.hand && p.v > 10)) && !p.onGrass) {
    if (r.skidT <= 0) { r.skidT = 0.03; const sx = Math.sin(p.h), sz = Math.cos(p.h), rx = -Math.cos(p.h), rz = Math.sin(p.h); for (const s of [-1, 1]) r.skids.add(p.x - sx * 1.72 + rx * s * 0.8, p.y, p.z - sz * 1.72 + rz * s * 0.8, p.phi); }
    if (Math.random() < 0.45) { const sx = Math.sin(p.h), sz = Math.cos(p.h); const rx = -Math.cos(p.h), rz = Math.sin(p.h); const s = Math.random() < 0.5 ? -1 : 1; const g = t.def.theme === 'desert' ? [0.85, 0.75, 0.6] : [0.82, 0.82, 0.85]; r.smoke.emit(p.x - sx * 1.8 + rx * s * 0.8, p.y + 0.3, p.z - sz * 1.8 + rz * s * 0.8, rnd(-1, 1) - sx * 2, rnd(0.5, 1.5), rnd(-1, 1) - sz * 2, rnd(0.5, 1.0), 0.45, 1.3, ...g); }
  }
  if (racing && p.onGrass && p.v > 8 && Math.random() < 0.4) { const c = t.theme.runoff === 'sand' || t.def.theme === 'desert' ? [0.85, 0.7, 0.5] : [0.45, 0.4, 0.3]; r.smoke.emit(p.x - Math.sin(p.h) * 2, p.y + 0.2, p.z - Math.cos(p.h) * 2, rnd(-1, 1), rnd(1, 2), rnd(-1, 1), 0.8, 0.45, 1.1, ...c); }
  r.smoke.update(dt); r.sparks.update(dt);
  p.sync(dt, r.t); for (const a of r.ais) a.sync(dt, r.t);
  t.update(r.t);
  // pemain melepasi garisan akhir
  if (r.state === 'finish') { r.finishT += dt; if (r.finishT > 6 || r.ais.every((a) => a.finished)) endRace(); }
  updateCamera(dt);
  // bayang matahari ikut pemain
  if (r.carLight) r.carLight.position.set(p.x, p.y + 7, p.z);
  const sd = r.sun.userData.dir; r.sun.position.set(p.x + sd.x * 150, p.y + sd.y * 150, p.z + sd.z * 150); r.sun.target.position.set(p.x, p.y, p.z);
  // bunyi
  if (racing) engineUpdate(p.rpm, p.thr || 0, p.onGrass ? 0 : p.slip, clamp(p.v / 90, 0, 1), p.boost);
  if (p.shifted && p.v > 5 && racing) sfx.shift();
  // kesan kelajuan
  const sp01 = clamp((p.v - 45) / 45, 0, 1);
  blurPass.uniforms.strength.value = quality === 'high' ? sp01 * 0.022 + (p.boost ? 0.016 : 0) : 0; blurPass.enabled = quality === 'high';
  $('speedfx').style.opacity = p.boost ? 1 : sp01 * 0.35;
  updateHUD(dt);
}

function collide(dt) {
  const cars = R.cars, L = R.track.L, p = R.player;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j]; let ds = b.dist - a.dist; if (Math.abs(ds) > L / 2) ds -= Math.sign(ds) * L;
    const dd = b.d - a.d; if (Math.abs(ds) > 4.9 || Math.abs(dd) > 1.95) continue;
    const penL = 4.9 - Math.abs(ds), penD = 1.95 - Math.abs(dd); const involve = a.isPlayer || b.isPlayer;
    if (penD < penL * 0.7) { // sisi ke sisi
      const s = Math.sign(dd) || 1; push(a, -s * penD * 0.55); push(b, s * penD * 0.55); a.v *= 0.997; b.v *= 0.997;
      if (involve && Math.random() < 0.15) sfx.bump();
    } else { // hentaman belakang
      const [back, front] = ds > 0 ? [a, b] : [b, a]; const rel = back.v - front.v;
      if (rel > 0) { back.v = front.v - 0.3; front.v += rel * 0.25; }
      if (back.isPlayer) { back.x -= Math.sin(back.h) * penL; back.z -= Math.cos(back.h) * penL; } else back.dist -= penL;
      if (involve && rel > 3) { sfx.crash(Math.min(1, rel / 15)); R.shake = Math.min(1, rel / 10); for (let k = 0; k < 10; k++) R.sparks.emit((a.x + b.x) / 2, p.y + 0.5, (a.z + b.z) / 2, rnd(-5, 5), rnd(2, 5), rnd(-5, 5), rnd(0.2, 0.5), 0.18, 0, 1, 0.7, 0.3, 12); }
    }
  }
  function push(c, amt) {
    if (c.isPlayer) { const hd = R.track.hd[c.idx < 0 ? 0 : c.idx]; c.x += -Math.cos(hd) * amt; c.z += Math.sin(hd) * amt; }
    else c.d = clamp(c.d + amt, -HALF_W + 0.8, HALF_W - 0.8);
  }
}

function laps(c) {
  const r = R, L = r.track.L; const done = Math.floor(c.dist / L) + 1; // pusingan lengkap (garisan pertama = 0)
  if (c.finished || done - 1 < c.lapsDone + 1) return;
  // lengkap satu pusingan
  c.lapsDone++; const lapT = r.time - c.lapStart; c.lapStart = r.time;
  if (c.lapsDone >= 1) { c.lapTimes.push(lapT); if (lapT < c.best) c.best = lapT; if (lapT < r.fastest.t) { r.fastest = { t: lapT, car: c }; if (c.isPlayer && c.lapsDone > 0 && r.cfg.mode !== 'tt') side('⏱ PUSINGAN TERPANTAS', '#b45cff'); } }
  if (c.isPlayer) { S.stats.laps++; sfx.lap(); if (r.ghostModel) ghostLapDone(lapT, c.lapsDone >= 2); }
  if (c.lapsDone >= r.def.laps) {
    c.finished = true; c.finishT = r.time;
    if (c.isPlayer) { r.state = 'finish'; r.finishT = 0; const pos = positionOf(c); flash(pos === 1 ? '🏆 MENANG!' : `TAMAT P${pos}`, fmtT(r.time), 2500); sfx.fanfare(); if (R.camMode !== 3) { R.prevCam = R.camMode; R.camMode = 3; } }
  } else if (c.isPlayer) {
    if (c.lapsDone === r.def.laps - 1) flash('PUSINGAN AKHIR', fmtT(lapT), 1600); else flash(`PUSINGAN ${c.lapsDone + 1}`, fmtT(lapT), 1300);
  }
}
function order() {
  return [...R.cars].sort((a, b) => (a.finished && b.finished) ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.dist - a.dist);
}
function positionOf(c) { return order().indexOf(c) + 1; }

function updateCamera(dt) {
  const r = R, p = r.player, cam = r.camera; const f = tmpV.set(Math.sin(p.h), 0, Math.cos(p.h));
  let fov = 62, near = 0.3;
  if (r.state === 'intro') {
    const a = r.introT * 0.9 + 0.5, rad = 9 - r.introT * 1.4; cam.position.set(p.x + Math.sin(p.h + a) * rad, p.y + 2.2 + r.introT * 0.5, p.z + Math.cos(p.h + a) * rad);
    cam.lookAt(p.x, p.y + 0.7, p.z); r.camPos.copy(cam.position); cam.fov = 50; cam.near = near; cam.updateProjectionMatrix(); return;
  }
  const mode = r.camMode; const pitch = p.pitch || 0; p.model.setCockpit(mode === 1 || mode === 2);
  if (mode === 0) {
    const fb = tmpV2.set(Math.sin(p.phi * 0.35 + p.h * 0.65), 0, Math.cos(p.phi * 0.35 + p.h * 0.65));
    const back = 6.4 + clamp(p.v, 0, 90) * 0.012; const want = new THREE.Vector3(p.x - fb.x * back, p.y + 2.05 + clamp(p.v, 0, 90) * 0.002, p.z - fb.z * back);
    if (r.camPos.lengthSq() === 0 || r.camPos.distanceTo(want) > 30) r.camPos.copy(want);
    r.camPos.x = damp(r.camPos.x, want.x, 14, dt); r.camPos.z = damp(r.camPos.z, want.z, 14, dt); r.camPos.y = damp(r.camPos.y, want.y, 8, dt);
    cam.position.copy(r.camPos); r.camLook.set(p.x + f.x * 5, p.y + 0.95, p.z + f.z * 5); cam.lookAt(r.camLook);
    fov = 60 + clamp(p.v, 0, 95) * 0.16 + (p.boost ? 7 : 0);
  } else if (mode === 1 || mode === 2) {
    const off = mode === 1 ? [0, 0.98, 0.3] : [0, 1.36, -0.15];
    cam.position.set(p.x + f.x * off[2], p.y + off[1], p.z + f.z * off[2]);
    tmpV2.set(p.x + f.x * 30, p.y + off[1] + (mode === 1 ? -0.1 : -0.3) - Math.tan(pitch) * 30, p.z + f.z * 30); cam.lookAt(tmpV2); cam.rotateZ(-p.roll * 0.8);
    fov = (mode === 1 ? 72 : 66) + clamp(p.v, 0, 95) * 0.1 + (p.boost ? 5 : 0); near = 0.06; r.camPos.set(0, 0, 0);
  } else {
    // kamera TV: pilih kamera tepi litar terdekat di depan
    const cams = r.track.tvCams; let best = r.tvIdx, bd = 1e9;
    if (best < 0 || cams[best].distanceTo(tmpV2.set(p.x, p.y, p.z)) > 170) { for (let i = 0; i < cams.length; i++) { const c = cams[i]; const dx = c.x - p.x, dz = c.z - p.z; const d = Math.hypot(dx, dz); const ahead = dx * f.x + dz * f.z; if (ahead > -20 && d < bd) { bd = d; best = i; } } r.tvIdx = best; }
    const c = cams[best]; cam.position.copy(c); cam.lookAt(p.x, p.y + 0.6, p.z); const d = c.distanceTo(tmpV2.set(p.x, p.y, p.z)); fov = clamp(1400 / Math.max(d, 10), 12, 60); r.camPos.set(0, 0, 0);
  }
  if (r.shake > 0 && ST.shake) { cam.position.x += (Math.random() - 0.5) * r.shake * 0.5; cam.position.y += (Math.random() - 0.5) * r.shake * 0.4; r.shake = Math.max(0, r.shake - dt * 2.5); }
  if (ST.shake && (p.onGrass || Math.abs(p.d) > HALF_W) && p.v > 15) cam.position.y += (Math.random() - 0.5) * (p.onGrass ? 0.08 : 0.04);
  r.fov = damp(r.fov, fov, 5, dt); cam.fov = r.fov; cam.near = near; cam.updateProjectionMatrix();
}

function updateHUD(dt) {
  const r = R, p = r.player;
  $('hSpd').textContent = Math.round(Math.abs(p.v) * 3.6); $('hGear').textContent = p.v < -0.5 ? 'R' : p.v < 0.5 && r.state !== 'race' ? 'N' : p.gear;
  $('rpmArc').style.strokeDashoffset = 252 * (1 - clamp(p.rpm, 0, 1)); $('rpmArc').style.stroke = p.rpm > 0.92 ? '#29d3ff' : '';
  $('hErs').style.width = (p.ers / p.p.ersCap * 100) + '%';
  r.hudT -= dt; if (r.hudT > 0) return; r.hudT = 0.1;
  const ord = order(); const pos = ord.indexOf(p) + 1;
  $('hPos').textContent = 'P' + pos; $('hLap').textContent = `${Math.min(r.def.laps, p.lapsDone + 1)}/${r.def.laps}`;
  $('hTime').textContent = r.state === 'race' || r.state === 'finish' ? fmtT(Math.max(0.001, p.finished ? p.finishT : r.time)) : '0:00.000';
  $('hBest').textContent = 'TERBAIK ' + fmtT(p.best) + (r.cfg.mode === 'tt' && S.records[r.def.id] ? ' · REKOD ' + fmtT(S.records[r.def.id].bestLap) : '');
  // potongan
  r.posGrace -= 0.1;
  if (r.state === 'race' && r.time > 4 && !p.finished) { if (pos < r.lastPos) { const n = r.lastPos - pos; S.stats.overtakes += n; side(`▲ +${n} POSISI`, '#19d36b'); } else if (pos > r.lastPos) side('▼ ' + (pos - r.lastPos), '#ff4d5e'); }
  r.lastPos = pos;
  if (r.cfg.mode !== 'tt') {
    const lead = ord[0];
    $('tower').innerHTML = ord.map((c, i) => { let gap = i === 0 ? 'KETUA' : c.finished ? '+' + (c.finishT - lead.finishT).toFixed(1) : (lead.dist - c.dist > r.track.L ? '+1 PUS' : '+' + ((lead.dist - c.dist) / 58).toFixed(1));
      return `<li class="${c.isPlayer ? 'me' : ''}"><span class="p">${i + 1}</span><span class="c" style="background:${c.color}"></span><span class="n">${(c.code || '').toUpperCase()}</span><span class="g">${gap}</span></li>`; }).join('');
  }
  drawMinimap();
}

// ---------- KEPUTUSAN & GANJARAN ----------
function endRace() {
  const r = R; if (r.state === 'done') return; r.state = 'done';
  // anggar masa tamat AI yang belum habis
  for (const c of r.cars) if (!c.finished) { const remain = r.def.laps * r.track.L - c.dist; c.finishT = r.time + remain / Math.max(30, c.v || 40); c.finished = true; c.est = true; }
  const ord = [...r.cars].sort((a, b) => a.finishT - b.finishT); const pos = ord.indexOf(r.player); const p = r.player; const tt = r.cfg.mode === 'tt';
  const rw = []; let coins = 0, xp = 0, crate = null;
  // statistik
  S.stats.races++; if (!tt && pos === 0) S.stats.wins++; if (!tt && pos < 3) S.stats.podiums++; S.stats.boosts += p.boosts; if (p.wallHits === 0) S.stats.clean++;
  const rec = S.records[r.def.id] || {}; let newRec = false;
  if (p.best < (rec.bestLap || Infinity)) { rec.bestLap = p.best; newRec = true; }
  if (!tt && (!rec.bestPos || pos + 1 < rec.bestPos)) rec.bestPos = pos + 1; S.records[r.def.id] = rec;
  if (tt) {
    coins = 300 + (newRec ? 700 : 0); xp = 80; if (newRec) crate = 'bronze'; rw.push(newRec ? '⏱ REKOD BAHARU!' : 'Pusingan terbaik ' + fmtT(p.best)); if (r.ghostSaved) rw.push('👻 Ghost baharu disimpan');
  } else {
    const base = [3000, 2300, 1800, 1400, 1100, 850, 650, 500][pos]; coins = Math.round(base * r.def.reward * r.diff.mult / 10) * 10;
    xp = 120 + (7 - pos) * 40; crate = pos === 0 ? 'gold' : pos < 3 ? 'silver' : pos < 6 ? 'bronze' : null;
    if (r.fastest.car === p) { coins += 400; S.stats.fastest++; rw.push('⏱ Pusingan terpantas +400'); }
    if (p.wallHits === 0) { coins += 300; rw.push('✨ Pemanduan bersih +300'); }
  }
  S.coins += coins; S.xp += xp; if (crate) S.crates[crate]++;
  const lvUps = []; while (S.xp >= xpNeed(S.level)) { S.xp -= xpNeed(S.level); S.level++; S.coins += 500 * S.level; S.crates.bronze++; lvUps.push(S.level); }
  // buka litar & kerjaya
  if (!tt) S.unlocked = Math.max(S.unlocked, Math.min(TRACKS.length, r.cfg.track + 2));
  let careerNote = '';
  if (r.cfg.mode === 'career') {
    const C = S.career; ord.forEach((c, i) => { const key = c.isPlayer ? 'ME' : c.code; C.points[key] = (C.points[key] || 0) + (POINTS[i] || 0); });
    C.results.push({ track: r.def.id, pos: pos + 1 }); C.round++;
    if (C.round >= 5) {
      const st = standings(); const myRank = st.findIndex((x) => x.me) + 1;
      if (myRank === 1) { S.stats.titles++; S.coins += 10000; S.crates.gold += 2; careerNote = `🏆 JUARA DUNIA MUSIM ${C.season}! +10,000 & 2 Crate Emas`; }
      else careerNote = `Musim ${C.season} tamat — tempat ke-${myRank} dalam kejuaraan`;
      S.career = { season: C.season + 1, round: 0, points: {}, results: [] }; S.unlocked = TRACKS.length;
    } else careerNote = `Kejuaraan: tempat ke-${standings().findIndex((x) => x.me) + 1} · ${S.career.points.ME || 0} mata`;
  }
  persist();
  // papar
  $('hud').classList.add('hidden'); $('results').classList.remove('hidden'); r.resultsOpen = true;
  $('rPos').textContent = 'P' + (pos + 1); $('rTitle').textContent = tt ? 'UJIAN MASA' : pos === 0 ? 'MENANG!' : pos < 3 ? 'PODIUM!' : 'TAMAT';
  $('rSub').innerHTML = `${r.def.name} · ${r.def.laps} pusingan · ${r.diff.name}${careerNote ? '<br><b style="color:var(--gold)">' + careerNote + '</b>' : ''}`;
  if (tt) $('rTable').innerHTML = p.lapTimes.map((lt, i) => `<tr class="${lt === p.best ? 'me' : ''}"><td>${i + 1}</td><td>Pusingan ${i + 1}</td><td></td><td>${fmtT(lt)}</td><td></td></tr>`).join('');
  else $('rTable').innerHTML = ord.map((c, i) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${c.name}</td><td>${c.team}</td><td>${i === 0 ? fmtT(c.finishT) : '+' + (c.finishT - ord[0].finishT).toFixed(3)}${c.est ? '*' : ''}</td><td>${POINTS[i] || 0}</td></tr>`).join('');
  r.reward = { coins, xp, crate, lvUps, rw };
  renderRewardsCrateBtn();
  $('rNext').textContent = r.cfg.mode === 'career' ? (S.career.round === 0 ? 'KE MENU ▶' : 'PUSINGAN SETERUSNYA ▶') : r.cfg.mode === 'quick' && r.cfg.track + 1 < S.unlocked ? 'LITAR SETERUSNYA ▶' : 'TERUSKAN ▶';
  engineStop(); if (pos === 0 && !tt) sfx.fanfare(); else sfx.coin();
}
function renderRewardsCrateBtn() {
  const w = R.reward; if (!w) return;
  $('rRewards').innerHTML = `<div class="rw"><span class="coin"></span> +${fmtN(w.coins)}</div><div class="rw">⭐ +${w.xp} XP</div>` +
    (w.crate ? `<div class="rw" style="border-color:${CRATES.find((c) => c.id === w.crate).color}">📦 ${CRATES.find((c) => c.id === w.crate).name} <button class="link" id="rOpen" style="color:var(--gold)">BUKA</button></div>` : '') +
    w.lvUps.map((l) => `<div class="rw" style="border-color:var(--cyan)">⬆ TAHAP ${l}!</div>`).join('') + w.rw.map((x) => `<div class="rw">${x}</div>`).join('');
  const ob = $('rOpen'); if (ob) ob.onclick = () => { if (S.crates[w.crate] > 0) { openCrate(w.crate); w.crate = null; } };
}
$('rRetry').onclick = () => { sfx.click(); startRace(R.cfg); };
$('rMenu').onclick = () => quitToMenu();
$('rNext').onclick = () => {
  sfx.click(); const c = R.cfg;
  if (c.mode === 'career') { if (S.career.round === 0) { quitToMenu(); return; } startRace({ mode: 'career', track: Math.min(4, S.career.round), diff: c.diff }); }
  else if (c.mode === 'quick' && c.track + 1 < S.unlocked) startRace({ ...c, track: c.track + 1 });
  else { quitToMenu(); selMode = c.mode; go('raceSel'); }
};

// ---------- GELUNG UTAMA ----------
const clock = new THREE.Clock(); let fpsAcc = 0, fpsN = 0, fpsAvg = 60, lowT = 0;
function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta(); const dt = Math.min(0.05, raw);
  fpsAcc += raw; fpsN++; if (fpsAcc > 1) { fpsAvg = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    if (ST.quality === 'auto' && quality === 'high' && !window.__noAuto) { if (fpsAvg < 30) { lowT++; if (lowT >= 4) setQuality('low', true); } else lowT = 0; } }
  if (mode === 'race' && R) {
    bloom.strength = R.def.theme === 'night' ? 0.7 : 0.4; bloom.threshold = 0.93;
    if (!paused && R.state !== 'done') updateRace(dt);
    else if (R.state === 'done') { R.t += dt; R.player.sync(0, R.t); updateCamera(dt); }
  } else {
    const panel = ['garage', 'upgrade'].includes(screen); const portrait = innerHeight > innerWidth;
    bloom.strength = 0.28; bloom.threshold = 0.97;
    garage.update(dt, clock.elapsedTime, panel ? (portrait ? { x: 0, y: 0.2 } : { x: 0.17, y: 0 }) : screen === 'menu' ? (portrait ? { x: 0, y: 0.18 } : { x: -0.16, y: 0 }) : { x: 0, y: 0 });
  }
  if (quality === 'high') composer.render(); else renderer.render(renderPass.scene, renderPass.camera);
}

// ---------- MULA ----------
async function boot() {
  setLoad(30, 'Memulakan enjin grafik…', 'Tip: tahan ERS di lurus panjang dan brek awal sebelum hairpin.');
  await sleep(30);
  garage = new Garage(renderer, quality); renderPass.scene = garage.scene; renderPass.camera = garage.camera;
  applyQuality(); setLoad(90, 'Menyediakan garaj…'); await sleep(30);
  ensureDaily(S); persist();
  $('loading').classList.add('hidden'); go('menu'); loop();
  addEventListener('pointerdown', () => { unlockAudio(); if (mode === 'menu') musicStart(); }, { once: true });
  if (!S.tutorial) setTimeout(() => toast('Selamat datang! Tekan <b>KERJAYA</b> untuk mula musim pertama 🏁', 3500), 600);
}
// pemasangan PWA
let deferred = null;
const PAGES_URL = 'https://cw-fyp.github.io/game-kereta-3d/';
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
const inPreview = () => { try { return window.self !== window.top || location.hostname.includes('claude'); } catch (e) { return true; } };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHint() {
  if (standalone()) return '✅ Game ini sedang berjalan sebagai app yang dipasang.';
  if (deferred) return 'Tekan butang di atas — pelayar akan tanya untuk pasang.';
  if (inPreview()) return `Dalam pratonton Claude, pemasangan tidak dibenarkan. Buka game di <code>${PAGES_URL}</code> (atau hosting anda sendiri) dahulu.`;
  return isIOS ? 'iPhone/iPad: guna Safari → butang Kongsi ⬆ → "Add to Home Screen".' : 'Android: Chrome → menu ⋮ → "Install app" / "Add to Home screen".';
}
function info(title, html) { $('iTitle').textContent = title; $('iBody').innerHTML = html; $('infoCard').classList.remove('hidden'); $('iOk').onclick = () => { $('infoCard').classList.add('hidden'); sfx.click(); }; }
async function doInstall() {
  unlockAudio(); sfx.click();
  if (standalone()) { info('📲 DAH DIPASANG', '<p>Game ini sudah berjalan sebagai app di skrin utama anda. 🎉</p>'); return; }
  if (deferred) { deferred.prompt(); const c = await deferred.userChoice; deferred = null; if (c.outcome === 'accepted') toast('📲 Game dipasang ke skrin utama!'); return; }
  const steps = isIOS
    ? '<ol><li>Buka game dalam <b>Safari</b>.</li><li>Tekan butang <b>Kongsi</b> (petak dengan anak panah ⬆).</li><li>Pilih <b>"Add to Home Screen"</b> / "Tambah ke Skrin Utama".</li><li>Tekan <b>Add</b>. Ikon Apex Formula muncul di skrin utama.</li></ol>'
    : '<ol><li>Buka game dalam <b>Chrome</b>.</li><li>Tekan menu <b>⋮</b> (atas kanan).</li><li>Pilih <b>"Install app"</b> atau <b>"Add to Home screen"</b>.</li><li>Tekan <b>Install</b>. Ikon Apex Formula muncul di skrin utama.</li></ol>';
  info('📲 PASANG DI PHONE', (inPreview() ? `<p>Pratonton Claude tidak membenarkan pemasangan. Buka alamat ini di phone dahulu:<br><code>${PAGES_URL}</code></p>` : '') + steps + '<p>Lepas dipasang, game buka skrin penuh tanpa bar pelayar dan boleh dimain offline.</p>');
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => toast('📲 Game dipasang ke skrin utama!'));
$('installMenuBtn').onclick = doInstall; $('installSetBtn').onclick = doInstall;
$('ctlBtn').onclick = openCtlCard;
// panel bunyi pantas di menu depan
function renderSoundCard() {
  for (const [id, k] of [['qSound', 'sound'], ['qMusic', 'music']]) for (const b of $(id).querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === (ST[k] ? '1' : '0')); b.onclick = () => { ST[k] = b.dataset.v === '1'; setVolumes(ST); writeSettings(ST); sfx.click(); renderSoundCard(); }; }
  for (const [id, k] of [['qMusVol', 'musicVol'], ['qSfxVol', 'sfxVol']]) { $(id).value = ST[k]; $(id).oninput = () => { ST[k] = +$(id).value; setVolumes(ST); writeSettings(ST); }; }
}
$('soundBtn').onclick = () => { unlockAudio(); musicStart(); renderSoundCard(); $('soundCard').classList.remove('hidden'); sfx.click(); };
$('soundOk').onclick = () => { $('soundCard').classList.add('hidden'); sfx.click(); };
$('ghostClear').onclick = async () => { if (!(await confirmBox('Padam ghost?', 'Semua rakaman pusingan terbaik (ghost) akan dipadam.', 'PADAM'))) return; for (const t of TRACKS) try { localStorage.removeItem(GHOST_KEY + t.id); } catch (e) { } toast('Ghost dipadam'); };
$('rotOk').onclick = () => $('rotate').classList.add('hidden');
addEventListener('error', (e) => { console.error(e.error || e.message); });

// antara muka ujian (Playwright)
window.__game = { get S() { return S; }, ST, get R() { return R; }, startRace, go, openCrate, endRace: () => R && endRace(), setQuality, keys, touchSt, get quality() { return quality; }, get fps() { return fpsAvg; }, positionOf: (c) => positionOf(c),
  sim: (sec, step = 1 / 30) => { for (let t = 0; t < sec && R && R.state !== 'done'; t += step) updateRace(step); }, cycleCam, togglePause };
boot();
