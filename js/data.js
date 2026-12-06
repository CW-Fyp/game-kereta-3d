// Apex Formula 3D — data permainan: pasukan/kereta, litar, naik taraf, crates, misi, pencapaian.
// Semua nama pasukan, pemandu, penaja dan litar adalah rekaan (tiada jenama sebenar).

// stat asas (0-100): speed = laju maksimum, accel = pecutan, grip = cengkaman selekoh, brake = brek, ers = boost
export const CARS = [
  { id: 'garuda', name: 'Garuda GR-1', team: 'Garuda Racing', price: 0, c1: '#1f5fff', c2: '#ffd21f', c3: '#0b1630',
    stats: { speed: 52, accel: 50, grip: 52, brake: 50, ers: 48 }, desc: 'Kereta permulaan yang seimbang dan mudah dikawal.' },
  { id: 'harimau', name: 'Harimau HM-7', team: 'Harimau Motorsport', price: 6000, c1: '#ff7a00', c2: '#101010', c3: '#ffffff',
    stats: { speed: 58, accel: 70, grip: 56, brake: 58, ers: 55 }, desc: 'Pecutan ganas — terbaik keluar dari selekoh perlahan.' },
  { id: 'kilat', name: 'Kilat VX-3', team: 'Kilat Velocity', price: 12000, c1: '#f2f5f8', c2: '#00c2b8', c3: '#11232b',
    stats: { speed: 76, accel: 60, grip: 58, brake: 60, ers: 62 }, desc: 'Raja lurus. Laju maksimum paling tinggi dalam kelasnya.' },
  { id: 'naga', name: 'Naga NR-22', team: 'Naga Merah GP', price: 20000, c1: '#d50f1f', c2: '#f5c542', c3: '#1a0507',
    stats: { speed: 70, accel: 70, grip: 80, brake: 72, ers: 64 }, desc: 'Cengkaman luar biasa — melekat di selekoh laju.' },
  { id: 'phantom', name: 'Phantom PX-9', team: 'Phantom Noir', price: 32000, c1: '#0c0c10', c2: '#39ff6a', c3: '#2a2a33',
    stats: { speed: 80, accel: 76, grip: 74, brake: 84, ers: 86 }, desc: 'Sistem ERS terkuat dan brek karbon paling tajam.' },
  { id: 'sultan', name: 'Sultan Apex S1', team: 'Sultan Apex', price: 50000, c1: '#5b1fbf', c2: '#f0c040', c3: '#160a2c',
    stats: { speed: 88, accel: 86, grip: 86, brake: 84, ers: 84 }, desc: 'Jentera juara. Prestasi tertinggi dalam semua aspek.' },
];

export const LIVERIES = [
  { id: 'std', name: 'Asal', c1: null, c2: null, price: 0 },
  { id: 'chrome', name: 'Krom Perak', c1: '#c9d1d9', c2: '#20262e', price: 1500 },
  { id: 'gold', name: 'Emas Juara', c1: '#e5b53a', c2: '#151515', price: 4000 },
  { id: 'ice', name: 'Ais Biru', c1: '#8fe3ff', c2: '#0b4f8a', price: 2000 },
  { id: 'lime', name: 'Limau Neon', c1: '#b6ff1f', c2: '#141414', price: 2000 },
  { id: 'pink', name: 'Merah Jambu', c1: '#ff4fb5', c2: '#ffffff', price: 2000 },
  { id: 'carbon', name: 'Karbon Hitam', c1: '#1b1d22', c2: '#ff2b2b', price: 3000 },
  { id: 'sunset', name: 'Senja Oren', c1: '#ff5b2e', c2: '#ffd36b', price: 2500 },
];

