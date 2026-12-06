# CLAUDE.md — Apex Formula 3D (game-kereta-3d)

## Ringkasan sistem
Game lumba kereta **formula (open-wheel) 3D** dalam pelayar, dibina sebagai **PWA** (boleh "Add to Home Screen", main offline lepas dipasang, tanpa APK).
Teknologi: HTML + CSS + JavaScript ES module + **Three.js r160** + addon post-processing (bloom), semua dalam `vendor/` (disalin dari projek Pulau Kristal). Tiada CDN, tiada build step, tiada npm. `three` dipetakan melalui `<script type="importmap">`.

Gameplay: perlumbaan dalam litar sahaja (bukan open world). 8 kereta (pemain + 7 AI). 5 lampu merah → lampu padam → lumba. Menang = syiling + XP + crate → buka crate untuk alat ganti → naik taraf kereta → beli kereta baharu → Juara Dunia dalam mod Kerjaya (musim 5 pusingan).
Semua nama pasukan/pemandu/penaja/litar **rekaan** — tiada jenama F1 sebenar (elak isu tanda dagangan).

## Struktur fail
```
index.html            Semua skrin: menu, garaj, naik taraf, kedai, crates (+animasi buka), pilih lumba, misi, tetapan, HUD, kawalan sentuh, jeda, keputusan, tutorial
style.css             UI (gaya lumba merah/hitam, responsif landskap/potret, safe-area iPhone)
manifest.webmanifest  PWA (orientation any)
sw.js                 Service worker network-first, cache 'apex-formula-v1' — KEMAS KINI senarai FILES bila tambah fail
js/data.js            CARS (6), LIVERIES (8), TRACKS (5, pusingan 3/4/5/5/5), DIFFS (tahap pemandu Pemula/Amatur/Profesional + objek assist), DRIVERS (7 AI), POINTS, UPGRADES (5 kategori ×10 tahap), CRATES (3), RARITY, QUEST_POOL, ACHIEVEMENTS
js/save.js            localStorage 'apexFormula.v1' (progres) & 'apexFormula.set' (tetapan); carStats/rating/physFromStats; misi harian ikut tarikh
js/track.js           Track: spline CatmullRom tertutup → sampel 2.5 m (px,py,pz,tx,tz,hd,k,slope), grid hash carian, project()/pointAt(); geometri jalan, kerb, run-off, gravel, tembok/pagar/neon, tayar, garisan mula + gantri 5 lampu, rupa bumi (blend ke ketinggian litar), prop ikut tema, grandstand + penonton, bangunan pit, papan iklan, papan jarak brek, kamera TV; makeSky() shader langit/bintang
js/car.js             CarModel (model prosedural: hidung, kokpit, halo, pod sisi, sayap depan/belakang DRS, roda berpusing/stereng, suspensi, nombor & nama pasukan, nyalaan ERS, lampu belakang); PlayerCar (fizik arked: grip+aero v², understeer, drift brek tangan, ERS, run-off, tembok, kerb, cerun, bantuan brek); AICar (kinematik atas spline + profil laju kelengkungan + garisan lumba + memotong)
js/fx.js              Particles (asap/percikan, ShaderMaterial points), Skids (kesan tayar instanced)
js/garage.js          Bilik pameran 3D untuk latar menu (lantai berkilat, meja putar, spotlight, neon, logo)
js/audio.js           Bunyi disintesis WebAudio: enjin ikut RPM/gear, decit tayar, angin, SFX UI, muzik menu synthwave (Am-F-C-G, 112 BPM); bas SFX & bas muzik berasingan (setVolumes)
js/main.js            Renderer + composer (bloom + radial motion blur + OutputPass), skrin UI, input (papan kekunci/tetikus/sentuh/joystick), aliran lumba (intro → lampu → race → finish → done), perlanggaran, pusingan, kedudukan, kamera ×4, HUD, peta mini, ganjaran, kerjaya, auto-grafik
vendor/               three.module.min.js r160 + addons/postprocessing & shaders
icons/                Ikon PWA 192/512/maskable
```

