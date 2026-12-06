// Litar: spline, geometri jalan/kerb/tembok, rupa bumi, langit, prop ikut tema, pencarian kedudukan kereta.
import * as THREE from 'three';
import { SPONSORS } from './data.js';

export const HALF_W = 7.5, KERB_W = 1.5;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- noise ----------
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }
export function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- tekstur kanvas ----------
function canvasTex(w, h, draw, rep = [1, 1], aniso = 4) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
const noiseFill = (g, w, h, base, amt, n = 6000, size = 2) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amt; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(Math.random() * w, Math.random() * h, size, size); }
};

export const THEMES = {
  coast: { skyTop: '#2f7fd8', skyHor: '#bfe3ff', sun: '#fff3d6', sunPos: [0.5, 0.55, -0.3], fog: '#bfe0f5', fogD: [300, 1500], hemi: ['#cfe8ff', '#6d7a4a', 0.9], sunI: 2.6,
    ground: '#5f9a3a', runoff: 'grass', amp: 30, sea: true, exposure: 1.0 },
  desert: { skyTop: '#2a3d7a', skyHor: '#ffb070', sun: '#ffc27a', sunPos: [-0.6, 0.18, -0.5], fog: '#e8a878', fogD: [250, 1400], hemi: ['#ffd2a8', '#8a5a33', 0.85], sunI: 2.4,
    ground: '#d9a66a', runoff: 'sand', amp: 45, exposure: 1.05 },
  night: { skyTop: '#03030c', skyHor: '#1b1240', sun: '#8aa6ff', sunPos: [0.3, 0.6, 0.2], fog: '#140f2e', fogD: [180, 900], hemi: ['#5a6aa8', '#1a1426', 0.75], sunI: 0.5,
    ground: '#2b2d36', runoff: 'asphalt', amp: 0, night: true, exposure: 1.2 },
  forest: { skyTop: '#3d7ac0', skyHor: '#d8ecf2', sun: '#fff0d0', sunPos: [-0.4, 0.6, 0.4], fog: '#c7dbd6', fogD: [220, 1200], hemi: ['#d8f0ff', '#3d5a2a', 0.9], sunI: 2.5,
    ground: '#3f7a2e', runoff: 'grass', amp: 80, exposure: 1.0 },
  alpine: { skyTop: '#28306b', skyHor: '#ff9a7a', sun: '#ffb68a', sunPos: [0.7, 0.14, 0.4], fog: '#c89aa6', fogD: [260, 1600], hemi: ['#ffd8d0', '#4a5a6a', 0.8], sunI: 2.2,
    ground: '#557a44', runoff: 'grass', amp: 140, snow: true, exposure: 1.05 },
};

