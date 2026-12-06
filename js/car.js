// Kereta open-wheel: model 3D prosedural, fizik arked pemain, pemandu AI.
import * as THREE from 'three';
import { HALF_W, KERB_W } from './track.js';

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const WB = 3.6; // jarak roda

// ---------- MODEL ----------
function rounded(w, h, len, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, -len / 2); return g;
}
// taper: skala lebar/tinggi sepanjang z (geometri sepanjang z dari -len/2..len/2)
function taper(g, len, fw, fh, bw = 1, bh = 1, lift = 0) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = (p.getZ(i) + len / 2) / len; const sw = bw + (fw - bw) * t, sh = bh + (fh - bh) * t; p.setX(i, p.getX(i) * sw); p.setY(i, p.getY(i) * sh + lift * t * t); }
  g.computeVertexNormals(); return g;
}
function rod(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 5), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}
function textTex(text, fg, bg, w = 256, h = 128, font = 'bold italic 90px Arial') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// tekstur dikongsi semua kereta
const TEX = {};
function canvasT(key, w, h, draw, rep) { if (TEX[key]) return TEX[key]; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } t.anisotropy = 4; return (TEX[key] = t); }
const carbonTex = () => canvasT('carbon', 64, 64, (g, w, h) => { g.fillStyle = '#121418'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const a = ((x + y) / 8) % 2; const gr = g.createLinearGradient(x, y, x + 8, y + 8); gr.addColorStop(0, a ? '#2a2e36' : '#17191e'); gr.addColorStop(1, a ? '#1a1d23' : '#262a31'); g.fillStyle = gr; g.fillRect(x, y, 8, 8); } }, 6);
const shadowTex = () => canvasT('shadow', 64, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, h / 2); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.scale(1, 1); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore(); });
const sidewallTex = () => canvasT('sidewall', 256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.translate(w / 2, h / 2); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.font = 'bold italic 22px Arial'; g.fillStyle = '#fff'; g.textAlign = 'center';
  for (const a of [0, Math.PI]) { g.save(); g.rotate(a); const txt = 'APEX  RACING'; for (let i = 0; i < txt.length; i++) { g.save(); g.rotate((i - txt.length / 2) * 0.13); g.fillText(txt[i], 0, -110); g.restore(); } g.restore(); } });