// laps mengikut permintaan: litar 1 = 3 pusingan, litar 2 = 4, litar 3 ke atas = 5
export const TRACKS = [
  { id: 't1', name: 'Pantai Mutiara', country: 'Pesisir Selatan', laps: 3, theme: 'coast', reward: 1.0,
    pts: [[0, 0], [300, 0], [480, 10], [560, 80], [560, 170], [480, 220], [380, 200], [300, 240], [280, 330], [180, 400], [20, 400], [-120, 360], [-200, 260], [-200, 120], [-140, 30]],
    desc: 'Litar tepi laut waktu siang. Lurus panjang dan hairpin tajam.' },
  { id: 't2', name: 'Gurun Saharyn', country: 'Tanah Pasir', laps: 4, theme: 'desert', reward: 1.25,
    pts: [[0, 0], [500, 0], [640, 60], [660, 200], [560, 260], [420, 230], [340, 300], [380, 420], [300, 520], [120, 520], [0, 440], [-80, 300], [-200, 260], [-260, 140], [-180, 40]],
    desc: 'Senja di padang pasir. Selekoh laju dan lurus belakang yang panjang.' },
  { id: 't3', name: 'Neon Marina', country: 'Kota Teluk', laps: 5, theme: 'night', reward: 1.5,
    pts: [[0, 0], [260, 0], [300, 40], [300, 200], [340, 240], [480, 240], [520, 280], [520, 420], [480, 460], [200, 460], [160, 420], [160, 320], [120, 280], [-60, 280], [-100, 240], [-100, 40], [-60, 0]],
    desc: 'Litar jalanan malam di bawah lampu neon. Tembok rapat — jangan silap!' },
  { id: 't4', name: 'Banjaran Rimba', country: 'Tanah Tinggi', laps: 5, theme: 'forest', reward: 1.75,
    pts: [[0, 0, 0], [350, 0, 4], [520, 60, 12], [600, 200, 22], [540, 340, 28], [400, 380, 24], [300, 300, 14], [180, 340, 10], [120, 460, 16], [-40, 500, 24], [-200, 420, 20], [-260, 280, 10], [-220, 140, 4], [-120, 40, 0]],
    desc: 'Naik turun bukit di tengah hutan. Elevasi mencabar brek anda.' },
  { id: 't5', name: 'Puncak Alpine', country: 'Gunung Salji', laps: 5, theme: 'alpine', reward: 2.0,
    pts: [[0, 0], [420, 0], [560, 40], [600, 140], [520, 220], [560, 320], [700, 360], [720, 480], [600, 560], [400, 540], [300, 460], [160, 500], [20, 560], [-140, 500], [-200, 360], [-120, 240], [-180, 120], [-120, 20]],
    desc: 'Pusingan akhir musim. Litar terpanjang dengan chicane teknikal.' },
];

// Tahap pemandu: dari banyak bantuan (Pemula) ke tiada bantuan + banyak sekatan (Profesional)
export const DIFFS = [
  { id: 'beginner', name: 'Pemula', icon: '🟢', ai: 0.92, mult: 0.8, grid: 4, line: 'full', autoGas: true,
    assist: { brake: 1, margin: 0.85, vmaxMul: 0.88, steer: 0.6, grass: 0.88, grassGrip: 0.9, grassDrag: 0.06, wall: 'soft', traction: false },
    desc: 'Untuk semua umur. Stereng & brek dibantu, laju dihadkan, garisan lumba penuh, rumput & tembok tidak menghukum.' },
  { id: 'amateur', name: 'Amatur', icon: '🟡', ai: 0.96, mult: 1.0, grid: 6, line: 'brake', autoGas: false,
    assist: { brake: 0.55, steer: 0, grass: 0.62, grassGrip: 0.6, grassDrag: 0.35, wall: 'normal', traction: false },
    desc: 'Bantuan brek ringan, zon brek ditanda merah. Rumput memperlahankan kereta.' },
  { id: 'pro', name: 'Profesional', icon: '🔴', ai: 1.0, mult: 1.6, grid: 8, line: 'none', autoGas: false,
    assist: { brake: 0, steer: 0, grass: 0.5, grassGrip: 0.5, grassDrag: 0.5, wall: 'hard', traction: true },
    desc: 'Tiada bantuan. Tayar berpusing bila pecut kasar, roda terkunci bila brek penuh, tembok sangat menghukum. Ganjaran ×1.6.' },
];

// Pemandu AI (rekaan). Setiap pemandu memandu satu pasukan.
export const DRIVERS = [
  { name: 'Aiman Rizal', code: 'AIM', car: 'sultan', skill: 1.0 },
  { name: 'Leo Marchetti', code: 'MAR', car: 'phantom', skill: 0.99 },
  { name: 'Hana Takeda', code: 'TAK', car: 'naga', skill: 0.98 },
  { name: 'Diego Valen', code: 'VAL', car: 'kilat', skill: 0.97 },
  { name: 'Sofia Brandt', code: 'BRA', car: 'harimau', skill: 0.96 },
  { name: 'Rayyan Hakim', code: 'HAK', car: 'naga', skill: 0.95 },
  { name: 'Noah Keller', code: 'KEL', car: 'harimau', skill: 0.93 },
];

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4];

// Naik taraf: 5 kategori, tahap 0-10. Kos = syiling + alat ganti (dari crates).
export const UPGRADES = [
  { id: 'eng', name: 'Enjin', stat: 'speed', icon: '⚙️', desc: '+Laju maksimum & pecutan' },
  { id: 'aero', name: 'Aerodinamik', stat: 'grip', icon: '🪽', desc: '+Cengkaman selekoh laju' },
  { id: 'tyre', name: 'Tayar', stat: 'accel', icon: '🛞', desc: '+Pecutan & cengkaman' },
  { id: 'brake', name: 'Brek', stat: 'brake', icon: '🛑', desc: '+Kuasa brek' },
  { id: 'ers', name: 'ERS / Boost', stat: 'ers', icon: '⚡', desc: '+Kapasiti & kuasa boost' },
];
export const MAX_UP = 10;
export const upCost = (lvl) => ({ coins: Math.round(300 * Math.pow(lvl + 1, 1.55) / 50) * 50, parts: lvl + 1 });