export class Track {
  constructor(def, q) {
    this.def = def; this.theme = THEMES[def.theme]; this.q = q; // q = 'high' | 'low'
    const pts = def.pts.map((p) => new THREE.Vector3(p[0], p[2] || 0, p[1]));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    this.L = this.curve.getLength();
    const N = this.N = Math.round(this.L / 2.5); this.ds = this.L / N;
    const P = this.curve.getSpacedPoints(N);
    this.px = new Float32Array(N); this.py = new Float32Array(N); this.pz = new Float32Array(N);
    this.tx = new Float32Array(N); this.tz = new Float32Array(N); this.hd = new Float32Array(N); this.k = new Float32Array(N); this.slope = new Float32Array(N);
    for (let i = 0; i < N; i++) { this.px[i] = P[i].x; this.py[i] = P[i].y; this.pz[i] = P[i].z; }
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      let dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      this.tx[i] = dx; this.tz[i] = dz; this.hd[i] = Math.atan2(dx, dz);
      this.slope[i] = (this.py[b] - this.py[a]) / (2 * this.ds);
    }
    for (let i = 0; i < N; i++) { const a = (i - 2 + N) % N, b = (i + 2) % N; this.k[i] = wrapA(this.hd[b] - this.hd[a]) / (4 * this.ds); }
    // kurangkan hingar kelengkungan
    const k2 = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = -3; j <= 3; j++) s += this.k[(i + j + N) % N]; k2[i] = s / 7; } this.k = k2;
    this.runoff = def.theme === 'night' ? 3.2 : 13; this.wallD = HALF_W + KERB_W + this.runoff;
    // grid ruang untuk carian pantas
    this.cell = 30; this.hashMap = new Map();
    for (let i = 0; i < N; i++) { const key = this.key(this.px[i], this.pz[i]); let a = this.hashMap.get(key); if (!a) this.hashMap.set(key, a = []); a.push(i); }
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < N; i++) { mnx = Math.min(mnx, this.px[i]); mxx = Math.max(mxx, this.px[i]); mnz = Math.min(mnz, this.pz[i]); mxz = Math.max(mxz, this.pz[i]); }
    this.bb = { mnx, mxx, mnz, mxz, cx: (mnx + mxx) / 2, cz: (mnz + mxz) / 2 };
    this.group = new THREE.Group(); this.lightsOn = []; this.tvCams = []; this.anim = [];
  }
  key(x, z) { return Math.floor(x / this.cell) * 73856093 ^ Math.floor(z / this.cell) * 19349663; }
  // indeks sampel terdekat (carian global guna grid)
  nearest(x, z, maxCells = 2) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell); let best = -1, bd = 1e18;
    for (let r = 0; r <= maxCells; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const a = this.hashMap.get((cx + i) * 73856093 ^ (cz + j) * 19349663); if (!a) continue;
        for (const k of a) { const d = (this.px[k] - x) ** 2 + (this.pz[k] - z) ** 2; if (d < bd) { bd = d; best = k; } }
      }
      if (best >= 0 && r >= 1) break;
    }
    return { i: best, d: Math.sqrt(bd) };
  }
  // projeksi kedudukan ke litar: indeks, s (jarak sepanjang), d (sisi, + = kanan), y
  project(x, z, hint = -1, out = {}) {
    const N = this.N; let i = -1;
    if (hint >= 0) {
      let best = hint, bd = 1e18;
      for (let o = -25; o <= 25; o++) { const k = (hint + o + N) % N; const d = (this.px[k] - x) ** 2 + (this.pz[k] - z) ** 2; if (d < bd) { bd = d; best = k; } }
      i = bd < 900 ? best : -1;
    }
    if (i < 0) { const r = this.nearest(x, z, 4); i = r.i < 0 ? 0 : r.i; }
    const tx = this.tx[i], tz = this.tz[i]; const dx = x - this.px[i], dz = z - this.pz[i];
    let along = dx * tx + dz * tz; const side = dx * (-tz) + dz * tx;
    let s = i * this.ds + along; s = ((s % this.L) + this.L) % this.L;
    const j = (i + (along >= 0 ? 1 : -1) + N) % N; const f = Math.min(1, Math.abs(along) / this.ds);
    out.i = i; out.s = s; out.d = side; out.y = this.py[i] + (this.py[j] - this.py[i]) * f; out.slope = this.slope[i]; out.hd = this.hd[i];
    return out;
  }
  // titik pada litar ikut s dan offset sisi d
  pointAt(s, d = 0, out = {}) {
    const N = this.N; s = ((s % this.L) + this.L) % this.L; const f = s / this.ds; const i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
    const x = this.px[i] + (this.px[j] - this.px[i]) * t, z = this.pz[i] + (this.pz[j] - this.pz[i]) * t, y = this.py[i] + (this.py[j] - this.py[i]) * t;
    const h = this.hd[i] + wrapA(this.hd[j] - this.hd[i]) * t; const tx = Math.sin(h), tz = Math.cos(h);
    out.x = x - tz * d; out.z = z + tx * d; out.y = y; out.h = h; out.i = i; out.k = this.k[i]; out.slope = this.slope[i]; return out;
  }
  sampleAt(s) { const N = this.N; return ((Math.floor(s / this.ds) % N) + N) % N; }

  // ketinggian rupa bumi
  terrainH(x, z) {
    const th = this.theme; const n = this.nearest(x, z, 5);
    const far = fbm(x * 0.004 + 3.1, z * 0.004 - 7.3, 5) * th.amp + fbm(x * 0.02, z * 0.02, 2) * 4 - 6;
    const ringD = Math.hypot(x - this.bb.cx, z - this.bb.cz); const big = th.snow ? Math.max(0, ringD - 650) * 0.35 : Math.max(0, ringD - 800) * 0.15;
    let h = far + big;
    if (th.sea) h -= Math.max(0, -z - 60) * 0.09 + Math.max(0, x - 700) * 0.05;
    if (n.i >= 0) {
      const ty = this.py[n.i] - 0.25; const t = Math.min(1, Math.max(0, (n.d - this.wallD - 6) / 70)); const sm = t * t * (3 - 2 * t);
      h = ty + (h - ty) * sm;
    }
    return h;
  }

  build(scene) {
    const g = this.group, th = this.theme, hi = this.q === 'high', N = this.N, rnd = mulberry(this.def.id.charCodeAt(1) * 977);
    scene.add(g);
    const aniso = hi ? 8 : 2;
    // ---- jalan ----
    const asphalt = canvasTex(512, 512, (c, w, h) => {
      noiseFill(c, w, h, th.night ? '#3a3b42' : '#4a4b50', 0.22, 26000, 2);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(w * 0.36, 0, w * 0.28, h); // garisan getah
      c.fillStyle = '#f2f2f2'; c.fillRect(6, 0, 10, h); c.fillRect(w - 16, 0, 10, h);
    }, [1, this.L / 30], aniso);
    const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.82, metalness: 0.02, color: 0xffffff });
    g.add(this.ribbon(0, N, -HALF_W, HALF_W, 0.02, 0.02, roadMat, 30, true));
    // ---- kerb di selekoh ----
    const kerbTex = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#d4202a'; c.fillRect(0, 0, w, h / 2); }, [1, 1], aniso);
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.6 });
    let i = 0; this.kerbAt = new Uint8Array(N);
    for (let k = 0; k < N; k++) if (Math.abs(this.k[k]) > 1 / 140) for (let o = -8; o <= 8; o++) this.kerbAt[(k + o + N) % N] = 1;
    while (i < N) {
      if (!this.kerbAt[i]) { i++; continue; } let j = i; while (j < N && this.kerbAt[j]) j++;
      g.add(this.ribbon(i, j, HALF_W, HALF_W + KERB_W, 0.06, 0.03, kerbMat, 4));
      g.add(this.ribbon(i, j, -HALF_W - KERB_W, -HALF_W, 0.03, 0.06, kerbMat, 4)); i = j;
    }
    // ---- kawasan run-off ----
    const roCol = { grass: '#4d8a30', sand: '#c99b62', asphalt: '#33343c' }[th.runoff];
    const roTex = canvasTex(256, 256, (c, w, h) => { noiseFill(c, w, h, roCol, 0.22, 9000, 2); if (th.runoff === 'grass') { c.fillStyle = 'rgba(255,255,255,0.09)'; c.fillRect(0, 0, w, h / 2); } }, [3, this.L / 16], aniso);
    const roMat = new THREE.MeshStandardMaterial({ map: roTex, roughness: 0.95 });
    g.add(this.ribbon(0, N, HALF_W + KERB_W, this.wallD + 0.3, 0.0, -0.05, roMat, 16, true));
    g.add(this.ribbon(0, N, -this.wallD - 0.3, -HALF_W - KERB_W, -0.05, 0.0, roMat, 16, true));
    // gravel di luar selekoh tajam
    if (th.runoff !== 'asphalt') {
      const grTex = canvasTex(128, 128, (c, w, h) => noiseFill(c, w, h, '#b49b78', 0.35, 4000, 2), [2, 1], aniso);
      const grMat = new THREE.MeshStandardMaterial({ map: grTex, roughness: 1 });
      i = 0; const gr = new Uint8Array(N); for (let k = 0; k < N; k++) if (Math.abs(this.k[k]) > 1 / 90) for (let o = -12; o <= 6; o++) gr[(k + o + N) % N] = this.k[k] < 0 ? 2 : 1;
      while (i < N) { if (!gr[i]) { i++; continue; } let j = i; const side = gr[i]; while (j < N && gr[j] === side) j++;
        // selekoh kanan (k<0) -> luar di kiri (d negatif)
        if (side === 2) g.add(this.ribbon(i, j, -this.wallD + 0.4, -HALF_W - KERB_W - 3, 0.04, 0.04, grMat, 8));
        else g.add(this.ribbon(i, j, HALF_W + KERB_W + 3, this.wallD - 0.4, 0.04, 0.04, grMat, 8)); i = j; }
    }
    // ---- tembok / penghadang ----
    const wallTex = canvasTex(256, 64, (c, w, h) => {
      if (th.night) { c.fillStyle = '#d8d8dc'; c.fillRect(0, 0, w, h); c.fillStyle = '#9aa0aa'; for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 2, h); }
      else { const lg = c.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, '#e9edf2'); lg.addColorStop(0.5, '#8c96a3'); lg.addColorStop(1, '#d9dee5'); c.fillStyle = lg; c.fillRect(0, 0, w, h); c.fillStyle = '#1d4fd8'; c.fillRect(0, h * 0.78, w, h * 0.12); }
    }, [1, 1], aniso);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
    const wh = th.night ? 1.4 : 1.1;
    for (const sgn of [1, -1]) g.add(this.wall(sgn * this.wallD, wh, wallMat));
    if (th.night) {
      const fence = canvasTex(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(200,210,230,0.55)'; c.lineWidth = 2; for (let x = -64; x < 128; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 64, 64); c.stroke(); c.beginPath(); c.moveTo(x + 64, 0); c.lineTo(x, 64); c.stroke(); } }, [1, 1]);
      const fMat = new THREE.MeshBasicMaterial({ map: fence, transparent: true, side: THREE.DoubleSide, depthWrite: false });
      for (const sgn of [1, -1]) { const m = this.wall(sgn * this.wallD, 3.2, fMat, wh, 3); g.add(m); }
      // jalur neon di atas tembok
      const cols = [0xff2bd6, 0x22e6ff];
      for (const [n, sgn] of [[0, 1], [1, -1]]) { const nm = new THREE.MeshBasicMaterial({ color: cols[n] }); nm.color.multiplyScalar(2.2); g.add(this.wall(sgn * (this.wallD - 0.05), 0.12, nm, wh - 0.05)); }
    }
    // tayar penghadang berwarna di selekoh
    this.tyreWalls(g, rnd);
    // ---- garisan mula & grid ----
    this.startLine(g);
    // ---- rupa bumi ----
    this.terrain(g, hi);
    // ---- prop ----
    this.props(g, hi, rnd);
    this.grandstands(g, hi, rnd);
    this.billboards(g, rnd);
    // kamera TV di tepi litar
    const night = this.theme.night; for (let s = 0; s < this.L; s += 180) { const p = this.pointAt(s, (Math.floor(s / 180) % 2 ? 1 : -1) * (night ? this.wallD - 1.2 : this.wallD + 6)); this.tvCams.push(new THREE.Vector3(p.x, p.y + (night ? 6.5 : 5) + rnd() * 3, p.z)); }
  }

  // ribbon antara offset a..b dari sampel i0 ke i1 (tutup jika closed)
  ribbon(i0, i1, a, b, ya, yb, mat, vScale = 10, closed = false, cast = false) {
    const N = this.N; const cnt = closed ? N + 1 : (i1 - i0 + 1);
    const pos = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [];
    for (let n = 0; n < cnt; n++) {
      const k = (i0 + n) % N; const rx = -this.tz[k], rz = this.tx[k];
      pos.set([this.px[k] + rx * a, this.py[k] + ya, this.pz[k] + rz * a, this.px[k] + rx * b, this.py[k] + yb, this.pz[k] + rz * b], n * 6);
      const v = (closed ? n : (i0 + n)) * this.ds / vScale; uv.set([0, v, 1, v], n * 4);
      if (n < cnt - 1) { const p = n * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    // pastikan normal menghala ke atas
    const nr = geo.attributes.normal; if (nr.getY(0) < 0) { for (let n = 0; n < idx.length; n += 3) { const t = idx[n + 1]; idx[n + 1] = idx[n + 2]; idx[n + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = cast; return m;
  }
  wall(d, h, mat, y0 = 0, vRep = 1) {
    const N = this.N, cnt = N + 1; const pos = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [];
    for (let n = 0; n < cnt; n++) {
      const k = n % N; const rx = -this.tz[k], rz = this.tx[k]; const x = this.px[k] + rx * d, z = this.pz[k] + rz * d;
      pos.set([x, this.py[k] + y0, z, x, this.py[k] + y0 + h, z], n * 6); const u = n * this.ds / 8; uv.set([u, 0, u, vRep], n * 4);
      if (n < cnt - 1) { const p = n * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; return m;
  }
  tyreWalls(g, rnd) {
    const N = this.N; const list = [];
    for (let k = 0; k < N; k += 2) if (Math.abs(this.k[k]) > 1 / 80) { const sgn = this.k[k] < 0 ? -1 : 1; list.push([k, sgn]); }
    if (!list.length) return;
    const geo = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 10); const mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const im = new THREE.InstancedMesh(geo, mat, list.length * 2); const m4 = new THREE.Matrix4(); const col = new THREE.Color(); let n = 0;
    for (const [k, sgn] of list) for (const dd of [0, 0.9]) {
      const d = sgn * (this.wallD - 0.5 - dd); const rx = -this.tz[k], rz = this.tx[k];
      m4.makeTranslation(this.px[k] + rx * d, this.py[k] + 0.6, this.pz[k] + rz * d); im.setMatrixAt(n, m4);
      im.setColorAt(n, col.set(((k >> 1) % 2) ? '#e8e8e8' : '#d61f2b')); n++;
    }
    im.castShadow = this.q === 'high'; im.receiveShadow = true; g.add(im);
  }
  startLine(g) {
    const N = this.N;
    const chk = canvasTex(128, 32, (c, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; c.fillRect(x * 8, y * 8, 8, 8); } }, [1, 1]);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, 2.4), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7 }));
    line.rotation.x = -Math.PI / 2; line.rotation.z = this.hd[0]; line.position.set(this.px[0], this.py[0] + 0.035, this.pz[0]); line.receiveShadow = true; g.add(line);
    // tanda grid
    const gm = new THREE.MeshBasicMaterial({ color: 0xf0f0f0 }); const gg = new THREE.PlaneGeometry(3.4, 0.35);
    for (let n = 0; n < 8; n++) { const p = this.gridPos(n); const m = new THREE.Mesh(gg, gm); m.rotation.x = -Math.PI / 2; m.rotation.z = p.h; m.position.set(p.x + Math.sin(p.h) * 2.6, p.y + 0.03, p.z + Math.cos(p.h) * 2.6); g.add(m); }
    // gantri lampu mula (5 pasang lampu merah)
    const s = 6, pL = this.pointAt(s, -(this.wallD + 1)), pR = this.pointAt(s, this.wallD + 1), pc = this.pointAt(s, 0);
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.7, roughness: 0.35 });
    const post = new THREE.BoxGeometry(0.7, 8.6, 0.7);
    for (const p of [pL, pR]) { const m = new THREE.Mesh(post, steel); m.position.set(p.x, p.y + 4.3, p.z); m.castShadow = true; g.add(m); }
    const span = this.wallD * 2 + 2; const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 1.1, 0.9), steel); beam.position.set(pc.x, pc.y + 8.2, pc.z); beam.rotation.y = pc.h + Math.PI / 2; beam.castShadow = true; g.add(beam);
    const banner = canvasTex(1024, 64, (c, w, h) => { c.fillStyle = '#0d1424'; c.fillRect(0, 0, w, h); c.font = 'bold 44px Arial'; c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.fillText('APEX FORMULA  •  ' + this.def.name.toUpperCase() + ' GRAND PRIX', w / 2, 47); });
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(span - 2, 1.0), new THREE.MeshBasicMaterial({ map: banner })); bn.position.set(pc.x - Math.sin(pc.h) * 0.46, pc.y + 8.2, pc.z - Math.cos(pc.h) * 0.46); bn.rotation.y = pc.h + Math.PI; g.add(bn);
    const pod = new THREE.BoxGeometry(0.9, 1.6, 0.5), podM = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.4 });
    const bulb = new THREE.SphereGeometry(0.26, 12, 8);
    this.startLights = [];
    for (let n = 0; n < 5; n++) {
      const off = (n - 2) * 1.5; const x = pc.x - Math.cos(pc.h) * off * -1, z = pc.z + Math.sin(pc.h) * off * -1;
      const p = new THREE.Mesh(pod, podM); p.position.set(x - Math.sin(pc.h) * 0.6, pc.y + 6.9, z - Math.cos(pc.h) * 0.6); p.rotation.y = pc.h; g.add(p);
      const pair = [];
      for (const dy of [0.35, -0.35]) { const m = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: 0x220000 })); m.position.set(x - Math.sin(pc.h) * 0.88, pc.y + 6.9 + dy, z - Math.cos(pc.h) * 0.88); g.add(m); pair.push(m); }
      this.startLights.push(pair);
    }
  }
  setStartLights(n, green = false) { this.startLights.forEach((pair, i) => pair.forEach((m) => m.material.color.set(green ? 0x113311 : i < n ? 0xff1a1a : 0x220000).multiplyScalar(i < n && !green ? 3 : 1))); }
  gridPos(n) { const s = this.L - 10 - n * 8.5; const d = (n % 2 ? 1 : -1) * 3; return this.pointAt(s, d); }

  terrain(g, hi) {
    const th = this.theme, bb = this.bb; const size = Math.max(bb.mxx - bb.mnx, bb.mxz - bb.mnz) + 1600; const seg = hi ? 180 : 110;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2); geo.translate(bb.cx, 0, bb.cz);
    const pos = geo.attributes.position; const col = new Float32Array(pos.count * 3); const c = new THREE.Color(), base = new THREE.Color(th.ground), sand = new THREE.Color('#e3cf9c'), rock = new THREE.Color('#7b7466'), snow = new THREE.Color('#f4f6fa'), dark = new THREE.Color('#2d5a22');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); const h = this.terrainH(x, z); pos.setY(i, h);
      c.copy(base); const nn = fbm(x * 0.03, z * 0.03, 2);
      if (th.ground !== '#d9a66a' && !th.night) c.lerp(dark, nn * 0.6);
      if (th.sea && h < 1.5) c.lerp(sand, Math.min(1, (1.5 - h) / 2));
      if (h > 35 && !th.night) c.lerp(rock, Math.min(1, (h - 35) / 40));
      if (th.snow && h > 70) c.lerp(snow, Math.min(1, (h - 70) / 30));
      if (th.ground === '#d9a66a') c.multiplyScalar(0.85 + nn * 0.3);
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const tex = canvasTex(256, 256, (cx, w, h) => noiseFill(cx, w, h, '#bdbdbd', 0.35, 12000, 2), [size / 24, size / 24]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.95 });
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
    if (th.sea || th.night) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.5, size * 1.5), new THREE.MeshStandardMaterial({ color: th.night ? 0x0a1030 : 0x1b6fa8, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.92 }));
      w.rotation.x = -Math.PI / 2; w.position.set(bb.cx, th.night ? -4 : -1.2, bb.cz); g.add(w); this.water = w;
    }
  }

  freeSpot(rnd, minD, maxD, tries = 30) {
    const bb = this.bb;
    for (let t = 0; t < tries; t++) {
      const x = bb.mnx - maxD + rnd() * (bb.mxx - bb.mnx + maxD * 2), z = bb.mnz - maxD + rnd() * (bb.mxz - bb.mnz + maxD * 2);
      const n = this.nearest(x, z, 6); const d = n.i < 0 ? 300 : n.d; if (d < minD || d > maxD) continue;
      const h = this.terrainH(x, z); if (this.theme.sea && h < 0.5) continue; return { x, z, h };
    }
    return null;
  }

  props(g, hi, rnd) {
    const th = this.def.theme, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const place = (geo, mat, count, minD, maxD, sMin, sMax, cast = true, yOff = 0) => {
      const im = new THREE.InstancedMesh(geo, mat, count); let n = 0;
      for (let k = 0; k < count; k++) { const p = this.freeSpot(rnd, minD, maxD); if (!p) continue; const s = sMin + rnd() * (sMax - sMin); q.setFromAxisAngle(up, rnd() * 6.28); sc.set(s, s * (0.85 + rnd() * 0.3), s); ps.set(p.x, p.h + yOff * s, p.z); m4.compose(ps, q, sc); im.setMatrixAt(n++, m4); }
      im.count = n; im.castShadow = cast && hi; im.receiveShadow = true; g.add(im); return im;
    };
    const mul = hi ? 1 : 0.45;
    if (th === 'coast') {
      const palm = this.palmGeo();
      const cnt = Math.round(160 * mul); const imT = new THREE.InstancedMesh(palm.trunk, new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9 }), cnt), imL = new THREE.InstancedMesh(palm.leaves, new THREE.MeshStandardMaterial({ color: 0x2f8a3a, roughness: 0.7, side: THREE.DoubleSide }), cnt); let n = 0;
      for (let k = 0; k < cnt; k++) { const p = this.freeSpot(rnd, this.wallD + 8, 320); if (!p) continue; const s = 0.8 + rnd() * 0.6; q.setFromAxisAngle(up, rnd() * 6.28); sc.set(s, s, s); ps.set(p.x, p.h, p.z); m4.compose(ps, q, sc); imT.setMatrixAt(n, m4); imL.setMatrixAt(n, m4); n++; }
      imT.count = imL.count = n; imT.castShadow = imL.castShadow = hi; g.add(imT, imL);
      place(new THREE.DodecahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ color: 0x8c8478, roughness: 1, flatShading: true }), Math.round(60 * mul), this.wallD + 6, 400, 0.6, 2.2, true, 0.2);
      // rumah pantai berwarna
      this.buildings(g, rnd, Math.round(26 * mul), 0.4, false);
      this.yachts(g, rnd);
    } else if (th === 'desert') {
      const cac = this.cactusGeo(); place(cac, new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.8 }), Math.round(140 * mul), this.wallD + 8, 420, 0.8, 1.6);
      place(new THREE.DodecahedronGeometry(2, 0), new THREE.MeshStandardMaterial({ color: 0xa8673c, roughness: 1, flatShading: true }), Math.round(90 * mul), this.wallD + 8, 500, 0.8, 4, true, 0.2);
      // mesa jauh
      const mesa = new THREE.CylinderGeometry(40, 55, 60, 7); mesa.translate(0, 30, 0);
      place(mesa, new THREE.MeshStandardMaterial({ color: 0xb05a32, roughness: 1, flatShading: true }), 14, 250, 900, 0.6, 1.6, false);
    } else if (th === 'night') {
      this.buildings(g, rnd, Math.round(150 * mul), 1, true);
      this.lamps(g, hi);
    } else {
      const pine = this.pineGeo(); const snowy = th === 'alpine';
      const cnt = Math.round((snowy ? 260 : 420) * mul);
      const imT = new THREE.InstancedMesh(pine.trunk, new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 1 }), cnt), imL = new THREE.InstancedMesh(pine.leaves, new THREE.MeshStandardMaterial({ color: snowy ? 0x2b4f3a : 0x24572a, roughness: 0.85, flatShading: true }), cnt); let n = 0;
      for (let k = 0; k < cnt; k++) { const p = this.freeSpot(rnd, this.wallD + 7, 480); if (!p) continue; const s = 0.9 + rnd() * 0.9; q.setFromAxisAngle(up, rnd() * 6.28); sc.set(s, s * (0.9 + rnd() * 0.4), s); ps.set(p.x, p.h, p.z); m4.compose(ps, q, sc); imT.setMatrixAt(n, m4); imL.setMatrixAt(n, m4); n++; }
      imT.count = imL.count = n; imT.castShadow = imL.castShadow = hi; g.add(imT, imL);
      place(new THREE.DodecahedronGeometry(2, 0), new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 1, flatShading: true }), Math.round(60 * mul), this.wallD + 6, 400, 0.6, 2.4, true, 0.2);
    }
    // marshal post & lampu tepi untuk semua litar
    if (th !== 'night') this.lamps(g, hi, 0.5);
  }
  palmGeo() {
    const trunk = new THREE.CylinderGeometry(0.22, 0.4, 9, 7, 6); const p = trunk.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 4.5; p.setX(i, p.getX(i) + Math.pow(y / 9, 2) * 1.6); p.setY(i, y); }
    trunk.computeVertexNormals();
    const leaves = []; for (let i = 0; i < 7; i++) { const l = new THREE.ConeGeometry(0.7, 5, 4, 1, true); l.rotateX(Math.PI / 2 + 0.5); l.translate(0, 0, 2.4); l.rotateY(i / 7 * Math.PI * 2); l.translate(1.6, 9, 0); leaves.push(l); }
    return { trunk, leaves: mergeGeos(leaves) };
  }
  pineGeo() {
    const trunk = new THREE.CylinderGeometry(0.25, 0.4, 3, 6); trunk.translate(0, 1.5, 0);
    const parts = []; for (let i = 0; i < 3; i++) { const c = new THREE.ConeGeometry(3.2 - i * 0.8, 4.2 - i * 0.6, 7); c.translate(0, 3.6 + i * 2.4, 0); parts.push(c); }
    return { trunk, leaves: mergeGeos(parts) };
  }
  cactusGeo() {
    const a = new THREE.CylinderGeometry(0.45, 0.5, 5, 8); a.translate(0, 2.5, 0);
    const b = new THREE.CylinderGeometry(0.3, 0.32, 2, 8); b.translate(0.9, 3, 0); const c = new THREE.CylinderGeometry(0.3, 0.3, 1.4, 8); c.rotateZ(Math.PI / 2); c.translate(0.5, 2, 0);
    const d = new THREE.CylinderGeometry(0.28, 0.3, 1.6, 8); d.translate(-0.85, 3.4, 0); const e = new THREE.CylinderGeometry(0.28, 0.28, 1.2, 8); e.rotateZ(Math.PI / 2); e.translate(-0.45, 2.7, 0);
    return mergeGeos([a, b, c, d, e]);
  }
  buildings(g, rnd, count, scale, neon) {
    const win = canvasTex(64, 128, (c, w, h) => {
      c.fillStyle = neon ? '#0a0c16' : '#e8e1d4'; c.fillRect(0, 0, w, h);
      for (let y = 4; y < h; y += 10) for (let x = 4; x < w; x += 10) { const on = Math.random(); c.fillStyle = neon ? (on > 0.45 ? ['#ffd890', '#9fd8ff', '#fff2c0'][Math.floor(Math.random() * 3)] : '#151a2a') : (on > 0.5 ? '#6b8aa8' : '#45607a'); c.fillRect(x, y, 6, 6); }
    }, [1, 1]);
    const mat = new THREE.MeshStandardMaterial({ map: win, roughness: 0.6, metalness: 0.2, emissive: neon ? 0xffffff : 0x000000, emissiveMap: neon ? win : null, emissiveIntensity: neon ? 0.9 : 0 });
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(geo, mat, count); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); let n = 0;
    const tops = [];
    for (let k = 0; k < count; k++) {
      const sp = this.freeSpot(rnd, this.wallD + (neon ? 14 : 30), neon ? 420 : 380); if (!sp) continue;
      const w = (14 + rnd() * 22) * (neon ? 1 : 0.6), h = neon ? 20 + Math.pow(rnd(), 1.6) * 140 : 6 + rnd() * 8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI); s.set(w, h, w * (0.7 + rnd() * 0.6)); p.set(sp.x, sp.h - 1, sp.z); m4.compose(p, q, s); im.setMatrixAt(n++, m4);
      if (neon && h > 60) tops.push([sp.x, sp.h + h, sp.z, w]);
    }
    im.count = n; im.castShadow = this.q === 'high' && !neon; im.receiveShadow = true; g.add(im);
    if (neon) { // lampu merah di bumbung + papan neon
      const bm = new THREE.MeshBasicMaterial({ color: 0xff3355 }); const bg = new THREE.SphereGeometry(1.1, 8, 6);
      for (const t of tops) { const b = new THREE.Mesh(bg, bm); b.position.set(t[0], t[1] + 1, t[2]); g.add(b); }
    }
  }
  yachts(g, rnd) {
    const hull = new THREE.BoxGeometry(4, 1.6, 14); const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    for (let k = 0; k < 10; k++) { const x = this.bb.mnx + rnd() * (this.bb.mxx - this.bb.mnx), z = -150 - rnd() * 250; if (this.terrainH(x, z) > -1.5) continue; const m = new THREE.Mesh(hull, mat); m.position.set(x, -0.6, z); m.rotation.y = rnd() * 6; g.add(m); this.anim.push((t) => { m.position.y = -0.6 + Math.sin(t * 0.9 + k) * 0.15; }); }
  }
  lamps(g, hi, density = 1) {
    const step = density === 1 ? 45 : 120; const pole = new THREE.CylinderGeometry(0.16, 0.22, 11, 6); pole.translate(0, 5.5, 0);
    const arm = new THREE.BoxGeometry(0.2, 0.2, 3.2); arm.translate(0, 10.9, -1.4); const head = new THREE.BoxGeometry(0.9, 0.25, 1.8); head.translate(0, 10.75, -2.8);
    const pm = new THREE.MeshStandardMaterial({ color: 0x3c414a, metalness: 0.6, roughness: 0.4 });
    const hm = new THREE.MeshBasicMaterial({ color: this.theme.night ? 0xfff1c8 : 0xdfe6ee }); if (this.theme.night) hm.color.multiplyScalar(3);
    const cnt = Math.floor(this.L / step) * 2; const imP = new THREE.InstancedMesh(mergeGeos([pole, arm]), pm, cnt), imH = new THREE.InstancedMesh(head, hm, cnt);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(); let n = 0;
    for (let s = 0; s < this.L - step / 2; s += step) for (const sgn of [1, -1]) {
      if (density !== 1 && sgn < 0) continue;
      const pt = this.pointAt(s + (sgn > 0 ? 0 : step / 2), sgn * (this.wallD + 1.2)); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pt.h + (sgn > 0 ? -Math.PI / 2 : Math.PI / 2));
      p.set(pt.x, pt.y, pt.z); m4.compose(p, q, s1); imP.setMatrixAt(n, m4); imH.setMatrixAt(n, m4); n++;
    }
    imP.count = imH.count = n; imP.castShadow = hi; g.add(imP, imH);
  }
  grandstands(g, hi, rnd) {
    // tempat duduk penonton & bangunan pit di lurus utama
    const mk = (s0, s1, sgn, depth, rows, color) => {
      const sMid = (s0 + s1) / 2, len = s1 - s0; const p = this.pointAt(sMid, sgn * (this.wallD + 3 + depth / 2));
      const grp = new THREE.Group(); grp.position.set(p.x, p.y, p.z); grp.rotation.y = p.h + (sgn > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(grp);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
      for (let r = 0; r < rows; r++) { const st = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, depth / rows), mat); st.position.set(0, 0.45 + r * 0.9, -depth / 2 + (r + 0.5) * depth / rows); st.castShadow = hi; st.receiveShadow = true; grp.add(st); }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.4, depth + 2), new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5 })); roof.position.set(0, rows * 0.9 + 4.5, 0); roof.castShadow = hi; grp.add(roof);
      const colG = new THREE.CylinderGeometry(0.25, 0.25, rows * 0.9 + 4.5, 6); for (let x = -len / 2; x <= len / 2; x += len / 4) { const c = new THREE.Mesh(colG, mat); c.position.set(x, (rows * 0.9 + 4.5) / 2, depth / 2 + 0.5); grp.add(c); }
      // penonton
      const per = hi ? 6 : 3; const cnt = Math.floor(len / 1.1) * rows; const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.9, 0.45), new THREE.MeshStandardMaterial({ roughness: 0.8 }), Math.ceil(cnt * per / 6));
      const m4 = new THREE.Matrix4(), col = new THREE.Color(); let n = 0; const palette = ['#e63946', '#f1faee', '#ffd60a', '#1d4fd8', '#2a9d8f', '#ff7a00', '#111111', '#b5179e'];
      for (let r = 0; r < rows; r++) for (let x = -len / 2 + 0.6; x < len / 2 - 0.6; x += 1.1 * 6 / per) { if (n >= im.count) break; if (rnd() < 0.15) continue; m4.makeTranslation(x + (rnd() - 0.5) * 0.3, 0.9 + r * 0.9 + 0.45, -depth / 2 + (r + 0.5) * depth / rows); im.setMatrixAt(n, m4); im.setColorAt(n, col.set(palette[Math.floor(rnd() * palette.length)])); n++; }
      im.count = n; grp.add(im); this.crowd = this.crowd || []; this.crowd.push(im);
      const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 6, 4), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n); const hm = new THREE.Matrix4(), hp = new THREE.Vector3(), hq = new THREE.Quaternion(), hs = new THREE.Vector3(1, 1, 1); const skins = ['#f1c9a5', '#c68863', '#8d5524', '#e0ac69', '#ffdbac'];
      for (let k = 0; k < n; k++) { im.getMatrixAt(k, hm); hm.decompose(hp, hq, hs); hp.y += 0.62; hs.set(1, 1, 1); hm.compose(hp, hq, hs); heads.setMatrixAt(k, hm); heads.setColorAt(k, col.set(skins[Math.floor(rnd() * skins.length)])); }
      grp.add(heads); this.crowd.push(heads);
    };
    const night = this.theme.night;
    mk(-140, -30, 1, 14, 9, night ? 0x2a2f45 : 0x5b6676); mk(30, 150, 1, 14, 9, night ? 0x2a2f45 : 0x5b6676);
    // bangunan pit di sebelah kiri
    const sMid = 80, len = 200; const p = this.pointAt(sMid, -(this.wallD + 10));
    const pit = new THREE.Group(); pit.position.set(p.x, p.y, p.z); pit.rotation.y = p.h - Math.PI / 2; g.add(pit);
    const pm = new THREE.MeshStandardMaterial({ color: 0xdde3ea, roughness: 0.35, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 9, 14), pm); body.position.y = 4.5; body.castShadow = hi; body.receiveShadow = true; pit.add(body);
    const glassT = canvasTex(256, 32, (c, w, h) => { c.fillStyle = '#0e1a2a'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { c.fillStyle = night ? '#ffe9b0' : '#4a6f96'; c.fillRect(x + 2, 4, 12, 24); } }, [8, 1]);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(len - 4, 3.5), new THREE.MeshStandardMaterial({ map: glassT, emissive: night ? 0xffffff : 0, emissiveMap: night ? glassT : null, emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.6 }));
    glass.position.set(0, 6.6, 7.05); pit.add(glass);
    const garT = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#1a1d24'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { c.fillStyle = '#2f3542'; c.fillRect(x + 2, 6, 28, h - 6); c.fillStyle = '#ffcc33'; c.fillRect(x + 2, 2, 28, 3); } }, [6, 1]);
    const gar = new THREE.Mesh(new THREE.PlaneGeometry(len - 4, 4), new THREE.MeshStandardMaterial({ map: garT, roughness: 0.6 })); gar.position.set(0, 2.1, 7.05); pit.add(gar);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 26, 8), pm); tower.position.set(len / 2 - 10, 13, 0); tower.castShadow = hi; pit.add(tower);
    const tTop = new THREE.Mesh(new THREE.CylinderGeometry(6, 4, 4, 8), new THREE.MeshStandardMaterial({ color: 0x1b2a40, emissive: night ? 0x3355ff : 0, emissiveIntensity: 0.8, metalness: 0.5, roughness: 0.2 })); tTop.position.set(len / 2 - 10, 28, 0); pit.add(tTop);
  }
  billboards(g, rnd) {
    const mats = SPONSORS.map((name, i) => canvasTex(512, 128, (c, w, h) => {
      const bgs = ['#0d1b3d', '#e01e37', '#f9c80e', '#101010', '#00a6a6', '#5a189a', '#ff6d00', '#0b6e4f', '#d00000', '#14213d'];
      c.fillStyle = bgs[i % bgs.length]; c.fillRect(0, 0, w, h); c.fillStyle = i % 3 === 2 ? '#111' : '#fff'; c.font = 'bold italic 62px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h / 2 + 4);
    }));
    const geo = new THREE.PlaneGeometry(14, 3.5); const leg = new THREE.BoxGeometry(0.3, 4, 0.3); const lm = new THREE.MeshStandardMaterial({ color: 0x333333 });
    for (let s = 60; s < this.L - 40; s += 130 + rnd() * 80) {
      const sgn = rnd() < 0.5 ? 1 : -1; const p = this.pointAt(s, sgn * (this.wallD + 2.5));
      const b = new THREE.Group(); b.position.set(p.x, p.y, p.z); b.rotation.y = p.h + (sgn > 0 ? Math.PI / 2 : -Math.PI / 2);
      const t = mats[Math.floor(rnd() * mats.length)];
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: this.theme.night ? 0xffffff : 0, emissiveMap: this.theme.night ? t : null, emissiveIntensity: 0.7, side: THREE.DoubleSide })); m.position.y = 3.6; b.add(m);
      for (const x of [-5, 5]) { const l = new THREE.Mesh(leg, lm); l.position.set(x, 1.9, -0.2); b.add(l); }
      g.add(b);
    }
    // papan jarak brek sebelum selekoh tajam
    const boardT = [100, 50].map((v) => canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.fillText(v, 32, 44); }));
    let last = -999;
    for (let k = 0; k < this.N; k++) {
      if (Math.abs(this.k[k]) < 1 / 70 || k * this.ds - last < 200) continue; last = k * this.ds;
      [100, 50].forEach((dist, j) => { const p = this.pointAt(k * this.ds - dist - 30, (this.k[k] < 0 ? 1 : -1) * (HALF_W + KERB_W + 2)); const b = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: boardT[j], side: THREE.DoubleSide })); b.position.set(p.x, p.y + 1.2, p.z); b.rotation.y = p.h + Math.PI; g.add(b); });
    }
  }
  update(t) { for (const f of this.anim) f(t); }
  dispose() {
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { for (const k of ['map', 'emissiveMap']) if (m[k]) m[k].dispose(); m.dispose(); } } });
    this.group.removeFromParent();
  }
  // lukis peta mini
  minimapPath(size, pad = 14) {
    const bb = this.bb; const sc = (size - pad * 2) / Math.max(bb.mxx - bb.mnx, bb.mxz - bb.mnz);
    const ox = size / 2 - bb.cx * sc, oz = size / 2 - bb.cz * sc;
    return { sc, map: (x, z) => [ox + x * sc, oz + z * sc] };
  }
}