## Keputusan penting
- Perlu http/https (bukan `file://`). Service worker tidak didaftar dalam pratonton Claude (hostname mengandungi "claude").
- Grafik TINGGI = bayang + bloom + motion blur jejari + kereta MeshPhysical (clearcoat); RENDAH = tiada semua itu, pixel ratio ≤1 (0.8 di phone), prop dikurangkan. AUTO: turun ke RENDAH jika FPS < 30 selama 4 saat (`window.__noAuto` untuk ujian). AI di phone guna model kualiti rendah.
- Fizik pemain: `physFromStats` (vmax 70+0.26·speed m/s, grip, aero, brek, ERS). Kanan = heading berkurang (forward = (sin h, cos h), kanan = (-cos h, sin h)).
- Pusingan dikira dari `dist` berterusan (mundur mengurangkan jarak → tiada tipu). Grid bermula di belakang garisan.
- AI: tahap stat = 40 + 8.5×indeksLitar + 6×(musim-1) (+ citarasa pasukan); rubber-band ringan ±3%.
- **Tahap pemandu (v3, `DIFFS`)** — dipilih di skrin Pilih Perlumbaan (disimpan `S.lastDiff`), dihantar ke `PlayerCar.update(dt, inp, diff.assist)`:
  - Pemula: AI ×0.92, grid P4, ganjaran ×0.8, bantuan brek penuh (margin 0.85), bantuan stereng 0.6 (tarik ke tengah jalan), had laju ×0.88, rumput/tembok lembut, garisan lumba penuh (biru/kuning/merah).
  - Amatur: AI ×0.96, grid P6, ×1.0, bantuan brek 0.55, garisan zon brek merah sahaja, penalti rumput biasa.
  - Profesional: AI ×1.0, grid P8, ×1.6, tiada bantuan, wheelspin bila pecut penuh < 100 km/j, roda terkunci bila brek penuh > 125 km/j, tembok sangat menghukum, tiada garisan.
  - Ujian autopilot T1: Pemula tanpa sentuh (gas auto) ≈ P2-P4; Amatur pemain baik ≈ P2; Profesional pemain baik ≈ P4.
- Ganjaran: P1 3000…P8 500 × litar.reward × kesukaran.mult; +400 pusingan terpantas, +300 pemanduan bersih; crate P1 Emas, P2-3 Perak, P4-6 Gangsa. Naik tahap: +500×tahap syiling + Crate Gangsa.
- Naik taraf: kos `upCost(l)` = syiling + (l+1) alat ganti kategori itu (alat ganti dari crates).
- Kerjaya: 5 pusingan ikut urutan, mata 25-18-15-12-10-8-6-4. Habis musim → juara dapat 10,000 + 2 Crate Emas, semua litar dibuka, musim baharu (AI lebih kuat).
- Tetapan (`apexFormula.set`): sound, music, musicVol, sfxVol, touchCtl ('auto'|'on'|'off' — AUTO = butang sentuh hanya di peranti sentuh), steer ('buttons'|'wheel'|'gyro'|'joystick'), side ('left'|'right' — sisi stereng, pedal di sebelah lagi, CSS `body.ctl-right`), gyroInv, autoGas (berlaku untuk sentuh & papan kekunci), cam, sens, shake, ghost, keys (9 tindakan × 2 slot, `DEFAULT_KEYS` dalam save.js).
- Ghost Ujian Masa: `localStorage['apexFormula.ghost.<trackId>']` = {t, d:[masa,x,y,z,h,jarak]×n setiap 0.1 s, car}. Hanya pusingan "flying" (pusingan 2+) dirakam; ghost diganti bila pusingan lebih pantas. HUD tunjuk beza masa pada jarak sama.
- Pasang PWA: butang di menu & Tetapan. Guna `beforeinstallprompt` jika ada; jika tidak tunjuk arahan iPhone (Safari → Kongsi → Add to Home Screen) / Android (Chrome ⋮ → Install app). Dalam pratonton Claude tunjuk alamat hosting `PAGES_URL` (main.js).
- GitHub Pages TIDAK boleh dihidupkan dari sesi Claude (API Pages disekat proxy) dan repo ini **private** (Pages untuk repo private perlu GitHub Pro). Pengguna perlu: jadikan repo Public atau naik taraf Pro → Settings → Pages → Deploy from branch `main` / root. URL dijangka https://cw-fyp.github.io/game-kereta-3d/. Alternatif: upload ke cPanel (https).
- `window.__game` untuk ujian Playwright (startRace, go, openCrate, sim(saat), endRace, cycleCam, touchSt, keys, S, R). `window.__autoDrive = laju` = autopilot.