// Crates
export const CRATES = [
  { id: 'bronze', name: 'Crate Gangsa', price: 800, color: '#c0773a', rolls: 3, odds: [0.75, 0.22, 0.03, 0] },
  { id: 'silver', name: 'Crate Perak', price: 2200, color: '#b9c6d3', rolls: 4, odds: [0.45, 0.4, 0.13, 0.02] },
  { id: 'gold', name: 'Crate Emas', price: 5000, color: '#f2c234', rolls: 5, odds: [0.15, 0.45, 0.3, 0.1] },
];
export const RARITY = [
  { id: 'common', name: 'Biasa', color: '#9fb3c8', parts: [1, 2], coins: [150, 350] },
  { id: 'rare', name: 'Jarang', color: '#3aa0ff', parts: [2, 4], coins: [400, 900] },
  { id: 'epic', name: 'Epik', color: '#b45cff', parts: [4, 7], coins: [1000, 2000] },
  { id: 'legend', name: 'Legenda', color: '#ffb020', parts: [8, 12], coins: [2500, 5000] },
];

export const QUEST_POOL = [
  { id: 'win1', text: 'Menang 1 perlumbaan', stat: 'wins', need: 1, reward: 800 },
  { id: 'pod2', text: 'Naik podium 2 kali', stat: 'podiums', need: 2, reward: 900 },
  { id: 'race3', text: 'Habiskan 3 perlumbaan', stat: 'races', need: 3, reward: 700 },
  { id: 'lap10', text: 'Lengkapkan 10 pusingan', stat: 'laps', need: 10, reward: 600 },
  { id: 'ovt8', text: 'Potong 8 kereta', stat: 'overtakes', need: 8, reward: 700 },
  { id: 'ers15', text: 'Guna boost ERS 15 kali', stat: 'boosts', need: 15, reward: 500 },
  { id: 'crate2', text: 'Buka 2 crates', stat: 'crates', need: 2, reward: 600 },
  { id: 'up3', text: 'Naik taraf kereta 3 kali', stat: 'upgrades', need: 3, reward: 700 },
  { id: 'clean1', text: 'Habiskan perlumbaan tanpa langgar tembok', stat: 'clean', need: 1, reward: 900 },
  { id: 'fast1', text: 'Catat pusingan terpantas perlumbaan', stat: 'fastest', need: 1, reward: 800 },
];

export const ACHIEVEMENTS = [
  { id: 'first', text: 'Perlumbaan Pertama', desc: 'Habiskan perlumbaan pertama', stat: 'races', need: 1, reward: 500 },
  { id: 'win', text: 'Kemenangan Sulung', desc: 'Menang perlumbaan pertama', stat: 'wins', need: 1, reward: 1500 },
  { id: 'win10', text: 'Pemburu Trofi', desc: 'Menang 10 perlumbaan', stat: 'wins', need: 10, reward: 6000 },
  { id: 'pod10', text: 'Tetamu Podium', desc: '10 kali naik podium', stat: 'podiums', need: 10, reward: 4000 },
  { id: 'lap100', text: 'Pelumba Tegar', desc: 'Lengkapkan 100 pusingan', stat: 'laps', need: 100, reward: 5000 },
  { id: 'ovt50', text: 'Pakar Memintas', desc: 'Potong 50 kereta', stat: 'overtakes', need: 50, reward: 4000 },
  { id: 'crate10', text: 'Pemburu Crate', desc: 'Buka 10 crates', stat: 'crates', need: 10, reward: 3000 },
  { id: 'cars3', text: 'Pengumpul', desc: 'Miliki 3 kereta', stat: 'carsOwned', need: 3, reward: 4000 },
  { id: 'champ', text: 'Juara Dunia', desc: 'Menang kejuaraan musim', stat: 'titles', need: 1, reward: 15000 },
  { id: 'maxup', text: 'Jurutera Agung', desc: 'Naik taraf satu kategori ke tahap 10', stat: 'maxedUp', need: 1, reward: 5000 },
];

export const SPONSORS = ['PETRA NITRO', 'KILAT OIL', 'APEX FORMULA', 'NOVA TYRES', 'ZENITH WATCH', 'ORBIT TELCO', 'VELO ENERGY', 'MAJU BANK', 'TURBO COLA', 'SKYLINE AIR'];
export const START_COINS = 1500;