export class CarModel {
  constructor(opt = {}) {
    const hi = opt.quality !== 'low';
    this.group = new THREE.Group(); const G = this.group; this.body = new THREE.Group(); G.add(this.body); const B = this.body;
    const Mat = hi ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    this.paint = new Mat({ color: 0x2050ff, metalness: 0.55, roughness: 0.28, ...(hi ? { clearcoat: 1, clearcoatRoughness: 0.08 } : {}) });
    this.accent = new Mat({ color: 0xffd000, metalness: 0.4, roughness: 0.32, ...(hi ? { clearcoat: 0.8, clearcoatRoughness: 0.1 } : {}) });
    this.dark = new THREE.MeshStandardMaterial({ color: 0x0f1115, metalness: 0.5, roughness: 0.45 });
    this.carbon = new Mat({ color: 0xffffff, map: carbonTex(), metalness: 0.35, roughness: 0.32, ...(hi ? { clearcoat: 0.6, clearcoatRoughness: 0.15 } : {}) });
    const tyreM = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.9, roughness: 0.25 });
    this.discM = new THREE.MeshStandardMaterial({ color: 0x2a2220, metalness: 0.4, roughness: 0.6, emissive: 0xff4a10, emissiveIntensity: 0 });
    // bayang sentuh di bawah kereta (nampak "berpijak" walau grafik rendah)
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 6.4), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.75 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.025; sh.renderOrder = 1; G.add(sh); this.shadow = sh;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; B.add(m); return m; };

    // lantai & papan
    add(new THREE.BoxGeometry(1.5, 0.05, 3.6), this.carbon, 0, 0.1, -0.35);
    add(new THREE.BoxGeometry(0.9, 0.04, 1.2), this.carbon, 0, 0.09, 1.6);
    // hidung (meruncing ke depan)
    const nose = taper(rounded(0.62, 0.42, 2.1, 0.16), 2.1, 0.42, 0.55, 1, 1, -0.12); add(nose, this.paint, 0, 0.42, 1.75);
    add(new THREE.BoxGeometry(0.26, 0.12, 0.18), this.paint, 0, 0.27, 2.82);
    add(new THREE.BoxGeometry(0.09, 0.02, 1.7), this.accent, 0, 0.6, 1.55, 0.09); // jalur atas hidung
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.04, 0.12), this.dark, sx * 0.2, 0.52, 2.2); // kamera hidung
    // resapan belakang (diffuser) + sirip
    add(new THREE.BoxGeometry(1.1, 0.03, 0.55), this.carbon, 0, 0.2, -2.12, -0.32);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) add(new THREE.BoxGeometry(0.02, 0.16, 0.5), this.carbon, x, 0.2, -2.12, -0.32);
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.12, 2.6), this.carbon, sx * 0.76, 0.14, -0.4); // pagar tepi lantai
    // tab kokpit
    const tub = rounded(0.86, 0.56, 1.7, 0.22); add(tub, this.paint, 0, 0.5, 0.15);
    this.hideIn = [add(new THREE.BoxGeometry(0.62, 0.06, 0.85), this.dark, 0, 0.79, 0.15)]; // bukaan kokpit
    // pod sisi
    for (const sx of [-1, 1]) {
      const pod = taper(rounded(0.55, 0.44, 1.9, 0.2), 1.9, 1, 1, 0.6, 0.55, 0); const pm = add(pod, this.paint, sx * 0.62, 0.38, -0.35);
      add(new THREE.BoxGeometry(0.46, 0.3, 0.05), this.dark, sx * 0.62, 0.42, 0.62); // inlet
      add(new THREE.BoxGeometry(0.05, 0.36, 1.2), this.accent, sx * 0.9, 0.38, -0.2); // jalur
      add(new THREE.BoxGeometry(0.05, 0.5, 0.9), this.carbon, sx * 0.98, 0.32, 0.55); // bargeboard
      // cermin sisi
      add(new THREE.BoxGeometry(0.2, 0.08, 0.06), this.dark, sx * 0.55, 0.88, 0.55);
      add(new THREE.BoxGeometry(0.03, 0.03, 0.2), this.dark, sx * 0.44, 0.84, 0.55);
      void pm;
    }
    // penutup enjin + sirip jerung
    const cover = taper(rounded(0.7, 0.62, 2.1, 0.28), 2.1, 1, 1, 0.3, 0.45, 0); add(cover, this.paint, 0, 0.55, -1.2);
    add(new THREE.BoxGeometry(0.03, 0.42, 1.4), this.accent, 0, 0.98, -1.25);
    // kotak udara di atas kepala
    const airbox = taper(rounded(0.36, 0.3, 0.55, 0.12), 0.55, 1.1, 1.1, 0.7, 0.6, 0); this.airbox = add(airbox, this.paint, 0, 1.0, -0.35);
    add(new THREE.BoxGeometry(0.24, 0.18, 0.03), this.dark, 0, 1.02, -0.08);
    add(new THREE.BoxGeometry(0.12, 0.07, 0.2), this.accent, 0, 1.2, -0.25); // pod kamera T-cam
    // halo
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 20, Math.PI), this.carbon); halo.rotation.set(-Math.PI / 2 + 0.12, 0, Math.PI); halo.position.set(0, 0.92, 0.25); halo.castShadow = true; B.add(halo); this.halo = halo;
    this.pillar = rod(new THREE.Vector3(0, 0.82, 0.68), new THREE.Vector3(0, 0.96, 0.6), 0.03, this.carbon); B.add(this.pillar);
    for (const sx of [-1, 1]) B.add(rod(new THREE.Vector3(sx * 0.4, 0.88, 0.25), new THREE.Vector3(sx * 0.4, 0.75, -0.05), 0.03, this.carbon));
    // pemandu (topi keledar)
    this.helmet = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.25 });
    this.hideIn.push(add(new THREE.SphereGeometry(0.15, 16, 12), this.helmet, 0, 0.86, 0.12));
    this.hideIn.push(add(new THREE.BoxGeometry(0.22, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.9, roughness: 0.1 }), 0, 0.88, 0.26));
    // sayap depan (2 elemen + plat hujung)
    add(new THREE.BoxGeometry(1.95, 0.035, 0.5), this.accent, 0, 0.12, 2.78);
    add(new THREE.BoxGeometry(1.8, 0.03, 0.26), this.paint, 0, 0.2, 2.62, -0.25);
    add(new THREE.BoxGeometry(1.6, 0.025, 0.18), this.accent, 0, 0.27, 2.52, -0.45);
    for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.03, 0.26, 0.62), this.carbon, sx * 0.98, 0.2, 2.72); add(new THREE.BoxGeometry(0.22, 0.02, 0.14), this.paint, sx * 0.86, 0.3, 2.5, -0.6); }
    // sayap belakang
    add(new THREE.BoxGeometry(1.05, 0.04, 0.36), this.paint, 0, 0.92, -2.35, 0.12);
    this.flap = add(new THREE.BoxGeometry(1.02, 0.03, 0.2), this.accent, 0, 1.04, -2.42, 0.4);
    add(new THREE.BoxGeometry(0.9, 0.03, 0.22), this.carbon, 0, 0.5, -2.32, 0.15); // beam wing
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.75, 0.62), this.paint, sx * 0.53, 0.75, -2.35);
    add(new THREE.BoxGeometry(0.05, 0.45, 0.12), this.carbon, 0, 0.62, -2.2);
    // lampu belakang (berkelip semasa ERS)
    this.rearLightM = new THREE.MeshBasicMaterial({ color: 0x330000 });
    add(new THREE.BoxGeometry(0.16, 0.08, 0.04), this.rearLightM, 0, 0.42, -2.36);
    // ekzos + nyalaan boost
    add(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 10), this.dark, 0, 0.55, -2.18, Math.PI / 2);
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.9, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flame.rotation.x = -Math.PI / 2; this.flame.position.set(0, 0.55, -2.7); this.flame.visible = false; B.add(this.flame);
    // nombor & nama pasukan
    this.decals = [];
    // roda
    this.wheels = [];
    const mkWheel = (x, z, r, w, front) => {
      const pivot = new THREE.Group(); pivot.position.set(x, r, z); G.add(pivot);
      const spin = new THREE.Group(); pivot.add(spin);
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, hi ? 26 : 14, 1), tyreM); tyre.rotation.z = Math.PI / 2; tyre.castShadow = true; spin.add(tyre);
      // dinding tayar bertulis + jalur warna sebatian
      const bandM = this.tyreBand || (this.tyreBand = new THREE.MeshBasicMaterial({ color: 0xff2a2a, map: sidewallTex(), transparent: true, depthWrite: false }));
      for (const sd of [-1, 1]) { const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.6, r * 0.99, hi ? 32 : 16), bandM); ring.rotation.y = sd * Math.PI / 2; ring.position.x = sd * (w / 2 + 0.004); spin.add(ring); }
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.01, hi ? 18 : 10, 1, true), rimM); rim.rotation.z = Math.PI / 2; spin.add(rim);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 0.5, 14), this.discM); disc.rotation.z = Math.PI / 2; spin.add(disc);
      for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, r * 1.2, 0.05), rimM); sp.position.x = Math.sign(x) * (w / 2 - 0.01); sp.rotation.x = k / 5 * Math.PI; spin.add(sp); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w + 0.05, 8), this.accent); hub.rotation.z = Math.PI / 2; spin.add(hub);
      // lengan suspensi
      const inner = new THREE.Vector3(Math.sign(x) * 0.42, front ? 0.42 : 0.38, z);
      for (const dz of [-0.25, 0.25]) { B.add(rod(new THREE.Vector3(inner.x, inner.y, z + dz), new THREE.Vector3(x - Math.sign(x) * w / 2, r + 0.08, z), 0.018, this.carbon)); B.add(rod(new THREE.Vector3(inner.x, inner.y - 0.2, z + dz), new THREE.Vector3(x - Math.sign(x) * w / 2, r - 0.1, z), 0.018, this.carbon)); }
      this.wheels.push({ pivot, spin, front, r });
    };
    mkWheel(-0.82, 1.8, 0.34, 0.36, true); mkWheel(0.82, 1.8, 0.34, 0.36, true);
    mkWheel(-0.8, -1.72, 0.37, 0.44, false); mkWheel(0.8, -1.72, 0.37, 0.44, false);
    this.spinA = 0;
  }
  setLivery(c1, c2, num = 1, team = '') {
    this.paint.color.set(c1); this.accent.color.set(c2); this.helmet.color.set(c2);
    for (const d of this.decals) { d.removeFromParent(); d.material.map.dispose(); d.material.dispose(); } this.decals = [];
    const nm = new THREE.MeshStandardMaterial({ map: textTex(String(num), '#ffffff', null, 128, 128, 'bold italic 96px Arial'), transparent: true, roughness: 0.4 });
    const n1 = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), nm); n1.rotation.x = -Math.PI / 2 + 0.12; n1.position.set(0, 0.65, 1.55); this.body.add(n1); this.decals.push(n1);
    if (team) {
      const tm = new THREE.MeshStandardMaterial({ map: textTex(team.toUpperCase(), '#ffffff', null, 512, 96, 'bold italic 64px Arial'), transparent: true, roughness: 0.4 });
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.2), tm); p.position.set(sx * 0.38, 0.62, -1.15); p.rotation.y = sx * Math.PI / 2; p.rotation.x = 0; this.body.add(p); this.decals.push(p); }
    }
  }
  setCockpit(on) { for (const m of this.hideIn) m.visible = !on; this.airbox.visible = !on; this.halo.visible = !on; this.pillar.visible = !on; }
  setTyre(color) { if (this.tyreBand) this.tyreBand.color.set(color); }
  // kemaskini animasi roda/badan
  animate(dt, v, steer, boost, roll = 0, pitch = 0, t = 0, brake = 0) {
    // cakera brek membara merah bila brek kuat pada laju tinggi
    this.glow = (this.glow || 0) + ((brake > 0.3 && v > 25 ? Math.min(1, v / 70) * brake : 0) * 2.5 - (this.glow || 0)) * Math.min(1, dt * (brake > 0.3 ? 4 : 1.2)); this.discM.emissiveIntensity = this.glow;
    this.spinA += (v / 0.36) * dt;
    for (const w of this.wheels) { w.spin.rotation.x = this.spinA; if (w.front) w.pivot.rotation.y = -steer * 0.4; }
    this.body.rotation.z = roll; this.body.rotation.x = pitch;
    this.flame.visible = boost; if (boost) { this.flame.scale.set(1, 0.7 + Math.random() * 0.6, 1); }
    this.rearLightM.color.set(boost && Math.floor(t * 8) % 2 ? 0xff2020 : 0x330000);
    this.flap.rotation.x = boost ? 0.05 : 0.4; // DRS terbuka semasa boost
  }
}