- Kawalan sentuh v3: zon `.zsteer` (anak panah / stereng SVG boleh dipusing dengan spring balik / gyro / joystick) dan `.zpedal` (ERS, DRIFT, BREK, GAS) — flex, diterbalikkan untuk sisi kanan. Gyro guna `devicemotion` accelerationIncludingGravity ikut `screen.orientation.angle`, iOS perlu `DeviceMotionEvent.requestPermission()` dari ketikan; jika tiada isyarat dalam 1.8 s → kembali ke anak panah. Butang ⟲ TENGAH = kalibrasi. Panel "🎮 Kawalan & Grafik" (#ctlCard) di menu depan & menu jeda. ↺ letak semula kini di lajur butang atas kanan.
- Grafik v3: model kereta (tekstur karbon, rim 5 jejari, cakera brek membara, dinding tayar bertulis, diffuser, pagar lantai, kamera hidung/T-cam, jalur hidung, bayang sentuh di bawah kereta), awan dalam shader langit, rumput berjalur, penonton berkepala, gred warna + vignette (pas blur, TINGGI sahaja), lampu titik ikut kereta di litar malam, garaj lebih terang. Kamera near 0.3 / far 2800 (langit radius 2500) untuk elak z-fighting di phone; gravel dinaikkan; asap lebih kecil & lutsinar.

- Landskap automatik (v3.1, tetapan `autoLand`, lalai ON): semasa lumba di peranti sentuh — `lockLandscape()` cuba skrin penuh + `screen.orientation.lock('landscape')` (Android); jika skrin masih potret (iPhone tak benarkan kunci), `html.forceland` memutar `body` 90° (CSS, saiz dari `--gw/--gh`). Renderer guna `gameW()/gameH()`; joystick/stereng guna `ptrVec()` untuk tukar koordinat sentuhan; gyro anggap sudut 90. Peraturan CSS potret dibalut `html:not(.forceland)`, peraturan landskap-pendek disalin untuk `html.forceland`. Keluar ke menu → `unlockOrient()`, menu kekal ikut orientasi phone.

## Sejarah
- **v1 (2026-12-05):** keseluruhan game dibina. Ujian Chrome headless (SwiftShader) PC 1280×720, phone landskap 844×390 & potret 390×844: tiada ralat konsol; perlumbaan penuh T1 & T5 dengan autopilot; musim kerjaya 5 pusingan → musim 2; beli kereta/liveri, naik taraf, buka crate, tuntut misi; simpanan kekal selepas reload.
  Pembetulan semasa ujian: papan iklan & papan jarak terbalik (cermin) → putaran dibetulkan; grandstand menghadap salah arah; garaj terlalu terang (lampu & env dikurangkan, bloom menu 0.28); kamera kokpit terhalang (helmet/halo/airbox disembunyikan, mata dinaikkan); butang ⚡ERS tersasar ke kiri kerana bertembung kelas CSS `.ers` speedometer → dinamakan `.ersbar`; mesej "pusing telefon" menutup butang jeda → dialih ke tengah & auto-hilang; AI kereta sama warna dengan pemain → KEL guna Harimau; AI terlalu laju di litar 1 → tahap diturunkan.

- **v2 (2026-12-06):** muzik menu + panel "Bunyi & Muzik" di menu depan (ON/OFF + kelantangan muzik & enjin/kesan, juga dalam Tetapan); butang kawalan atas skrin AUTO/ON/OFF; menu kekunci papan kekunci boleh ditukar (Tetapan → Kekunci, tutorial ikut kekunci semasa); butang "📲 Pasang di phone" (menu & Tetapan) dengan arahan; kereta ghost Ujian Masa + beza masa di HUD + padam ghost; cache SW v2.
  Ujian: PC + phone landskap/potret — tiada ralat; kekunci baharu (I sebagai gas) memandu kereta & disimpan; ghost disimpan selepas pusingan terbang & dimain semula; butang sentuh OFF menyorok kawalan. Pembetulan: speedometer potret terangkat walaupun butang sentuh OFF → hanya bila butang sentuh aktif (`body.touchui`).

- **Semakan keselamatan (2026-12-06, sebelum repo dijadikan public):** tiada API key/token/kata laluan, tiada e-mel/nombor telefon/alamat/nama syarikat dalam kod atau sejarah git (kecuali folder vendor = Three.js rasmi, lesen MIT). Pengarang commit = Claude <noreply@anthropic.com>. Game tidak menghantar data ke mana-mana (tiada fetch/XHR/WebSocket/analitik); semua simpanan dalam localStorage peranti pemain. Tiada .htaccess/PHP/.env (laman statik). Pengerasan: nama pemandu ditapis kepada A-Z, 0-9, ruang (elak suntikan HTML melalui innerHTML).

- **v3 (2026-12-06):** dari video pengguna (iPhone landskap: P8 ketinggalan +8.9 s, asap/blur besar): tahap pemandu Pemula/Amatur/Profesional, garisan lumba, pilihan stereng (anak panah/stereng/gyro/joystick), sisi kiri/kanan, gas auto/manual, panel Kawalan & Grafik, grafik & model kereta dipertingkat, pembaikan glitch (z-fighting, asap, teks TERBAIK kecil).
  Ujian: PC + phone landskap/potret — tiada ralat; stereng dipusing jari (sentuhan CDP) → stereng 0.82; susun atur kanan; Pemula tanpa sentuh kekal atas jalan; perlumbaan penuh 3 tahap; ghost & kekunci masih berfungsi. Pembetulan semasa ujian: garisan lumba terlalu tebal & menyilau di malam (dikecilkan, dimalapkan); tiang halo menghalang kamera kokpit (disembunyikan); garaj gelap & kereta terpotong (lampu isi + jarak kamera); Pemula tanpa sentuh menang terlalu mudah (had laju ×0.88, AI 0.92, bantuan stereng ke tengah jalan); bayang kereta muncul pada ghost (disorok).

- **v3.1 (2026-12-06):** landskap automatik bila masuk lumba (ON/OFF di 🎮 Kawalan & Tetapan). Ujian phone potret 390×844: paparan lumba diputar, kanvas 1350×624 (aspek 2.16), GAS & stereng berfungsi dengan koordinat diputar, menu jeda diputar, kembali ke potret selepas keluar; phone landskap & PC tiada perubahan, tiada ralat.

## Isu tertunggak / idea
- Gyro belum diuji pada phone sebenar (sandbox ujian tiada sensor) — arah mungkin perlu "Gyro terbalik" di Tetapan; tidak berfungsi dalam pratonton artifact Claude (sekatan iframe), guna GitHub Pages.
- Ujian prestasi hanya pada SwiftShader (perisian) — perlu cuba pada phone sebenar; auto-grafik akan turunkan jika berat.
- Muzik hanya di menu (bukan semasa lumba). Tiada pit stop / tayar haus / cuaca hujan.
- (Selesai 2026-12-06) Repo dijadikan Public & GitHub Pages hidup: https://cw-fyp.github.io/game-kereta-3d/ — disahkan index, js, vendor, manifest dimuatkan (versi terkini).
- AI tidak boleh terbabas/rosak (kinematik atas spline).
- Idea masa depan (dari pengguna, DITANGGUH): watak keluar dari kereta, mod open world.