export function mergeGeos(list) {
  // gabung geometri ringkas (posisi, normal, uv) tanpa addon
  const geos = list.map((g) => g.index ? g.toNonIndexed() : g);
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of geos) { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

// Langit kubah dengan kecerunan, matahari dan bintang
export function makeSky(theme) {
  const geo = new THREE.SphereGeometry(2500, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(theme.skyTop) }, hor: { value: new THREE.Color(theme.skyHor) }, sunC: { value: new THREE.Color(theme.sun) }, sunD: { value: new THREE.Vector3(...theme.sunPos).normalize() }, night: { value: theme.night ? 1 : 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunC; uniform vec3 sunD; uniform float night; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){ float y = max(vD.y, 0.0); vec3 c = mix(hor, top, pow(y, 0.55));
        if (vD.y < 0.0) c = hor * 0.9;
        float s = max(dot(vD, sunD), 0.0); c += sunC * (pow(s, 600.0) * (night > 0.5 ? 1.2 : 4.0) + pow(s, 12.0) * 0.35);
        if (night > 0.5) { vec3 q = floor(vD * 420.0); float st = step(0.9965, h(q)); c += vec3(st) * smoothstep(0.05, 0.4, vD.y); }
        else if (vD.y > 0.0) { vec2 p = vD.xz / (vD.y + 0.12) * 1.6; float n = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { vec2 ip = floor(p), fp = fract(p); fp = fp * fp * (3.0 - 2.0 * fp);
            float v = mix(mix(h(vec3(ip, 0.0)), h(vec3(ip + vec2(1.0, 0.0), 0.0)), fp.x), mix(h(vec3(ip + vec2(0.0, 1.0), 0.0)), h(vec3(ip + vec2(1.0, 1.0), 0.0)), fp.x), fp.y); n += v * a; p *= 2.03; a *= 0.5; }
          float cl = smoothstep(0.52, 0.8, n) * smoothstep(0.02, 0.25, vD.y); vec3 cc = mix(hor * 1.05, vec3(1.0), 0.65) + sunC * pow(s, 4.0) * 0.4; c = mix(c, cc, cl * 0.85); }
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = -1; return m;
}