// ---------- PEMAIN (fizik arked) ----------
export class PlayerCar {
  constructor(track, phys, model) {
    this.t = track; this.p = phys; this.model = model;
    this.x = 0; this.z = 0; this.y = 0; this.h = 0; this.phi = 0; this.v = 0; this.yaw = 0; this.steerS = 0;
    this.ers = phys.ersCap; this.boost = false; this.idx = -1; this.dist = 0; this.prevS = 0; this.slip = 0; this.off = 0;
    this.wallHits = 0; this.impact = 0; this.onGrass = false; this.gear = 1; this.rpm = 0; this.boosts = 0; this.proj = {};
    this.d = 0; this.s = 0; this.roll = 0; this.pitch = 0;
  }
  place(p, dist) { this.x = p.x; this.z = p.z; this.y = p.y; this.h = this.phi = p.h; this.v = 0; this.dist = dist; this.idx = p.i; this.prevS = ((dist % this.t.L) + this.t.L) % this.t.L; this.yaw = 0; }
  reset() { // letak semula di tengah jalan
    const pt = this.t.pointAt(this.proj.s || 0, 0); this.x = pt.x; this.z = pt.z; this.h = this.phi = pt.h; this.v = Math.min(this.v, 10); this.yaw = 0;
  }
  // A = bantuan ikut tahap pemandu: { brake 0-1, steer 0-1, grass, grassGrip, grassDrag, wall 'soft'|'normal'|'hard', traction }
  update(dt, inp, A = {}) {
    const p = this.p, t = this.t;
    let thr = inp.gas, brk = inp.brake; const hand = inp.hand && this.v > 8;
    // permukaan
    const pr = t.project(this.x, this.z, this.idx, this.proj); this.idx = pr.i; this.d = pr.d; this.s = pr.s;
    // bantuan stereng (Pemula): tarik lembut ke garisan lumba di depan
    let steerIn = inp.steer;
    if (A.steer && this.v > 3) {
      const sA = pr.s + 12 + Math.max(0, this.v) * 0.5; const tgtD = this.line && A.steerLine ? this.line[t.sampleAt(sA)] * 0.8 : 0; // Pemula: kekal di tengah jalan (selamat, bukan laluan terpantas)
      const pt = t.pointAt(sA, tgtD, this._pt || (this._pt = {})); const want = Math.atan2(pt.x - this.x, pt.z - this.z);
      const auto = clamp(wrapA(this.h - want) * 2.4, -1, 1); const w = A.steer * (1 - Math.min(1, Math.abs(inp.steer)) * 0.6);
      steerIn = clamp(inp.steer + auto * w, -1, 1);
    }
    this.steerS += (steerIn - this.steerS) * Math.min(1, dt * (Math.abs(steerIn) > Math.abs(this.steerS) ? 7 : 10));
    const ad = Math.abs(pr.d); this.onGrass = ad > HALF_W + KERB_W + 0.6; const kerb = !this.onGrass && ad > HALF_W;
    const gripMul = this.onGrass ? (A.grassGrip ?? 0.6) : 1, topMul = this.onGrass ? (A.grass ?? 0.62) : 1;
    // bantuan brek: perlahan sebelum selekoh jika terlalu laju
    if (A.brake && this.v > 20 && !this.onGrass) {
      let kmax = 0; const look = Math.min(140, this.v * 1.6);
      for (let s = 10; s < look; s += 6) { const i = t.sampleAt(pr.s + s); kmax = Math.max(kmax, Math.abs(t.k[i]) * (1 - s / (look * 1.6))); }
      if (kmax > 0) {
        const R = 1 / kmax; const lat = p.grip * 1.05; const safe = Math.sqrt(R * lat / Math.max(0.05, 1 - R * p.aero * 1.05));
        if (this.v > safe * (A.margin || 1.04)) { const over = Math.min(1, (this.v - safe * (A.margin || 1)) / 12) * A.brake; thr *= 1 - over; brk = Math.max(brk, over * 0.8); }
      }
    }
    // ERS boost
    const want = inp.boost && this.ers > 0.05 && this.v > 4 && thr > 0.1;
    if (want && !this.boost) this.boosts++;
    this.boost = want; if (this.boost) this.ers = Math.max(0, this.ers - dt); else this.ers = Math.min(p.ersCap, this.ers + dt * (0.1 + brk * 0.9));
    // memanjang
    const vmax = p.vmax * topMul * (A.vmaxMul || 1) * (this.boost ? 1.1 : 1);
    const ratio = clamp(Math.max(0, this.v) / vmax, 0, 1.2);
    let a = 0;
    if (thr > 0 && this.v >= -0.5) a += thr * p.acc * (this.boost ? p.ersPow : 1) * Math.max(0, 1 - Math.pow(ratio, 2.2)) * (ratio < 0.12 ? 1.25 : 1);
    if (brk > 0) { if (this.v > 0.6) a -= brk * p.brake * (1 + this.v / 150); else a -= brk * 7; }
    a -= (this.v > 0 ? 1 : -1) * (0.25 + 0.00035 * this.v * this.v) + (thr < 0.05 && this.v > 0 ? 1.8 : 0);
    if (this.v > vmax) a -= (this.v - vmax) * 1.5;
    if (this.onGrass) a -= this.v * (A.grassDrag ?? 0.35);
    // kawalan cengkaman (Profesional): pecut penuh pada laju rendah = tayar berpusing
    this.spin = A.traction && thr > 0.8 && this.v > 0.5 && this.v < 28 ? (1 - this.v / 28) : 0; if (this.spin) a -= a > 0 ? a * 0.3 * this.spin : 0;
    if (kerb) a -= this.v * 0.04;
    if (hand) a -= 5;
    a -= 9.8 * (pr.slope || 0);
    const vPrev = this.v; this.v += a * dt;
    if (vPrev > 0 && this.v < 0 && brk <= 0) this.v = 0; if (vPrev > 0 && this.v < 0 && brk > 0) this.v = Math.max(this.v, -0.1);
    this.v = Math.max(this.v, -14);
    // sisi / yaw
    const v = this.v, av = Math.abs(v); const latMax = (p.grip + p.aero * av * av) * gripMul;
    const lock = A.traction && brk > 0.85 && av > 35; // roda terkunci bila brek penuh (Profesional)
    const maxSteer = (0.5 / (1 + av / 26) + 0.045) * (lock ? 0.55 : 1);
    let yawT = this.steerS * maxSteer * v / WB * -1; // -1 kerana kanan = heading berkurang
    const lim = latMax / Math.max(av, 1) * (hand ? 1.9 : 1);
    this.under = Math.max(0, Math.abs(yawT) - lim); yawT = clamp(yawT, -lim, lim);
    if (hand) yawT *= 1.25;
    if (this.spin) yawT += -this.steerS * this.spin * 0.5;
    this.yaw += (yawT - this.yaw) * Math.min(1, dt * (hand ? 4 : 9));
    this.h = wrapA(this.h + this.yaw * dt);
    const align = hand ? 1.6 : this.onGrass ? 3.5 : 9 + (A.steer ? 4 : A.brake ? 2 : 0) - (A.traction ? 1.5 : 0);
    const slipA = wrapA(this.h - this.phi); this.phi = wrapA(this.phi + slipA * Math.min(1, dt * align));
    this.slip = Math.min(1, Math.abs(slipA) * 2.2 + this.under * 0.08 + (brk > 0.6 && av > 30 ? 0.25 : 0) + (this.spin ? this.spin * 0.6 : 0) + (lock ? 0.4 : 0));
    this.v -= Math.sign(this.v) * Math.abs(slipA) * av * 0.5 * dt;
    // gerak
    const dir = v >= 0 ? this.phi : this.h;
    this.x += Math.sin(dir) * v * dt; this.z += Math.cos(dir) * v * dt;
    // tembok
    t.project(this.x, this.z, this.idx, this.proj); const lim2 = t.wallD - 1.05; this.impact = 0;
    if (Math.abs(this.proj.d) > lim2) {
      const sg = Math.sign(this.proj.d), over = Math.abs(this.proj.d) - lim2; const hd = this.proj.hd; const rx = -Math.cos(hd), rz = Math.sin(hd);
      this.x -= rx * sg * over; this.z -= rz * sg * over;
      const vx = Math.sin(this.phi) * this.v, vz = Math.cos(this.phi) * this.v; const vn = (vx * rx + vz * rz) * sg;
      if (vn > 0) {
        const nvx = vx - rx * sg * vn * 1.35, nvz = vz - rz * sg * vn * 1.35; const loss = A.wall === 'soft' ? Math.min(0.15, vn / 140) : A.wall === 'hard' ? Math.min(0.75, vn / 35) : Math.min(0.5, vn / 60); const sp = Math.hypot(nvx, nvz) * (1 - loss);
        this.phi = Math.atan2(nvx, nvz); this.v = sp * Math.sign(this.v || 1); this.h = wrapA(this.h + wrapA(hd - this.h) * Math.min(0.6, vn / 30)); this.yaw *= 0.3;
        this.impact = vn; if (vn > 4) this.wallHits++;
      }
    }
    // jarak & pusingan
    const pr2 = t.project(this.x, this.z, this.idx, this.proj); this.idx = pr2.i; this.s = pr2.s; this.d = pr2.d;
    let ds = pr2.s - this.prevS; if (ds > t.L / 2) ds -= t.L; if (ds < -t.L / 2) ds += t.L; this.dist += ds; this.prevS = pr2.s;
    this.y += (pr2.y - this.y) * Math.min(1, dt * 12);
    this.wrong = av > 6 && Math.cos(wrapA(this.h - pr2.hd)) < -0.3;
    // gear & rpm (untuk bunyi)
    const gTop = 8, sp = Math.max(0, this.v) / (p.vmax * 1.08); const g = Math.min(gTop, 1 + Math.floor(Math.pow(sp, 0.85) * gTop));
    this.shifted = g !== this.gear; this.gear = this.v < -0.5 ? 0 : g;
    const lo = Math.pow((g - 1) / gTop, 1 / 0.85), hi = Math.pow(g / gTop, 1 / 0.85); this.rpm = clamp((sp - lo) / (hi - lo + 1e-6), 0, 1) * 0.75 + 0.25 * (thr > 0 ? 1 : 0.6);
    // badan condong
    this.roll += (clamp(-this.yaw * this.v * 0.004, -0.06, 0.06) - this.roll) * Math.min(1, dt * 6);
    this.pitch += (clamp(-a * 0.0025, -0.035, 0.035) - Math.atan(pr2.slope || 0) - this.pitch) * Math.min(1, dt * 6);
    this.thr = thr; this.brk = brk;
  }
  sync(dt, time) {
    const m = this.model.group; m.position.set(this.x, this.y + 0.03, this.z); m.rotation.set(0, this.h, 0);
    this.model.animate(dt, this.v, this.steerS, this.boost, this.roll, this.pitch, time, this.brk || 0);
  }
}

