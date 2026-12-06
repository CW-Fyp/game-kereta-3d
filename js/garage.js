// Bilik pameran garaj untuk menu: lantai berkilat, meja putar, lampu sorot, jalur neon.
import * as THREE from 'three';
import { CarModel } from './car.js';

export class Garage {
  constructor(renderer, quality) {
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x07080c); this.scene.fog = new THREE.Fog(0x07080c, 18, 46);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200); this.yaw = 0.8; this.pitch = 0.3; this.dist = 12; this.auto = true; this.q = quality;
    const S = this.scene;
    // pantulan persekitaran ringkas
    const envS = new THREE.Scene(); envS.background = new THREE.Color(0x101218);
    const bm = (c, i = 1) => { const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }); m.color.multiplyScalar(i); return m; };
    const pan = (w, h, x, y, z, ry, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bm(c, i)); m.position.set(x, y, z); m.rotation.y = ry; m.material.side = THREE.DoubleSide; envS.add(m); };
    pan(20, 2, 0, 8, -10, 0, 0xffffff, 1.2); pan(20, 2, 0, 8, 10, Math.PI, 0xffffff, 1.2); pan(2, 12, -10, 4, 0, Math.PI / 2, 0xff2a3a, 0.9); pan(2, 12, 10, 4, 0, -Math.PI / 2, 0x2ad2ff, 0.9);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), bm(0xffffff, 1)); top.rotation.x = Math.PI / 2; top.position.y = 12; envS.add(top);
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(envS, 0.04).texture; pm.dispose(); S.environment = this.env;
    // lantai
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: 0x15171d, metalness: 0.75, roughness: 0.22 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
    // meja putar
    this.turn = new THREE.Group(); S.add(this.turn);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.3, 0.12, 64), new THREE.MeshStandardMaterial({ color: 0x1e2129, metalness: 0.85, roughness: 0.3 })); disc.position.y = 0.06; disc.receiveShadow = true; this.turn.add(disc);
    const ringM = new THREE.MeshBasicMaterial({ color: 0xff2238 }); ringM.color.multiplyScalar(2.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.04, 8, 96), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; S.add(ring); this.ringM = ringM;
    // dinding belakang + jalur neon
    const wallM = new THREE.MeshStandardMaterial({ color: 0x0c0d12, metalness: 0.4, roughness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2; const w = new THREE.Mesh(new THREE.BoxGeometry(10, 9, 0.4), wallM); w.position.set(Math.sin(a) * 16, 4.5, Math.cos(a) * 16); w.rotation.y = a; S.add(w);
      const nm = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff2238 : 0x29d3ff }); nm.color.multiplyScalar(2);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 0.1), nm); strip.position.set(Math.sin(a) * 15.75, 1.2 + (i % 3) * 0.3, Math.cos(a) * 15.75); strip.rotation.y = a; S.add(strip);
      const strip2 = strip.clone(); strip2.position.y = 7.4; S.add(strip2);
    }
    // tulisan logo
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d');
    g.font = 'italic 900 120px Arial'; g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.fillText('APEX', 340, 125); g.fillStyle = '#ff2238'; g.fillText('FORMULA', 690, 125);
    const lt = new THREE.CanvasTexture(c); lt.colorSpace = THREE.SRGBColorSpace;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.56), new THREE.MeshBasicMaterial({ map: lt, transparent: true })); logo.position.set(0, 5.6, -15.5); S.add(logo); this.logo = logo;
    // lampu
    S.add(new THREE.HemisphereLight(0xb8c8e8, 0x15151a, 1.1)); const fill = new THREE.DirectionalLight(0xffffff, 1.2); fill.position.set(-5, 8, 7); S.add(fill);
    const key = new THREE.SpotLight(0xffffff, 170, 40, 0.5, 0.55, 1.6); key.position.set(4, 11, 6); key.target.position.set(0, 0, 0); key.castShadow = quality !== 'low'; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; S.add(key, key.target);
    const rim1 = new THREE.SpotLight(0xff3344, 45, 30, 0.6, 0.6, 1.5); rim1.position.set(-8, 5, -6); S.add(rim1, rim1.target);
    const rim2 = new THREE.SpotLight(0x33ccff, 45, 30, 0.6, 0.6, 1.5); rim2.position.set(8, 5, -6); S.add(rim2, rim2.target);
    this.car = null;
  }
  setCar(def, livery, num) {
    if (this.car) { this.turn.remove(this.car.group); this.car.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    this.car = new CarModel({ quality: this.q }); this.car.setLivery(livery?.c1 || def.c1, livery?.c2 || def.c2, num, def.team);
    this.car.group.position.y = 0.12; this.car.group.traverse((o) => { if (o.isMesh) o.castShadow = true; }); this.turn.add(this.car.group);
    this.pop = 0.6;
  }
  resize(w, h) { this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 58 : 38; this.camera.updateProjectionMatrix(); }
  update(dt, t, frame) {
    if (this.auto) this.yaw += dt * 0.25;
    if (this.pop > 0) this.pop = Math.max(0, this.pop - dt);
    const a = this.camera.aspect; const d = (this.dist * (a < 1 ? 1.35 : a > 1.9 ? (innerHeight < 500 ? 1.55 : 1.3) : 1) + this.pop * 3) * (frame && frame.x > 0 ? 1.2 : 1);
    const cx = frame ? frame.x : 0, cy = frame ? frame.y : 0; // anjakan kereta bila panel menutup sebahagian skrin
    this.camera.position.set(Math.sin(this.yaw) * d * Math.cos(this.pitch), 1 + Math.sin(this.pitch) * d, Math.cos(this.yaw) * d * Math.cos(this.pitch));
    this.camera.lookAt(0, 0.6, 0);
    if (cx || cy) this.camera.setViewOffset(1000, 1000, cx * 1000, cy * 1000, 1000, 1000); else this.camera.clearViewOffset();
    if (this.car) this.car.animate(dt, 0, Math.sin(t * 0.6) * 0.4, false, 0, 0, t);
    this.ringM.color.setHSL(0.98 + Math.sin(t * 0.8) * 0.02, 1, 0.5).multiplyScalar(2.5);
  }
}