// ---------- AI ----------
export function aiProfile(track, phys) {
  const N = track.N, v = new Float32Array(N); const lat = phys.grip * 0.98, aero = phys.aero * 0.98;
  for (let i = 0; i < N; i++) {
    let k = 0; for (let o = -2; o <= 2; o++) k = Math.max(k, Math.abs(track.k[(i + o + N) % N]));
    const R = 1 / Math.max(k, 1e-5); const den = 1 - R * aero; v[i] = den <= 0.02 ? phys.vmax : Math.min(phys.vmax, Math.sqrt(R * lat / den));
  }
  // laluan belakang: had brek
  for (let pass = 0; pass < 2; pass++) for (let n = 2 * N; n > 0; n--) { const i = n % N, j = (i + 1) % N; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * phys.brake * 0.82 * track.ds)); }
  // garisan lumba: ke dalam selekoh
  const line = new Float32Array(N);
  for (let i = 0; i < N; i++) { let s = 0; for (let o = -10; o <= 10; o++) s += track.k[(i + o + N) % N]; s /= 21; line[i] = clamp(-s * 650, -4.6, 4.6); }
  return { v, line };
}

export class AICar {
  constructor(track, phys, model, driver, skill) {
    this.t = track; this.p = phys; this.model = model; this.drv = driver; this.skill = skill;
    this.prof = aiProfile(track, phys); this.dist = 0; this.s = 0; this.d = 0; this.v = 0; this.lane = 0; this.h = 0; this.steer = 0; this.boost = false;
    this.ers = phys.ersCap; this.x = 0; this.z = 0; this.y = 0; this.wob = Math.random() * 10; this.bias = (Math.random() - 0.5) * 1.6; this.block = 0; this.pt = {};
  }
  place(p, dist) { this.dist = dist; this.d = p.i !== undefined ? 0 : 0; this.d = this.t.project(p.x, p.z, -1).d; this.v = 0; this.syncPos(); }
  update(dt, cars, pace, rubber) {
    const t = this.t, L = t.L; this.s = ((this.dist % L) + L) % L; const i = t.sampleAt(this.s);
    // sasaran laju
    let vt = this.prof.v[t.sampleAt(this.s + this.v * 0.25)] * this.skill * pace * rubber;
    vt *= 1 + Math.sin(this.wob + this.dist * 0.004) * 0.012;
    // ERS pada lurus panjang
    const straight = this.prof.v[t.sampleAt(this.s + 120)] > this.p.vmax * 0.95 && this.prof.v[i] > this.p.vmax * 0.9;
    this.boost = straight && this.ers > 0.5 && Math.random() < 0.9; if (this.boost) { this.ers -= dt; vt *= 1.07; } else this.ers = Math.min(this.p.ersCap, this.ers + dt * 0.25);
    // elak kereta di depan
    let lane = this.prof.line[t.sampleAt(this.s + 25)] * 0.9 + this.bias; let follow = 1e9;
    for (const c of cars) {
      if (c === this) continue; let ds = c.dist - this.dist; if (Math.abs(ds) > L / 2) ds -= Math.sign(ds) * L;
      if (ds > 0 && ds < 32 && Math.abs(c.d - this.d) < 2.6) {
        if (c.v < this.v + 1.5) { // cuba memotong
          const room = (side) => Math.abs(c.d + side * 3.4) < HALF_W - 1.2;
          const side = room(1) && (!room(-1) || c.d < this.d) ? 1 : room(-1) ? -1 : 0;
          if (side) lane = c.d + side * 3.4; else follow = Math.min(follow, c.v - 1);
          if (ds < 9 && Math.abs(c.d - this.d) < 1.9) follow = Math.min(follow, c.v - 0.5);
        }
      }
    }
    vt = Math.min(vt, follow);
    const acc = this.p.acc * Math.max(0.15, 1 - Math.pow(this.v / (this.p.vmax * 1.1), 2.2)) * (this.boost ? this.p.ersPow : 1);
    this.brk = this.v > vt + 2 ? 1 : 0;
    if (this.v < vt) this.v = Math.min(vt, this.v + acc * dt); else this.v = Math.max(vt, this.v - this.p.brake * 0.9 * dt);
    this.lane = clamp(lane, -HALF_W + 1.3, HALF_W - 1.3);
    const dd = clamp(this.lane - this.d, -1, 1) * 3.2 * dt; this.d += dd;
    this.dist += this.v * dt; this.dLat = dd / Math.max(dt, 1e-4);
    this.syncPos();
  }
  syncPos() {
    const t = this.t; this.s = ((this.dist % t.L) + t.L) % t.L; const p = t.pointAt(this.s, this.d, this.pt);
    this.x = p.x; this.z = p.z; this.y = p.y;
    const yawOff = Math.atan2(-(this.dLat || 0), Math.max(this.v, 1)); this.h = p.h + yawOff;
    this.steer = clamp(-p.k * 40 + yawOff * 2, -1, 1); this.pitchT = -Math.atan(p.slope || 0);
  }
  sync(dt, time) {
    const m = this.model.group; m.position.set(this.x, this.y + 0.03, this.z); m.rotation.set(0, this.h, 0);
    this.model.animate(dt, this.v, this.steer, this.boost, clamp(this.t.k[this.t.sampleAt(this.s)] * this.v * 0.05, -0.05, 0.05), this.pitchT, time, this.brk || 0);
  }
}
