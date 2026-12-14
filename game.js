'use strict';
/* =========================================================
   FARMAGEDDON – Eine Woche auf dem Hof
   Retro-16-Bit-Handyspiel: Pixelgrafik + Chiptune-Sounds
   MO pflügen · DI säen · MI ernten · DO liefern
   FR Zahltag · SA Händler · SO Ruhetag (Speichern)
   ========================================================= */

// ---------- Spielwerte ----------
const CELL = 8, MARGIN = 124;
let COLS, ROWS, FW, FH, W, H;                        // hängt vom Upgrade "Feldgröße" ab
const GAME_TIME = 150;                               // Sekunden für einen ganzen Feldtag (05:00 bis 21:00)
const DAY_START = 5, DAY_END = 21;                   // 05:00 bis 21:00
const HOUR = GAME_TIME / (DAY_END - DAY_START);
const BASE_SPEED = 60, TURN = 2.4;
const UNLOAD_RATE = 420, UNLOAD_DIST = 58;
const LIVES = 3;
const PLOW_SKEW = 0.34;                              // Schräglage des Pflugs
const BALE_TIME = 30, BALE_BONUS = 50, BALES_PER_TRAILER = 4;   // Freitag: Stroh pressen
const SEED_R = 29, LANE_GAP = 58;
const sowTime = () => 20 + 2.5 * (save.up.wecker || 0);    // Wecker: etwas mehr Zeit zum Säen (20 … 30 s)
const baleTime = () => (14 + maxBales() * (1.8 + 0.4 * (save.up.wecker || 0))) * 0.5;  // Pressen-Fahrzeit (Presse gut 2,5x so schnell wie früher) richtet sich nach Feldgröße (Ballenzahl) und Wecker: alle Ballen auf voller Feldstufe nur mit Wecker-Upgrades
const EUR_PER_KORN = 2;                              // so kann ein guter Spieler bis Woche 10 alle Upgrades kaufen
const BARN = { x: 0, top: 0, w: 56, h: 70 };
const TRAILER_CAPS = [800, 800, 800, 800, 800];        // jeder Hänger fasst immer 800 Korn; das Upgrade bringt nur weitere Hänger
const trailerCap = () => TRAILER_CAPS[save.up.haenger] || 800;
const ROT_STEPS = 32, SPR = 128, RSPR = 182;
const EARTH = 0, PLOWED = 1, SPROUT = 2, WHEAT = 3, STUBBLE = 4, BALED = 5, BLIGHT = 6, SICK = 7;   // BLIGHT: Saat mit Zombieblut verseucht, SICK: daraus krankes, wertloses Korn

const DAYS = [
  { k: 'MO', name: 'PFLÜGEN', mode: 'plow', hint: ['FELD PFLÜGEN', 'STEINE MIT DEM PFLUG', 'EINSAMMELN = SAMEN'] },
  { k: 'DI', name: 'SÄEN', mode: 'sow', hint: ['LENKEN WIE BEIM PFLÜGEN', 'SAAT LÄUFT VON ALLEIN RAUS', 'RABEN WEGSCHEUCHEN!'] },
  { k: 'MI', name: 'ERNTEN', mode: 'harvest', hint: ['KORN ERNTEN', 'ZUM HÄNGER LINKS BRINGEN', 'STEINEN AUSWEICHEN!'] },
  { k: 'DO', name: 'LIEFERN', mode: 'drive', hint: ['MIT DEN HÄNGERN ZUR SCHEUNE', 'DIE HÄNGER DÜRFEN', 'NICHTS BERÜHREN!'] },
  { k: 'FR', name: 'BALLEN', mode: 'bale', hint: [] },
  { k: 'SA', name: 'ZAHLTAG', mode: 'pay', hint: ['1 KORN = 2 €', '1 BALLEN = 50 €'] },
  { k: 'SO', name: 'HÄNDLER', mode: 'shop', hint: ['GELD AUSGEBEN'] }
];

// ---------- Upgrades + Spielstand ----------
const UPG = [
  { id: 'wecker', short: 'WECKER', name: 'WECKER', desc: 'FRÜHER AUFSTEHEN' },
  { id: 'grubber', short: 'PFLUG', name: 'PFLUG', desc: 'BREITER PFLÜGEN' },
  { id: 'samen', short: 'SAAT', name: 'SAAT', desc: 'BREITERE SÄMASCHINE' },
  { id: 'tank', short: 'TANK', name: 'KORNTANK', desc: 'MEHR PLATZ IM TANK' },
  { id: 'maehwerk', short: 'ERNTER', name: 'ERNTER', desc: 'BREITER ERNTEN' },
  { id: 'brecher', short: 'BRECHER', name: 'BRECHER', desc: '4 STEINE PRO WOCHE ZERSCHLAGEN' },
  { id: 'tempo', short: 'TEMPO', name: 'TEMPO', desc: 'SCHNELLER FAHREN' },
  { id: 'spur', short: 'SPUR', name: 'SPURHALTER', desc: 'GERÄTE ZIEHEN WENIGER' },
  { id: 'panzer', short: 'RAGE', name: 'ROAD RAGE', desc: '+10 ROAD RAGE' },
  { id: 'haenger', short: 'KORN', name: 'KORNHÄNGER', desc: '+1 HÄNGER (800 KORN)' },
  { id: 'ballen', short: 'BALLEN', name: 'BALLENHÄNGER', desc: '+1 BALLENHÄNGER (4 BALLEN)' },
  { id: 'feld', short: 'FELD', name: 'FELDGRÖSSE', desc: 'GRÖSSERES FELD' }
];
const MAXLV = 4, COST = [50, 200, 500, 1000];
const umax = u => u.max || MAXLV;
const SAVE_KEY = 'fahrm_save';
const defUp = () => Object.fromEntries(UPG.filter(u => !u.empty).map(u => [u.id, 0]));
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && s.up) { for (const k in s.up) s.up[k] = Math.min(MAXLV, s.up[k] | 0); } if (s && s.up) return { week: s.week || 1, money: s.money || 0, up: Object.assign(defUp(), s.up), stones: Array.isArray(s.stones) ? s.stones : [], finaleDone: !!s.finaleDone, resume: s.resume || null, bought: Array.isArray(s.bought) ? s.bought : [] };
  } catch (e) {}
  return { week: 1, money: 0, up: defUp() };
}
// nur ganz frisch installierte App (allererster Start als App): kein Spielstand, Highscore 0 – danach wird immer normal gespeichert
try {
  const asApp = matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (asApp && !localStorage.getItem('fahrm_app_init')) { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('fahrm_highscore'); localStorage.setItem('fahrm_app_init', '1'); }
} catch (e) {}
let save = loadSave();
const storeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
// Fortsetzen mitten in der Woche: Wochenzustand + nächster Tag
function wkPack() { const o = Object.assign({}, wk); o.cells = Array.from(wk.cells); o.stones = wk.stones.map(q => ({ x: q.x, y: q.y, sz: stoneSz(q) })); delete o.sawSnap; delete o.zombies; delete o.drops; return o; }
function saveDay(idx) { save.resume = { week: save.week, idx, wk: wkPack() }; storeSave(); }
function resumeWeek() {
  const r = save.resume;
  if (!r || r.week !== save.week || !r.wk || !(r.idx > 0)) return false;
  setFieldSize(save.up.feld);
  wk = Object.assign({}, r.wk, { cells: Uint8Array.from(r.wk.cells), stones: (r.wk.stones || []).map(q => ({ x: q.x, y: q.y, sz: q.sz })) });
  if (wk.cells.length !== COLS * ROWS) return false;
  setupDay(r.idx); return true;
}
const nextDay = () => { saveDay(dayIdx + 1); setupDay(dayIdx + 1); };
// Highscore: bleibt auch bei einem neuen Spiel erhalten
const HS_KEY = 'fahrm_highscore';
const getHigh = () => parseInt(localStorage.getItem(HS_KEY) || '0', 10) || 0;
const newGame = () => ({ week: 1, money: 0, up: defUp(), stones: [], finaleDone: false });
const speedMul = () => 0.7 + 0.2 * save.up.tempo;
// Woche 1–2 alles ruhig, 3–4 kippt es, ab Woche 5 volle Apokalypse
const APOC = [0, 0, 0, 0.45, 0.65, 0.8, 0.88, 0.94, 0.97, 1, 1];
const apoc = () => APOC[Math.min(10, save.week || 1)] || 0;
// Liefer-Gefahr steigt jede Woche gleichmäßig: Woche 3 ≈ 0.13, Woche 6 = 0.5, Woche 10 = 1
const horde = () => clamp(((save.week || 1) - 2) / 8, 0, 1);
// weniger Zombies in der Übergangszeit: Woche 3–7 gedrosselt, ab Woche 8 volle Menge
const zEase = () => [1, 1, 1, 0.9, 0.95, 1, 1, 1][save.week || 1] ?? 1;
const apocStage = () => (save.week || 1) >= 5 ? 2 : (save.week || 1) >= 3 ? 1 : 0;
const mixHex = (a, b, k) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const ZSKIN = ['#8aa070', '#7a9468', '#9aa878'], ZCLOTH = ['#4a5a7a', '#6a5a4a', '#5a4a5a', '#4a6a4a', '#7a6a5a'];
const tankMax = () => 100 * Math.pow(2, save.up.tank);       // 100, 200, 400, 800, 1600
const headerHalf = () => 13 + 6 * save.up.maehwerk;
const PLOW_HALF = [15, 21, 27, 33, 45];                // halbe Pflugbreite je Stufe (Stufe 4 extra breit fürs größte Feld)
const plowHalf = () => PLOW_HALF[save.up.grubber] || 15;
const stoneSz = o => o.sz || (o.big ? 2 : 1);
const sowUnits = () => 6 + save.up.samen;              // Säreihen der Maschine: jede Saat-Stufe +1 Reihe
const laneGap = () => sowUnits() * CELL;               // Arbeitsbreite = Spurabstand
const SEED_RAD = [24, 30, 38, 48, 62];                // Säkreis je Saat-Stufe: wächst immer stärker, auf Stufe 4 sind 100 % möglich
const seedR = () => SEED_RAD[save.up.samen] || 24;
const SEED_HALF = [18, 24, 30, 37, 46];               // halbe Breite der Sämaschine je Saat-Stufe (etwas breiter als der Pflug)
const seedHalf = () => SEED_HALF[save.up.samen] || 18;
const SEED_STONE = [0, 20, 50, 80];                   // Saat je Steingröße (klein, mittel, groß); jede Ackerzelle braucht 1 Saat
const SEED_ZOMBIE = 20;                               // Saat für einen Zombie unterm Pflug
const plowPull = () => save.up.spur >= MAXLV ? 0 : 1 - 0.2 * save.up.spur;   // volle Spurhalter-Stufe: kein Schlingern mehr
const trailerCount = () => 1 + save.up.haenger;
const harvestCap = () => trailerCount() * trailerCap();
// nächster Hänger, in den noch Korn passt
const curTrailer = () => { let best = null, bd = 1e9; for (const tr of trailers) { if (tr.korn >= trailerCap() - 0.01) continue; const p = pipeTip(), d = Math.hypot(tr.x - p.x, tr.y - p.y); if (d < bd) { bd = d; best = tr; } } return best; };
const maxBales = () => 4 * (save.up.feld + 1);
const baleCells = () => COLS * ROWS * 0.9 / maxBales();    // so viele Stoppelfelder ergeben einen Ballen (die Presse erwischt ca. 90-95 % vom Feld)
const freeBaleTrailer = () => { let best = null, bd = 1e9; for (const tr of trailers) { if (tr.bales >= BALES_PER_TRAILER) continue; const d = Math.hypot(tr.x - cb.x, tr.y - cb.y); if (d < bd) { bd = d; best = tr; } } return best; };
const loadsSum = n => (wk.loads || []).slice(0, n).reduce((a, b) => a + b, 0);
// Schaden/Road-Rage-Kosten pro Treffer: LKW 3, Auto und Motorrad 2 – alles andere (Fußgänger, Tiere, Bäume) 1; ab 6 Schaden fällt ein Hänger ab
const DMG_MAX = 6;
const truckHH = o => o.semi ? 35 : 23;   // halbe Länge des LKW (Sattelzug länger)
const hitDamage = o => o && o.fire ? 2 : o && o.truck ? 3 : o && (o.type === 'car' || o.type === 'wreck') ? (o.type === 'wreck' && o.bike ? 1 : 2) : 1;
const rageMax = () => 10 * (save.up.panzer + 1);   // je Stufe +10: 10, 20, 30, 40, 50
// Road Rage verbraucht sich: Kleinkram (Zombies, Passanten, Tiere, Bäume, Radfahrer) kostet 1, Autos 2, LKW 3
const rageCost = o => hitDamage(o);
const softTarget = o => o.type === 'ped' || o.type === 'hare' || o.type === 'deer' || o.type === 'cyclist';
// Wecker: ohne Upgrade geht der Tag erst mittags los, auf voller Stufe um 5 Uhr
const startHour = () => [12, 10, 8, 6, 5][save.up.wecker] || 12;
const baleEur = () => BALE_BONUS;
const dayLen = () => GAME_TIME * (DAY_END - startHour()) / (DAY_END - DAY_START) * (mode() === 'plow' ? 0.46 : mode() === 'sow' ? 0.42 : mode() === 'harvest' ? 0.85 : mode() === 'bale' ? 0.6 : 1);   // Pflügen und Ernten: Tag etwas kürzer, Ballen deutlich kürzer       // Road Rage: so viele Sachen darf man plattfahren

// ---------- 16-Bit-Palette ----------
const PAL = {
  out: '#1a1c10', g1: '#2f8a3a', g2: '#5cc24e', g3: '#1e5a27',
  y1: '#f6d55c', y2: '#c9962a', y3: '#8a5d12',
  glass: '#6fc8ec', glassHi: '#c8f2ff', white: '#ecece0',
  metal: '#b8bcc0', metalDk: '#6e7378', tire: '#232323', tireHi: '#4a4a4a',
  grain: '#e9b93f', grainHi: '#ffe48a',
  red: '#c8452b', redHi: '#ee6a45', redDk: '#7e2416',
  wood: '#9a6431', woodHi: '#c58a4a', woodDk: '#5a3618',
  stone: '#8d8f8a', stoneHi: '#c3c5bf', stoneDk: '#55574f',
  blue1: '#2f7034', blue2: '#28622c', blue3: '#215425', blue4: '#1a461e',   // Kachel-Hintergrund (grüne Töne)
  skin: '#f0c090', skinDk: '#c89060'
};

// ---------- Hilfsfunktionen ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = arr => arr[(Math.random() * arr.length) | 0];
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263 + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- Canvas: Low-Res-Puffer, pixelgenau hochskaliert ----------
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const lo = document.createElement('canvas'), g = lo.getContext('2d');
let px = 4, LW = 240, LH = 400, dpr = 1, safeT = 0, safeB = 0, scanPat = null;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pw = Math.round(innerWidth * dpr), ph = Math.round(innerHeight * dpr);
  cv.width = pw; cv.height = ph;
  // ca. 240-290 Spielpixel auf der kurzen Seite; wenn das mit ganzzahligen Pixeln nicht klappt, leicht krumm skalieren
  const short = Math.min(pw, ph), pi = Math.floor(short / 240);
  px = pi >= 2 && short / pi <= 290 ? pi : short / 256;
  LW = Math.ceil(pw / px); LH = Math.ceil(ph / px);
  lo.width = LW; lo.height = LH;
  g.imageSmoothingEnabled = false; ctx.imageSmoothingEnabled = false;
  const s = document.getElementById('safe');
  safeT = Math.ceil(s.offsetTop * dpr / px);
  safeB = Math.ceil((innerHeight - s.offsetTop - s.offsetHeight) * dpr / px);
  scanPat = null;
  if (px >= 3 && px === Math.floor(px)) {
    const sc = mkCanvas(1, px), c2 = sc.getContext('2d');
    c2.fillStyle = 'rgba(0,0,0,0.16)';
    c2.fillRect(0, px - Math.max(1, Math.round(px / 4)), 1, Math.max(1, Math.round(px / 4)));
    scanPat = ctx.createPattern(sc, 'repeat');
  }
}
// Safe-Area-Werte kommen auf manchen Handys erst etwas später an: kurz danach nochmal messen
const resizeSoon = () => { resize(); setTimeout(resize, 250); setTimeout(resize, 800); };
addEventListener('resize', resizeSoon);
addEventListener('orientationchange', resizeSoon);
if (window.visualViewport) visualViewport.addEventListener('resize', resizeSoon);
document.addEventListener('fullscreenchange', resizeSoon);
resize(); setTimeout(resize, 300);

function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

// ---------- Pixel-Schrift (5x7) ----------
const FONT = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14], D:[30,17,17,17,17,17,30],
  E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16], G:[14,17,16,23,17,17,15], H:[17,17,17,31,17,17,17],
  I:[14,4,4,4,4,4,14], J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17], N:[17,17,25,21,19,17,17], O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16],
  Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
  U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
  'Ä':[17,0,14,17,31,17,17], 'Ö':[17,0,14,17,17,17,14], 'Ü':[17,0,17,17,17,17,14],
  0:[14,17,17,17,17,17,14], 1:[4,12,4,4,4,4,14], 2:[14,17,1,2,4,8,31], 3:[31,2,4,2,1,17,14],
  4:[2,6,10,18,31,2,2], 5:[31,16,30,1,1,17,14], 6:[6,8,16,30,17,17,14], 7:[31,1,2,4,8,8,8],
  8:[14,17,17,14,17,17,14], 9:[14,17,17,15,1,2,12],
  ':':[0,12,12,0,12,12,0], '!':[4,4,4,4,4,0,4], '-':[0,0,0,31,0,0,0], '+':[0,4,4,31,4,4,0],
  '.':[0,0,0,0,0,12,12], ',':[0,0,0,0,12,4,8], '?':[14,17,1,2,4,0,4], '/':[1,1,2,4,8,16,16],
  '(':[2,4,8,8,8,4,2], ')':[8,4,2,2,2,4,8], '<':[2,4,8,16,8,4,2], '>':[8,4,2,1,2,4,8],
  '=':[0,0,31,0,31,0,0], '%':[24,25,2,4,8,19,3], '€':[7,8,30,8,30,8,7], ' ':[0,0,0,0,0,0,0]
};
const textW = (s, sc = 1) => String(s).length * 6 * sc - sc;

function glyphs(str, x, y, sc, col) {
  const rowCols = Array.isArray(col);
  if (!rowCols) g.fillStyle = col;
  for (let i = 0; i < str.length; i++) {
    const gl = FONT[str[i]] || FONT['?'];
    for (let r = 0; r < 7; r++) {
      const bits = gl[r]; if (!bits) continue;
      if (rowCols) g.fillStyle = col[r];
      for (let b = 0; b < 5; b++) if ((bits >> (4 - b)) & 1) g.fillRect(x + i * 6 * sc + b * sc, y + r * sc, sc, sc);
    }
  }
}
function drawText(str, x, y, sc = 1, col = '#fff', shadow = PAL.out, align = 'left') {
  str = String(str).toUpperCase();
  if (align === 'center') x -= textW(str, sc) / 2; else if (align === 'right') x -= textW(str, sc);
  x = Math.round(x); y = Math.round(y);
  if (shadow) glyphs(str, x + Math.max(1, sc >> 1), y + Math.max(1, sc >> 1), sc, shadow);
  glyphs(str, x, y, sc, col);
}
const TITLE_COLS = ['#fff6b0','#ffe46a','#f6c84a','#f0b030','#e49a22','#d4801a','#b8661a'];
function drawTitle(str, cx, y, sc, cols = TITLE_COLS) {
  const x = Math.round(cx - textW(str, sc) / 2);
  glyphs(str, x, y + sc * 2, sc, PAL.y3);
  const o = Math.max(1, sc >> 1);
  for (const [ox, oy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]]) glyphs(str, x + ox * o, y + oy * o, sc, PAL.out);
  glyphs(str, x, y, sc, cols);
}
const TITLE_WHITE = ['#ffffff', '#ffffff', '#f4f4f4', '#e8e8e8', '#dcdcdc', '#cfcfcf', '#bcbcbc'];
const TITLE_RED = ['#ff8a70', '#ff5a40', '#f03a28', '#e02a1a', '#c81e12', '#a8160c', '#861008'];
// ---------- Titel-Schriftzug: eigene kantige Horror-Schrift mit Feuerverlauf, 3D-Kante, Glut und Blutstropfen ----------
const TFONT = {
  F: ['######', '######', '##....', '##....', '####..', '####..', '##....', '##....', '#.....'],
  A: ['.####.', '######', '##..##', '##..##', '######', '######', '##..##', '##..##', '#....#'],
  R: ['#####.', '######', '##..##', '##..##', '#####.', '####..', '##.##.', '##..##', '#....#'],
  M: ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##', '##...##', '#.....#'],
  G: ['.#####', '######', '##....', '##....', '##.###', '##.###', '##..##', '######', '.####.'],
  E: ['######', '######', '##....', '##....', '#####.', '#####.', '##....', '######', '######'],
  D: ['#####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '#####.'],
  O: ['.####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'],
  N: ['##..##', '###.##', '######', '######', '##.###', '##..##', '##..##', '##..##', '#....#'],
  B: ['#####.', '######', '##..##', '##..##', '#####.', '######', '##..##', '######', '#####.'],
  C: ['.#####', '######', '##....', '##....', '##....', '##....', '##....', '######', '.#####'],
  H: ['##..##', '##..##', '##..##', '##..##', '######', '######', '##..##', '##..##', '#....#'],
  I: ['##', '##', '##', '##', '##', '##', '##', '##', '#.'],
  J: ['....##', '....##', '....##', '....##', '....##', '##..##', '##..##', '######', '.####.'],
  K: ['##..##', '##.##.', '####..', '###...', '####..', '##.##.', '##..##', '##..##', '#....#'],
  L: ['##....', '##....', '##....', '##....', '##....', '##....', '##....', '######', '######'],
  P: ['#####.', '######', '##..##', '##..##', '######', '#####.', '##....', '##....', '#.....'],
  Q: ['.####.', '######', '##..##', '##..##', '##..##', '##.###', '##..##', '######', '.###.#'],
  S: ['.#####', '######', '##....', '#####.', '.#####', '....##', '....##', '######', '#####.'],
  T: ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '..#...'],
  U: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'],
  V: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.', '.####.', '..##..'],
  W: ['##...##', '##...##', '##...##', '##.#.##', '##.#.##', '#######', '###.###', '##...##', '#.....#'],
  X: ['##..##', '##..##', '.####.', '..##..', '..##..', '.####.', '##..##', '##..##', '#....#'],
  Y: ['##..##', '##..##', '##..##', '.####.', '..##..', '..##..', '..##..', '..##..', '..#...'],
  Z: ['######', '######', '....##', '...##.', '..##..', '.##...', '##....', '######', '######'],
  0: ['.####.', '######', '##..##', '##.###', '###.##', '##..##', '##..##', '######', '.####.'],
  1: ['..##', '.###', '####', '..##', '..##', '..##', '..##', '..##', '..#.'],
  2: ['.####.', '######', '##..##', '....##', '..###.', '.###..', '##....', '######', '######'],
  3: ['#####.', '######', '....##', '..###.', '..####', '....##', '....##', '######', '#####.'],
  4: ['##..##', '##..##', '##..##', '######', '######', '....##', '....##', '....##', '.....#'],
  5: ['######', '######', '##....', '#####.', '######', '....##', '....##', '######', '#####.'],
  6: ['.####.', '######', '##....', '#####.', '######', '##..##', '##..##', '######', '.####.'],
  7: ['######', '######', '....##', '...##.', '..##..', '..##..', '.##...', '.##...', '.#....'],
  8: ['.####.', '######', '##..##', '.####.', '######', '##..##', '##..##', '######', '.####.'],
  9: ['.####.', '######', '##..##', '##..##', '######', '.#####', '....##', '######', '.####.'],
  '!': ['##', '##', '##', '##', '##', '#.', '..', '##', '##'],
  '‖': ['##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '##.##'],   // Pause
  '▶': ['#....', '##...', '###..', '####.', '#####', '####.', '###..', '##...', '#....']    // Weiter
};
const TITLE_FIRE = ['#fffbe0', '#ffec90', '#ffcc48', '#ffa024', '#ff7414', '#f04a10', '#d02a0e', '#a8160a', '#780c06'];
const TMASKS = new Map();
function titleMask(str = 'FARMAGEDDON') {   // Pixelmaske eines Wortes in der Horror-Schrift (Umlaute bekommen zwei Punkte obendrauf)
  if (TMASKS.has(str)) return TMASKS.get(str);
  const px = [], set = new Set(), add = (a, b) => { if (!set.has(a + ',' + b)) { px.push([a, b]); set.add(a + ',' + b); } }; let x = 0;
  for (const ch0 of str) {
    if (ch0 === ' ') { x += 4; continue; }
    const ch = { 'Ä': 'A', 'Ö': 'O', 'Ü': 'U' }[ch0] || ch0, gl = TFONT[ch];
    if (!gl) { x += 4; continue; }
    gl.forEach((row, y) => [...row].forEach((c, b) => { if (c === '#') add(x + b, y); }));
    if (ch !== ch0) { add(x + 1, -2); add(x + 4, -2); }
    x += gl[0].length + 1;
  }
  const has = (a, b) => set.has(a + ',' + b);
  const M = { px, w: x - 1, h: 9, has, bottoms: px.filter(([a, b]) => b >= 7 && !has(a, b + 1)) };
  TMASKS.set(str, M); return M;
}
const titleUnits = (str) => titleMask(str).w;   // Breite in Schrift-Pixeln (für die Skalierung)
function drawGameTitle(cx, y, sc, str = 'FARMAGEDDON', drips = true, fx = true) {   // fx: Schein und aufsteigende Glut
  const M = titleMask(str), x0 = Math.round(cx - M.w * sc / 2);
  y = Math.round(y);
  const P = (ux, uy, c, ox = 0, oy = 0) => R(x0 + ux * sc + ox, y + uy * sc + oy, sc, sc, c);
  // glühender Schein dahinter (pulsiert)
  g.fillStyle = 'rgba(255,60,10,' + (0.05 + 0.025 * Math.sin(t * 3)).toFixed(3) + ')';
  if (fx) for (const [ux, uy] of M.px) g.fillRect(x0 + ux * sc - sc * 2, y + uy * sc - sc * 2, sc * 5, sc * 5);
  // 3D-Kante nach rechts unten
  const depth = Math.max(2, sc);
  for (let d = depth; d >= 1; d--) for (const [ux, uy] of M.px) P(ux, uy, d === depth ? '#1a0000' : d > depth / 2 ? '#3a0402' : '#5a0806', d, d);
  // schwarzer Rand
  const o = Math.max(1, sc >> 1);
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1]]) for (const [ux, uy] of M.px) P(ux, uy, PAL.out, ox * o, oy * o);
  // Fläche mit Feuerverlauf, Glanzkante oben/links, Schatten rechts
  const e = Math.max(1, sc >> 1);
  for (const [ux, uy] of M.px) {
    P(ux, uy, TITLE_FIRE[clamp(uy, 0, 8)]);
    const X = x0 + ux * sc, Y = y + uy * sc;
    if (!M.has(ux, uy - 1)) R(X, Y, sc, e, 'rgba(255,255,235,0.55)');
    if (!M.has(ux - 1, uy)) R(X, Y, e, sc, 'rgba(255,255,220,0.3)');
    if (!M.has(ux + 1, uy)) R(X + sc - e, Y, e, sc, 'rgba(60,0,0,0.35)');
  }
  // heller Lichtstreif wandert ab und zu schräg drüber
  const sw = ((t * 0.45) % 2.2) * (M.w + 20) - 10;
  for (const [ux, uy] of M.px) { const d = ux + uy * 0.6 - sw; if (d > -1.5 && d < 1.5) P(ux, uy, 'rgba(255,255,255,' + (0.5 - Math.abs(d) * 0.3).toFixed(2) + ')'); }
  // Risse
  const c = Math.max(1, sc >> 1);
  for (let k = 0, nc = Math.round(M.px.length / 18); k < nc; k++) { const [ux, uy] = M.px[Math.floor(hash(k, 77) * M.px.length)]; R(x0 + ux * sc + Math.floor(hash(78, k) * (sc - c + 1)), y + uy * sc + Math.floor(hash(k, 79) * (sc - c + 1)), c, c, '#4a0604'); }
  // Blut tropft unten raus
  const dw = Math.max(1, sc - 1);
  if (drips) M.bottoms.forEach(([ux, uy], i) => {
    if (hash(i, 31) > 0.42) return;
    const ph = (t * (0.18 + hash(i, 32) * 0.15) + hash(i, 33)) % 1, max = (3 + hash(i, 34) * 6) * sc;
    const X = x0 + ux * sc + ((sc - dw) >> 1), Y = y + (uy + 1) * sc;
    const len = Math.round(ph < 0.75 ? max * ph / 0.75 : max);
    if (len > 0) { R(X, Y, dw, len, '#8a0a06'); R(X, Y, 1, len, '#d02818'); R(X - (sc > 2 ? 1 : 0), Y + len - 1, dw + (sc > 2 ? 2 : 0), Math.max(2, sc - 1), '#8a0a06'); }
    if (ph >= 0.75) { const fy = Y + max + Math.round(((ph - 0.75) / 0.25) ** 2 * 60); R(X, fy, dw, Math.max(2, sc), '#a00e08'); R(X, fy, 1, 1, '#ff5040'); }   // Tropfen fällt
  });
  // Glut steigt auf
  if (fx) for (let k = 0; k < 14; k++) {
    const ph = (t * (0.3 + hash(k, 41) * 0.3) + hash(k, 42)) % 1;
    const px = x0 + hash(43, k) * M.w * sc + Math.sin(ph * 7 + k) * 4, py = y - ph * 30;
    R(Math.round(px), Math.round(py), ph < 0.5 ? 2 : 1, ph < 0.5 ? 2 : 1, ph < 0.4 ? '#ffe070' : ph < 0.75 ? '#ff8a30' : '#a03010');
  }
}
// Knopf-Hintergrund färbt sich Woche für Woche von Grün über Orange zu Dunkelrot
const UI_GREEN = ['#2f7034', '#28622c', '#215425', '#1a461e'],
  UI_ORANGE = ['#b0641e', '#9c5618', '#884a14', '#743e10'],
  UI_RED = ['#7a1810', '#68140c', '#561008', '#460c06'];
let uiBandsWk = -1, uiBandsC = UI_GREEN, uiForceRed = false;   // uiForceRed: im Hauptmenü alles dunkelrot
function uiBands() {
  const wkN = Math.min(10, Math.max(1, save.week || 1));
  if (wkN !== uiBandsWk) {
    const k = (wkN - 1) / 9;
    uiBandsC = UI_GREEN.map((g, i) => k <= 0.5 ? mixHex(g, UI_ORANGE[i], k * 2) : mixHex(UI_ORANGE[i], UI_RED[i], k * 2 - 1));
    uiBandsWk = wkN;
  }
  return uiBandsC;
}
function panel(x, y, w, h, bandsIn) {
  x = Math.round(x); y = Math.round(y);
  R(x - 1, y - 1, w + 2, h + 2, PAL.out); R(x, y, w, h, PAL.white);
  const bands = bandsIn || UI_RED;   // alle Tafeln, Kacheln und Knöpfe dunkelrot
  for (let i = 0; i < 4; i++) {
    const y0 = y + 2 + Math.floor((h - 4) * i / 4), y1 = y + 2 + Math.floor((h - 4) * (i + 1) / 4);
    R(x + 2, y0, w - 4, y1 - y0, bands[i]);
  }
  R(x + 1, y + 1, w - 2, 1, PAL.out); R(x + 1, y + 1, 1, h - 2, PAL.out);
}
function button(label, cx, y, col = '#fff') {
  const w = textW(label) + 16, h = 15, x = Math.round(cx - w / 2);
  panel(x, y, w, h);
  drawText(label, cx, y + 4, 1, col, PAL.out, 'center');
  return { x: x - 8, y: y - 6, w: w + 16, h: h + 12 };
}
// kleine Pixel-Symbole
function bitmap(rows, x, y, colFn) {
  rows.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(x + b + 1, y + r + 1, 1, 1, PAL.out); }));
  rows.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(x + b, y + r, 1, 1, colFn(ch, r, b)); }));
}
const EAR = ['..#..', '.#.#.', '.###.', '#.#.#', '.###.', '#.#.#', '.###.', '..s..', '..s..', '..s..'];
const drawEar = (x, y) => bitmap(EAR, x, y, (ch, r, b) => ch === 's' ? PAL.y2 : b < 2 ? PAL.grainHi : PAL.y1);
const SACK = ['.t.t.', '..t..', '.###.', '#####', '##€##', '#####', '#####', '.###.'];
const drawSack = (x, y) => bitmap(SACK, x, y, (ch, r, b) => ch === 't' ? PAL.woodDk : ch === '€' ? PAL.g1 : b < 2 ? '#ecd8a8' : '#c8a868');
const SPROUT_IC = ['gg...gg', 'GgG.GgG', '.GgsgG.', '...s...', '..oso..', '.oOooo.', '.oOooo.', '..ooo..'];
const drawSprout = (x, y) => bitmap(SPROUT_IC, x, y, ch => ch === 'g' ? '#7ee05a' : ch === 'G' ? '#3a9a30' : ch === 's' ? '#4aa040' : ch === 'O' ? '#f4d890' : '#c88a40');
const FLAME = ['...#...', '..##...', '..###..', '.####.#', '.#####.', '##oo###', '#oyyo##', '#oyyyo#', '.oyyyo.', '..ooo..'];
// züngelnde Flamme: jede Zeile wackelt seitlich, oben stärker; die Spitzen flackern
function drawRageFlame(x, y, sc, cols = ['#e04020', '#ff9a30', '#ffe060']) {
  const wob = r => Math.round(Math.sin(t * 9 + r * 0.8) * (FLAME.length - r) * 0.35);
  const tip = r => r < 3 && Math.sin(t * 13 + r * 2.1) > 0.4;   // obere Zeilen blitzen kurz weg/auf
  const col = ch => ch === '#' ? cols[0] : ch === 'o' ? cols[1] : cols[2];
  for (const pass of [0, 1]) FLAME.forEach((row, r) => [...row].forEach((ch, b) => {
    if (ch === '.' || (tip(r) && ch === '#' && r < 2)) return;
    const X = x + b * sc + wob(r), Y = y + r * sc;
    if (pass === 0) R(X + 1, Y + 1, sc, sc, PAL.out); else R(X, Y, sc, sc, col(ch));
  }));
  if (Math.sin(t * 11) > 0.6) { R(x + 2 * sc + wob(0), y - sc, sc, sc, cols[1]); }   // Funke über der Spitze
}
// wütendes Gesicht in der großen Flamme (Maßstab 4): Augen schauen böse nach links und rechts, Zähne gefletscht
function drawRageFace(fcx, fy0) {
  const K = '#000', fw2 = Math.round(Math.sin(t * 9 + 6 * 0.8) * 3 * 0.35), fx = fcx + fw2;
  const ph = (t * 0.9) % 4, look = ph < 1.4 ? -1 : ph < 2 ? 0 : ph < 3.4 ? 1 : 0;   // links … Mitte … rechts …
  const sq = Math.floor(t * 3) % 5 === 0 ? 1 : 0;                                    // ab und zu zusammengekniffen
  R(fx - 9, fy0 + 16, 3, 2, K); R(fx - 7, fy0 + 17, 3, 2, K); R(fx - 5, fy0 + 18, 3, 2, K);   // linke Braue fällt zur Mitte
  R(fx + 3, fy0 + 16, 3, 2, K); R(fx + 1, fy0 + 17, 3, 2, K); R(fx - 1, fy0 + 18, 3, 2, K);   // rechte Braue
  for (const ex of [fx - 8, fx + 1]) {
    R(ex - 1, fy0 + 20 + sq, 8, 5 - sq, K); R(ex, fy0 + 21 + sq, 6, 3 - sq, '#fff');            // Augenweiß
    R(ex + 2 + look * 2, fy0 + 21 + sq, 2, 3 - sq, K);                                           // Pupille wandert nach links/rechts
  }
  const open = 4 + (Math.sin(t * 7) > 0.3 ? 1 : 0);                                            // fletschen: Maul zuckt auf und zu
  R(fx - 7, fy0 + 28, 14, open + 2, K);
  for (let k = 0; k < 6; k++) { R(fx - 6 + k * 2, fy0 + 29, 1, 2, '#fff'); R(fx - 5 + k * 2, fy0 + 28 + open, 1, 2, '#fff'); }   // obere und untere Zähne
  R(fx - 6, fy0 + 29, 12, 1, '#fff'); R(fx - 6, fy0 + 29 + open, 12, 1, '#fff');
}
function drawFlame(x, y, sc = 1, c1 = '#e04020', c2 = '#ff9a30', c3 = '#ffe060') {
  const col = ch => ch === '#' ? c1 : ch === 'o' ? c2 : c3;
  FLAME.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(x + b * sc + 1, y + r * sc + 1, sc, sc, PAL.out); }));
  FLAME.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(x + b * sc, y + r * sc, sc, sc, col(ch)); }));
}
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const drawHeart = (x, y, col) => bitmap(HEART, x, y, (ch, r, b) => r === 1 && b === 1 ? '#ffd0c0' : col);
// Lautsprecher-Knopf (an: Schallwellen, aus: rotes X)
const SPK_ON = ['...#....w..', '..##..w..w.', '####...w..w', '####...w..w', '####...w..w', '..##..w..w.', '...#....w..'];
const SPK_OFF = ['...#.......', '..##..x...x', '####...x.x.', '####....x..', '####...x.x.', '..##..x...x', '...#.......'];
function soundButton(cx, y, muted) {
  const w = 21, h = 15, x = Math.round(cx - w / 2);
  panel(x, y, w, h);
  bitmap(muted ? SPK_OFF : SPK_ON, x + 5, y + 4, (ch, r) => ch === 'x' ? PAL.redHi : ch === 'w' ? PAL.y1 : r === 0 || r === 6 || ch === '#' && r < 2 ? '#fff' : '#d0d0d0');
  return { x: x - 10, y: y - 8, w: w + 20, h: h + 16 };
}
// große Knöpfe fürs Menü (doppelte Schrift / doppelter Lautsprecher)
function bigButton(label, x, y, h, col = '#fff') {
  const w = textW(label, 2) + 12;
  panel(x, y, w, h);
  drawText(label, x + w / 2, y + Math.round((h - 14) / 2) + 1, 2, col, PAL.out, 'center');
  return { x: x - 4, y: y - 6, w: w + 8, h: h + 12 };
}
function bigSoundButton(x, y, h, muted) {
  const w = h + 2;
  panel(x, y, w, h);
  const rows = muted ? SPK_OFF : SPK_ON, sx = x + Math.round((w - 22) / 2), sy = y + Math.round((h - 14) / 2);
  const col = (ch, r) => ch === 'x' ? PAL.redHi : ch === 'w' ? PAL.y1 : r === 0 || r === 6 || ch === '#' && r < 2 ? '#fff' : '#d0d0d0';
  rows.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(sx + b * 2 + 1, sy + r * 2 + 1, 2, 2, PAL.out); }));
  rows.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(sx + b * 2, sy + r * 2, 2, 2, col(ch, r)); }));
  return { x: x - 4, y: y - 6, w: w + 8, h: h + 12 };
}
// Musik-Knopf: Doppelnote, aus = grau mit rotem Strich
const NOTE_IC = ['...#######.', '...#.....#.', '...#.....#.', '...#.....#.', '.###...###.', '####..####.', '.##....##..'];
function bigMusicButton(x, y, h, off) {
  const w = h + 2;
  panel(x, y, w, h);
  const sx = x + Math.round((w - 22) / 2), sy = y + Math.round((h - 14) / 2);
  NOTE_IC.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(sx + b * 2 + 1, sy + r * 2 + 1, 2, 2, PAL.out); }));
  NOTE_IC.forEach((row, r) => [...row].forEach((ch, b) => { if (ch !== '.') R(sx + b * 2, sy + r * 2, 2, 2, off ? '#8a8a8a' : r === 0 ? '#fff' : PAL.y1); }));
  if (off) for (let k = 0; k < 9; k++) { R(sx + 2 + k * 2, sy - 2 + k * 2, 3, 3, PAL.out); R(sx + 2 + k * 2, sy - 2 + k * 2, 2, 2, PAL.redHi); }
  return { x: x - 3, y: y - 6, w: w + 6, h: h + 12 };
}
const COIN = ['.###.', '#yyy#', '#y#y#', '#yyy#', '.###.'];

// ---------- Sound: Chiptune-Synthesizer (Web Audio) ----------
const Snd = (() => {
  let A = null, master, musicGain, sfxGain, noiseBuf, eng = null, timer = null, snoreT = null;
  let muted = localStorage.getItem('fahrm_mute') === '1';
  let musicOn = false, step = 0, nextT = 0, curTrack = null, TR = null, musicOff = localStorage.getItem('fahrm_music') === '0';

  function init() {
    if (A) { if (A.state === 'suspended') A.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    A = new AC();
    master = A.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(A.destination);
    musicGain = A.createGain(); musicGain.gain.value = musicOff ? 0 : 0.32; musicGain.connect(master);
    sfxGain = A.createGain(); sfxGain.gain.value = 0.8; sfxGain.connect(master);
    noiseBuf = A.createBuffer(1, A.sampleRate, A.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function tone(f, dur, o = {}) {
    if (!A) return;
    const t = o.at != null ? o.at : A.currentTime + (o.when || 0);
    const osc = A.createOscillator(), gn = A.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    const v = o.vol != null ? o.vol : 0.2;
    gn.gain.setValueAtTime(v, t);
    if (o.hold) { gn.gain.setValueAtTime(v, t + dur * 0.7); gn.gain.linearRampToValueAtTime(0.0001, t + dur); }
    else gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gn); gn.connect(o.dest || sfxGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noise(dur, o = {}) {
    if (!A) return;
    const t = o.at != null ? o.at : A.currentTime + (o.when || 0);
    const src = A.createBufferSource(); src.buffer = noiseBuf;
    const f = A.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.value = o.freq || 2000; f.Q.value = o.q || 1;
    const gn = A.createGain();
    if (o.swell) { gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(o.vol || 0.2, t + dur * 0.6); gn.gain.linearRampToValueAtTime(0.0001, t + dur); }
    else { gn.gain.setValueAtTime(o.vol || 0.2, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    src.connect(f); f.connect(gn); gn.connect(o.dest || sfxGain);
    src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.02);
  }
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const nm = s => (parseInt(s.slice(-1)) + 1) * 12 + NOTE[s[0]] + (s[1] === '#' ? 1 : 0);
  // ---------- Soundtrack: Titel + ein eigenes Stück pro Wochentag ----------
  // Jedes Stück hat mehrere Teile (A, B, C) mit eigenen Akkorden und Melodien, die in einer langen Form
  // mit Varianten aufeinander folgen (h = zweite Stimme, a = Arpeggio, u = Oktave höher, q = leise Drums, n = ohne Drums).
  const TITLE_MEL = ('C5 E5 G5 E5 F5 A5 G5 . E5 G5 C6 G5 A5 G5 E5 . F5 E5 D5 E5 F5 G5 A5 F5 E5 D5 C5 D5 E5 . C5 . ' +
               'C5 E5 G5 E5 F5 A5 G5 . A5 B5 C6 A5 G5 E5 C5 . D5 F5 A5 F5 E5 G5 C6 G5 F5 D5 B4 D5 C5 . . .')
    .split(' ').map(s => s === '.' ? 0 : nm(s));
  const SCALE = { maj: [0, 2, 4, 5, 7, 9, 11], mix: [0, 2, 4, 5, 7, 9, 10], dor: [0, 2, 3, 5, 7, 9, 10], min: [0, 2, 3, 5, 7, 8, 10] };
  const RHY = {
    busy:  ['x-x-x.x-x-x-x---', 'x.xxx-x-x-x.x---', 'x-xxx-x-x---x-x-', 'xx-x-xx-x-x-x---', 'x-x-xxx-x-x-x---'],
    calm:  ['x---x-x-x-------', 'x-x-x---x---x---', 'x-----x-x-x-x---', 'x---x---x-x-x---', 'x--x--x-x-------'],
    punch: ['x.x.xx.xx.x.x.x.', 'xx.x.xx.x.xx.x..', 'x.xxx.x.x.x.xxx.', 'x.x.x.xxx.x.x...', 'xx.xx.x.xx.xx.x.'],
    mid:   ['x-x-x-x-x---x---', 'x-x-xx-xx---x---', 'x---x-xxx-x-x---', 'x-xx-x-xx-x-x---', 'x-x-x-xxx-------'],
  };
  const CAD = { busy: 'x-x-x-x-x-------', calm: 'x---x---x-------', punch: 'x.x.x.x.x.......', mid: 'x-x-x---x-------' };
  const TRACKS = {
    title:   { bpm: 140, root: 60, sc: 'maj', lead: 'square', bass: 'orig', drums: 'orig', rhy: 'mid', seed: 11,
               sec: { A: [1, 4, 1, 1, 4, 4, 5, 1, 1, 4, 4, 1, 2, 1, 5, 1], B: [6, 6, 4, 4, 1, 1, 5, 5], C: [4, 5, 3, 6, 2, 5, 1, 1] },
               fixed: { A: TITLE_MEL }, form: 'A B Ah C Aa' },
    plow:    { bpm: 128, root: 55, sc: 'mix', lead: 'square', bass: 'pump', drums: 'rock', rhy: 'mid', seed: 23,
               sec: { A: [1, 7, 4, 1, 1, 7, 4, 5], B: [4, 4, 1, 1, 4, 4, 5, 5], C: [6, 7, 1, 1, 6, 7, 5, 5] }, form: 'A Ah B A Cq Bha Au' },
    sow:     { bpm: 96, root: 53, sc: 'maj', lead: 'triangle', bass: 'root', drums: 'light', rhy: 'calm', seed: 37,
               sec: { A: [1, 6, 4, 5, 1, 6, 2, 5], B: [4, 1, 4, 1, 2, 5, 1, 1], C: [6, 3, 4, 1, 2, 4, 5, 5] }, form: 'Aq Aa B Aha Cn B Aa' },
    harvest: { bpm: 144, root: 60, sc: 'maj', lead: 'square', bass: 'oct', drums: 'four', rhy: 'busy', seed: 41,
               sec: { A: [1, 5, 6, 4, 1, 5, 4, 5], B: [4, 4, 5, 5, 3, 6, 2, 5], C: [6, 4, 1, 5, 6, 4, 2, 5] }, form: 'A A B Ah Cq Ba Au Ah' },
    drive:   { bpm: 168, root: 57, sc: 'min', lead: 'square', bass: 'oct', drums: 'rock', rhy: 'punch', seed: 53, stac: 0.55,
               sec: { A: [1, 1, 6, 6, 7, 7, 5, 5], B: [4, 4, 1, 1, 6, 6, 7, 7], C: [6, 7, 1, 1, 6, 7, 5, 5] }, form: 'A A B Ah Cq Bu Ah Au' },
    bale:    { bpm: 152, root: 62, sc: 'maj', lead: 'square', bass: 'oom', drums: 'gallop', rhy: 'busy', seed: 67, stac: 0.7,
               sec: { A: [1, 1, 4, 1, 1, 1, 5, 5], B: [4, 4, 1, 1, 2, 5, 1, 1], C: [5, 4, 1, 6, 2, 5, 1, 1] }, form: 'A Ah B A Cq Ba Au' },
    pay:     { bpm: 124, root: 58, sc: 'maj', lead: 'square', bass: 'oct', drums: 'four', rhy: 'mid', seed: 71,
               sec: { A: [1, 4, 5, 1, 6, 4, 5, 1], B: [4, 5, 3, 6, 4, 5, 1, 1] }, form: 'A B Ah Ba' },
    shop:    { bpm: 108, root: 63, sc: 'maj', lead: 'triangle', bass: 'walk', drums: 'light', rhy: 'calm', seed: 83,
               sec: { A: [1, 6, 2, 5, 1, 6, 2, 5], B: [4, 4, 3, 6, 2, 2, 5, 5], C: [6, 2, 5, 1, 4, 4, 5, 5] }, form: 'A Ba A Cq Ah' },
  };
  const rngOf = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // Melodie für einen Teil (64 Achtel = 8 Takte): Motiv, Sequenz, Wiederholung, Schluss
  function makeMelody(tr, chords, rnd) {
    const sc = SCALE[tr.sc], chordAt = st => chords.length === 16 ? chords[st >> 2] : chords[st >> 3];
    const isCT = (i, deg) => { const m = ((i - (deg - 1)) % 7 + 7) % 7; return m === 0 || m === 2 || m === 4; };
    const nearCT = (i, deg) => { for (const d of [0, 1, -1, 2, -2, 3, -3]) if (isCT(i + d, deg)) return i + d; return i; };
    const pickR = () => RHY[tr.rhy][Math.floor(rnd() * RHY[tr.rhy].length)];
    const deltas = n => Array.from({ length: n }, () => { const r = rnd(); const m = r < 0.4 ? 1 : r < 0.68 ? 2 : r < 0.8 ? 0 : r < 0.93 ? 3 : 4; return rnd() < 0.5 ? m : -m; });
    const out = new Array(64).fill(null);
    let cur = 4;
    function phrase(st0, rhy, D, cad) {
      const on = []; for (let k = 0; k < 16; k++) if (rhy[k] === 'x') { let len = 1; while (k + len < 16 && rhy[k + len] === '-') len++; on.push([k, len]); }
      if (cad) {   // zum Grundton des letzten Akkords hinführen
        const deg = chordAt(st0 + 15); let tgt = deg - 1; while (tgt < cur - 3) tgt += 7; while (tgt > cur + 3) tgt -= 7;
        const dir = cur >= tgt ? 1 : -1;
        on.forEach(([k, len], j) => { out[st0 + k] = [tgt + dir * (on.length - 1 - j), len]; });
        cur = tgt; return;
      }
      on.forEach(([k, len], j) => {
        const deg = chordAt(st0 + k);
        if (j === 0) cur = nearCT(cur, deg);
        else {
          let d = D[j % D.length]; if (cur + d > 9 || cur + d < -2) d = -d; cur += d;
          if (k % 4 === 0) { const n = nearCT(cur, deg); if (Math.abs(n - cur) <= 1) cur = n; }
        }
        out[st0 + k] = [cur, len];
      });
    }
    const rA = pickR(), D1 = deltas(12), rB = rnd() < 0.5 ? rA : pickR(), D3 = D1.slice(); D3[D3.length - 1] = -D3[D3.length - 1]; D3[2] = -D3[2];
    phrase(0, rA, D1); phrase(16, rB, D1); phrase(32, rA, D3); phrase(48, CAD[tr.rhy], null, true);
    return out.map(n => n && [tr.root + 12 + Math.floor(n[0] / 7) * 12 + sc[((n[0] % 7) + 7) % 7], n[1], n[0]]);
  }
  // ganzes Stück vorberechnen: pro Achtel Melodie, zweite Stimme, Bass, Drums, Arpeggio
  function buildTrack(name) {
    const tr = TRACKS[name], sc = SCALE[tr.sc], rnd = rngOf(tr.seed), mel = {};
    const deg2m = (i, base) => base + Math.floor(i / 7) * 12 + sc[((i % 7) + 7) % 7];
    for (const k in tr.sec) mel[k] = tr.fixed && tr.fixed[k] ? tr.fixed[k].map(m => m ? [m, 1, null] : null) : makeMelody(tr, tr.sec[k], rnd);
    const steps = [];
    tr.form.split(' ').forEach(tok => {
      const S = tok[0], fl = tok.slice(1), ch = tr.sec[S], M = mel[S];
      const chordAt = st => ch.length === 16 ? ch[st >> 2] : ch[st >> 3];
      const up = fl.includes('u') && Math.max(...M.filter(Boolean).map(n => n[0])) <= 81 ? 12 : 0;   // Oktave höher nur, wenn es nicht zu schrill wird
      for (let st = 0; st < 64; st++) {
        const deg = chordAt(st), r = deg2m(deg - 1, tr.root - 12), bar = st & 7, beat = st % 8;
        const e = { lead: null, harm: null, bass: null, kick: 0, snare: 0, hat: 0, arp: null, stab: null };
        const n = M[st];
        if (n) { e.lead = [n[0] + up, n[1]]; if (fl.includes('h') && n[2] != null) e.harm = [deg2m(n[2] - 2, tr.root + 12), n[1]]; }
        if (fl.includes('a')) { const ix = [0, 2, 4, 2][st & 3]; e.arp = deg2m(deg - 1 + ix, tr.root + 12); }
        // Bass
        if (tr.bass === 'orig') e.bass = [[r, r + 12, r + 7, r + 12][st & 3], 1];
        else if (tr.bass === 'pump') e.bass = [st % 4 === 2 ? r + 12 : r, 1];
        else if (tr.bass === 'oct') e.bass = [st & 1 ? r + 12 : r, 1];
        else if (tr.bass === 'root') { if (st % 4 === 0) e.bass = [st % 8 === 0 ? r : r + 7, 4]; }
        else if (tr.bass === 'walk') { if (!(st & 1)) e.bass = [deg2m(deg - 1 + [0, 2, 4, 5][beat >> 1], tr.root - 12), 2]; }
        else if (tr.bass === 'oom') { if (st % 4 === 0) e.bass = [st % 8 === 0 ? r : r + 7, 2]; else if (st % 4 === 2) e.stab = [deg2m(deg + 1, tr.root), deg2m(deg + 3, tr.root)]; }
        // Drums
        const fill = st >= 60 && tr.drums !== 'light' && tr.drums !== 'orig';
        if (!fl.includes('n')) {
          const q = fl.includes('q');
          if (tr.drums === 'orig') { e.kick = st % 4 === 0; e.hat = st & 1; }
          else if (tr.drums === 'rock') { e.kick = beat === 0 || beat === 4 || (beat === 5 && !q); e.snare = !q && (beat === 2 || beat === 6 || fill); e.hat = 1; }
          else if (tr.drums === 'four') { e.kick = !(st & 1); e.snare = !q && (beat === 2 || beat === 6 || fill); e.hat = st & 1; }
          else if (tr.drums === 'gallop') { e.kick = beat === 0 || beat === 4; e.snare = !q && (beat === 2 || beat === 6 || fill); e.hat = beat !== 1 && beat !== 5 ? 1 : 0; }
          else if (tr.drums === 'light') { e.kick = beat === 0; e.rim = !q && beat === 4; e.hat = (st & 1) && !q ? 0.5 : 0; }
          if (q) e.hat = e.hat ? 0.5 : 0;
        }
        steps.push(e);
      }
    });
    return { tr, steps, STEP: 60 / tr.bpm / 2 };
  }
  function playStep(s, t) {
    const e = TR.steps[s], tr = TR.tr, ST = TR.STEP, tri = tr.lead === 'triangle';
    if (e.lead) tone(mf(e.lead[0]), ST * e.lead[1] * (tr.stac || 0.92), { at: t, type: tr.lead, vol: tri ? 0.34 : 0.15, hold: true, dest: musicGain });
    if (e.harm) tone(mf(e.harm[0]), ST * e.harm[1] * (tr.stac || 0.92), { at: t, type: tri ? 'triangle' : 'square', vol: tri ? 0.18 : 0.07, hold: true, dest: musicGain });
    if (e.arp) tone(mf(e.arp), ST * 0.7, { at: t, type: tri ? 'square' : 'triangle', vol: tri ? 0.04 : 0.16, dest: musicGain });
    if (e.bass) tone(mf(e.bass[0]), ST * e.bass[1] * 0.9, { at: t, type: 'triangle', vol: 0.5, hold: true, dest: musicGain });
    if (e.stab) e.stab.forEach(m => tone(mf(m), ST * 0.6, { at: t, type: 'square', vol: 0.05, dest: musicGain }));
    if (e.kick) tone(150, 0.12, { at: t, type: 'triangle', vol: 0.6, slide: 40, dest: musicGain });
    if (e.snare) { noise(0.09, { at: t, vol: 0.2, freq: 1800, q: 0.8, dest: musicGain }); tone(190, 0.05, { at: t, type: 'triangle', vol: 0.15, dest: musicGain }); }
    if (e.rim) noise(0.03, { at: t, vol: 0.1, freq: 3000, q: 4, dest: musicGain });
    if (e.hat) noise(0.03, { at: t, vol: 0.08 * e.hat, freq: 8000, type: 'highpass', dest: musicGain });
  }
  function sched() {
    if (!A || !musicOn || !TR) return;
    while (nextT < A.currentTime + 0.15) { playStep(step, nextT); nextT += TR.STEP; step = (step + 1) % TR.steps.length; }
  }
  const arp = (notes, gap, o = {}) => notes.forEach((n, i) => tone(mf(nm(n)), o.dur || 0.12, { when: (o.when || 0) + i * gap, vol: o.vol || 0.16, type: o.type, hold: o.hold }));
  return {
    init, get muted() { return muted; }, get musicOff() { return musicOff; },
    toggleMusic() { musicOff = !musicOff; localStorage.setItem('fahrm_music', musicOff ? '0' : '1'); if (musicGain) musicGain.gain.value = musicOff ? 0 : 0.32; },
    toggleMute() { muted = !muted; localStorage.setItem('fahrm_mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : 0.6; },
    // Stück wechseln (gleiches Stück läuft einfach weiter)
    startMusic(name = 'title') {
      if (!A || !TRACKS[name] || (musicOn && curTrack === name)) return;
      curTrack = name; TR = buildTrack(name); musicOn = true; step = 0; nextT = A.currentTime + 0.08;
      clearInterval(timer); timer = setInterval(sched, 25); sched();
    },
    get track() { return curTrack; }, trackInfo(name) { const b = buildTrack(name); const L = b.steps.filter(e => e.lead).map(e => e.lead[0]); return { steps: b.steps.length, sec: Math.round(b.steps.length * b.STEP), lo: Math.min(...L), hi: Math.max(...L), notes: L.length, bad: b.steps.filter(e => [e.lead, e.harm, e.bass].some(x => x && !isFinite(x[0]))).length, mel: L.slice(0, 24).join(" ") }; },
    stopMusic() { musicOn = false; clearInterval(timer); },
    ignition() {   // Anlasser orgelt, dann springt der Motor an
      if (!A) return;
      for (let i = 0; i < 6; i++) {
        noise(0.07, { when: i * 0.09, vol: 0.22, freq: 260, type: 'lowpass' });
        tone(58 + (i & 1) * 8, 0.07, { when: i * 0.09, type: 'square', vol: 0.09 });
      }
      noise(0.18, { when: 0.56, vol: 0.3, freq: 420, type: 'lowpass' });
      tone(45, 0.5, { when: 0.56, type: 'sawtooth', vol: 0.22, slide: 120 });
      tone(120, 0.45, { when: 1.02, type: 'sawtooth', vol: 0.14, slide: 55 });
    },
    engineStart() {
      if (!A || eng) return;
      const o = A.createOscillator(), lfo = A.createOscillator(), lg = A.createGain(), f = A.createBiquadFilter(), gn = A.createGain();
      o.type = 'sawtooth'; o.frequency.value = 46;
      lfo.frequency.value = 11; lg.gain.value = 5; lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 280;
      gn.gain.value = 0.0001; gn.gain.exponentialRampToValueAtTime(0.16, A.currentTime + 0.4);
      o.connect(f); f.connect(gn); gn.connect(sfxGain); o.start(); lfo.start();
      eng = { o, lfo, gn, f };
    },
    // Fahrgeräusch: Drehzahl, Brummen und Lautstärke folgen dem Tempo (0..1)
    engineSet(v) {
      if (!A || !eng) return;
      const now = A.currentTime, k = clamp(v, 0, 1.3);
      eng.o.frequency.setTargetAtTime(44 + 46 * k, now, 0.15);
      eng.lfo.frequency.setTargetAtTime(9 + 14 * k, now, 0.15);
      eng.f.frequency.setTargetAtTime(240 + 380 * k, now, 0.15);
      eng.gn.gain.setTargetAtTime(0.09 + 0.11 * k, now, 0.2);
      if (k > 0.2 && Math.random() < 0.04 * k) noise(0.05, { vol: 0.03 * k, freq: 180, type: 'lowpass' });   // Auspuff tuckert
    },
    // Motor aus: Drehzahl fällt, noch zwei, drei Tucker, dann Stille
    engineOff() {
      if (!A) return;
      tone(70, 0.6, { type: 'sawtooth', vol: 0.14, slide: 28 });
      [0.15, 0.32, 0.52].forEach((w, i) => noise(0.08, { when: w, vol: 0.2 - i * 0.05, freq: 220, type: 'lowpass' }));
      tone(1800, 0.05, { when: 0.75, vol: 0.05 });   // Schlüssel klickt
      this.engineStop();
    },
    clickSoft() { tone(880, 0.035, { vol: 0.09 }); tone(1320, 0.03, { when: 0.03, vol: 0.06 }); },
    hydraulic(up) { tone(up ? 140 : 220, 0.32, { type: 'sawtooth', vol: 0.06, slide: up ? 230 : 120 }); noise(0.3, { vol: 0.05, freq: 900, q: 3 }); },
    baleLoad() {   // Ballen plumpst auf den Hänger
      tone(85, 0.22, { type: 'triangle', vol: 0.45, slide: 40 });
      noise(0.2, { vol: 0.4, freq: 300, type: 'lowpass' });
      noise(0.12, { vol: 0.12, freq: 2600, q: 2, when: 0.03 });   // Stroh raschelt
      tone(60, 0.15, { type: 'square', vol: 0.08, when: 0.08 });
    },
    engineStop() {
      if (!A || !eng) return;
      const e = eng; eng = null;
      e.gn.gain.cancelScheduledValues(A.currentTime);
      e.gn.gain.setValueAtTime(e.gn.gain.value, A.currentTime);
      e.gn.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + 0.5);
      e.o.stop(A.currentTime + 0.55); e.lfo.stop(A.currentTime + 0.55);
    },
    snoreOn() {
      if (!A || snoreT) return;
      const z = () => { noise(1.4, { vol: 0.12, freq: 380, type: 'lowpass', swell: true }); tone(70, 1.2, { type: 'triangle', vol: 0.05, hold: true, when: 0.2 }); };
      z(); snoreT = setInterval(z, 2600);
    },
    snoreOff() { clearInterval(snoreT); snoreT = null; },
    suspend() { if (A && A.state === 'running') A.suspend(); },
    resume() { if (A && A.state === 'suspended') A.resume(); },
    // Effekte
    fanfare() { arp(['C5', 'E5', 'G5', 'C6', 'G5', 'C6'], 0.09, { vol: 0.15 }); },
    click() { tone(660, 0.05, { vol: 0.12 }); },
    horn() { [0, 0.3].forEach(w => { tone(392, 0.22, { when: w, vol: 0.1, hold: true }); tone(494, 0.22, { when: w, vol: 0.1, hold: true }); }); },
    rooster() {
      [[520, 760, 0.12], [700, 880, 0.14], [880, 1180, 0.18], [1180, 640, 0.42]].reduce((w, [a, b, d]) => {
        tone(a, d, { when: w, vol: 0.12, slide: b, hold: true }); return w + d + 0.02;
      }, 0.35);
    },
    harvest() { noise(0.035, { vol: 0.07, freq: rnd(2200, 3800), q: 1.5 }); },
    plow() { noise(0.06, { vol: 0.08, freq: rnd(300, 600), type: 'lowpass' }); },
    pling() { arp(['E6', 'B6'], 0.06, { vol: 0.12, dur: 0.1 }); },
    sow() { noise(0.07, { vol: 0.035, freq: 2600 }); },
    caw(z) { const f = z ? 330 : 560; tone(f, 0.11, { type: 'sawtooth', vol: 0.07, slide: f * 0.7 }); tone(f * 0.95, 0.13, { type: 'sawtooth', vol: 0.06, slide: f * 0.6, when: 0.17 }); if (z) noise(0.25, { vol: 0.03, freq: 700 }); },
    plop() { tone(260, 0.12, { type: 'triangle', vol: 0.3, slide: 620 }); noise(0.05, { vol: 0.05, freq: 1500 }); },
    buzz() { tone(110, 0.18, { type: 'sawtooth', vol: 0.12 }); },
    unloadBlip(p) { tone(300 + p * 900, 0.05, { vol: 0.08 }); },
    unloadDone() { tone(988, 0.07, { vol: 0.16 }); tone(1319, 0.28, { when: 0.07, vol: 0.16 }); },
    full() { [880, 660, 880].forEach((f, i) => tone(f, 0.12, { when: i * 0.15, vol: 0.15 })); },
    crush() {
      noise(0.05, { vol: 0.7, freq: 2600, type: 'bandpass', q: 0.7 });
      tone(150, 0.14, { type: 'triangle', vol: 0.45, slide: 45 });
      noise(0.12, { vol: 0.45, freq: 500, type: 'lowpass' });
      let w = 0.05;
      for (let k = 0; k < 9; k++) { w += rnd(0.025, 0.055); noise(rnd(0.025, 0.06), { when: w, vol: 0.38 * (1 - k / 11), freq: rnd(900, 2800), type: 'bandpass', q: 2.5 }); }
      noise(0.45, { when: 0.12, vol: 0.1, freq: 4200, type: 'highpass' });
    },
    stone() { noise(0.35, { vol: 0.6, freq: 700, type: 'lowpass' }); tone(220, 0.3, { vol: 0.25, slide: 40 }); },
    splat() {
      noise(0.07, { vol: 0.5, freq: 1800, type: 'bandpass', q: 2 });
      noise(0.28, { vol: 0.7, freq: 420, type: 'lowpass', when: 0.03 });
      tone(160, 0.22, { type: 'triangle', vol: 0.35, slide: 45, when: 0.02 });
      noise(0.12, { vol: 0.25, freq: 2600, type: 'bandpass', q: 3, when: 0.16 });
    },
    crash() { noise(0.4, { vol: 0.7, freq: 900, type: 'lowpass' }); tone(180, 0.25, { vol: 0.2, slide: 50 }); },
    bikeRev() {   // kurzes Hochdrehen mit Gangwechsel beim Überholen
      tone(110, 0.28, { type: 'sawtooth', slide: 260, vol: 0.05 }); tone(55, 0.28, { type: 'square', slide: 130, vol: 0.035 });
      tone(170, 0.32, { type: 'sawtooth', slide: 340, vol: 0.05, when: 0.3 }); tone(85, 0.32, { type: 'square', slide: 170, vol: 0.035, when: 0.3 });
    },
    wheelie() {   // Motor brüllt hoch, Vorderrad kommt hoch
      tone(120, 0.55, { type: 'sawtooth', slide: 480, vol: 0.06 }); tone(60, 0.55, { type: 'square', slide: 240, vol: 0.045 });
      tone(480, 0.7, { type: 'sawtooth', slide: 420, vol: 0.045, when: 0.55, hold: true }); tone(240, 0.7, { type: 'square', slide: 210, vol: 0.03, when: 0.55, hold: true });
      noise(0.35, { vol: 0.05, when: 0.05 });
    },
    bikeBy() { tone(140, 0.9, { type: 'sawtooth', slide: 320, vol: 0.05 }); tone(70, 0.9, { type: 'square', slide: 160, vol: 0.04 }); },
    groan() { tone(90, 0.7, { type: 'sawtooth', slide: 55, vol: 0.08 }); tone(97, 0.6, { type: 'square', slide: 60, vol: 0.04, when: 0.05 }); },
    gush() { noise(0.5, { vol: 0.18, freq: 500, type: 'lowpass' }); tone(70, 0.4, { type: 'triangle', slide: 40, vol: 0.2 }); },
    bikeBell() { tone(2100, 0.12, { vol: 0.06 }); tone(2100, 0.12, { vol: 0.05, when: 0.14 }); },
    carHorn(p = 1, len = 0.18, vol = 0.08) { tone(330 * p, len, { vol, hold: true }); tone(415 * p, len, { vol, hold: true }); },
    explode(v = 1) {   // Explosion: Knall, Grollen, Nachhall – v = Lautstärke (Entfernung)
      noise(0.12, { vol: 0.9 * v, freq: 2600, type: 'lowpass' }); noise(0.9, { vol: 0.75 * v, freq: 420, type: 'lowpass' });
      tone(120, 0.7, { type: 'triangle', vol: 0.4 * v, slide: 32 }); noise(1.6, { when: 0.15, vol: 0.2 * v, freq: 180, type: 'lowpass' });
    },
    crackle() { noise(0.05, { vol: 0.07, freq: rnd(2200, 4200), type: 'bandpass', q: 3 }); },
    sad() {   // trauriges Wah-wah-wah-waaah (absteigende Posaune)
      [[233, 0.34, 220], [220, 0.34, 207], [207, 0.34, 196], [196, 1.1, 138]].forEach(([f, d, to], i) => { const w = 0.55 + i * 0.4; tone(f, d, { when: w, type: 'sawtooth', vol: 0.13, slide: to, hold: true }); tone(f / 2, d, { when: w, type: 'triangle', vol: 0.16, slide: to / 2, hold: true }); });
    },
    heli(dur = 6.6) {   // Rotor-Knattern: blendet langsam ein, steht laut im Raum, blendet wieder aus
      const n = Math.floor(dur / 0.085);
      for (let i = 0; i < n; i++) {
        const p = i / n, e0 = Math.min(1, p / 0.38, (1 - p) / 0.3), env = e0 * e0 * (3 - 2 * e0), w = i * 0.085;
        noise(0.075, { when: w, vol: Math.max(0.004, 0.95 * env), freq: 240 + 160 * env, type: 'lowpass' });          // Schlag der Rotorblätter
        noise(0.04, { when: w + 0.01, vol: Math.max(0.003, 0.35 * env), freq: 1800, type: 'bandpass', q: 1.2 });     // scharfes Klatschen obendrauf
        tone(58, 0.085, { when: w, type: 'triangle', vol: Math.max(0.003, 0.38 * env) });                            // Wummern im Bass
        if (i % 2 === 0) tone(116, 0.08, { when: w, type: 'sawtooth', vol: Math.max(0.002, 0.07 * env) });
      }
      noise(dur, { vol: 0.3, freq: 900, type: 'bandpass', q: 0.5, swell: true });    // Turbinenrauschen, schwillt an und ab
      noise(dur, { vol: 0.12, freq: 3200, type: 'bandpass', q: 0.8, swell: true });
    },
    boom() { noise(0.9, { vol: 0.9, freq: 500, type: 'lowpass' }); tone(160, 0.8, { vol: 0.3, slide: 30 }); },
    pick() { noise(0.05, { vol: 0.3, freq: 2400, type: 'bandpass', q: 2 }); tone(520, 0.08, { type: 'square', vol: 0.08, slide: 780 }); },
    baleDrop() { tone(95, 0.18, { type: 'triangle', vol: 0.4, slide: 45 }); noise(0.15, { vol: 0.35, freq: 350, type: 'lowpass' }); },
    clink(p) {   // Münze fällt ins Portemonnaie, wird mit der Zeit höher
      if (!A) return;
      const f = (1300 + p * 1100) * (0.97 + Math.random() * 0.06);
      tone(f, 0.04, { type: 'square', vol: 0.07 });
      tone(f * 1.5, 0.1, { type: 'square', vol: 0.06, when: 0.035 });
      tone(f * 2.76, 0.18, { type: 'triangle', vol: 0.05, when: 0.01 });
      noise(0.03, { vol: 0.1, freq: 7000, type: 'highpass' });
    },
    kaching() {   // Kasse klingelt
      if (!A) return;
      tone(110, 0.09, { type: 'square', vol: 0.22, slide: 60 });
      noise(0.1, { vol: 0.35, freq: 3200, type: 'bandpass', q: 1.5, when: 0.05 });
      tone(2637, 0.9, { type: 'triangle', vol: 0.16, when: 0.08 });
      tone(3951, 0.7, { type: 'triangle', vol: 0.08, when: 0.1 });
      arp(['C6', 'E6', 'G6', 'C7', 'E7', 'G7'], 0.055, { vol: 0.1, when: 0.18 });
      arp(['C5', 'G5', 'C6'], 0.12, { vol: 0.12, when: 0.5, dur: 0.3, hold: true });
    },
    coin() { tone(988, 0.05, { vol: 0.1 }); tone(1319, 0.12, { when: 0.05, vol: 0.1 }); },
    buy() { arp(['C6', 'E6', 'G6', 'C7'], 0.06, { vol: 0.12 }); },
    tick(last) { tone(last ? 1600 : 1100, 0.07, { vol: 0.13 }); },
    over() {
      arp(['G5', 'E5', 'C5'], 0.16, { vol: 0.18, dur: 0.16 });
      ['C5', 'E5', 'G5', 'C6'].forEach(n => tone(mf(nm(n)), 0.8, { when: 0.5, vol: 0.1, hold: true }));
    },
    night() { arp(['E5', 'C5', 'G4', 'C4'], 0.12, { when: 0.9, type: 'triangle', vol: 0.15, hold: true, dur: 0.5 }); }
  };
})();

// ---------- App: Installieren, Vollbild, Bildschirm an ----------
const App = (() => {
  let deferred = null, wake = null, wantInstall = false, wantFull = false;
  const isApp = () => matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const touch = matchMedia('(pointer: coarse)').matches;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  addEventListener('appinstalled', () => { deferred = null; });
  return {
    get offer() { return isApp() ? null : deferred ? 'button' : 'help'; },
    get helpLines() {
      if (isIOS) return ['IN SAFARI ÖFFNEN,', 'UNTEN AUF  TEILEN  TIPPEN,', 'DANN  ZUM HOME-BILDSCHIRM'];
      if (touch) return ['IN CHROME OBEN RECHTS', 'AUF DIE 3 PUNKTE TIPPEN,', 'DANN  APP INSTALLIEREN', 'ODER  ZUM STARTBILDSCHIRM'];
      return ['IN CHROME ODER EDGE', 'RECHTS IN DER ADRESSLEISTE', 'AUF DAS INSTALLIEREN-SYMBOL', 'KLICKEN (BILDSCHIRM MIT PFEIL)'];
    },
    requestInstall() { wantInstall = true; },
    requestFullscreen() { if (touch && !isApp()) wantFull = true; },
    flush() {
      if (wantInstall && deferred) { const d = deferred; deferred = null; d.prompt(); d.userChoice.catch(() => {}); }
      if (wantFull && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {});
        }).catch(() => {});
      }
      wantInstall = wantFull = false;
    },
    async wakeOn() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} },
    wakeOff() { if (wake) { wake.release().catch(() => {}); wake = null; } }
  };
})();
const vibrate = p => { try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(p); } catch (e) {} };

// ---------- Feld: Kacheln für Erde / Acker / Pflänzchen / Weizen / Stoppeln ----------
function makeTiles(gen) {
  const arr = [];
  for (let v = 0; v < 6; v++) {
    const c = mkCanvas(CELL, CELL), s = c.getContext('2d');
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { s.fillStyle = gen(x, y, Math.random(), v); s.fillRect(x, y, 1, 1); }
    arr.push(c);
  }
  return arr;
}
const plowCol = (y, n) => (y % 4) < 2 ? (n < 0.3 ? '#8a6a40' : '#76583a') : (n < 0.5 ? '#4e3820' : '#5a4226');
const TILES = [];
TILES[EARTH] = makeTiles((x, y, n) => n < 0.06 ? '#a08a6a' : n < 0.3 ? '#6b4e2c' : n < 0.78 ? '#7a5a34' : '#86663c');
TILES[PLOWED] = makeTiles((x, y, n) => plowCol(y, n));
TILES[SPROUT] = makeTiles((x, y, n, v) => {
  const col = (x + v) % 4 === 1;
  if (col && y % 4 === 0) return n < 0.5 ? '#9fe08a' : '#5cc24e';
  if (col && y % 4 === 1) return n < 0.6 ? '#2f8a3a' : '#5cc24e';
  return plowCol(y, n);
});
TILES[WHEAT] = makeTiles((x, y, n) => (x % 3 === 0 && ((y + ((x / 3) | 0) * 2) & 3) < 2 && n < 0.7) ? '#f4d777' : n < 0.12 ? '#b8872c' : n < 0.55 ? '#d9a93e' : '#e6bb4e');
TILES[BLIGHT] = makeTiles((x, y, n, v) => {   // rötlich-schwarz verseuchte Saat
  const col = (x + v) % 4 === 1;
  if (col && y % 4 === 0) return n < 0.5 ? '#8a1c14' : '#4a0c08';
  if (col && y % 4 === 1) return n < 0.6 ? '#2a0806' : '#6a1410';
  return (y % 4) < 2 ? (n < 0.4 ? '#4a2018' : '#3a1812') : (n < 0.5 ? '#22100c' : '#2c140e');
});
TILES[SICK] = makeTiles((x, y, n) => (x % 3 === 0 && ((y + ((x / 3) | 0) * 2) & 3) < 2 && n < 0.6) ? (n < 0.3 ? '#8a9a42' : '#b0482a')   // krankes Korn: grünlich-braun-rot, fleckig, faulig
  : n < 0.18 ? '#4a2e18' : n < 0.42 ? '#76552c' : n < 0.62 ? '#6a7432' : n < 0.84 ? '#843420' : '#5e6a2a');
TILES[BALED] = makeTiles((x, y, n) => (y % 3 === 0) ? (n < 0.5 ? '#b49658' : '#9c804c') : (n < 0.3 ? '#74582f' : n < 0.75 ? '#866a40' : '#927448'));
TILES[STUBBLE] = makeTiles((x, y, n) => (y % 3 === 0) ? (n < 0.5 ? '#d6bd78' : '#c2a463') : (n < 0.22 ? '#8c6e3e' : n < 0.7 ? '#ad8f55' : '#b89a5c'));

let field = null, fg = null;
const BARN_GAP = 110;   // Abstand Scheune – Feld
// Scheune wächst mit den Breiten-Upgrades (Mähwerk, Pflug, Saat) in vier Stufen, damit die breiteste Maschine gut hineinpasst
function barnWidth() {
  const st = Math.max(save.up.maehwerk || 0, save.up.grubber || 0, save.up.samen || 0);
  if (!st) return 56;
  return Math.max(2 * (13 + 6 * st), 2 * (15 + 6 * st), (6 + 2 * st) * CELL) + 10;
}
function setFieldSize(lv) {
  BARN.w = barnWidth();
  // Feld wächst deutlich; Höhe = ganze Zahl von Säbahnen, damit die Sämaschine genau passt
  const u = sowUnits(), c = 16 + 10 * lv, r = Math.max(2, Math.round((24 + 14 * lv) / u)) * u;
  if (field && c === COLS && r === ROWS && field.apocK === apoc()) return;
  COLS = c; ROWS = r; FW = COLS * CELL; FH = ROWS * CELL; W = FW + MARGIN * 2; H = FH + MARGIN * 2 + BARN_GAP;
  BARN.x = MARGIN + FW / 2; BARN.top = MARGIN + FH + 16 + BARN_GAP;
  field = mkCanvas(W, H); fg = field.getContext('2d');
  buildBase();
}
function buildBase() {   // Wiese + Feldweg
  const img = fg.createImageData(W, H), d = img.data;
  const zk = apoc(), sick = ['#7a7438', '#8a8044', '#5e5a2c', '#948a4c'];
  const grass = ['#4a8a2e', '#57993a', '#3f7a28', '#66a845'].map((c, i) => hex(mixHex(c, sick[i], zk)));
  field.apocK = zk;
  const dirt = ['#8a6a3a', '#9c7b46', '#74582f'].map(hex);
  const fl = [hex('#f4f4e8'), hex('#f2d34a'), hex('#e0603a')];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = hash(x, y);
    const nearF = x >= MARGIN - 5 && x < MARGIN + FW + 5 && y >= MARGIN - 5 && y < MARGIN + FH + 5;
    const path = Math.abs(x - BARN.x) < 13 + (hash(y, 7) < 0.3 ? 1 : 0) && y >= MARGIN + FH && y < BARN.top + 10;
    const c = nearF || path ? dirt[n < 0.6 ? 0 : n < 0.85 ? 1 : 2]
      : n < 0.003 ? fl[0] : n < 0.006 ? fl[1] : n < 0.008 ? fl[2] : grass[n < 0.5 ? 0 : n < 0.78 ? 1 : n < 0.95 ? 2 : 3];
    const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  fg.putImageData(img, 0, 0);
  if (zk > 0) for (let k = 0; k < W * H * zk / 900; k++) {   // vertrocknete Stellen und ein paar Blutflecken
    const x = (hash(k, 91) * W) | 0, y = (hash(k, 92) * H) | 0;
    if (x > MARGIN - 8 && x < MARGIN + FW + 8 && y > MARGIN - 8 && y < MARGIN + FH + 8) continue;
    fg.fillStyle = hash(k, 93) < 0.15 * zk ? '#6a1010' : hash(k, 94) < 0.5 ? '#6a5a30' : '#5a5028';
    fg.fillRect(x, y, 2 + ((hash(k, 95) * 3) | 0), 1 + ((hash(k, 96) * 2) | 0));
  }
}

// ---------- Woche ----------
let wk = null;   // aktuelle Woche: Feldzustand, Steine, Samen, Ernte …
function makeStones(n) {
  const out = []; let tries = 0;
  while (out.length < n && tries++ < 3000) {
    const s = { x: rnd(MARGIN + 14, MARGIN + FW - 14), y: rnd(MARGIN + 14, MARGIN + FH - 14), sz: 0 };
    const r = Math.random(); s.sz = r < 0.5 ? 1 : r < 0.85 ? 2 : 3;
    if (Math.abs(s.x - BARN.x) < 30 && s.y > MARGIN + FH - 70) continue;
    if (out.some(o => Math.hypot(o.x - s.x, o.y - s.y) < 30)) continue;
    out.push(s);
  }
  return out;
}
function newWeek() {
  setFieldSize(save.up.feld);
  const old = (save.stones || []).filter(o => o.x > MARGIN + 6 && o.x < MARGIN + FW - 6 && o.y > MARGIN + 6 && o.y < MARGIN + FH - 6 && !(Math.abs(o.x - BARN.x) < 30 && o.y > MARGIN + FH - 70))
    .map(o => ({ x: o.x, y: o.y, sz: stoneSz(o) }));
  const fresh = makeStones(Math.round(COLS * ROWS / 45) + Math.min(10, (save.week - 1) * 2)).filter(n => !old.some(o => Math.hypot(o.x - n.x, o.y - n.y) < 24));
  wk = { cells: new Uint8Array(COLS * ROWS), stones: old.concat(fresh),
         seeds: 0, stonesCollected: 0, harvest: 0, delivered: 0, crush: 4 * (save.up.brecher || 0), trailersLeft: trailerCount(), trailersStart: trailerCount(), earned: 0 };
}
function demoWeek() { setFieldSize(save.up.feld); wk = { cells: new Uint8Array(COLS * ROWS).fill(WHEAT), stones: [], seeds: 0, harvest: 0 }; }
const cellCount = st => wk.cells.reduce((a, v) => a + (v === st ? 1 : 0), 0);

// krankes Korn: Körper in der Mitte, dazu 5–8 gebogene Arme, die nach außen dünner werden
// Oktopus-Form der Krankheit als Zellliste, von innen nach außen sortiert (Körper zuerst, dann wachsen alle Arme gleichzeitig)
function octoCells(x, y) {
  const best = new Map(), put = (i, o) => { if (!best.has(i) || best.get(i) > o) best.set(i, o); };
  const near = (cx, cy, rad, o) => { const c0 = Math.floor((cx - rad - MARGIN) / CELL), c1 = Math.floor((cx + rad - MARGIN) / CELL), r0 = Math.floor((cy - rad - MARGIN) / CELL), r1 = Math.floor((cy + rad - MARGIN) / CELL);
    for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++) { const d = Math.hypot(MARGIN + c * CELL + 4 - cx, MARGIN + r * CELL + 4 - cy); if (d <= rad) put(r * COLS + c, o(d)); } };
  near(x, y, 13, d => 0.25 * d / 13);
  const n = 5 + ((Math.random() * 4) | 0), a0 = rnd(0, Math.PI * 2);
  for (let k = 0; k < n; k++) {
    let a = a0 + k * Math.PI * 2 / n + rnd(-0.3, 0.3), px = x + Math.cos(a) * 9, py = y + Math.sin(a) * 9;
    const len = rnd(26, 50), bend = rnd(-1, 1) * 0.09, wig = rnd(0, 6);
    for (let d = 0; d < len; d += 3) {
      a += bend + Math.sin(d * 0.18 + wig) * 0.08;   // Arm kringelt sich
      px += Math.cos(a) * 3; py += Math.sin(a) * 3;
      near(px, py, Math.max(4.5, 9 * (1 - d / len)), () => 0.25 + 0.75 * d / 50);
    }
  }
  return [...best.entries()].sort((p, q) => p[1] - q[1]).map(e => e[0]);
}
function sickOctopus(x, y) { for (const i of octoCells(x, y)) if (wk.cells[i] === WHEAT) { wk.cells[i] = SICK; drawCell(i % COLS, (i / COLS) | 0); } }
// Sätag: die Verseuchung kriecht nach und nach in Oktopus-Form über die Saat
function newBlight(x, y) {
  const b = { x: Math.round(x), y: Math.round(y), cells: octoCells(x, y), shown: 0, t: 0, dur: clamp(time * 0.8, 8, 35) };
  (wk.blight || (wk.blight = [])).push(b);
  b.shown = 0; while (b.shown < b.cells.length && b.shown < 6) blightCell(b.cells[b.shown++]);   // gleich unter dem Zombie
}
function blightCell(i) { if (wk.cells[i] === SPROUT || wk.cells[i] === PLOWED) { wk.cells[i] = BLIGHT; drawCell(i % COLS, (i / COLS) | 0); return true; } return false; }
function spreadBlight(dt) {
  for (const b of wk.blight || []) {
    if (Array.isArray(b) || b.shown >= b.cells.length) continue;
    b.t += dt;
    const n = Math.floor(b.cells.length * Math.min(1, b.t / b.dur));
    while (b.shown < n) { const i = b.cells[b.shown++]; if (blightCell(i) && Math.random() < 0.3) parts.push({ x: MARGIN + (i % COLS) * CELL + 4, y: MARGIN + ((i / COLS) | 0) * CELL + 4, vx: rnd(-4, 4), vy: rnd(-8, -2), life: 0.5, col: pick(['#4a0c08', '#6a7432', '#2a0806']) }); }
  }
}
function cellsAround(x, y, rad, fn) {
  const c0 = Math.floor((x - rad - MARGIN) / CELL), c1 = Math.floor((x + rad - MARGIN) / CELL), r0 = Math.floor((y - rad - MARGIN) / CELL), r1 = Math.floor((y + rad - MARGIN) / CELL);
  for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++)
    if (Math.hypot(MARGIN + c * CELL + 4 - x, MARGIN + r * CELL + 4 - y) <= rad) { const i = r * COLS + c, v = wk.cells[i]; fn(i); if (wk.cells[i] !== v) drawCell(c, r); }
}
function drawCell(c, r) { const tl = TILES[wk.cells[r * COLS + c]]; fg.drawImage(tl[(hash(c, r) * 6) | 0], MARGIN + c * CELL, MARGIN + r * CELL); }
function drawField() { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) drawCell(c, r); }
function cellAt(wx, wy) {
  const c = Math.floor((wx - MARGIN) / CELL), r = Math.floor((wy - MARGIN) / CELL);
  return (c < 0 || r < 0 || c >= COLS || r >= ROWS) ? -1 : r * COLS + c;
}
function workCell(wx, wy, from, to) {
  const i = cellAt(wx, wy);
  if (i < 0 || wk.cells[i] !== from) return 0;
  wk.cells[i] = to; drawCell(i % COLS, (i / COLS) | 0);
  return 1;
}

// ---------- Sprites (vorgerendert, 32 Richtungen) ----------
function rotateSprite(src, theta, sdIn) {
  const sd = sdIn || src.getContext('2d').getImageData(0, 0, SPR, SPR).data;
  const out = mkCanvas(RSPR, RSPR), sh = mkCanvas(RSPR, RSPR);
  const oc = out.getContext('2d'), shc = sh.getContext('2d');
  const img = oc.createImageData(RSPR, RSPR), d = img.data, simg = shc.createImageData(RSPR, RSPR), sdd = simg.data;
  const cs = Math.cos(theta), sn = Math.sin(theta), h = RSPR / 2;
  for (let y = 0; y < RSPR; y++) for (let x = 0; x < RSPR; x++) {
    const dx = x + 0.5 - h, dy = y + 0.5 - h;
    const sx = Math.floor(cs * dx + sn * dy + SPR / 2), sy = Math.floor(-sn * dx + cs * dy + SPR / 2);
    if (sx < 0 || sy < 0 || sx >= SPR || sy >= SPR) continue;
    const si = (sy * SPR + sx) * 4;
    if (sd[si + 3] === 0) continue;
    const di = (y * RSPR + x) * 4;
    d[di] = sd[si]; d[di + 1] = sd[si + 1]; d[di + 2] = sd[si + 2]; d[di + 3] = 255; sdd[di + 3] = 80;
  }
  oc.putImageData(img, 0, 0); shc.putImageData(simg, 0, 0);
  return { spr: out, sh };
}
const WHEEL_FRAMES = 3;
const tread = (y, wf) => ((y + wf) % 3 + 3) % 3 === 0 ? PAL.tireHi : PAL.tire;
// Rad (x, y, w, h) mit Profil, um seine Mitte um ang gedreht (gelenkte Räder)
function wheelPx(R, x, y, w, h, ang, wf) {
  if (!ang) { R(x, y, w, h, PAL.out); for (let yy = y + 1; yy < y + h - 1; yy++) R(x + 1, yy, w - 2, 1, tread(yy, wf)); return; }
  const cx = x + w / 2, cy = y + h / 2, c = Math.cos(ang), sn = Math.sin(ang), rr = Math.ceil(Math.hypot(w, h) / 2) + 1;
  for (let py = Math.floor(cy - rr); py < cy + rr; py++) for (let px = Math.floor(cx - rr); px < cx + rr; px++) {
    const dx = px + 0.5 - cx, dy = py + 0.5 - cy, u = c * dx + sn * dy, v = -sn * dx + c * dy;
    if (Math.abs(u) > w / 2 || Math.abs(v) > h / 2) continue;
    R(px, py, 1, 1, Math.abs(u) < w / 2 - 1 && Math.abs(v) < h / 2 - 1 ? tread(Math.floor(v + cy), wf) : PAL.out);
  }
}
const STEER_ANG = 0.24;   // Radeinschlag pro Lenkstufe (-2 … 2)
// stufenlos drehen: 256 Richtungen, gedrehte Bilder werden erst bei Bedarf erzeugt und zwischengespeichert
const ROT_FINE = 256, BASES = {}, ROTC = new Map();
function rotFine(key, build, a) {
  let i = Math.round((a + Math.PI / 2) / (Math.PI * 2) * ROT_FINE) % ROT_FINE; if (i < 0) i += ROT_FINE;
  const k = key + '@' + i; let r = ROTC.get(k);
  if (r) { ROTC.delete(k); ROTC.set(k, r); return r; }
  let b = BASES[key]; if (!b) { const c = build(); b = BASES[key] = c.getContext('2d').getImageData(0, 0, SPR, SPR).data; }
  r = rotateSprite(null, i * Math.PI * 2 / ROT_FINE, b);
  ROTC.set(k, r); if (ROTC.size > 110) ROTC.delete(ROTC.keys().next().value);
  return r;
}
// Lenkeinschlag fürs Bild aus der tatsächlichen Drehung ableiten (geglättet)
function steerVis(o, a) {
  let da = a - (o.la ?? a); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; o.la = a;
  const want = clamp(da / Math.max(0.001, dtLast) / TURN, -1, 1);
  o.steerV = (o.steerV || 0) + (want - (o.steerV || 0)) * Math.min(1, dtLast * 8);
  return clamp(Math.round(o.steerV * 2.4), -2, 2);
}
const rotSet = base => Array.from({ length: ROT_STEPS }, (_, i) => rotateSprite(base, i * Math.PI * 2 / ROT_STEPS));
// Blut am eigenen Fahrzeug: jeden Tag sauber, mit jedem Umgefahrenen (Zombie, Mensch, Tier, Radfahrer) blutiger
let gore = 0;
const addGore = () => { gore++; };
const goreLv = (n = gore) => n >= 14 ? 4 : n >= 8 ? 3 : n >= 4 ? 2 : n >= 1 ? 1 : 0;
function goreify(c, lv) {
  if (!lv) return c;
  const x2 = c.getContext('2d'), im = x2.getImageData(0, 0, SPR, SPR), d = im.data, H = SPR / 2;
  const base = [0, 0.05, 0.11, 0.19, 0.3][lv], cols = [[106, 12, 12], [150, 20, 20], [180, 28, 28], [120, 16, 16]];
  for (let by = 0; by < SPR; by += 2) for (let bx = 0; bx < SPR; bx += 2) {
    const front = clamp((H - by) / 14, 0, 1.6);   // vorne (oben im Sprite) bekommt am meisten ab
    if (hash(bx * 7 + 3, by * 5 + 1) >= base * (0.6 + front)) continue;
    const col = cols[(hash(bx, by * 3) * 4) | 0], drip = lv >= 3 && hash(by, bx) < 0.3 ? 3 : 0;
    for (let yy = by; yy < Math.min(SPR, by + 2 + drip); yy++) for (let xx = bx; xx < bx + (yy >= by + 2 ? 1 : 2); xx++) {
      const i = (yy * SPR + xx) * 4; if (d[i + 3] < 200) continue;
      const lum = d[i] + d[i + 1] + d[i + 2]; if (lum < 90) continue;   // Umrisslinie bleibt dunkel
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
    }
  }
  x2.putImageData(im, 0, 0); return c;
}
function sprCanvas(draw) { const c = mkCanvas(SPR, SPR), s = c.getContext('2d'); draw((x, y, w, h, col) => { s.fillStyle = col; s.fillRect(x + SPR / 2, y + SPR / 2, w, h); }); return c; }

function buildCombine(reelFrame, augerOut, hh, wf = 0, st = 0, blood = 0) {
  return sprCanvas(R => {
    if (augerOut) { R(-31, -4, 22, 4, PAL.out); R(-30, -3, 20, 2, PAL.metal); R(-30, -3, 20, 1, PAL.white); R(-31, -5, 3, 6, PAL.out); R(-30, -4, 1, 4, PAL.metalDk); }
    else { R(-13, -3, 3, 18, PAL.out); R(-12, -2, 1, 16, PAL.metal); }
    wheelPx(R, -13, 7, 4, 8, -st * STEER_ANG, wf); wheelPx(R, 9, 7, 4, 8, -st * STEER_ANG, wf);   // Hinterachse lenkt (gegenläufig)
    R(-15, -17, 6, 12, PAL.out); R(9, -17, 6, 12, PAL.out);
    for (let y = -16; y < -6; y++) { const c = tread(y, wf); R(-14, y, 4, 1, c); R(10, y, 4, 1, c); }
    R(-10, -17, 20, 33, PAL.out); R(-9, -16, 18, 31, PAL.g1);
    R(-9, -16, 1, 31, PAL.g2); R(-9, -16, 18, 1, PAL.g2); R(8, -16, 1, 31, PAL.g3); R(-9, 14, 18, 1, PAL.g3);
    R(-7, -6, 14, 13, PAL.out); R(-6, -5, 12, 11, PAL.g3); R(-5, -4, 10, 9, blood ? '#8a1010' : PAL.grain);
    R(-4, -3, 3, 2, blood ? '#d02a2a' : PAL.grainHi); R(1, 0, 2, 1, blood ? '#d02a2a' : PAL.grainHi); R(-2, 2, 2, 1, blood ? '#5a0808' : PAL.grainHi);
    if (blood) { R(-9, -12, 2, 5, '#8a1010'); R(6, -3, 3, 2, '#b41c1c'); R(-3, 8, 4, 1, '#8a1010'); R(7, 10, 1, 3, '#6a0c0c'); }
    for (let y = 9; y < 14; y++) R(-6, y, 12, 1, (y & 1) ? PAL.out : PAL.g3);
    R(4, 7, 2, 2, PAL.out);
    R(-7, -17, 14, 10, PAL.out); R(-6, -16, 12, 8, PAL.white); R(-5, -16, 10, 4, PAL.glass); R(-5, -16, 4, 1, PAL.glassHi);
    R(-5, -20, 10, 4, PAL.out); R(-4, -19, 8, 2, PAL.g3);
    R(-hh - 1, -29, 2 * hh + 2, 11, PAL.out); R(-hh, -28, 2 * hh, 9, PAL.g3); R(-hh, -20, 2 * hh, 1, PAL.g1);
    if (blood) for (let x = -hh + 1; x < hh - 1; x += 3) R(x, -22 - ((x * 7) & 3), 2, 2 + ((x * 5) & 1), '#a01010');
    R(-hh - 1, -31, 2, 2, PAL.metal); R(hh - 1, -31, 2, 2, PAL.metal);
    for (let x = -hh; x < hh; x += 2) R(x, -29, 1, 1, PAL.metal);
    const o = reelFrame ? 2 : 0;
    for (const yy of [-27 + o, -23 + o]) { R(-hh + 2, yy, 2 * hh - 4, 1, PAL.y1); R(-hh + 2, yy + 1, 2 * hh - 4, 1, PAL.y2); }
    R(-hh, -27, 1, 6, PAL.g1); R(hh - 1, -27, 1, 6, PAL.g1);
  });
}
// Strohballen von oben: Halme längs, zwei Schnüre quer, Licht von links oben (rot = Zombie drin)
function balePx(R, x0, y0, w, h, red, sd = 0) {
  const vert = h > w, C = red ? ['#a82020', '#d2463a', '#f0705c', '#7e1414', '#4a0a0a'] : ['#e0b94e', '#f3d877', '#fff2ac', '#c0983a', '#8a6626'];
  R(x0 - 1, y0 - 1, w + 2, h + 2, PAL.out); R(x0, y0, w, h, C[0]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {   // kurze Halm-Striche in Längsrichtung
    const r = vert ? hash(i * 5 + sd + 1, (j >> 1) * 7 + i) : hash((i >> 1) * 3 + sd + j, j * 5 + 11);
    if (r < 0.24) R(x0 + i, y0 + j, 1, 1, C[1]); else if (r > 0.8) R(x0 + i, y0 + j, 1, 1, C[3]);
  }
  R(x0, y0, w, 1, C[2]); R(x0, y0 + 1, 1, h - 1, C[1]); R(x0, y0 + h - 1, w, 1, C[3]); R(x0 + w - 1, y0 + 1, 1, h - 1, C[3]);
  for (const k of [0.3, 0.7]) {
    if (vert) { const yy = y0 + Math.round(h * k) - 1; R(x0, yy, w, 1, C[4]); R(x0, yy + 1, w, 1, C[3]); R(x0, yy, 1, 1, C[3]); }
    else { const xx = x0 + Math.round(w * k) - 1; R(xx, y0, 1, h, C[4]); R(xx + 1, y0 + 1, 1, h - 1, C[3]); R(xx, y0, 1, 1, C[3]); }
  }
}
const BALE_CV = {};
function baleCv(w, h, red) { const k = w + '_' + h + (red ? 'r' : ''); if (!BALE_CV[k]) { const c = mkCanvas(w + 2, h + 2), x = c.getContext('2d'); balePx((a, b, ww, hh, col) => { x.fillStyle = col; x.fillRect(a, b, ww, hh); }, 1, 1, w, h, red); BALE_CV[k] = c; } return BALE_CV[k]; }
// aufgespießter Ballen vorne am Frontlader; wird erst nach dem Blut aufs Fahrzeug gemalt, damit er sauber bleibt
function loaderBalePx(R, rd) { balePx(R, -6, -44, 12, 10, rd); R(-6, -33, 1, 2, PAL.metal); R(5, -33, 1, 2, PAL.metal); }
function buildTractor(impl, w, wf = 0, st = 0, bl = 0) {
  return sprCanvas(R => {
    if (impl === 'plow') {
      R(-1, 7, 2, 6, PAL.out);
      const sk = x => Math.round(x * PLOW_SKEW);   // Pflug hängt schräg hinter dem Trecker
      for (let x = -w - 1; x <= w; x++) R(x, 12 + sk(x), 1, 4, PAL.out);
      for (let x = -w; x < w; x++) R(x, 13 + sk(x), 1, 2, PAL.metal);
      for (let x = -w; x <= w - 5; x += 8) { const y = 16 + sk(x + 2) + (((x + w) / 8) | 0) % 2 * 2; R(x - 1, y - 1, 7, 7, PAL.out); R(x, y, 5, 5, PAL.metalDk); R(x, y, 5, 1, PAL.metal); R(x + 1, y + 4, 4, 1, '#5a4226');
        if (bl) { const o = ((x + w) / 8 | 0) % 3; R(x + o, y + 3, bl > 1 ? 3 : 2, 1, '#8a1414'); if (bl > 1) { R(x + o + 1, y + 2, 1, 1, '#c02020'); R(x + o + 1, y + 5, 1, 2, '#7a1010'); } } }   // nach Zombie: Pflugkörper blutverschmiert
      if (bl) for (let x = -w; x < w; x++) if (hash(x, 7) < (bl > 1 ? 0.5 : 0.25)) R(x, 13 + sk(x) + (hash(x, 3) < 0.5 ? 0 : 1), 1, 1, hash(x, 9) < 0.5 ? '#a01818' : '#6a1010');
    } else if (impl === 'baler') {
      R(-1, 7, 2, 6, PAL.out);
      const bw = Math.max(10, w);
      R(-10, 11, 20, 18, PAL.out); R(-9, 12, 18, 16, '#3c8a3a'); R(-9, 12, 18, 2, '#5cc24e'); R(8, 12, 1, 16, '#1e5a27');
      R(-6, 16, 12, 9, '#1e5a27'); R(-5, 17, 10, 7, '#e8c860'); R(-5, 19, 10, 1, '#c9a040'); R(-5, 22, 10, 1, '#c9a040');
      R(-bw - 1, 26, 2 * bw + 2, 6, PAL.out); R(-bw, 27, 2 * bw, 4, '#2f7a2c'); R(-bw, 27, 2 * bw, 1, '#5cc24e');   // Pick-up so breit wie die Sämaschine
      for (let x = -bw + 1; x < bw; x += 3) R(x, 31, 1, 2, PAL.metalDk);
    } else if (impl === 'loader' || impl === 'loaderBale' || impl === 'loaderBaleRed') {
      R(-9, -28, 2, 12, PAL.out); R(7, -28, 2, 12, PAL.out); R(-8, -27, 1, 10, PAL.metal); R(8, -27, 1, 10, PAL.metal);
      R(-9, -31, 18, 4, PAL.out); R(-8, -30, 16, 2, PAL.metal); R(-8, -30, 16, 1, '#e0e4e8');
      // lange Ballenspieße
      for (const x of [-6, 5]) { R(x - 1, -45, 3, 15, PAL.out); R(x, -44, 1, 14, PAL.metal); R(x, -45, 1, 1, '#fff'); }
      if (impl === 'loaderBale' || impl === 'loaderBaleRed') {   // aufgespießter Ballen, fest vorne am Frontlader (rot = Zombie drin)
        loaderBalePx(R, impl === 'loaderBaleRed');
      }
    } else if (impl === 'seeder') {
      R(-1, 7, 2, 6, PAL.out);
      R(-w - 1, 11, 2 * w + 2, 12, PAL.out); R(-w, 12, 2 * w, 10, '#2f5fa0'); R(-w, 12, 2 * w, 1, '#5a8ad0');
      for (let x = -w + 2; x < w - 3; x += 8) { R(x, 14, 4, 3, '#7fb0e8'); R(x, 14, 4, 1, '#c8e0ff'); }
      for (let x = -w + 4; x < w; x += 8) { R(x - 1, 22, 2, 3, PAL.out); R(x, 22, 1, 2, PAL.metal); }
      if (w > 28) for (const hx of [-14, 14]) { R(hx, 11, 1, 12, PAL.out); R(hx + (hx < 0 ? -2 : 1), 16, 2, 3, PAL.metal); }   // Klappgelenke: breite Maschinen haben Seitenflügel
      if (w > 40) for (const hx of [-30, 30]) { R(hx, 11, 1, 12, PAL.out); R(hx + (hx < 0 ? -2 : 1), 16, 2, 3, PAL.metal); }
      R(-w - 2, 13, 2, 8, '#e04020'); R(w, 13, 2, 8, '#e04020');   // Warnmarkierung an den Enden
    }
    // Hinterräder
    R(-14, -3, 7, 14, PAL.out); R(7, -3, 7, 14, PAL.out);
    for (let y = -2; y < 10; y++) { const c = tread(y, wf); R(-13, y, 5, 1, c); R(8, y, 5, 1, c); }
    // Vorderräder
    wheelPx(R, -10, -21, 5, 9, st * STEER_ANG, wf); wheelPx(R, 5, -21, 5, 9, st * STEER_ANG, wf);
    // Motorhaube
    R(-6, -24, 12, 19, PAL.out); R(-5, -23, 10, 17, PAL.red); R(-5, -23, 1, 17, PAL.redHi); R(-5, -23, 10, 1, PAL.redHi);
    R(4, -23, 1, 17, PAL.redDk); R(-3, -22, 6, 1, PAL.redDk); R(-3, -20, 6, 1, PAL.redDk);
    R(2, -13, 2, 2, PAL.out);
    // Kotflügel + Kabine
    R(-14, -4, 7, 3, PAL.out); R(7, -4, 7, 3, PAL.out); R(-13, -3, 5, 1, PAL.red); R(8, -3, 5, 1, PAL.red);
    R(-7, -6, 14, 15, PAL.out); R(-6, -5, 12, 13, PAL.white); R(-5, -5, 10, 4, PAL.glass); R(-5, -5, 4, 1, PAL.glassHi);
    R(-6, 3, 12, 1, '#c8c8bc');
  });
}
const SPRITES = {};
function getSet(key, build) { if (!SPRITES[key]) SPRITES[key] = rotSet(build()); return SPRITES[key]; }
const combineSet = (reel, auger, wf = 0) => { const hh = headerHalf(); return getSet('c' + reel + auger + hh + '_' + wf, () => buildCombine(reel, auger, hh, wf)); };
const plowSet = (wf = 0) => { const w = plowHalf(); return getSet('p' + w + '_' + wf, () => buildTractor('plow', w, wf)); };
const seederSet = (wf = 0) => { const w = seedHalf(); return getSet('s_' + w + '_' + wf, () => buildTractor('seeder', w, wf)); };
const tractorSet = (wf = 0) => getSet('t_' + wf, () => buildTractor('none', 0, wf));
function buildWagon(wf, lvl = 4, green = false) {
  const PW = green ? { wood: '#2e5a2a', woodHi: '#4a7e3a', woodDk: '#1c3a1a' } : PAL;   // dunkelgrün: Hänger vom blauen Rivalen
  return sprCanvas(R => {
    R(-1, -16, 2, 7, PAL.out); R(-2, -17, 4, 2, PAL.out);
    R(-11, -4, 4, 8, PAL.out); R(7, -4, 4, 8, PAL.out);
    for (let y = -3; y < 3; y++) { const c = tread(y, wf); R(-10, y, 2, 1, c); R(8, y, 2, 1, c); }
    R(-8, -10, 16, 20, PAL.out); R(-7, -9, 14, 18, PW.wood); R(-7, -9, 14, 1, PW.woodHi); R(-7, -9, 1, 18, PW.woodHi);
    R(-5, -7, 10, 14, PW.woodDk);
    const fh = Math.round(14 * lvl / 4);   // Korn von hinten nach vorne aufgeschüttet
    if (fh > 0) { R(-5, 7 - fh, 10, fh, PAL.grain); if (fh > 4) R(-3, 9 - fh, 3, 2, PAL.grainHi); if (fh > 8) R(1, 7 - fh + 6, 2, 1, PAL.grainHi); R(-2, 3, 2, 1, PAL.grainHi); }
    R(-1, 10, 2, 2, PAL.out);
  });
}
const wagonSet = (wf = 0, lvl = 4) => getSet('w_' + wf + '_' + lvl, () => buildWagon(wf, lvl));
const wagonLvl = k => { const l = (wk.loads || [])[k]; return l == null ? 4 : clamp(Math.round(4 * l / trailerCap()), 0, 4); };
const loaderSet = (wf = 0, carry = false) => getSet('l_' + wf + (carry ? 'b' : ''), () => buildTractor(carry ? 'loaderBale' : 'loader', 0, wf));
const balerSet = (wf = 0) => { const w = laneGap() / 2; return getSet('b_' + w + '_' + wf, () => buildTractor('baler', w, wf)); };
const wheelFrame = dist => Math.floor(dist / 2) % WHEEL_FRAMES;
function preloadSets(kind) {
  for (let wf = 0; wf < WHEEL_FRAMES; wf++) {
    return; { tractorSet(wf); for (let k = 0; k < (wk ? wk.trailersStart || 1 : 1); k++) wagonSet(wf, wagonLvl(k)); }
  }
}
const rotIndex = a => { let i = Math.round((a + Math.PI / 2) / (Math.PI * 2) * ROT_STEPS) % ROT_STEPS; return i < 0 ? i + ROT_STEPS : i; };

// ---------- Spielzustand ----------
let state = 'menu', t = 0, dtLast = 0.016, dayIdx = 0, introAt = 0, overAt = 0, endReason = '';
let time = GAME_TIME, lastSec = 99, lives = LIVES, door = 1, remaining = 0;
let trailers = [], parts = [], floats = [], shake = 0;
const cb = { kind: 'combine', x: 0, y: 0, a: 0, tank: 0, harv: 0, reelT: 0, reel: 0, unloading: null, batch: 0, fullWarned: false, moving: true, started: true };
const cam = { x: 0, y: 0 };
const ap = { tx: 0, ty: 0, t: 0 };
const sndT = { work: 0, unload: 0 };
const baler = { d: 0, acc: 0, x: 0, y: 0, a: 0, speed: 0, odo: 0 };
const sow = { path: [], len: 0, d: 0, cool: 0, speed: 70 };
let ui = {};   // Tipp-Bereiche (Knöpfe)
const mode = () => DAYS[dayIdx].mode;

function addFloat(x, y, txt, col, big, icon) { if (txt[0] !== '+') return; floats.push({ x, y, txt, col, life: 1.4, big, icon }); }
function burst(x, y, n, cols, spd = 40) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), v = rnd(spd * 0.3, spd);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.8), col: pick(cols) });
  }
}

// ---------- Tage vorbereiten ----------
function placeVehicle(kind, inBarn) {
  Object.assign(cb, { kind, x: BARN.x, y: inBarn ? BARN.top + 36 : MARGIN + FH - 12, a: -Math.PI / 2, tank: 0, harv: 0, batch: 0,
                      unloading: null, fullWarned: false, capWarned: false, stall: 0, home: null, autoHome: false, moving: !inBarn, started: !inBarn });
  door = inBarn ? 0 : 1;
  cam.x = cb.x; cam.y = cb.y;
}
// Weg aus der Scheune: vors Tor, links am Feld entlang, dann in die erste Spur (Ecken weich abgerundet)
function barnExitPts(y) {
  let q = [[BARN.x, BARN.top + 36], [BARN.x, BARN.top - 6], [BARN.x, BARN.top - 28], [MARGIN - 40, BARN.top - 28], [MARGIN - 40, y], [MARGIN - 6, y]];
  for (let it = 0; it < 4; it++) {
    const n = [q[0]];
    for (let i = 0; i < q.length - 1; i++) {
      const [ax, ay] = q[i], [bx, by] = q[i + 1];
      if (i > 0) n.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      if (i < q.length - 2) n.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    n.push(q[q.length - 1]); q = n;
  }
  return q;
}
function buildSowPath(gap = LANE_GAP, fromBarn = false, endRight = false) {
  const ov = endRight ? -18 : 16, pts = [], x0 = MARGIN + ov, x1 = MARGIN + FW - ov;   // Presse fährt über den Rand hinaus, damit die Pick-up hinten auch die Ecken erwischt
  const yB = MARGIN + FH - gap / 2, yT = MARGIN + gap / 2;
  const lanes = Math.max(1, Math.ceil((yB - yT) / gap - 0.001) + 1);   // genug Bahnen, dass auch der oberste Rand ganz drankommt
  const step = lanes > 1 ? (yB - yT) / (lanes - 1) : gap, r = step / 2;   // Bahnen gleichmäßig verteilt, eher etwas überlappend
  let y = yB;
  if (fromBarn) pts.push(...barnExitPts(y)); else pts.push([MARGIN - 50, y]);
  const exitN = pts.length - 1;
  for (let i = 0; i < lanes; i++) {
    const right = i % 2 === 0, ex = right ? x1 : x0;
    if (i === lanes - 1) {
      if (endRight) {   // Presse: am Feldende sofort rechts abbiegen (weg von den parkenden Hängern links)
        const ex2 = right ? MARGIN + FW + 20 : MARGIN - 20, rr = 22;
        pts.push([ex2, y]);
        const cx = ex2, cy = right ? y + rr : y - rr;
        for (let k = 1; k <= 8; k++) { const th = right ? -Math.PI / 2 + Math.PI / 2 * k / 8 : Math.PI / 2 + Math.PI / 2 * k / 8; pts.push([cx + Math.cos(th) * rr, cy + Math.sin(th) * rr]); }
        pts.push([cx + (right ? rr : -rr), cy + (right ? 30 : -30)]);
      } else { pts.push([ex, y]); pts.push([right ? W - 20 : 20, y]); }
      break;
    }
    pts.push([ex, y]);
    const cy = y - r;
    for (let k = 1; k <= 12; k++) {
      const th = right ? Math.PI / 2 - Math.PI * k / 12 : Math.PI / 2 + Math.PI * k / 12;
      pts.push([ex + Math.cos(th) * r, cy + Math.sin(th) * r]);
    }
    y -= step;
  }
  let len = 0; sow.path = pts.map((p, i) => { if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return { x: p[0], y: p[1], d: len }; });
  sow.exitD = sow.path[exitN].d;   // bis hier: Ausfahrt aus der Scheune
  sow.len = len; sow.d = 0; sow.speed = (len - (fromBarn ? sow.exitD : 0)) / sowTime(); sow.cool = 0;
}
function sowXY(d) {
  const P = sow.path;
  let i = 1; while (i < P.length - 1 && P[i].d < d) i++;
  const a = P[i - 1], b = P[i], k = clamp((d - a.d) / ((b.d - a.d) || 1), 0, 1);
  return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, Math.atan2(b.y - a.y, b.x - a.x)];
}
function sowPos(d) {
  const [x, y, a0] = sowXY(d), L = sow.path[sow.path.length - 1].d;
  if (d < 7 || d > L - 7) return { x, y, a: a0 };
  const [x1, y1] = sowXY(d - 7), [x2, y2] = sowXY(d + 7);   // weich durch die Kurve statt Segment für Segment
  return { x, y, a: Math.atan2(y2 - y1, x2 - x1) };
}

function setupDay(i) {
  dayIdx = i; parts = []; floats = []; shake = 0; ui = {}; gore = 0; if (wk) { wk.fastFrom = 0; wk.ffReason = null; wk.plowAll = false; wk.zombies = []; wk.drops = []; }
  cb.dump = false; cb.blood = false; cb.imp = null; cb.redBale = false;
  const m = mode();
  time = m === 'plow' || m === 'sow' || m === 'harvest' || m === 'bale' ? dayLen() : GAME_TIME; lastSec = 99;
  if (m === 'plow') { drawField(); placeVehicle('plow', true); }
  else if (m === 'sow') { drawField(); placeVehicle('seeder', true); wk.sowAll = false; wk.seedOut = false; wk.crows = []; wk.nCrow = rnd(1.5, 3); }
  else if (m === 'harvest') {
    for (let k = 0; k < wk.cells.length; k++) if (wk.cells[k] === SPROUT) wk.cells[k] = WHEAT; else if (wk.cells[k] === BLIGHT) wk.cells[k] = SICK;
    for (const b of wk.blight || []) { if (Array.isArray(b)) sickOctopus(b[0], b[1]); else for (const i of b.cells) if (wk.cells[i] === WHEAT) wk.cells[i] = SICK; }   // fertige Oktopus-Form, wie sie sich beim Säen ausgebreitet hat
    drawField(); placeVehicle('combine', true); lives = LIVES; remaining = cellCount(WHEAT);
    trailers = [];
    for (let k = 0; k < trailerCount(); k++) trailers.push({ x: TRAIN_X, y: trainY(k), fill: 0, korn: 0, head: k === 0 });
    wk.harvest = 0; wk.loads = trailers.map(() => 0);
    // ein paar zusätzliche Steine, die über Nacht aufs Feld gekommen sind
    // Woche 1: 3 Steine, bis Woche 10 gleichmäßig mehr: 16 (so viele, wie der Brecher auf voller Stufe schafft)
    { const want = 3 + Math.round(Math.min(9, save.week - 1) * 13 / 9); let added = 0;
      for (let tr = 0; tr < 6 && added < want; tr++) for (const st of makeStones(want - added)) if (added < want && !wk.stones.some(o => Math.hypot(o.x - st.x, o.y - st.y) < 24)) { wk.stones.push(st); added++; } }
    preloadSets('combine');
  }
  else if (m === 'drive') {
    resetDrive(); wk.costVeh = 0; drv.rv = null; drv.kf = []; drv.rvAt = (save.week || 1) >= 3 && Math.random() < 1 / 3 ? pick([[ruralEnd() + 250, ruralEnd() + 900], [cityAt() - 400, cityAt() + 900], [drv.D - 2100, drv.D - 1300]].map(([a, b]) => rnd(a, b))) : null;   // im Schnitt alle 3 Wochen einmal; mal am Anfang, mal in der Mitte, mal gegen Ende drv.heli = null; drv.booms = []; drv.fires = []; drv.burn = 0;
    // Hubschrauber: ab Woche 3 mit Glück jede zweite Fahrt, ab Woche 6 meist einmal, ab Woche 9 zwei- bis dreimal am Tag
    const w = save.week || 1, r = Math.random(), n = w < 3 ? 0 : w < 6 ? (r < 0.5 ? 1 : 0) : w < 9 ? (r < 0.3 ? 2 : 1) : (r < 0.7 ? 2 : 1);   // höchstens zweimal am Tag
    const a = ruralEnd() + 500, b = drv.D - 500;
    drv.heliAt = Array.from({ length: n }, (_, k) => a + (b - a) * (k + rnd(0.1, 0.9)) / n);
  }
  else if (m === 'bale') {
    drawField(); placeVehicle('loader', true); cb.carry = false;
    buildSowPath(laneGap(), false, true); const p0 = sowPos(0);
    Object.assign(baler, { wp: 0, d: 0, acc: 0, x: p0.x, y: p0.y, a: p0.a, speed: Math.min(125, sow.len / baleTime() * 0.85), odo: 0, home: null, made: 0, gore: 0 });
    time = wk.baleLen = Math.max(time, sow.len / baler.speed + 22);   // aber immer genug Zeit, dass die Presse durchkommt und man die letzten Ballen holen kann
    wk.baleEnd = null; wk.baleFull = false; wk.bales = []; wk.balesDelivered = 0; baler.parked = false;
    trailers = Array.from({ length: 1 + (save.up.ballen || 0) }, (_, k) => ({ x: TRAIN_X, y: trainY(k), fill: 0, head: k === 0, bales: 0 }));
    preloadSets('loader');
  }
  else if (m === 'pay') {
    wk.delivered = Math.round(wk.loads ? loadsSum(wk.trailersLeft) : wk.harvest * wk.trailersLeft / wk.trailersStart);
    wk.kornEur = Math.floor(wk.delivered * EUR_PER_KORN);
    wk.baleBonus = (wk.balesDelivered || 0) * baleEur();
    wk.earned = wk.kornEur + wk.baleBonus;
    const costs = true ? [['REPARATUR|MÄHDRESCHER', ((wk.costZ || 0) + (wk.costS || 0)) * 100, 'w'], ['REPARATUR|TRECKER', (wk.costVeh || 0) + (wk.costSowZ || 0), 'w'], ['HÄNGER|VERLOREN', Math.max(0, wk.trailersStart - wk.trailersLeft) * 400, 'h']].filter(c => c[1] > 0) : [];
    startPay(save.money, wk.earned, costs);
    save.money = pay.final; save.bought = [];
    if (pay.final > 0) saveDay(i + 1); else storeSave();
  }
  if (m === 'plow') preloadSets('plow'); if (m === 'sow') preloadSets('seeder'); if (m === 'drive') preloadSets('tractor');
  state = 'intro'; introAt = t;
  Snd.fanfare();
}
function beginDay() {
  const m = mode();
  if (m === 'pay' || m === 'shop') { state = m; overAt = t; if (m === 'pay') pay.go = true; playMusic(m); return; }
  state = 'play';
  if (m === 'drive' || cb.moving) { Snd.ignition(); setTimeout(() => { if (state === 'play') Snd.engineStart(); }, 600); }   // Feldtage: Motor springt erst beim Losfahren an
  playMusic(m); App.wakeOn();
  if (m === 'drive') Snd.rooster();
  if (m === 'bale') wk.baleT0 = t;
}
function endDay(reason) {
  state = 'dayend'; overAt = t; endReason = reason;
  App.wakeOff(); Snd.engineStop();
  if (reason === 'broken') Snd.boom(); else { Snd.over(); if (reason === 'night') Snd.night(); }
  if (mode() === 'drive') wk.trailersLeft = drv.trailers;
}
function startWeek() { newWeek(); save.bought = []; setupDay(0); }
function goMenu() { demoWeek(); drawField(); placeVehicle('combine', false); state = 'menu'; playMusic('title'); }
// Eigene Musikstücke je Spielphase und Abschnitt (1 = Woche 1–2, 2 = Woche 3–4, 3 = ab Woche 5).
// Fehlt ein Stück, läuft die eingebaute Musik.
// Feldarbeit (Pflügen, Säen, Ernten, Pressen) teilt sich ein Stück je Abschnitt.
function musicFile(name, stage) {
  const n = stage + 1;
  if (name === 'plow' || name === 'harvest') return 'music/farm-2.mp3';   // Pflügen und Ernten: immer Farm mittel
  if (name === 'bale') return 'music/farm-3.mp3';                          // Ballen: immer Farm schnell
  if (name === 'sow') return 'music/farm-' + n + '.mp3';
  if (name === 'drive') return 'music/drive-1.mp3';                        // Liefern: immer das langsame Stück
  if (name === 'shop') return 'music/shop.mp3';
  if (name === 'pay') return 'music/pay.mp3';
  if (name === 'title') return 'music/title.mp3';
  if (name === 'gameover') return 'music/gameover.mp3';
  if (name === 'finale') return 'music/finale.mp3';   // Auswertung nach Woche 10
  return null;
}
const StageMusic = (() => {
  let el = null, cur = '';
  const vol = () => (Snd.muted || Snd.musicOff ? 0 : 0.4);
  return {
    play(name, stage) {
      const f = musicFile(name, stage), key = f;
      if (!f) return false;
      if (cur === key && el) { el.volume = vol(); if (el.paused) el.play().catch(() => {}); return true; }
      this.stop(); el = new Audio(f); el.loop = true; el.volume = vol(); el.play().catch(() => {}); cur = key; return true;
    },
    stop() { if (el) { el.pause(); el = null; } cur = ''; },
    sync() { if (el) el.volume = vol(); },
    pause() { if (el) el.pause(); }, resume() { if (el) el.play().catch(() => {}); }
  };
})();
function playMusic(name) {
  if (StageMusic.play(name, name === 'title' ? 0 : apocStage())) { Snd.stopMusic(); return; }
  StageMusic.stop(); Snd.startMusic(name);
}

// ---------- Eingabe ----------
const keys = { L: false, R: false };
const ptrs = new Map();
const sideOf = e => (e.clientX < innerWidth / 2 ? 'L' : 'R');
function steerInput() {
  let L = keys.L, Rr = keys.R;
  for (const s of ptrs.values()) { if (s === 'L') L = true; else Rr = true; }
  return (Rr ? 1 : 0) - (L ? 1 : 0);
}
const inRect = (r, x, y) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
function onTap(lx, ly) {
  if (state === 'menu') {
    if (inRect(ui.sound, lx, ly)) { Snd.toggleMute(); StageMusic.sync(); Snd.click(); return; }
    if (inRect(ui.music, lx, ly)) { Snd.toggleMusic(); StageMusic.sync(); Snd.click(); return; }
    if (ui.help) { ui.help = false; Snd.click(); return; }
    if (inRect(ui.install, lx, ly)) { if (App.offer === 'button') App.requestInstall(); else ui.help = true; Snd.click(); return; }
    if (inRect(ui.reset, lx, ly)) { if (ui.resetArmed) { save = newGame(); storeSave(); ui.resetArmed = false; Snd.buzz(); } else { ui.resetArmed = true; Snd.click(); } return; }
    Snd.click(); App.requestFullscreen(); if (!resumeWeek()) startWeek();
  } else if (state === 'intro') {
    if (t - introAt > 0.6) { Snd.click(); beginDay(); }
  } else if (state === 'play') {
    const m = mode();
    if ((m === 'plow' || m === 'sow' || m === 'harvest') && !cb.moving && !cb.home) { cb.moving = true; Snd.clickSoft(); Snd.ignition(); setTimeout(() => { if (state === 'play' && !cb.home) { Snd.engineStart(); } }, 700); }
  } else if (state === 'dayend') {
    if (t - overAt > 1) { Snd.click(); nextDay(); }
  } else if (state === 'pay') {
    if (pay.done) { if (t - pay.doneAt > 0.6) { Snd.click(); if (pay.final <= 0) gameOver(); else nextDay(); } }   // Game Over nur, wenn am Ende vom Zahltag 0 € übrig sind
    else { if (!pay.fast) Snd.clickSoft(); pay.fast = true; }                       // Tippen = schneller klimpern
  } else if (state === 'shop') {
    shopTap(lx, ly);
  } else if (state === 'finale') {
    finaleTap(lx, ly);
  } else if (state === 'gameover') {
    if (t - overAt > 2.4) { Snd.click(); goMenu(); }
  } else if (state === 'weekend') {
    if (t - overAt < 0.6) return;   // kurz sperren, damit der Tipp vom Händler nicht gleich durchrutscht
    Snd.click(); startWeek();      // irgendwo tippen geht weiter
  }
}
addEventListener('pointerdown', e => {
  e.preventDefault();
  Snd.init(); if (state === 'menu') playMusic('title');
  const lx = e.clientX * dpr / px, ly = e.clientY * dpr / px;
  if (paused) { setPause(false); return; }   // irgendwo tippen geht weiter
  if (state === 'play' && inRect(pauseRect(), lx, ly)) { setPause(true); return; }
  ptrs.set(e.pointerId, sideOf(e));
  onTap(lx, ly);
}, { passive: false });
addEventListener('pointermove', e => { if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, sideOf(e)); });
addEventListener('pointerup', e => { ptrs.delete(e.pointerId); App.flush(); });
addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
addEventListener('blur', () => { ptrs.clear(); keys.L = keys.R = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.L = true;
  else if (k === 'arrowright' || k === 'd') keys.R = true;
  else if (k === 'm') { Snd.init(); Snd.toggleMute(); }
  else if ((k === 'p' || k === 'escape') && state === 'play') setPause(!paused);
  else if (k === ' ' || k === 'enter') { Snd.init(); if (paused) setPause(false); else onTap(-1, -1); App.flush(); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.L = false;
  else if (k === 'arrowright' || k === 'd') keys.R = false;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state === 'play') paused = true; Snd.suspend(); StageMusic.pause(); }
  else if (!paused) { Snd.resume(); StageMusic.resume(); if (state === 'play') App.wakeOn(); }
  else last = performance.now();
});

// ---------- Update: Feldtage (MO / MI, auch Menü-Demo) ----------
// Titelbild: Drescher fährt kreuz und quer, schlängelt sich und dreht ab und zu eine Kurve
function autopilot(dt) {
  ap.t -= dt;
  const ex = Math.min(40, FW / 4), ey = Math.min(40, FH / 4);
  const out = cb.x < MARGIN + ex || cb.x > MARGIN + FW - ex || cb.y < MARGIN + ey || cb.y > MARGIN + FH - ey;
  if (out && ap.mode !== 'back') {   // am Feldrand: zurück Richtung Mitte
    ap.mode = 'back'; ap.t = 1.6;
    ap.tx = MARGIN + FW / 2 + rnd(-FW / 4, FW / 4); ap.ty = MARGIN + FH / 2 + rnd(-FH / 4, FH / 4);
  } else if (ap.t <= 0 || (ap.mode !== 'loop' && Math.hypot(ap.tx - cb.x, ap.ty - cb.y) < 24)) {
    const mid = Math.abs(cb.x - MARGIN - FW / 2) < FW / 2 - 45 && Math.abs(cb.y - MARGIN - FH / 2) < FH / 2 - 45;
    if (mid && Math.random() < 0.35) { ap.mode = 'loop'; ap.dir = Math.random() < 0.5 ? -1 : 1; ap.t = rnd(1.2, 2.6); }   // enge Kurve
    else {
      ap.mode = 'go'; ap.t = rnd(2, 4.5);
      ap.tx = rnd(MARGIN + ex, MARGIN + FW - ex); ap.ty = rnd(MARGIN + ey, MARGIN + FH - ey);
    }
  }
  const wob = Math.sin(t * 1.9) * 0.45 + Math.sin(t * 0.73 + 1) * 0.3;   // ständig etwas hin und her lenken
  if (ap.mode === 'loop') return clamp(ap.dir * 0.9 + wob * 0.3, -1, 1);
  let d = Math.atan2(ap.ty - cb.y, ap.tx - cb.x) - cb.a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return clamp(d * 2 + (ap.mode === 'back' ? 0 : wob), -1, 1);
}
// große Rauchwolke in alle Richtungen
function smokePuff(n, spd = 40) {
  for (let k = 0; k < n; k++) {
    const a = rnd(0, Math.PI * 2), v = rnd(spd * 0.35, spd), life = rnd(0.9, 1.9);
    parts.push({ x: cb.x + rnd(-6, 6), y: cb.y + rnd(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, life, max: life, smoke: true, big: true,
      col: pick(['rgba(60,60,60,0.85)', 'rgba(140,140,140,0.8)', 'rgba(200,200,200,0.75)', 'rgba(100,100,100,0.8)']) });
  }
}
function smoke(rate, dt) {
  if (Math.random() > rate * dt * 30) return;
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx, life = rnd(0.8, 1.7);
  parts.push({ x: cb.x + rx * 5 - fx * 8, y: cb.y + ry * 5 - fy * 8, vx: rnd(-6, 6) - fx * 8 + 4, vy: rnd(-6, 6) - fy * 8 - 8,
    life, max: life, smoke: true, col: pick(['rgba(70,70,70,0.85)', 'rgba(150,150,150,0.8)', 'rgba(205,205,205,0.75)', 'rgba(110,110,110,0.8)']) });
}
// Scheune: Wände links, rechts und hinten – nur vorne (oben) ist das Tor offen
function barnWalls(px0, py0) {
  const r = 12, L = BARN.x - BARN.w / 2, Rr = BARN.x + BARN.w / 2, T = BARN.top, B = BARN.top + BARN.h;
  let hit = false;
  for (const wx of [L, Rr]) if (cb.y > T - 4 && cb.y < B + r && Math.abs(cb.x - wx) < r) { cb.x = px0 < wx ? wx - r : wx + r; hit = true; }
  const rb = 26;   // Rückwand: Fahrzeug ragt nicht hindurch
  if (cb.x > L - r && cb.x < Rr + r && cb.y > B - rb && cb.y < B + r) { cb.y = py0 > B ? B + r : B - rb; hit = true; }
  if (hit && state === 'play' && cb.started && t - (cb.bonkT || 0) > 0.5) { cb.bonkT = t; shake = 0.2; Snd.baleDrop(); vibrate(40); }
}
// Hänger-Umriss (Wagen + Räder, beim ersten auch der Trecker davor)
// Zug wie beim Liefern: Trecker vorne, Hänger im Abstand 28 dahinter
const TRAIN_X = 22, trainY = k => MARGIN + 64 + k * 50;
const trailerRects = tr => [[tr.x - 15, tr.y - 20, 31, 44]].concat(tr.head ? [[tr.x - 14, tr.y - 65, 28, 37]] : []);
// Spitze des Abladerohrs: 30 Pixel links vom Drescher
const pipeTip = () => { const fx = Math.cos(cb.a), fy = Math.sin(cb.a); return { x: cb.x + fy * 30 + fx * 2, y: cb.y - fx * 30 + fy * 2 }; };
const pipeOver = tr => { const p = pipeTip(); return trailerRects(tr).some(([x, y, w, h]) => p.x > x - 8 && p.x < x + w + 8 && p.y > y - 8 && p.y < y + h + 8); };
// Drescher kann nicht durch die Hänger fahren
function trailerWalls() {
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a);
  let hit = false;
  for (const tr of trailers) for (const [x, y, w, h] of trailerRects(tr)) for (const [ox, oy, r] of [[0, 0, 13], [fx * 20, fy * 20, 11], [-fx * 18, -fy * 18, 10]]) {
    const cx = cb.x + ox, cy = cb.y + oy, qx = clamp(cx, x, x + w), qy = clamp(cy, y, y + h);
    let dx = cx - qx, dy = cy - qy, d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d < 0.01) { dx = cx < x + w / 2 ? -1 : 1; dy = 0; d = 1; }
    cb.x += dx / d * (r - Math.hypot(cx - qx, cy - qy)); cb.y += dy / d * (r - Math.hypot(cx - qx, cy - qy)); hit = true;
  }
  if (hit && state === 'play' && t - (cb.bonkT || 0) > 0.5) { cb.bonkT = t; shake = 0.2; Snd.baleDrop(); vibrate(40); }
}
// fährt den Trecker selbst zurück in die Scheune (erst vor das Tor, dann hinein)
function homePilot() {
  const wps = [[BARN.x, BARN.top - 34], [BARN.x, BARN.top + 40]];
  if (cb.homeWp === 0 && Math.hypot(cb.x - wps[0][0], cb.y - wps[0][1]) < 14) cb.homeWp = 1;
  const [tx, ty] = wps[cb.homeWp || 0];
  let da = Math.atan2(ty - cb.y, tx - cb.x) - cb.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  return clamp(da * 2.5, -1, 1);
}
function updateField(dt, playing) {
  if (playing && mode() === 'bale' && !cb.moving && !cb.home && t - (wk.baleT0 ?? t) >= 4) {   // eigener Trecker wartet 4 s in der Scheune, dann fährt er raus
    cb.moving = true; Snd.ignition(); setTimeout(() => { if (state === 'play' && !cb.home) { Snd.engineStart(); } }, 700);
  }
  if (cb.moving && door < 1) door = Math.min(1, door + dt * 2.5);
  const impK = playing && cb.imp ? updateImpale(dt) : 1;
  const canDrive = cb.moving && door >= 1 && !(cb.stall > 0) && !(playing && cb.dump);
  const steer = !playing ? autopilot(dt) : cb.imp ? 0 : cb.autoHome ? homePilot() : cb.started ? steerInput() : 0;
  let spd = BASE_SPEED * (!playing ? 1 : cb.kind === 'loader' ? 1.65 * (0.7 + 0.35 * save.up.tempo) : cb.kind === 'plow' || cb.kind === 'seeder' ? speedMul() : 0.85 + 0.2 * save.up.tempo);   // Tempo macht auch den Mähdrescher deutlich schneller, den Frontlader am Ballentag gebremst (Topspeed ~30 % niedriger als vorher)
  if (playing && cb.kind === 'combine' && cb.unloading) spd *= 0.3;   // beim Abladen am Hänger ganz langsam weiterrollen, bis der Tank leer ist
  spd *= impK;
  const px0 = cb.x, py0 = cb.y;
  if (canDrive) {
    const a0 = cb.a, PIV = cb.kind === 'combine' ? 11 : cb.kind === 'loader' ? -4 : 0;
    cb.a += steer * TURN * (cb.kind === 'loader' ? 1.4 : 1) * dt;   // Frontlader lenkt stärker ein
    // der schräge Pflug zerrt den Trecker mal nach links, mal nach rechts
    if (playing && (cb.kind === 'plow' || cb.kind === 'seeder') && cb.started && !cb.autoHome) cb.a += (0.95 * Math.sin(t * 0.85) + 0.45 * Math.sin(t * 2.3 + 1.3) + 0.25 * Math.sin(t * 5.1 + 0.4) + 0.15) * 1.55 * plowPull() * dt;
    if (PIV) { cb.x += (Math.cos(a0) - Math.cos(cb.a)) * PIV; cb.y += (Math.sin(a0) - Math.sin(cb.a)) * PIV; }   // dreht um einen Punkt PIV vor der Mitte (Mähdrescher: Vorderachse; Frontlader: Hinterachse, die Vorderräder lenken)
    cb.x = clamp(cb.x + Math.cos(cb.a) * spd * dt, 18, W - 18);
    cb.y = clamp(cb.y + Math.sin(cb.a) * spd * dt, 18, H - 18);
    barnWalls(px0, py0);
    if ((cb.kind === 'combine' && mode() === 'harvest') || (cb.kind === 'loader' && mode() === 'bale')) trailerWalls();
    cb.reelT += dt; if (cb.reelT > 0.12) { cb.reelT = 0; cb.reel ^= 1; }
  }
  if (playing && cb.kind === 'loader' && mode() === 'bale' && cb.started) balerContact(dt);
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx;
  // zurück in der Scheune: Tag ist schnell vorbei
  if (playing && cb.started && !cb.home && cb.y > BARN.top + 30 && Math.abs(cb.x - BARN.x) < BARN.w / 2) { cb.home = { t: 0, p0: dayPlay() }; cb.moving = false; Snd.engineOff(); }
  if (cb.home && playing) { cb.home.t += dt; if (cb.home.t >= 0.8) { endDay(wk.plowAll || wk.sowAll ? 'done' : wk.seedOut ? 'noseed' : 'home'); return; } }
  if (playing && !cb.started && cb.y < BARN.top - 20) {
    cb.started = true;   // kein Hahnenschrei mehr beim Rausfahren
    addFloat(cb.x, cb.y - 36, 'GUTEN MORGEN!', PAL.y1);
  }
  if (playing) updateFieldZombies(dt);
  if (cb.kind === 'plow') { if (cb.plowBlood > 0) cb.plowBlood -= dt; plowWork(dt, fx, fy, rx, ry, playing); }   // Blut am Pflug trocknet nach ein paar Sekunden ab
  else if (cb.kind === 'loader') { if (loaderWork(fx, fy, playing)) return; }
  else if (cb.kind === 'seeder') { sowWork(dt, fx, fy, rx, ry, playing); if (playing) { updateCrows(dt); spreadBlight(dt); } }
  else harvestWork(dt, fx, fy, rx, ry, playing);
  if (!playing || !cb.started) return;
  if (wk.fastFrom) time -= Math.max(dt, wk.fastFrom / 0.6 * dt); else time -= dt;   // Rest des Tages in gut einer halben Sekunde
  const sec = Math.ceil(time);
  if (sec <= 5 && sec > 0 && sec !== lastSec) Snd.tick(sec === 1);
  lastSec = sec;
  if (time <= 0) { time = 0; endDay(wk.ffReason || (wk.fastFrom || wk.plowAll || wk.sowAll ? 'done' : 'night')); }
}
function plowWork(dt, fx, fy, rx, ry, playing) {
  const w = plowHalf();
  let n = 0;
  for (let lx = -w; lx <= w; lx += 3) for (const d0 of [14, 18, 22]) { const d = d0 + lx * PLOW_SKEW; n += workCell(cb.x + rx * lx - fx * d, cb.y + ry * lx - fy * d, EARTH, PLOWED); }
  if (n && Math.random() < 0.9) { const lx = rnd(-w, w), d = 22 + lx * PLOW_SKEW; parts.push({ x: cb.x - fx * d + rx * lx, y: cb.y - fy * d + ry * lx, vx: -fx * rnd(5, 20) + rnd(-6, 6), vy: -fy * rnd(5, 20) + rnd(-6, 6), life: rnd(0.3, 0.7), col: pick(['#8a6a40', '#5a4226', '#a08a6a']) }); }
  if (n && playing && (sndT.work -= dt) <= 0) { Snd.plow(); sndT.work = 0.12; }
  // alles gepflügt: Sonne geht schnell unter, Tag ist in 2 Sekunden vorbei
  if (n && playing && !wk.plowAll && cellCount(EARTH) === 0) { wk.plowAll = true; cb.home = { t: 0, p0: dayPlay() }; cb.moving = false; Snd.engineOff(); Snd.fanfare(); }   // fertig: Tag spult schnell vor, kein Heimfahren
  // Steine mit dem Pflug einsammeln
  for (let i = wk.stones.length - 1; i >= 0; i--) {
    const s = wk.stones[i], dx = s.x - cb.x, dy = s.y - cb.y;
    const lx = dx * rx + dy * ry, back = -(dx * fx + dy * fy);
    const bk = back - lx * PLOW_SKEW;
    if (Math.abs(lx) > w + 4 || bk < 9 || bk > 27) continue;
    wk.stones.splice(i, 1);
    if (!playing) continue;
    const got = SEED_STONE[stoneSz(s)] || 0;               // klein 20, mittel 50, groß 80 Saat
    wk.seeds += got; wk.stonesCollected++;
    if (got) { addFloat(s.x, s.y - 10, '+' + got, '#9fe08a', false, 'sprout'); burst(s.x, s.y, 12, [PAL.stone, PAL.stoneHi, '#9fe08a', '#5cc24e']); Snd.pling(); }
    else { burst(s.x, s.y, 10, [PAL.stone, PAL.stoneHi, PAL.stoneDk]); Snd.click(); }
  }
}
function harvestWork(dt, fx, fy, rx, ry, playing) {
  if (playing && cb.dump) { bloodDump(dt); return; }
  const hh = headerHalf(), TM = tankMax();
  const full = playing && cb.tank >= TM;
  let got = 0;
  if (!full) for (let lx = -hh; lx <= hh; lx += 3) for (const d of [20, 24, 27]) got += workCell(cb.x + rx * lx + fx * d, cb.y + ry * lx + fy * d, WHEAT, STUBBLE);
  let bad = 0;
  if (!full) for (let lx = -hh; lx <= hh; lx += 3) for (const d of [20, 24, 27]) bad += workCell(cb.x + rx * lx + fx * d, cb.y + ry * lx + fy * d, SICK, STUBBLE);
  if (bad) for (let i = 0; i < 3; i++) parts.push({ x: cb.x + fx * 22 + rx * rnd(-hh, hh), y: cb.y + fy * 22 + ry * rnd(-hh, hh), vx: rnd(-12, 12), vy: rnd(-16, 4), life: rnd(0.4, 0.9), col: pick(['#76552c', '#6a7432', '#843420', '#4a2e18']) });   // krankes Korn zerfällt nur zu fauligem Staub
  if (got) { cb.harv = 0.15; remaining -= got; if (playing) cb.tank = Math.min(TM, cb.tank + got); }
  else cb.harv -= dt;
  if (!playing && remaining < COLS * ROWS * 0.25) { demoWeek(); drawField(); remaining = COLS * ROWS; }
  if (cb.harv > 0) {
    for (let i = 0; i < 2; i++) parts.push({ x: cb.x - fx * 16 + rx * rnd(-6, 6), y: cb.y - fy * 16 + ry * rnd(-6, 6),
      vx: -fx * rnd(15, 35) + rnd(-8, 8), vy: -fy * rnd(15, 35) + rnd(-8, 8), life: rnd(0.4, 0.9), col: pick(['#f6dc7a', '#e3c26a', '#c9a24a', '#fff3c0']) });
    if (playing && (sndT.work -= dt) <= 0) { Snd.harvest(); sndT.work = 0.08; }
  }
  if (!playing) return;
  // Steine
  for (let i = wk.stones.length - 1; i >= 0; i--) {
    const s = wk.stones[i], rad = [0, 4, 6, 8][stoneSz(s)];
    let hit = Math.hypot(s.x - cb.x, s.y - cb.y) < rad + 10;
    for (let lx = -hh; lx <= hh && !hit; lx += 5) hit = Math.hypot(s.x - (cb.x + rx * lx + fx * 23), s.y - (cb.y + ry * lx + fy * 23)) < rad + 4;
    if (!hit || (s.cool && t < s.cool)) continue;
    if (wk.crush > 0) {   // Brecher: Stein wird zerschlagen, der Drescher fährt einfach weiter
      wk.crush--; wk.stones.splice(i, 1); wk.sawSnap = { t, k: wk.crush };
      crumbleStone(s); burst(s.x, s.y, 8, ['#fff', '#a8aaa4'], 30);
      shake = 0.3; Snd.crush(); vibrate([40, 20, 25, 20, 15]);
      addFloat(s.x, s.y - 12, 'ZERBROCHEN! NOCH ' + wk.crush, '#ffe060');
      continue;
    }
    wk.stones.splice(i, 1); crumbleStone(s); wk.costS = (wk.costS || 0) + 1;   // ohne Brecher: Stein geht trotzdem kaputt, kostet aber Reparatur am Zahltag
    { const dx = cb.x - s.x, dy = cb.y - s.y, d = Math.hypot(dx, dy) || 1; cb.x += dx / d * 10 - fx * 6; cb.y += dy / d * 10 - fy * 6; }
    burst(s.x, s.y, 16, [PAL.stone, PAL.stoneHi, PAL.stoneDk, '#fff']);
    shake = 0.6; Snd.stone(); vibrate([90, 40, 90, 40, 140]);
    cb.stall = 1; smokePuff(34, 85);
    addFloat(s.x, s.y - 12, 'STEIN! MOTOR AUS', PAL.redHi);
  }
  if (cb.stall > 0) {
    smoke(0.9, dt); if (Math.random() < dt * 25) smokePuff(1, 45);
    cb.stall -= dt;
    if (cb.stall <= 0) { cb.stall = 0; Snd.ignition(); addFloat(cb.x, cb.y - 34, 'WEITER GEHTS!', '#9fe08a'); }
  }
  if (full && !cb.fullWarned) { cb.fullWarned = true; Snd.full(); addFloat(cb.x, cb.y - 34, 'TANK VOLL!', PAL.y1); }
  if (cb.tank < TM * 0.9) cb.fullWarned = false;
  // Abladen
  cb.unloading = null;
  const cap = harvestCap(), capFull = wk.harvest >= cap - 0.01;
  if (cb.tank > 0) {
    const tip = pipeTip(), near = trailers.filter(pipeOver).sort((a, b) => Math.hypot(a.x - tip.x, a.y - tip.y) - Math.hypot(b.x - tip.x, b.y - tip.y));
    const free = near[0] && near[0].korn < trailerCap() - 0.01 ? near[0] : null;   // nur der nächste Hänger
    if (free) cb.unloading = free;
    else if (near.length && !cb.capWarned) { cb.capWarned = true; Snd.buzz(); }
    if (!near.length) cb.capWarned = false;
  }
  // alle Hänger voll beladen, oder Feld leer und Korntank leer: der Tag spult sofort bis zum Abend vor
  if (!wk.ffReason && (capFull || (remaining === 0 && cb.tank <= 0))) {
    wk.ffReason = capFull ? 'full' : 'done'; wk.fastFrom = Math.max(0.5, time); Snd.fanfare();
    addFloat(cb.x, cb.y - 36, capFull ? 'HÄNGER VOLL!' : 'FELD FERTIG!', PAL.y1);
  }
  if (cb.unloading) {
    const tr = cb.unloading, amt = Math.min(cb.tank, UNLOAD_RATE * dt, trailerCap() - tr.korn);
    cb.tank -= amt; tr.korn += amt; wk.harvest += amt; cb.batch += amt;
    if (tr.korn > trailerCap() - 0.5) { wk.harvest += trailerCap() - tr.korn; tr.korn = trailerCap(); }   // Rundungsrest: voll ist voll
    if (cb.tank < 0.5) cb.tank = 0;
    tr.fill = clamp(tr.korn / trailerCap(), 0, 1); wk.loads = trailers.map(w => w.korn);
    if (tr.korn >= trailerCap() - 0.01) { cb.unloading = null; finishBatch(); Snd.buzz(); return; }
    const { x: tx, y: ty } = pipeTip();
    const dx = tr.x - tx, dy = tr.y - ty, dl = Math.hypot(dx, dy) || 1;
    for (let k = 0; k < 10; k++) { const sp = rnd(75, 105); parts.push({ x: tx + rnd(-2, 2), y: ty + rnd(-2, 2), vx: dx / dl * sp + rnd(-10, 10), vy: dy / dl * sp + rnd(-10, 10), life: Math.min(0.6, dl / sp), col: pick([PAL.grain, PAL.grainHi, PAL.y2, '#fff6c0']) }); }
    if ((sndT.unload -= dt) <= 0) { Snd.unloadBlip(1 - cb.tank / TM); sndT.unload = 0.07; }
    if (cb.tank <= 0) {
      cb.tank = 0; finishBatch();
    }
  } else if (cb.batch > 0) finishBatch();
}
// Heimweg: vor das Tor, dann ganz hinein (bis die Maschine komplett in der Scheune steht)
const homeWps = () => [[BARN.x, BARN.top - 44], [BARN.x, BARN.top + 52]];
const IN_BARN = 40;
function homeLeft(o) {
  const w = homeWps(), [a, b] = w;
  return (o.wp ? 0 : Math.hypot(o.x - a[0], o.y - a[1])) + Math.hypot((o.wp ? o.x : a[0]) - b[0], (o.wp ? o.y : a[1]) - b[1]);
}
// fährt o (x, y, a, wp) ein Stück Richtung Scheune; true, wenn ganz drin
function driveHome(o, dt, v, turn) {
  const wps = homeWps();
  if (!o.wp && Math.hypot(o.x - wps[0][0], o.y - wps[0][1]) < 14) o.wp = 1;
  const [tx, ty] = wps[o.wp || 0];
  let da = Math.atan2(ty - o.y, tx - o.x) - o.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  o.a += clamp(da, -turn * dt, turn * dt);
  o.x += Math.cos(o.a) * v * dt; o.y += Math.sin(o.a) * v * dt;
  return o.wp && o.y > BARN.top + IN_BARN;
}
function balerContact(dt) {
  const bfx = Math.cos(baler.a), bfy = Math.sin(baler.a), brx = -bfy, bry = bfx, fx = Math.cos(cb.a), fy = Math.sin(cb.a);
  const bw = laneGap() / 2, bc = [[0, 0, 12], [-bfx * 16, -bfy * 16, 12]];
  for (let lx = -bw; lx <= bw; lx += 8) bc.push([-bfx * 29 + brx * lx, -bfy * 29 + bry * lx, 5]);   // Pick-up
  let hit = false, px = 0, py = 0;
  for (const [bx, by, br] of bc) for (const [ox, oy, r] of [[0, 0, 12], [fx * 20, fy * 20, 10], [-fx * 14, -fy * 14, 10]]) {
    const dx = cb.x + ox - (baler.x + bx), dy = cb.y + oy - (baler.y + by), d = Math.hypot(dx, dy);
    if (d >= br + r) continue;
    hit = true; px += dx / (d || 1); py += dy / (d || 1);
  }
  // nur beim ersten Berühren: kurzer Rückstoß, Motor aus – die Presse schiebt danach nicht weiter, sie fährt einfach durch
  const fresh = hit && !cb.balerTouch;
  cb.balerTouch = hit;
  if (fresh && !(cb.stall > 0)) {
    const pl = Math.hypot(px, py) || 1; cb.x += px / pl * 8; cb.y += py / pl * 8;
    cb.stall = 2; smokePuff(34, 85); shake = 0.6; Snd.stone(); vibrate([90, 40, 140]);
    addFloat(cb.x, cb.y - 34, 'RUMMS! MOTOR AUS', PAL.redHi);
  }
  if (cb.stall > 0) {
    smoke(0.9, dt); if (Math.random() < dt * 25) smokePuff(1, 45);
    cb.stall -= dt;
    if (cb.stall <= 0) { cb.stall = 0; Snd.ignition(); addFloat(cb.x, cb.y - 34, 'WEITER GEHTS!', '#9fe08a'); }
  }
}
// Presse fertig (oder Hänger voll / Fahrer schon heim): zügig zurück in die Scheune, erst dann ist der Tag vorbei
// Rückweg der Presse: im Uhrzeigersinn außen ums Feld (oben -> rechts -> unten), dann in die Scheune
function balerRing() {
  const off = 28, xl = MARGIN - off, xr = MARGIN + FW + off, ty = MARGIN - off, by = MARGIN + FH + off;
  const cx = MARGIN + FW / 2, cy = MARGIN + FH / 2, ang = (x, y) => Math.atan2(y - cy, x - cx);
  const th = ang(baler.x, baler.y), up = a => { while (a <= th + 0.05) a += Math.PI * 2; return a; };
  const goal = up(ang(BARN.x, by));
  return [[xl, ty], [xr, ty], [xr, by], [xl, by]].map(p => [p, up(ang(p[0], p[1]))]).filter(q => q[1] < goal).sort((a, b) => a[1] - b[1]).map(q => q[0]).concat([[BARN.x + 26, by]]);   // etwas rechts vom Tor, damit die Kurve hinein mittig endet
}
function balerLeft() {
  const r = baler.ring || []; let d = 0, x = baler.x, y = baler.y;
  for (const [px, py] of r) { d += Math.hypot(px - x, py - y); x = px; y = py; }
  return d + (r.length ? homeLeft({ x, y }) : homeLeft(baler));
}
function balerHome(dt) {
  if (!baler.home) { baler.ring = balerRing(); baler.home = { p0: dayPlay(), d0: Math.max(1, balerLeft()) }; }
  const v = 115; baler.odo += v * dt;
  if (baler.ring.length) {
    const [tx, ty] = baler.ring[0];
    let da = Math.atan2(ty - baler.y, tx - baler.x) - baler.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    baler.a += clamp(da, -4 * dt, 4 * dt);
    baler.x += Math.cos(baler.a) * v * dt; baler.y += Math.sin(baler.a) * v * dt;
    if (Math.hypot(tx - baler.x, ty - baler.y) < 16) baler.ring.shift();
    return;
  }
  if (driveHome(baler, dt, v, 4)) { baler.parked = true; Snd.engineOff(); }   // Presse steht in der Scheune, der Tag läuft weiter
}
function updateBaler(dt) {
  // Presse fertig, nichts mehr im Feld und nichts auf der Gabel: Tag spult sofort vor
  if (!wk.fastFrom && (baler.d >= sow.len || (baler.made || 0) >= maxBales()) && !wk.bales.length && !cb.carry) {
    wk.ffReason = 'done'; wk.fastFrom = Math.max(0.5, time); Snd.fanfare(); addFloat(cb.x, cb.y - 36, 'ALLES EINGESAMMELT!', PAL.y1);
  }
  if (baler.parked) return;
  if (baler.d >= sow.len || wk.baleEnd) { balerHome(dt); return; }
  baler.d = Math.min(sow.len, baler.d + baler.speed * dt);
  const p0 = sowPos(baler.d);
  baler.odo += Math.hypot(p0.x - baler.x, p0.y - baler.y);
  baler.x = p0.x; baler.y = p0.y; baler.a = p0.a;
  const fx = Math.cos(baler.a), fy = Math.sin(baler.a), rx = -fy, ry = fx;
  let got = 0;
  const bw = laneGap() / 2;
  for (let lx = -bw; lx <= bw; lx += 3) for (const d of [24, 28, 32]) got += workCell(baler.x + rx * lx - fx * d, baler.y + ry * lx - fy * d, STUBBLE, BALED);
  if (got) {
    baler.acc += got;
    if (Math.random() < 0.6) parts.push({ x: baler.x - fx * 28 + rx * rnd(-bw, bw), y: baler.y - fy * 28 + ry * rnd(-bw, bw), vx: rnd(-10, 10), vy: rnd(-10, 10), life: rnd(0.3, 0.6), col: pick(['#e8c860', '#fff0a0', '#c9a040']) });
  }
  // nur einen Ballen auswerfen, wenn genug Stroh für einen ganzen drin ist
  const BC = baleCells();
  if (baler.acc >= BC && (baler.made || 0) < maxBales()) {
    baler.acc -= BC; baler.made = (baler.made || 0) + 1;
    const bx = baler.x - fx * 34, by = baler.y - fy * 34;
    wk.bales.push({ x: clamp(bx, MARGIN + 6, MARGIN + FW - 6), y: clamp(by, MARGIN + 6, MARGIN + FH - 6) });
    Snd.baleDrop(); burst(bx, by, 8, ['#e8c860', '#fff0a0', '#c9a040'], 30);
  }
}
function loaderWork(fx, fy, playing) {
  if (!playing || !cb.started || cb.imp) return false;
  const Fx = cb.x + fx * 38, Fy = cb.y + fy * 38;
  if (!cb.carry) {
    for (let i = wk.bales.length - 1; i >= 0; i--) {
      const b = wk.bales[i];
      if (Math.hypot(b.x - Fx, b.y - Fy) < 13) { wk.bales.splice(i, 1); cb.carry = true; Snd.pick(); Snd.hydraulic(true); vibrate(25); break; }
    }
  } else {
    // nur abladen, wenn die Gabel mit dem Ballen über der Ladefläche ist
    const near = trailers.filter(tr => Fx > tr.x - 16 && Fx < tr.x + 17 && Fy > tr.y - 24 && Fy < tr.y + 27);
    const tr = near[0] && near[0].bales < BALES_PER_TRAILER ? near[0] : null;
    if (near[0] && !tr && t - (cb.fullBuzz || 0) > 1) { cb.fullBuzz = t; Snd.buzz(); }
    if (tr) {
      cb.carry = false; tr.bales++; wk.balesDelivered++;
      Snd.baleLoad(); Snd.hydraulic(false); setTimeout(() => Snd.coin(), 180); vibrate([30, 30, 20]);
      addFloat(tr.x, tr.y - 52, '+' + baleEur() + ' €', '#9fe08a', true);
      burst(tr.x, tr.y - 10, 10, ['#e8c860', '#fff0a0', '#c9a040'], 35);
    }
  }
  // alle Ballenhänger voll beladen: der Tag spult sofort bis zum Abend vor
  if (!wk.baleFull && !freeBaleTrailer()) { wk.baleFull = true; wk.ffReason = 'full'; wk.fastFrom = Math.max(0.5, time); Snd.fanfare(); addFloat(cb.x, cb.y - 36, 'HÄNGER VOLL!', PAL.y1); }
  return false;
}
function drawBale(x, y, rot) {
  x = Math.round(x); y = Math.round(y);
  if (rot) { g.drawImage(baleCv(9, 13), x - 5, y - 7); return; }   // längs für den Hänger
  R(x - 5, y + 5, 14, 2, 'rgba(0,0,0,0.25)');
  g.drawImage(baleCv(12, 10), x - 7, y - 6);
}
// Ballenhänger: gleicher Wagen wie beim Liefern, mit Bretterboden und bis zu 4 Ballen (2 x 2, hinten zuerst)
function buildBaleWagon(n) {
  return sprCanvas(R => {
    bigWagonFrame(R);
    for (let k = -15; k < 22; k += 5) R(-11, k, 23, 1, PAL.woodDk);   // Bretterboden
    for (let i = 0; i < n; i++) {   // 2 x 2 Ballen längs, hinten zuerst (gleich groß wie am Frontlader)
      const x = -5 + (i % 2) * 11, y = 13 - ((i / 2) | 0) * 16;
      balePx(R, x - 4, y - 6, 9, 13, false, i * 3);
    }
  });
}
function drawBaleTrailer(tr) {
  drawTrainHead(tr);
  const n = Math.min(tr.bales, BALES_PER_TRAILER);
  blitRot(rotFine('WB_' + n, () => buildBaleWagon(n), -Math.PI / 2), tr.x, tr.y);
}
function drawBalerVehicle() {
  const wf = wheelFrame(baler.odo), w = laneGap() / 2, st = steerVis(baler, baler.a);
  const gl = goreLv(baler.gore || 0), s0 = rotFine('b' + w + '_' + wf + '_' + st + 'g' + gl, () => goreify(buildTractor('baler', w, wf, st), gl), baler.a);
  const x = Math.round(baler.x) - RSPR / 2, y = Math.round(baler.y) - RSPR / 2;
  g.drawImage(s0.sh, x + 2, y + 3); g.drawImage(s0.spr, x, y);
}
// Zombie (Feldgröße), steht/läuft; lie = liegt aufgespießt
function zombiePix(x, y, anim, sd = 0, lie = false) {
  x = Math.round(x); y = Math.round(y);
  const skin = ZSKIN[sd % 3], cl = ZCLOTH[sd % 5];
  if (lie) {   // quer auf der Gabel, zappelt
    const w = Math.round(Math.sin(anim * 14));
    R(x - 7, y - 3, 14, 6, PAL.out); R(x - 6, y - 2, 6, 4, cl); R(x, y - 2, 4, 4, '#2a2a40'); R(x - 9, y - 2, 4, 4, PAL.out); R(x - 8, y - 1, 2, 2, skin);
    R(x + 4, y - 3 + w, 3, 2, skin); R(x - 4, y + 2 - w, 2, 2, skin); R(x - 3, y - 1, 2, 2, '#a01010'); R(x - 8, y - 1, 1, 1, '#ff2020');
    return;
  }
  const leg = Math.floor(anim * 4) % 2, sw = Math.round(Math.sin(anim * 2.5));
  R(x - 4, y + 7, 9, 2, 'rgba(0,0,0,0.25)');
  R(x - 3 + sw, y - 9, 6, 6, PAL.out); R(x - 2 + sw, y - 8, 4, 4, skin); R(x - 2 + sw, y - 8, 4, 1, '#5a6a48');
  R(x - 1 + sw, y - 6, 1, 1, '#ff2020'); R(x + 1 + sw, y - 6, 1, 1, '#ff2020');
  R(x - 3, y - 3, 7, 7, PAL.out); R(x - 2, y - 2, 5, 5, cl); R(x - 1, y - 1, 2, 2, '#8a1010'); R(x + 2, y + 1, 1, 2, skin);
  R(x - 6, y - 2 + sw, 3, 2, PAL.out); R(x + 4, y - 3 - sw, 3, 2, PAL.out); R(x - 5, y - 2 + sw, 2, 1, skin); R(x + 4, y - 3 - sw, 2, 1, skin);   // Arme nach vorn
  R(x - 2 + leg, y + 4, 2, 3, '#2a2a40'); R(x + 1 - leg, y + 4, 2, 3, '#2a2a40');
}
// Blut direkt auf den Boden malen (bleibt liegen)
function paintBlood(x, y, n, rad) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.283, d = Math.random() * rad;
    fg.fillStyle = pick(['#6a0c0c', '#8a1010', '#b41c1c', '#5a0808']);
    fg.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), 1 + (Math.random() < 0.4 ? 1 : 0), 1 + (Math.random() < 0.3 ? 1 : 0));
  }
}
function paintCorpse(x, y, sd) {
  paintBlood(x, y, 70, 10);
  x = Math.round(x); y = Math.round(y);
  const skin = ZSKIN[sd % 3], cl = ZCLOTH[sd % 5];
  fg.fillStyle = PAL.out; fg.fillRect(x - 5, y - 2, 11, 5);
  fg.fillStyle = cl; fg.fillRect(x - 3, y - 1, 5, 3);
  fg.fillStyle = skin; fg.fillRect(x - 5, y - 1, 2, 2); fg.fillRect(x + 3, y + 1, 2, 1); fg.fillRect(x + 4, y - 2, 1, 1);
}
// zerfetzter, blutiger Strohballen am Boden
function paintBrokenBale(x, y) {
  paintBlood(x, y, 80, 12);
  x = Math.round(x); y = Math.round(y);
  for (let k = 0; k < 70; k++) {
    const a = Math.random() * 6.283, d = Math.random() * 11;
    fg.fillStyle = pick(['#e8c860', '#c9a040', '#a01818', '#7a1010', '#d84030', '#c9a040']);
    fg.fillRect(Math.round(x + Math.cos(a) * d * 1.2), Math.round(y + Math.sin(a) * d * 0.8), 1 + (Math.random() < 0.5 ? 1 : 0), 1);
  }
  fg.fillStyle = PAL.out; fg.fillRect(x - 6, y - 4, 10, 7);
  fg.fillStyle = '#8a1010'; fg.fillRect(x - 5, y - 3, 8, 5);
  fg.fillStyle = '#c9a040'; fg.fillRect(x - 5, y - 1, 8, 1); fg.fillRect(x - 3, y - 3, 1, 5);
  fg.fillStyle = '#b41c1c'; fg.fillRect(x + 1, y - 3, 2, 2);
}
function squashZombie(z, big) {
  z.dead = true; if (mode() === 'harvest') wk.costZ = (wk.costZ || 0) + 1;   // Mähdrescher-Reparatur am Zahltag
  paintCorpse(z.x, z.y, z.sd);
  burst(z.x, z.y, big ? 26 : 16, ['#b41c1c', '#e04848', '#6a0c0c', ZSKIN[z.sd % 3]], big ? 70 : 50);
  Snd.splat(); vibrate([40, 20, 40]); shake = Math.max(shake, 0.25);
}
function spawnFieldZombie() {
  // Zombies kommen nur vom Kartenrand herein, nie mitten im Bild: Startpunkt liegt außerhalb der Karte und außerhalb der Sicht
  const cx = LW >= W ? W / 2 : clamp(cam.x, LW / 2, W - LW / 2), cy = LH >= H ? H / 2 : clamp(cam.y, LH / 2, H - LH / 2);
  const vl = cx - LW / 2 - 10, vr = cx + LW / 2 + 10, vt = cy - LH / 2 - 10;
  const side = Math.random();
  let x, y;
  if (side < 0.35) { x = Math.min(-10, vl); y = rnd(MARGIN, MARGIN + FH); }
  else if (side < 0.7) { x = Math.max(W + 10, vr); y = rnd(MARGIN, MARGIN + FH); }
  else { x = rnd(MARGIN, MARGIN + FW); y = Math.min(-10, vt); }
  const st = apocStage();
  wk.zombies.push({ x, y, v: st === 2 ? rnd(16, 26) : rnd(9, 15), anim: rnd(0, 3), sd: (Math.random() * 1000) | 0, wob: rnd(0, 6), wander: Math.random() < 0.5 });   // die Hälfte schlurft nur ziellos herum
  if (Math.random() < 0.5) Snd.groan();
}
// Zombies laufen langsam auf die Maschine zu; Berührung je nach Fahrzeug
// Sperrflächen für Zombies: Scheune sowie der geparkte Trecker mit seinen Hängern (Ernten und Ballenpressen)
function zombieZones() {
  const Z = [[BARN.x - BARN.w / 2, BARN.top, BARN.w, BARN.h]];
  if ((mode() === 'harvest' || mode() === 'bale') && trailers.length) {   // der ganze Zug als ein Block, damit keiner an den Lücken hängen bleibt
    const rs = trailers.flatMap(trailerRects), x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
    Z.push([x0, y0, Math.max(...rs.map(r => r[0] + r[2])) - x0, Math.max(...rs.map(r => r[1] + r[3])) - y0]);
  }
  return Z;
}
// schiebt einen Zombie aus der Sperrfläche zur nächsten Kante und lässt ihn daran entlang ums Hindernis laufen
function zombieBlock(z, gx, gy, step, px = z.x, py = z.y) {
  const P = 5; let touch = false;
  for (const [x, y, w, h] of zombieZones()) {
    const L = x - P, T = y - P, Rr = x + w + P, B = y + h + P;
    if (z.x <= L || z.x >= Rr || z.y <= T || z.y >= B) continue;
    touch = true;
    const dep = [z.y - T, Rr - z.x, B - z.y, z.x - L];   // Kanten im Uhrzeigersinn: oben, rechts, unten, links
    let e = dep.indexOf(Math.min(...dep));
    // Umlaufrichtung (1 = im Uhrzeigersinn) einmal wählen und beibehalten; an der Ecke geht es auf der nächsten Kante weiter, sonst pendelt er dort
    if (z.turn && z.edge != null) { const nx = (z.edge + z.turn + 4) % 4; if (dep[nx] < 3) e = nx; }
    if (!z.turn) z.turn = (e === 0 ? gx > (L + Rr) / 2 : e === 1 ? gy > (T + B) / 2 : e === 2 ? gx < (L + Rr) / 2 : gy < (T + B) / 2) ? 1 : -1;
    z.edge = e;
    // an der Kante zählt nur die Umlaufrichtung, nicht der Zug zum Ziel (sonst bleibt er an der Wand stehen)
    if (e === 0) { z.y = T; z.x = px + z.turn * step; } else if (e === 1) { z.x = Rr; z.y = py + z.turn * step; }
    else if (e === 2) { z.y = B; z.x = px - z.turn * step; } else { z.x = L; z.y = py - z.turn * step; }
    px = z.x; py = z.y;
  }
  if (touch) z.turnT = 90; else if (z.turn && --z.turnT <= 0) { z.turn = 0; z.edge = null; }
}
function updateFieldZombies(dt) {
  const st = apocStage(), Z = wk.zombies || (wk.zombies = []);
  if (st && cb.started && !cb.home && !cb.autoHome) {
    const w = save.week || 1, maxN = [0, 0, 0, 4, 5, 6, 7, 8][w] ?? 8, rate = 1 / ([0, 0, 0, 9, 7.5, 6, 5, 4.2][w] ?? 3.5);   // ab Woche 3 schon ordentlich Zombies
    if (Z.length < maxN && Math.random() < dt * rate) spawnFieldZombie();
  }
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx;
  for (let i = Z.length - 1; i >= 0; i--) {
    const z = Z[i];
    if (z.dead) { Z.splice(i, 1); continue; }
    z.anim += dt;
    // Wanderer laufen zu zufälligen Punkten auf dem Feld; erst wenn die Maschine nah ist, wittern sie sie und kommen hinterher
    if (z.wander && Math.hypot(cb.x - z.x, cb.y - z.y) < 55) z.wander = false;
    let gx = cb.x, gy = cb.y, sp = z.v;
    if (z.wander) {
      if (!z.tgt || Math.hypot(z.tgt[0] - z.x, z.tgt[1] - z.y) < 8 || (z.tgtT -= dt) <= 0) { z.tgt = [rnd(MARGIN + 10, MARGIN + FW - 10), rnd(MARGIN + 10, MARGIN + FH - 10)]; z.tgtT = rnd(4, 9); }
      gx = z.tgt[0]; gy = z.tgt[1]; sp = z.v * 0.55;
    }
    const dx = gx - z.x, dy = gy - z.y, d = Math.hypot(dx, dy) || 1, wob = Math.sin(t * 1.3 + z.wob) * 0.6;
    const zpx = z.x, zpy = z.y;
    z.x += (dx / d * Math.cos(wob) - dy / d * Math.sin(wob)) * sp * dt; z.y += (dy / d * Math.cos(wob) + dx / d * Math.sin(wob)) * sp * dt;
    zombieBlock(z, gx, gy, sp * dt, zpx, zpy);
    // die automatische Presse walzt Zombies einfach platt (auch bevor du losfährst)
    if (!z.dead && mode() === 'bale' && !baler.parked && Math.hypot(z.x - baler.x, z.y - baler.y) < 16) { squashZombie(z); baler.gore = (baler.gore || 0) + 1; continue; }   // fährt einfach weiter, wird nur blutiger
    if (!cb.started) continue;
    const ox = z.x - cb.x, oy = z.y - cb.y, lx = ox * rx + oy * ry, fw = ox * fx + oy * fy;
    const body = Math.abs(lx) < 11 && fw > -18 && fw < 16;
    if (cb.kind === 'plow') {
      const w = plowHalf(), bk = -fw - lx * PLOW_SKEW;
      if (body || (Math.abs(lx) < w + 3 && bk > 8 && bk < 28)) { squashZombie(z); cb.plowBlood = 4; addGore(); wk.seeds += SEED_ZOMBIE; addFloat(z.x, z.y - 10, '+' + SEED_ZOMBIE, '#9fe08a', false, 'sprout'); Snd.pling(); }
    } else if (cb.kind === 'seeder') {
      if (body || (Math.abs(lx) < seedHalf() + 2 && -fw > 8 && -fw < 26)) {
        if (state === 'play' && mode() === 'sow') {   // Blut verseucht die Saat drumherum; kostet Trecker-Reparatur wie beim Liefern
          if (cellAt(z.x, z.y) >= 0) newBlight(z.x, z.y);   // nur auf dem Acker verseucht das Blut die Saat
          wk.costSowZ = (wk.costSowZ || 0) + 10;
        }
        squashZombie(z); addGore();
      }
    } else if (cb.kind === 'combine') {
      const hh = headerHalf();
      const header = Math.abs(lx) < hh + 2 && fw > 14 && fw < 33;
      if (body && !header) { squashZombie(z); addGore(); }   // unter den Drescher selbst: einfach platt, Ernte bleibt sauber
      else if (header) {   // nur das Mähwerk macht die Ernte rot und kaputt
        squashZombie(z, true); addGore();
        if (cb.tank >= 1 && !cb.dump) { cb.dump = true; cb.blood = true; cb.unloading = null; Snd.gush(); vibrate([120, 40, 160]); }
        // Schaden wie beim Stein: ein Zahn vom Sägeblatt bricht ab, ohne Zähne geht kurz der Motor aus
        if (wk.crush > 0) {
          wk.crush--; wk.sawSnap = { t, k: wk.crush }; Snd.crush();
          addFloat(z.x, z.y - 12, 'ZAHN AB! NOCH ' + wk.crush, '#ffe060');
        } else if (!(cb.stall > 0)) {
          cb.stall = 1; smokePuff(34, 85); shake = 0.6; Snd.stone(); vibrate([90, 40, 140]);
          addFloat(z.x, z.y - 12, 'ZOMBIE! MOTOR AUS', PAL.redHi);
        }
      }
    } else if (cb.kind === 'loader') {
      if (!cb.imp && Math.abs(lx) < 9 && fw > 28 && fw < 46) { z.dead = true; addGore(); cb.imp = { ph: 'stop', t: 0, sd: z.sd, anim: 0, bale: !!cb.carry }; if (cb.carry) cb.redBale = true; Snd.splat(); Snd.groan(); vibrate([60, 30, 60]); shake = 0.3; burst(z.x, z.y, 12, ['#b41c1c', '#e04848', '#6a0c0c'], 40); }
      else if (body) { squashZombie(z); addGore(); if (state === 'play' && mode() === 'bale') { wk.costSowZ = (wk.costSowZ || 0) + 10; addFloat(z.x, z.y - 12, '-10 € REPARATUR', PAL.redHi); } }   // nur der Trecker selbst nimmt Schaden, Gabel und Ballen nicht
    }
  }
  // Blutstropfen fliegen und malen eine Spur auf den Boden
  const D = wk.drops || (wk.drops = []);
  for (let i = D.length - 1; i >= 0; i--) {
    const q = D[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96;
    if ((q.life -= dt) <= 0) { fg.fillStyle = q.c; fg.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); D.splice(i, 1); }
  }
}
// Drescher hat einen Zombie erwischt: steht, Rohr klappt aus, blutrote Ladung läuft da aus, wo er steht
function bloodDump(dt) {
  const tip = pipeTip(), fx = Math.cos(cb.a), fy = Math.sin(cb.a), ox = fy, oy = -fx;   // Rohr zeigt nach links
  const amt = Math.min(cb.tank, Math.max(60, tankMax() / 3.5) * dt);
  cb.tank -= amt;
  for (let k = 0; k < 6; k++) {
    const sp = rnd(25, 70), sx = rnd(-0.6, 0.6);
    wk.drops.push({ x: tip.x + rnd(-2, 2), y: tip.y + rnd(-2, 2), vx: (ox + oy * sx) * sp, vy: (oy - ox * sx) * sp, life: rnd(0.2, 0.7), c: pick(['#6a0c0c', '#8a1010', '#b41c1c', '#d02a2a']) });
  }
  if ((sndT.unload -= dt) <= 0) { Snd.unloadBlip(0.1 + Math.random() * 0.2); sndT.unload = 0.09; }
  if (cb.tank <= 0.5) {
    cb.tank = 0; cb.dump = false; cb.blood = false; cb.batch = 0;
    Snd.ignition(); vibrate(40);
  }
}
// Frontlader: aufgespießter Zombie -> langsam anhalten, ein Stück zurück, Zombie abstreifen, weiter
function updateImpale(dt) {
  const I = cb.imp; if (!I) return 1;
  I.t += dt; I.anim += dt;
  if (I.ph === 'stop') { if (I.t >= 0.8) { I.ph = 'back'; I.t = 0; Snd.hydraulic(false); } return Math.max(0, 1 - I.t / 0.8); }
  if (I.ph === 'back') {
    if (I.t >= 0.9) {
      const fx = Math.cos(cb.a), fy = Math.sin(cb.a);
      if (I.bale) {   // blutiger Ballen wird abgestreift und ist verloren
        paintBrokenBale(cb.x + fx * 38, cb.y + fy * 38);
        cb.carry = false; cb.redBale = false;
        addFloat(cb.x + fx * 38, cb.y + fy * 38 - 16, 'BALLEN KAPUTT', PAL.redHi);
      } else paintCorpse(cb.x + fx * 38, cb.y + fy * 38, I.sd);
      burst(cb.x + fx * 38, cb.y + fy * 38, 10, ['#b41c1c', '#6a0c0c'], 30); Snd.splat();
      I.ph = 'go'; I.t = 0; Snd.ignition();
    }
    return -0.45;
  }
  if (I.t >= 0.3) cb.imp = null;
  return Math.min(1, I.t / 0.3);
}
function finishBatch() { addFloat(cb.x, cb.y - 30, '+' + Math.round(cb.batch), PAL.y1); Snd.unloadDone(); cb.batch = 0; }

// ---------- Update: DI säen (selbst lenken, Saat läuft durchgehend) ----------
// jede gepflügte Zelle unter den Säscharen bekommt 1 Saat, solange der Vorrat reicht
function sowWork(dt, fx, fy, rx, ry, playing) {
  if (!playing || !cb.started || !cb.moving || cb.home) return;
  const w = seedHalf();
  // Stein erwischt: wie beim Mähdrescher ohne Brecher – Stein zerbricht, Motor raucht kurz, Reparatur am Zahltag
  if (!(cb.stall > 0)) for (let i = wk.stones.length - 1; i >= 0; i--) {
    const s = wk.stones[i], rad = [0, 4, 6, 8][stoneSz(s)];
    let hit = Math.hypot(s.x - cb.x, s.y - cb.y) < rad + 9;
    for (let lx = -w; lx <= w && !hit; lx += 4) hit = Math.hypot(s.x - (cb.x + rx * lx - fx * 17), s.y - (cb.y + ry * lx - fy * 17)) < rad + 4;
    if (!hit) continue;
    wk.stones.splice(i, 1); crumbleStone(s); wk.costSowZ = (wk.costSowZ || 0) + 100;
    burst(s.x, s.y, 16, [PAL.stone, PAL.stoneHi, PAL.stoneDk, '#fff']);
    shake = 0.6; Snd.stone(); vibrate([90, 40, 90, 40, 140]);
    cb.stall = 1; smokePuff(34, 85);
    addFloat(s.x, s.y - 12, 'STEIN! MOTOR AUS', PAL.redHi);
    break;
  }
  if (cb.stall > 0) {
    smoke(0.9, dt); if (Math.random() < dt * 25) smokePuff(1, 45);
    cb.stall -= dt;
    if (cb.stall <= 0) { cb.stall = 0; Snd.ignition(); addFloat(cb.x, cb.y - 34, 'WEITER GEHTS!', '#9fe08a'); }
    return;
  }
  let n = 0;
  if (wk.seeds > 0 && !cb.autoHome) for (let lx = -w + 1; lx <= w - 1 && wk.seeds > 0; lx += 3) for (const d of [13, 17, 21]) {
    const i = cellAt(cb.x + rx * lx - fx * d, cb.y + ry * lx - fy * d);
    if (i < 0 || wk.cells[i] !== PLOWED) continue;
    wk.cells[i] = SPROUT; drawCell(i % COLS, (i / COLS) | 0); wk.seeds--; n++;
    if (wk.seeds <= 0) break;
  }
  // Körner rieseln aus den Säscharen, dahinter etwas Staub
  const onAcker = cellAt(cb.x - fx * 18, cb.y - fy * 18) >= 0;
  if (onAcker && wk.seeds > 0 && !cb.autoHome) for (let k = 0; k < 2; k++) {
    const lx = rnd(-w, w);
    parts.push({ x: cb.x - fx * 22 + rx * lx, y: cb.y - fy * 22 + ry * lx, vx: -fx * rnd(4, 12) + rnd(-3, 3), vy: -fy * rnd(4, 12) + rnd(-3, 3), life: rnd(0.15, 0.35), col: pick(['#e8d898', '#c8a860', '#f4e8b0', '#8a6a40']) });
  }
  if (n && (sndT.work -= dt) <= 0) { Snd.sow(); sndT.work = 0.15; }
  if (wk.seeds <= 0 && !wk.seedOut) { wk.seedOut = true; cb.home = { t: 0, p0: dayPlay() }; cb.moving = false; Snd.buzz(); Snd.engineOff(); }   // Saat leer: Tag spult schnell bis zum Ende vor, kein Heimfahren
  if (n && !wk.sowAll && cellCount(PLOWED) === 0) { wk.sowAll = true; cb.home = { t: 0, p0: dayPlay() }; cb.moving = false; Snd.engineOff(); Snd.fanfare(); }   // alles eingesät: Tag spult schnell vor
}
// Raben: landen auf frischer Saat und fressen einzelne Zellen weg; der Trecker scheucht sie auf
// ab Woche 3 kommen auch Zombie-Raben: fressen schneller, mehr und lassen sich kaum verscheuchen
function updateCrows(dt) {
  const C = wk.crows || (wk.crows = []), w = save.week || 1;
  if (cb.started && !cb.home && !cb.autoHome && (wk.nCrow -= dt) <= 0) {
    wk.nCrow = rnd(3, 5.5) * (w < 3 ? 1.3 : 1) / (1 + 0.04 * w);   // ständig neue Raben, oft zu zweit oder dritt
    const n0 = C.length, max = 5 + Math.floor(w / 2);
    let here = C.filter(c => c.ph !== 'flee').length;
    for (let k = 1 + Math.floor(Math.random() * (w < 3 ? 2 : 3)); k > 0 && here < max; k--, here++) spawnCrow(w >= 3 && Math.random() < Math.min(0.75, 0.15 * (w - 2)));
    if (C.length === n0 && n0 < max) wk.nCrow = 0.6;   // noch keine Saat gefunden: gleich wieder probieren
  }
  for (let i = C.length - 1; i >= 0; i--) {
    const c = C[i]; c.t += dt; c.anim += dt;
    const dc = Math.hypot(c.x - cb.x, c.y - cb.y);
    if (c.ph !== 'flee') {
      // Zombie-Rabe unter dem Trecker: platt
      // überfahren: nur ein paar Federn, kein Schaden, keine Kosten
      if (c.ph === 'eat' && dc < 13 && cb.moving) { C.splice(i, 1); burst(c.x, c.y, c.zom ? 18 : 12, c.zom ? ['#2a2a30', '#4a5a40', '#6a0c0c', '#a01010', '#d8d0b0'] : ['#1c1c24', '#3a3a4a', '#555566'], 40); Snd.click(); continue; }
      // normale Raben hauen ab, sobald man näher kommt; Zombie-Raben weichen erst knapp aus und kommen gleich wieder
      const scare = c.zom ? (c.ph === 'eat' ? 18 : 0) : (c.ph === 'eat' ? 52 : 64);
      if (cb.started && dc < scare) {
        Snd.caw(c.zom); const a = Math.atan2(c.y - cb.y, c.x - cb.x) + rnd(-0.4, 0.4);
        if (c.zom) { c.ph = 'dodge'; c.t = 0; c.vx = Math.cos(a); c.vy = Math.sin(a); }
        else { c.ph = 'flee'; c.t = 0; c.vx = Math.cos(a); c.vy = Math.sin(a); }
      }
    }
    if (c.ph === 'fly') {
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), sp = c.zom ? 120 : 75;
      if (d < 3) { c.ph = 'eat'; c.t = 0; c.h = 0; Snd.caw(c.zom); continue; }
      c.x += dx / d * Math.min(d, sp * dt); c.y += dy / d * Math.min(d, sp * dt); c.h = Math.min(14, d * 0.4); c.dir = dx < 0 ? -1 : 1;
    } else if (c.ph === 'eat') {
      if (c.t < (c.zom ? 0.3 : 0.8)) continue;
      c.t = 0;
      const i0 = cellAt(c.x, c.y);
      if (i0 >= 0 && wk.cells[i0] === SPROUT) { wk.cells[i0] = PLOWED; drawCell(i0 % COLS, (i0 / COLS) | 0); c.ate++; wk.crowAte = (wk.crowAte || 0) + 1; parts.push({ x: c.x, y: c.y, vx: rnd(-8, 8), vy: rnd(-12, -4), life: 0.3, col: '#9fe08a' }); }
      if (c.ate >= (c.zom ? 8 : 3)) { c.ph = 'flee'; c.t = 0; const a = rnd(0, Math.PI * 2); c.vx = Math.cos(a); c.vy = Math.sin(a); continue; }
      // zur nächsten Saat-Zelle hüpfen
      const nb = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = cellAt(c.x + dx * CELL, c.y + dy * CELL); if (j >= 0 && wk.cells[j] === SPROUT) nb.push([dx, dy]); }
      if (nb.length) { const [dx, dy] = pick(nb); c.x += dx * CELL; c.y += dy * CELL; if (dx) c.dir = dx; }
      else { const tg = crowTarget(); if (tg) { c.tx = tg[0]; c.ty = tg[1]; c.ph = 'fly'; } else c.ph = 'flee'; }
    } else if (c.ph === 'dodge') {   // Zombie-Rabe flattert kurz zur Seite und stürzt sich gleich wieder auf die Saat
      c.x += c.vx * 130 * dt; c.y += c.vy * 130 * dt; c.h = Math.min(16, (c.h || 0) + 60 * dt); c.dir = c.vx < 0 ? -1 : 1;
      if (c.t > 0.45) { const tg = crowTarget(); if (tg) { c.tx = tg[0]; c.ty = tg[1]; c.ph = 'fly'; c.t = 0; } else { c.ph = 'flee'; c.t = 0; } }
    } else {   // wegfliegen und verschwinden
      const sp = c.zom ? 70 : 110;
      c.x += c.vx * sp * dt; c.y += c.vy * sp * dt; c.h = Math.min(30, (c.h || 0) + 40 * dt); c.dir = c.vx < 0 ? -1 : 1;
      if (c.x < -40 || c.y < -40 || c.x > W + 40 || c.y > H + 40 || c.t > 6) C.splice(i, 1);
    }
  }
}
function crowTarget() {
  for (let k = 0; k < 40; k++) { const i = (Math.random() * wk.cells.length) | 0; if (wk.cells[i] === SPROUT) return [MARGIN + (i % COLS) * CELL + 4, MARGIN + ((i / COLS) | 0) * CELL + 4]; }
  return null;
}
function spawnCrow(zom) {
  const tg = crowTarget(); if (!tg) return;
  const side = Math.random(), x = side < 0.5 ? (Math.random() < 0.5 ? -20 : W + 20) : rnd(0, W), y = side < 0.5 ? rnd(MARGIN, MARGIN + FH) : -20;
  wk.crows.push({ x, y, tx: tg[0], ty: tg[1], ph: 'fly', t: 0, anim: rnd(0, 1), h: 14, ate: 0, zom, dir: tg[0] < x ? -1 : 1, sd: (Math.random() * 99) | 0 });
  if (Math.abs(t - (wk.cawT || 0)) > 0.15) { wk.cawT = t; Snd.caw(zom); }   // ein Schwarm krächzt nicht übereinander
}
// Rabe in Seitenansicht (Pixel-Karten, nach rechts schauend; gespiegelt für links)
const CROW_SIT = ['......ooo....', '.....obbbo...', '.....obebkk..', 'oo..obbbbo...', 'obooobhbbbo..', 'obbbbhhbbbo..', '.obbbbbbbo...', '..ooooooo....', '....l..l.....'];
const CROW_UP = ['...oo..........', '..obho.........', '..obbho...ooo..', '...obbhoobbbo..', 'oo..obbbbbebkk.', 'obbbbbbbbbo....', '.ooooooooo.....'];
const CROW_DN = ['.........ooo...', 'oo......obebkk.', 'obbbbbbbbbo....', '.oobbbbbbo.....', '...obhbbo......', '...obho........', '....oo.........'];
function crowMap(map, x0, y0, d, col, headDy = 0, rot = -1) {
  const w = map[0].length;
  for (let j = 0; j < map.length; j++) for (let i = 0; i < w; i++) {
    let ch = map[j][i]; if (ch === '.') continue;
    if (rot >= 0 && (ch === 'b' || ch === 'h')) { const r = hash(i * 7 + rot, j * 13 + 5); if (r < 0.06) continue; if (r < 0.2) ch = 'f'; else if (r < 0.28) ch = 'r'; }   // Löcher, rohes Fleisch, Rippen
    const hd = j < 3 && i >= 5 ? headDy : 0;   // Kopf nickt beim Picken
    R(x0 + (d > 0 ? i : w - 1 - i), y0 + j + hd, 1, 1, col[ch]);
  }
}
function drawCrow(c) {
  const gx = Math.round(c.x), gy = Math.round(c.y), d = c.dir || 1, z = c.zom;
  const col = { o: PAL.out, b: z ? '#56643e' : '#1e1e2a', h: z ? '#94a464' : '#454560', e: z ? '#ff2a10' : '#f0f0f0', k: z ? '#c8c0a8' : '#e8a830', l: z ? '#c8c0a8' : '#e8a830', f: '#8a1410', r: '#d8d0b0' }, rot = z ? c.sd : -1;
  if (z && Math.random() < 0.06) parts.push({ x: c.x + rnd(-4, 4), y: c.y - (c.h || 0) - 2, vx: rnd(-5, 5), vy: rnd(4, 14), life: 0.5, col: pick(['#6a0c0c', '#38442e', '#2a2a20']) });   // tropft und verliert Federn
  if (c.ph === 'eat') {   // sitzt und pickt
    const peck = Math.sin(c.anim * 14) > 0.3 ? 2 : 0, x0 = gx - 6, y0 = gy - 8;
    R(gx - 5, gy + 1, 11, 2, 'rgba(0,0,0,0.25)');
    crowMap(CROW_SIT, x0, y0, d, col, peck, rot);
    if (z) { const ex = x0 + (d > 0 ? 7 : 5), ey = y0 + 2 + peck; R(ex - 1, ey - 1, 3, 3, 'rgba(255,40,10,' + (0.25 + 0.2 * Math.sin(t * 9)).toFixed(2) + ')'); R(x0 + (d > 0 ? 7 : 5), y0 + 5, 1, 2, '#b41c1c'); }   // glühendes Auge, Blut
    return;
  }
  const h = Math.round(c.h || 0), up = Math.sin(c.anim * (c.ph === 'flee' ? 22 : 16)) > 0, x0 = gx - 7, y0 = gy - h - 4;
  R(gx - 6, gy + 1, 13, 2, 'rgba(0,0,0,' + (0.25 - Math.min(0.15, h / 200)).toFixed(2) + ')');   // Schatten am Boden
  crowMap(up ? CROW_UP : CROW_DN, x0, y0, d, col, 0, rot);
  if (z) { const ex = x0 + (d > 0 ? 11 : 3), ey = y0 + (up ? 4 : 1); R(ex - 1, ey - 1, 3, 3, 'rgba(255,40,10,' + (0.25 + 0.2 * Math.sin(t * 9)).toFixed(2) + ')'); }   // glühendes Auge
}

// ---------- DO: Lieferfahrt ----------
const drv = { dist: 0, D: 7400, v: 75, px: 0, vx: 0, hist: [], trailers: 4, dmg: 0, inv: 0, obs: [], lost: [], zebras: [],
              nCar: 0, nDeer: 0, nPed: 0, nZebra: 0, nWalk: 0, cityTold: false };
const CAR_COLS = ['#d23c3c', '#3c6ed2', '#e0e0e0', '#3a3a3a', '#e8c03a', '#3ca050', '#a050c0', '#e07a2a'];
const SHIRTS = ['#d23c3c', '#3c6ed2', '#e8c03a', '#3ca050', '#a050c0', '#f0f0f0', '#e07a2a'];
const ruralEnd = () => 1800;          // bis hier Feldweg über die Wiese
const RTAPER = 90;                           // Übergang Feldweg -> Landstraße
const cityAt = () => 3700;   // Landstraße 1900, Stadt 3700 lang (doppelt so lang wie früher)          // ab hier Stadt
const PY = () => Math.round(LH * 0.62);
const scrY = wy => PY() - (wy - drv.dist);
function roadGeom() { const RW = Math.min(156, LW - 36); return { x0: Math.round(LW / 2), RW, L: Math.round(LW / 2 - RW / 2), R: Math.round(LW / 2 + RW / 2) }; }
// Nach der Stadt: Übergang (TAPER), S-Kurve (S_LEN), gerades Stück, dann Fabriktor bei D + FAB_OFF
const TAPER = 80, S_LEN = 320, FAB_OFF = TAPER + S_LEN + 70;
function sRoadX(wy) {
  const { x0, RW } = roadGeom(), A = Math.min(RW * 0.32, 46);
  const u = (wy - drv.D - TAPER) / S_LEN;
  return u <= 0 || u >= 1 ? x0 : x0 + A * Math.sin(u * Math.PI * 2);
}
function sRoadHalf(wy) {
  const { RW } = roadGeom(), u = clamp((wy - drv.D) / TAPER, 0, 1), k = u * u * (3 - 2 * u);
  return RW / 2 + (15 - RW / 2) * k;
}
// seitliche Grenzen des Trecker-Mittelpunkts: in der Stadt bis an die Häuser (über den Gehweg),
// an der Landstraße bis an den Zaun, auf dem Feldweg genauso weit wie in der Stadt
function driveLims(wy) {
  const { L, R: Rr } = roadGeom(), RE = ruralEnd();
  const ext = wy >= cityAt() || wy < RE + RTAPER ? 16 : 8;
  return [L + 9 - ext, Rr - 9 + ext];
}
function resetDrive() {
  const { x0, RW } = roadGeom();
  Object.assign(drv, { th: 0, st: 0, lat: 0, tr: Array.from({ length: wk.trailersStart }, () => ({ phi: 0, w: 0 })), tp: [] });
  Object.assign(drv, { dist: 0, px: x0 + RW * 0.125, vx: 0, splats: [], hist: [], trailers: wk.trailersStart, rage: rageMax(), turn: null, outro: null, v: 75, th: 0, st: 0, lat: 0, dmg: 0, inv: 0, obs: [], lost: [], zebras: [],
                       nCar: 0, nDeer: 120, nDeerF: null, nPed: 0, nZebra: 0, nWalk: 0, nPass: 500, nCyc: 120, nWreck: rnd(300, 700), nBike: rnd(900, 2200), nTruck: rnd(250, 600), nConvoy: rnd(1400, 2600), nHare: 160, nTree: 60, cityTold: false });
  trainPos();
  // Wiese am Anfang gleich mit ein paar Bäumen
  for (let wy = 60; wy < spawnAhead(); wy += rnd(40, 80)) spawnTree(wy, wy < SAFE_START);
}
// Hänger hängen an der Kupplung des Vordermanns: Deichsellänge 16, Hänger bis zur nächsten Kupplung 12
const HITCH_T = 13, BAR = 16, TAIL = 12;
function trainPos() {
  let hx = drv.px - Math.sin(drv.th) * HITCH_T, hy = drv.dist - Math.cos(drv.th) * HITCH_T;
  drv.tp = drv.tr.slice(0, drv.trailers).map(tr => {
    const sx = Math.sin(tr.phi), cy = Math.cos(tr.phi);
    const x = hx - sx * BAR, wy = hy - cy * BAR;
    hx = x - sx * TAIL; hy = wy - cy * TAIL;
    return { x, wy, a: tr.phi };
  });
}
const trailerWy = i => drv.tp[i] ? drv.tp[i].wy : drv.dist - 30 * (i + 1);
const trailerX = i => drv.tp[i] ? drv.tp[i].x : drv.px;
function spawnAhead() { return drv.dist + PY() + 40; }
const SAFE_START = 300;   // so weit (ca. 3-4 s Fahrt) steht am Anfang nichts im Fahrbereich
// Baum irgendwo auf der Wiese, über die ganze Bildbreite (outside = nur außerhalb des Fahrbereichs)
function spawnTree(wy, outside) {
  const { L, R: Rr } = roadGeom(), r = 5 + ((Math.random() * 3) | 0);
  let x = rnd(r + 2, LW - r - 2);
  if (outside && x > L - r - 6 && x < Rr + r + 6) {
    if (L - r - 8 < r + 2) return;   // zu schmal neben dem Fahrbereich
    x = Math.random() < 0.5 ? rnd(r + 2, L - r - 8) : rnd(Rr + r + 8, LW - r - 2);
  }
  drv.obs.push({ type: 'tree', x, wy, s: 0, vx: 0, r });
}
// Feldweg schlängelt sich; kurz vor der Landstraße läuft er gerade in die Mitte
function trackX(wy) {
  const { x0, RW } = roadGeom(), A = Math.min(RW / 2 - 18, 52), RE = ruralEnd();
  const f = clamp((RE - wy) / 140, 0, 1), k = f * f * (3 - 2 * f);
  return x0 + A * k * (0.65 * Math.sin(wy / 95 + 0.6) + 0.35 * Math.sin(wy / 41 + 2.1));
}
// Hase: hoppelt in kleinen Sprüngen schräg übers Feld
function hareAI(o, dt) {
  o.ph = (o.ph || 0) + dt;
  if (Math.random() < dt * (o.z ? 1.4 : 0.4)) { o.hx = -o.hx; o.dir = Math.sign(o.hx); }
  const c = o.ph % 0.75, jump = c < 0.42, n = Math.floor(o.ph / 0.75);
  if (jump && o.jn !== n) {   // neuer Sprung: oft schräg nach vorn oder hinten
    o.jn = n;
    const sp = Math.hypot(o.hx, 30) * rnd(0.9, 1.2), a = Math.random() < 0.65 ? rnd(0.45, 1.0) * (Math.random() < 0.5 ? 1 : -1) : rnd(-0.15, 0.15);
    o.jx = Math.sign(o.hx) * sp * Math.cos(a); o.js = sp * Math.sin(a) + (o.hs < 0 ? o.hs * 0.4 : 0);
  }
  o.vx = jump ? (o.jx ?? o.hx) : 0; o.s = jump ? (o.js ?? o.hs) : 0;
  o.hop = jump ? Math.sin(c / 0.42 * Math.PI) * 7 : 0;
}
// Woche 1–2 etwas weniger los, ab Woche 3 wie bisher, danach jede Woche mehr
// Liefer-Schwierigkeit: Stellschrauben für Hasen auf dem Feldweg und Zombie-Horden in der Stadt
const TUNE = { hare: 2.2, hordeN: 1.3, hordeGap: 0.8, car: 1.4, ped: 1.4 };   // per Bot-Simulation (Zombies jagen nicht mehr): W3 ~1,8/2, W6 ~2/3, W8 ~3/4, W10 ~4,8/5 Hänger
function trafficLevel() {
  const w = save.week, f = w <= 3 ? 0.7 + 0.15 * (w - 1) : Math.min(2.6, 1 + 0.15 * (w - 3));
  return 1.16 * f;
}
function updateDrive(dt) {
  const { x0, RW, L, R: Rr } = roadGeom();
  if (drv.trailers === 0 && !drv.turn) { drv.turn = { t: 0, v0: drv.v, p0: dayPlay() }; Snd.buzz(); }
  if (drv.turn) {
    const T = drv.turn; T.t += dt;
    drv.v = T.t < 0.6 ? T.v0 * (1 - T.t / 0.6) : 14;                     // anhalten …
    if (T.t >= 0.6) drv.th = Math.min(Math.PI, drv.th + 2.6 * dt);       // … und wenden
    { const [a, b] = driveLims(drv.dist); drv.dist += drv.v * Math.cos(drv.th) * dt; drv.px = clamp(drv.px + drv.v * Math.sin(drv.th) * dt, a, b); }
    drv.inv = 1; drv.lat = 0;
    for (let i = drv.obs.length - 1; i >= 0; i--) { const o = drv.obs[i]; if (isCar(o) && o.park) carPark(o, dt); else if (isCar(o) && o.lane != null) carAI(o, dt); if (o.wait > 0) continue; o.wy += (o.s || 0) * dt; o.x += (o.vx || 0) * dt; o.anim = (o.anim || 0) + dt; }
    if (T.t >= 2.2) endDay('turned');
    return;
  }
  if (drv.outro) { updateOutro(dt); return; }
  const diff = trafficLevel();
  drv.dist += drv.v * dt;
  drv.inv = Math.max(0, drv.inv - dt); drv.rageFlash = Math.max(0, (drv.rageFlash || 0) - dt); drv.god = Math.max(0, (drv.god || 0) - dt);
  // Schwerer Zug: Lenkung und Richtung reagieren träge, der Trecker rutscht etwas nach
  const heavy = 1 + 0.18 * drv.trailers;
  const sp = save.up.spur || 0, maxSt = 0.55 + 0.08 * sp, sIn = steerInput();   // Spurhalter: stärker einlenken …
  drv.st += (sIn * maxSt - drv.st) * Math.min(1, dt * 3.2 * (1 + 0.25 * sp) / heavy);   // … schneller reagieren …
  drv.th += (drv.st - drv.th) * Math.min(1, dt * 2.6 * (1 + 0.25 * sp) / heavy);
  drv.lat += (drv.v * Math.sin(drv.th) + sIn * 7 * sp - drv.lat) * Math.min(1, dt * 3.5);   // … und zusätzlich seitlich schieben
  drv.px += drv.lat * dt;
  { const [a, b] = driveLims(drv.dist); if (drv.px < a || drv.px > b) { drv.px = clamp(drv.px, a, b); drv.lat *= -0.2; drv.th *= 0.4; drv.st *= 0.5; } }
  drv.vx = drv.lat;
  // Hänger folgen der Kupplung mit etwas Trägheit -> leichtes Pendeln/Driften
  drv.tr.slice(0, drv.trailers).forEach((tr, i, arr) => {
    const lead = i === 0 ? drv.th : arr[i - 1].phi;
    const want = drv.v / BAR * Math.sin(lead - tr.phi);
    tr.w += (want - tr.w) * Math.min(1, dt * 5);
    tr.phi += tr.w * dt;
  });
  trainPos();
  const city = drv.dist >= cityAt();
  if (city && !drv.cityTold) { drv.cityTold = true; addFloat(drv.px, drv.dist + 40, 'STADT!', '#fff', true); }
  const step = drv.v * dt;
  const ahead = spawnAhead();
  const RE = ruralEnd(), roadOK = drv.dist > RE + RTAPER + (LH - PY()) + 60;
  if (ahead < RE - 10) {
    // Feldweg: Bäume und Hasen
    if ((drv.nTree -= step) <= 0) { drv.nTree = rnd(28, 60) / Math.sqrt(diff); spawnTree(ahead + rnd(0, 30)); }
    // schon im Wald am Anfang kreuzen Rehe den Feldweg
    if ((drv.nDeerF = (drv.nDeerF ?? rnd(180, 380)) - step) <= 0) {
      drv.nDeerF = rnd(380, 650) / diff;
      const fromL = Math.random() < 0.5, dir = fromL ? 1 : -1, wy = Math.max(SAFE_START + 80, ahead + rnd(30, 90)), trig = rnd(185, 235), herd = Math.random() < 0.3 ? 2 : 1;
      if (wy < RE - 30) for (let k = 0; k < herd; k++) { const z = Math.random() < apoc() * 0.85 * zEase(); drv.obs.push({ type: 'deer', x: (fromL ? L - 12 : Rr + 12) - dir * k * 13, wy: wy + k * rnd(-6, 6), s: 0, vx: 0, dir,
        phase: 'wait', trig: trig - k * 8, stopX: trackX(wy) + rnd(-10, 10), pause: z ? 0.2 : rnd(0.5, 1.1), spd: rnd(42, 56) * (z ? 1.35 : 1), z }); }
    }
    if ((drv.nHare -= step) <= 0) {
      drv.nHare = rnd(150, 260) / diff * TUNE.hare;
      const n = Math.random() < 0.3 ? 2 : 1;
      for (let k = 0; k < n; k++) { const d = Math.random() < 0.5 ? -1 : 1, z = Math.random() < apoc() * 0.85 * zEase(); drv.obs.push({ type: 'hare', x: rnd(L + 14, Rr - 14), wy: Math.max(SAFE_START + 40, ahead + rnd(0, 40) + k * 14), s: 0, vx: 0, hx: d * rnd(48, 72) * (z ? 1.4 : 1), hs: rnd(-60, 25), dir: d, ph: rnd(0, 0.7), z }); }
    }
  }
  const roadAhead = ahead > RE + RTAPER + 30;
  if (ahead < drv.D - 40 && roadAhead) {
    // Autos (Gegenverkehr erst, wenn der Zug selbst auf der Straße ist)
    if ((drv.nCar -= step) <= 0) {
      drv.nCar = (city ? rnd(70, 130) : rnd(110, 200)) / diff / (1 + 0.6 * horde()) * TUNE.car;   // Apokalypse: deutlich mehr Verkehr
      if (roadOK && Math.random() < 0.6) spawnCar(Math.random() < 0.5 ? 0 : 1, ahead, -rnd(50, 80));
      else { const ln = Math.random() < 0.6 ? 3 : 2; spawnCar(ln, ahead, drv.v * (ln === 3 ? rnd(0.35, 0.55) : rnd(0.55, 0.75))); }
    }
    // Auto von hinten überholt dich und schert vor dir ein
    if (roadOK && (drv.nPass -= step) <= 0) {
      drv.nPass = rnd(450, 800) / diff / (1 + horde());
      const free = [2, 3].filter(k => !trainInLane(k));
      if (free.length) { const c = spawnCar(pick(free), drv.dist - (LH - PY()) - 20, drv.v * rnd(1.5, 1.8) * (1 + 0.4 * horde())); if (c) c.cutIn = rnd(40, 70); }
    }
    // Apokalypse: Geisterfahrer kommen dir auf deiner Seite entgegen
    if (apocStage() && roadOK && (drv.nGhost = (drv.nGhost ?? rnd(250, 500)) - step) <= 0) {
      drv.nGhost = rnd(1300 - 950 * horde(), 1900 - 1250 * horde());
      const lane = pick([2, 3]), wy = ahead + 20;
      if (laneFree(lane, wy, 70)) drv.obs.push({ type: 'car', ghost: true, lane: null, to: null, x: laneX(lane), gx0: laneX(lane), wy, s: -rnd(70, 100), vx: 0, dir: -1, col: pick(CAR_COLS), blink: 0, cool: 1e9, ws: rnd(0, 6) });
    }
    if (roadOK && (drv.nTruck -= step) <= 0) {
      drv.nTruck = rnd(900, 1600) / Math.sqrt(diff);
      const same = Math.random() < 0.55, lane = same ? 3 : 0, semi = Math.random() < 0.4, sw = ahead + (semi ? 46 : 30);
      if (laneFree(lane, sw, semi ? 95 : 70)) drv.obs.push({ type: 'car', truck: true, lane, to: lane, x: laneX(lane), wy: sw, s: same ? drv.v * (semi ? rnd(0.22, 0.28) : rnd(0.25, 0.33)) : -(semi ? rnd(17, 23) : rnd(20, 28)), vx: 0,
        dir: same ? 1 : -1, col: pick(['#c83a2a', '#2a62b8', '#e0a020', '#3a8a4a', '#7a4ab0']), blink: 0, cool: rnd(6, 14), base: 0, semi });
      const tk = drv.obs[drv.obs.length - 1]; if (tk.truck && !tk.base) tk.base = tk.s;
    }
    if (roadOK && (drv.nBike -= step) <= 0) {
      drv.nBike = rnd(1500, 2800);
      drv.obs.push({ type: 'car', bike: true, lane: null, to: null, x: laneX(2) + rnd(-8, 8), wy: drv.dist - (LH - PY()) - 30, s: drv.v * rnd(2.3, 2.7), vx: 0, dir: 1, col: pick(['#e03030', '#2060d0', '#202020', '#f0c020', '#30a050', '#f07020', '#9040c0', '#e8e8e8']), jc: pick(['#2a2a34', '#6a3a1a', '#1a3a6a', '#7a1a1a', '#3a5a2a', '#c8c8c8']), hc: pick(['#f0f0f0', '#202020', '#e03030', '#f0c020', '#2060d0', '#30c0a0']), gx: null });
      { const b = drv.obs[drv.obs.length - 1]; b.ln = trainInLane(3) ? 2 : trainInLane(2) ? 3 : pick([2, 3]); b.x = laneX(b.ln); b.mode = 'lane'; }   // startet mitten in einer freien Spur
      Snd.bikeBy();
    }
    // ganz selten: Motorradkolonne (2–6), versetzt in der rechten Spur, der Erste vorne links, so langsam wie ein LKW
    if (roadOK && (drv.nConvoy -= step) <= 0) {
      drv.nConvoy = rnd(2200, 3600);
      const n = 2 + Math.floor(Math.random() * 5), sp = drv.v * rnd(0.26, 0.32), wy0 = ahead + 30;
      const grp = { m: [], next: rnd(5, 9) };   // m: von vorne nach hinten
      if (laneFree(3, wy0 + n * 18, n * 18 + 50)) for (let k = 0; k < n; k++) {
        grp.m.unshift({ grp });
        drv.obs.push(Object.assign(grp.m[0], { type: 'car', bike: true, convoy: true, lane: 3, to: 3, ln: 3, off: (n - 1 - k) % 2 ? 4 : -4, x: laneX(3) + ((n - 1 - k) % 2 ? 4 : -4), wy: wy0 + k * 36, s: sp, base: sp, vx: 0, dir: 1, cool: 1e9, mode: 'lane',
          col: pick(['#e03030', '#2060d0', '#202020', '#f0c020', '#30a050', '#f07020', '#9040c0', '#e8e8e8']), jc: pick(['#2a2a34', '#6a3a1a', '#1a3a6a', '#7a1a1a', '#3a5a2a', '#c8c8c8']), hc: pick(['#f0f0f0', '#202020', '#e03030', '#f0c020', '#2060d0', '#30c0a0']) }));
      }
    }
    if (!city && ahead > RE + RTAPER && (drv.nDeer -= step) <= 0) {
      drv.nDeer = rnd(450, 850) / diff;
      const fromL = Math.random() < 0.5, dir = fromL ? 1 : -1, wy = ahead + rnd(30, 90), trig = rnd(185, 235);
      const herd = Math.random() < 0.35 ? 2 : 1;
      for (let k = 0; k < herd; k++) { const z = Math.random() < apoc() * 0.85 * zEase(); drv.obs.push({ type: 'deer', x: (fromL ? L - 12 : Rr + 12) - dir * k * 13, wy: wy + k * rnd(-6, 6), s: 0, vx: 0, dir,
        phase: 'wait', trig: trig - k * 8, stopX: x0 + rnd(-RW * 0.3, RW * 0.3), pause: z ? 0.2 : rnd(0.5, 1.1), spd: rnd(42, 56) * (z ? 1.35 : 1), z }); }
    }
    if (city && (drv.nPed -= step) <= 0) {
      drv.nPed = rnd(60, 120) / diff * (1 - 0.55 * horde()) * TUNE.ped;
      const fromL = Math.random() < 0.5, z = Math.random() < apoc() * 0.9 * zEase();   // langsame Passanten werden zu schnelleren Zombies
      drv.obs.push({ type: 'ped', x: fromL ? L - 12 : Rr + 12, wy: ahead + rnd(0, 60), s: 0, vx: (fromL ? 1 : -1) * (z ? rnd(26, 40) : rnd(14, 24)), col: z ? pick(ZCLOTH) : pick(SHIRTS), dir: fromL ? 1 : -1, z, sd: (Math.random() * 99) | 0 });
    }
    // Zombie-Horden: ab Woche 3 torkeln Gruppen über die Straße, ab Woche 5 richtig viele
    if (apocStage() && ahead > RE + 20 && (drv.nHorde = (drv.nHorde ?? rnd(80, 200)) - step) <= 0) {
      const hz = horde();   // Woche 3: vereinzelt 1–2 … Woche 10: alle paar Sekunden 4–9
      drv.nHorde = rnd(800 - 650 * hz, 1100 - 800 * hz) * TUNE.hordeGap / zEase();
      const n = Math.max(1, Math.round((1 + Math.round(hz * 3) + ((Math.random() * (2 + hz * 4)) | 0)) * TUNE.hordeN * zEase())), wy0 = ahead + rnd(10, 40);
      for (let k = 0; k < n; k++) {
        const edge = Math.random() < 0.5, fromL = Math.random() < 0.5;
        drv.obs.push({ type: 'ped', x: edge ? (fromL ? L - 10 : Rr + 10) : rnd(L + 8, Rr - 8), wy: wy0 + rnd(-10, 60), s: 0, vx: edge ? (fromL ? 1 : -1) * rnd(20, 34) : rnd(-12, 12),
          col: pick(ZCLOTH), dir: fromL ? 1 : -1, z: true, sd: (Math.random() * 99) | 0 });
      }
      if (Math.random() < 0.6) Snd.groan();
    }
    // Radfahrer in der Stadt: fahren am Fahrbahnrand oder auf dem Gehweg, wechseln ab und zu, auch mal gegen den Verkehr
    if (city && (drv.nCyc -= step) <= 0) {
      drv.nCyc = rnd(390, 735) / diff;
      const opp = Math.random() < 0.35, walk = Math.random() < 0.25;
      const ex = opp ? (walk ? L - 7 : L + 5) : (walk ? Rr + 6 : Rr - 5);
      { const n = 2 + ((Math.random() * 3) | 0), sp = opp ? -rnd(25, 40) : rnd(28, 42), wy0 = ahead + rnd(0, 40);   // nie allein: 2–4 hintereinander
        for (let k = 0; k < n; k++) drv.obs.push({ type: 'cyclist', x: ex, ex, wy: wy0 + k * rnd(13, 18), s: sp + rnd(-2, 2), vx: 0, turnT: rnd(2, 5) + k, col: pick(CAR_COLS), jc: pick(SHIRTS), dir: opp ? -1 : 1, wob: rnd(0, 6) }); }
    }
    // einzelne Radfahrer, die schräg quer über die Straße ziehen (Stadt und Landstraße)
    if (roadOK && (drv.nCycX = (drv.nCycX ?? rnd(200, 500)) - step) <= 0) {
      drv.nCycX = rnd(690, 1265);
      const d = Math.random() < 0.5 ? 1 : -1;
      drv.obs.push({ type: 'cyclist', cross: d, x: d > 0 ? L - 16 : Rr + 16, wy: ahead + rnd(10, 60), s: rnd(-8, 22), vx: d * rnd(26, 40), col: pick(CAR_COLS), jc: pick(SHIRTS), dir: 1, wob: 0 });
    }
    // ganz selten: ein Hubschrauber mit Suchscheinwerfer fliegt groß vor der Kamera durchs Bild
    if (roadOK && !drv.heli && drv.heliAt && drv.heliAt.length && drv.dist >= drv.heliAt[0]) { drv.heliAt.shift(); startHeli(); }
    // Landstraße: kleine Grüppchen (2–4) am Fahrbahnrand, manchmal im Gegenverkehr
    if (!city && roadOK && (drv.nCycL = (drv.nCycL ?? rnd(150, 400)) - step) <= 0) {
      drv.nCycL = rnd(750, 1380);
      const r = Math.random(), n = r < 0.5 ? 2 : r < 0.8 ? 3 : 4, opp = Math.random() < 0.3, sp = rnd(28, 40), wy0 = ahead + rnd(10, 40);
      for (let k = 0; k < n; k++) {
        const ex = opp ? L + 5 : Rr - 5;
        drv.obs.push({ type: 'cyclist', grp: true, x: ex, ex, wy: wy0 + k * rnd(13, 18), s: opp ? -sp : sp, vx: 0, turnT: rnd(2, 5), col: pick(CAR_COLS), jc: pick(SHIRTS), dir: opp ? -1 : 1, wob: rnd(0, 6) });
      }
    }
    // Rennrad-Gruppen (2–10): fahren paarweise versetzt am rechten Fahrbahnrand, langsamer als der Trecker
    if (roadOK && (drv.nCycG = (drv.nCycG ?? rnd(500, 1100)) - step) <= 0) {
      drv.nCycG = rnd(2185, 3910);
      const n = 2 + ((Math.random() * 9) | 0), sp = rnd(32, 42), wy0 = ahead + 30, kit = pick(SHIRTS), bike = pick(CAR_COLS);
      for (let k = 0; k < n; k++) {
        const ex = Rr - (k % 2 ? 10 : 4);
        drv.obs.push({ type: 'cyclist', grp: true, x: ex, ex, wy: wy0 + Math.floor(k / 2) * 15 + (k % 2) * 7, s: sp, vx: 0, turnT: rnd(2, 5), col: Math.random() < 0.6 ? bike : pick(CAR_COLS), jc: Math.random() < 0.7 ? kit : pick(SHIRTS), dir: 1, wob: rnd(0, 6) });
      }
      Snd.bikeBell && Snd.bikeBell();
    }
    // ab Woche 3: Auto-, LKW- und Motorrad-Wracks stehen auf der Straße – auch mal schief oder quer
    if (apocStage() && roadOK && (drv.nWreck -= step) <= 0) {
      drv.nWreck = (apocStage() === 2 ? rnd(380, 700) : rnd(900, 1500));
      const lane = (Math.random() * 4) | 0, kr = Math.random(), truck = kr < 0.3, bike = !truck && kr < 0.5, wy = ahead + 40;
      const quer = !truck && !bike && Math.random() < 0.35, flip = Math.random() < 0.5 ? Math.PI : 0;
      const ang = bike ? rnd(0, 6.283) : quer ? (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 + rnd(-0.3, 0.3)) : truck ? rnd(-0.6, 0.6) + flip : rnd(-0.8, 0.8) + flip;
      if (laneFree(lane, wy, truck ? 70 : 50)) drv.obs.push({ type: 'wreck', truck, bike, quer, ang, jc: pick(SHIRTS), hc: '#202020', lane, to: lane, x: laneX(lane) + rnd(-5, 5), wy, s: 0, vx: 0, col: pick(CAR_COLS), sd: (Math.random() * 999) | 0, rot: rnd(-0.5, 0.5) });
    }
    if (city && (drv.nZebra -= step) <= 0) {
      drv.nZebra = rnd(320, 460);
      const zy = ahead + 80; drv.zebras.push(zy);
      if (Math.random() < 0.35) { const d = Math.random() < 0.5 ? 1 : -1; drv.obs.push({ type: 'cyclist', cross: d, x: d > 0 ? L - 16 : Rr + 16, wy: zy + rnd(-3, 3), s: 0, vx: d * rnd(30, 44), col: pick(CAR_COLS), jc: pick(SHIRTS), dir: 1, wob: 0 }); }   // Radfahrer quert auf dem Zebrastreifen
      const n = 2 + ((Math.random() * 3) | 0);
      for (let k = 0; k < n; k++) { const fromL = Math.random() < 0.5, z = Math.random() < apoc() * 0.9 * zEase(); drv.obs.push({ type: 'ped', x: (fromL ? L - 12 : Rr + 12) + (fromL ? -1 : 1) * k * 10, wy: zy + rnd(-4, 4), s: 0, vx: (fromL ? 1 : -1) * (z ? rnd(26, 40) : rnd(14, 22)), col: z ? pick(ZCLOTH) : pick(SHIRTS), dir: fromL ? 1 : -1, z, sd: (Math.random() * 99) | 0 }); }
    }
    if (city && (drv.nWalk -= step) <= 0) {   // Fußgänger auf dem Gehweg (Deko)
      drv.nWalk = rnd(30, 70);
      const left = Math.random() < 0.5;
      const z = Math.random() < apoc() * 0.8 * zEase();
      drv.obs.push({ type: 'walker', x: left ? L - 7 : Rr + 6, wy: ahead, s: z ? rnd(-22, 22) : rnd(-12, 12), vx: 0, col: z ? pick(ZCLOTH) : pick(SHIRTS), dir: 1, z, sd: (Math.random() * 99) | 0 });
    }
  }
  // Hindernisse bewegen + Zusammenstöße
  for (let i = drv.obs.length - 1; i >= 0; i--) {
    const o = drv.obs[i];
    if (o.type === 'deer' && !o.hit) deerAI(o, dt);
    if (o.type === 'hare' && !o.hit) hareAI(o, dt);
    if (o.type === 'cyclist' && !o.hit && !carExit(o, dt)) cyclistAI(o, dt);
    if (o.type === 'ped' && o.z && !o.hit && !(o.grab > 0)) zombieWander(o, dt);   // Zombies rennen kopflos durcheinander, nicht gezielt auf dich zu
    if (o.grab > 0 || (o.z && !o.hit && (o.type === 'ped' || o.type === 'walker'))) zombieGrab(o, dt);
    if (isCar(o) && !o.crump && !carExit(o, dt)) { if (o.bike) bikeAI(o, dt); else if (o.park || maybePark(o, dt)) carPark(o, dt); else if (o.lane != null) carAI(o, dt); }
    if (o.wait > 0) { if (scrY(o.wy) > -20) o.wait -= dt; }
    else if (!(o.grab > 0)) { o.x += o.vx * dt; o.wy += o.s * dt; }
    o.anim = (o.anim || 0) + dt;
    if (o.spin) o.spin += dt * 8;
    const sy = scrY(o.wy);
    if (sy > LH + 60 || sy < -400 || o.x < -60 || o.x > LW + 60) { drv.obs.splice(i, 1); continue; }
    if (o.type === 'walker') {
      if (o.grab > 0) continue;
      const near = Math.abs(o.wy - drv.dist) < 40 && Math.abs(o.x - drv.px) < 14;
      if (o.z) continue;   // Zombies weichen nicht aus
      if (near && !o.dodge) { o.dodge = 1; o.home = o.x; addFloat(o.x, o.wy + 10, 'HEY!', '#fff'); }
      const want = o.dodge && Math.abs(o.wy - drv.dist) < 50 ? (o.home < LW / 2 ? L - 20 : Rr + 19) : o.home ?? o.x;
      o.x += clamp(want - o.x, -80 * dt, 80 * dt);
      continue;
    }
    if (o.hit || o.noHit) continue;
    if (o.type === 'cyclist') {
      if (Math.abs(o.x - drv.px) < 9 && Math.abs(o.wy - drv.dist) < 15) { cyclistSplat(o); drv.obs.splice(i, 1); continue; }   // Trecker: gratis, gibt sogar Road Rage
      let hitC = false;
      for (let k = 0; k < drv.trailers && !hitC; k++) { hitC = Math.abs(o.x - trailerX(k)) < 10 && Math.abs(o.wy - trailerWy(k)) < 13; if (hitC) drv.hitK = k; }
      if (hitC) { if (drv.rage > 0) rageSmash(o); else driveHit(o); }   // Hänger: kostet wie jeder andere Treffer
      if (o.dead) drv.obs.splice(i, 1);
      continue;
    }
    const hw = o.type === 'cargo' ? cargoHW(o) : o.type === 'wreck' ? (o.truck ? 10 : o.bike ? 5 : o.quer ? 12 : 8) : o.bike ? 3 : o.truck ? 9 : o.type === 'car' ? 7 : o.type === 'deer' ? 6 : o.type === 'tree' ? o.r - 1 : 2, hh = o.type === 'cargo' ? cargoHH(o) : o.type === 'wreck' ? (o.truck ? 20 : o.bike ? 6 : o.quer ? 8 : 11) : o.truck ? truckHH(o) : o.type === 'car' ? 12 : o.type === 'deer' ? 4 : o.type === 'tree' ? o.r - 1 : 3;
    let trHit = false;
    // Auto, das von hinten auf den letzten Hänger aufläuft, bremst nur – kein Zusammenstoß
    const rearCar = isCar(o) && o.dir > 0 && !o.bike && drv.trailers > 0 && o.wy < trailerWy(drv.trailers - 1) - 4;
    for (let k = 0; k < drv.trailers && !trHit && !rearCar; k++) { trHit = Math.abs(o.x - trailerX(k)) < hw + 8 && Math.abs(o.wy - trailerWy(k)) < hh + 10; if (trHit) drv.hitK = k; }
    const tHit = !trHit && Math.abs(o.x - drv.px) < hw + 7 && Math.abs(o.wy - drv.dist) < hh + 12;
    if (tHit) { drv.hitK = -1; wk.costVeh = (wk.costVeh || 0) + (o.type === 'car' || o.type === 'wreck' ? (o.truck || o.semi ? 200 : o.bike ? 60 : 100) : 10); }   // Trecker-Reparatur: nur Treffer am Trecker selbst
    if (trHit || tHit) { if (drv.rage > 0) rageSmash(o); else driveHit(o); }
    if (o.dead) drv.obs.splice(i, 1);
  }
  if (roadOK && drv.rvAt != null && drv.dist >= drv.rvAt && !drv.rv && drv.trailers > 0) { drv.rvAt = null; spawnRival(); }
  updateRival(dt); updateKornFly(dt);
  npcRunOver();
  carChaos(dt);
  if (drv.dist >= drv.D) drv.outro = { t: 0, stop: 0 };
}
function updateOutro(dt) {
  const O = drv.outro; O.t += dt;
  const gate = drv.D + FAB_OFF;
  // Autos am Straßenende verschwinden, nichts kann mehr treffen
  for (let i = drv.obs.length - 1; i >= 0; i--) {
    const o = drv.obs[i];
    if (isCar(o) && o.park) carPark(o, dt); else if (!carExit(o, dt) && isCar(o) && o.lane != null) carAI(o, dt);
    if (o.wait > 0) continue;
    o.wy += (o.s || 0) * dt; o.x += (o.vx || 0) * dt; o.anim = (o.anim || 0) + dt;
    const sy = scrY(o.wy);
    if ((o.wy > drv.D - 4 && !o.exit) || sy > LH + 60 || o.x < -60 || o.x > LW + 60) drv.obs.splice(i, 1);
  }
  drv.inv = 0; drv.rageFlash = 0; drv.god = 0;
  updateRival(dt); updateKornFly(dt);
  // Trecker lenkt selbst die Kurven entlang
  const look = 30, want = clamp(Math.atan2(sRoadX(drv.dist + look) - drv.px, look), -0.95, 0.95);
  drv.st = want; drv.th += (want - drv.th) * Math.min(1, dt * 4);
  const left = gate - 22 - drv.dist;
  if (left < 40) drv.v = Math.max(0, Math.min(drv.v, left * 1.9));
  drv.dist += drv.v * Math.cos(drv.th) * dt;
  drv.px += drv.v * Math.sin(drv.th) * dt;
  drv.lat = drv.v * Math.sin(drv.th); drv.vx = drv.lat;
  drv.tr.slice(0, drv.trailers).forEach((tr, i, arr) => {
    const lead = i === 0 ? drv.th : arr[i - 1].phi;
    const w = drv.v / BAR * Math.sin(lead - tr.phi);
    tr.w += (w - tr.w) * Math.min(1, dt * 6);
    tr.phi += tr.w * dt;
  });
  trainPos();
  if (drv.v < 3) { O.stop += dt; if (O.stop > 0.7) { drv.outro = null; drv.v = 0; endDay('arrived'); } }
}
// Querstraße am Stadtende (Welt-y von D-36 bis D-6); mitfahrende Autos biegen dort ab
const CROSS_LO = 36, CROSS_HI = 6;
function zombieWander(o, dt) {
  const { L, R: Rr } = roadGeom();
  if ((o.zt = (o.zt ?? rnd(0.2, 1)) - dt) <= 0) {   // alle paar Augenblicke neue, zufällige Richtung
    o.zt = rnd(0.4, 1.3); const sp = rnd(30, 48), a = rnd(0, Math.PI * 2);
    o.zvx = Math.cos(a) * sp; o.zs = Math.sin(a) * sp * 0.6;
  }
  if (o.x < L - 14) o.zvx = Math.abs(o.zvx || 25); else if (o.x > Rr + 14) o.zvx = -Math.abs(o.zvx || 25);   // bleiben in Straßennähe
  o.vx += ((o.zvx || 0) - o.vx) * Math.min(1, dt * 5); o.s = (o.s || 0) + ((o.zs || 0) - (o.s || 0)) * Math.min(1, dt * 5);
  if (Math.abs(o.vx) > 4) o.dir = Math.sign(o.vx);
}
// Zombie erwischt einen normalen Menschen: packt ihn kurz, danach ist der auch ein Zombie
function zombieGrab(o, dt) {
  if ((o.hit || o.dead) && o.victim) { o.victim.grab = 0; o.victim = null; }   // Zombie umgefahren: Opfer kommt frei
  if (o.grab > 0) {
    o.grab -= dt; o.x += Math.sin(t * 60 + o.wy) * 0.4;   // Gerangel
    if (o.grab <= 0 && o.victim) {
      const v = o.victim; o.victim = null;
      v.z = true; v.col = pick(ZCLOTH); v.grab = 0; v.vx = 0; v.s = 0; v.zt = 0; v.type = 'ped';
      burst(v.x, scrY(v.wy), 10, ['#b41c1c', '#e04848', '#6a0c0c'], 35); if (Math.random() < 0.7) Snd.groan();
      if (Math.abs(v.wy - drv.dist) < 260) addFloat(v.x, v.wy + 10, 'ZOMBIE!', PAL.redHi);
    }
    return;
  }
  for (const v of drv.obs) {
    if (v === o || v.z || v.hit || v.dead || v.grab > 0 || !(v.type === 'ped' || v.type === 'walker')) continue;
    if (Math.abs(v.x - o.x) < 6 && Math.abs(v.wy - o.wy) < 6) {
      o.grab = v.grab = 0.9; o.victim = v; o.vx = o.s = v.vx = v.s = 0;
      if (Math.abs(v.wy - drv.dist) < 260) addFloat(v.x, v.wy + 12, 'HILFE!', '#fff');
      break;
    }
  }
}
function carExit(o, dt) {
  const cyc = o.type === 'cyclist' && !o.hit;
  if (!o.exit && (isCar(o) || cyc) && (o.s || 0) > 0 && o.wy >= drv.D - (CROSS_LO + CROSS_HI) / 2) {
    o.exit = o.lane === 3 || (o.lane == null && o.x > roadGeom().x0) ? 1 : -1;   // rechte Spur rechts ab, linke Spur links ab
    o.lane = null; o.to = null; o.exitAng = 0; o.exitSp = Math.max(cyc ? 28 : 45, o.s || 0);
  }
  if (!o.exit) return false;
  o.exitAng += (o.exit * Math.PI / 2 - o.exitAng) * Math.min(1, dt * 5);
  o.s = Math.cos(o.exitAng) * o.exitSp; o.vx = Math.sin(o.exitAng) * o.exitSp;
  return true;
}
// Motorrad: fährt normal in seiner Spur. Kommt es dicht hinter ein langsameres Fahrzeug (Auto, LKW, dein Zug),
// entscheidet es einmal: zwischen den Spuren durchschlängeln, Spur wechseln oder hinterherfahren.
// Hängt es zu lange hinter deinem Zug, überholt es aggressiv mit Wheelie.
function bikeAI(o, dt) {
  const { x0, L, R: Rr, RW } = roadGeom();
  o.flash = Math.max(0, (o.flash || 0) - dt);
  o.wheelie = Math.max(0, (o.wheelie || 0) - dt);
  if (o.base == null) o.base = o.s;
  if (o.convoy) {   // Kolonne: bleibt versetzt in ihrer Spur und fährt gemütlich weiter
    const G = o.grp, alive = G ? G.m.filter(isCar) : [];
    if (G && alive[0] === o && (G.next -= dt) <= 0) {   // der Vorderste entscheidet manchmal: alle wechseln nacheinander die Spur
      G.next = rnd(6, 12);
      const to = o.ln === 2 ? 3 : 2, lo = Math.min(...alive.map(b => b.wy)) - 40, hi = Math.max(...alive.map(b => b.wy)) + 50, w = RW / 8 + 12;
      const blocked = drv.obs.some(c => isCar(c) && !c.convoy && inLane(c, to) && c.wy > lo - 20 && c.wy < hi + 20)
        || [[drv.px, drv.dist]].concat(drv.tp.map(q => [q.x, q.wy])).some(([bx, by]) => Math.abs(bx - laneX(to)) < w && by > lo - 30 && by < hi + 30);
      if (!blocked && Math.random() < 0.55) alive.forEach((b, i) => { b.chg = { to, at: i * 0.55 }; });
    }
    if (o.chg && (o.chg.at -= dt) <= 0) { o.ln = o.lane = o.to = o.chg.to; o.chg = null; }
    o.vx += (clamp((laneX(o.ln) + o.off - o.x) * 2.2, -30, 30) - (o.vx || 0)) * Math.min(1, dt * 4);
    o.s += (o.base - o.s) * Math.min(1, dt * 2);
    return;
  }
  if (o.ln == null) o.ln = o.x > L + RW * 3 / 4 ? 3 : 2;
  const train = [[drv.px, drv.dist, drv.v, true]].concat(drv.tp.map(q => [q.x, q.wy, drv.v, true]));
  const others = drv.obs.filter(c => c !== o && isCar(c) && (!c.bike || c.convoy) && c.dir > 0).map(c => [c.x, c.wy - (c.semi ? 14 : 0), c.s, false]);
  const all = train.concat(others);
  const steer = (gx, k, max) => { o.vx += (clamp((gx - o.x) * k, -max, max) - (o.vx || 0)) * Math.min(1, dt * 4); };
  if (o.aggr) {   // dicht neben dem Zug vorbei, Vollgas mit Wheelie
    // erst kräftig zur Seite ausscheren (am ganzen Zug vorbei gemessen), dann Vollgas – so fährt es nicht in den Hänger
    const xs = train.map(([bx]) => bx), ref = o.aggr < 0 ? Math.min(...xs) : Math.max(...xs);
    o.gx = clamp(ref + o.aggr * 22, x0 + 5, Rr + 14);
    o.vx += (clamp((o.gx - o.x) * 7, -120, 120) - o.vx) * Math.min(1, dt * 8);
    const out = Math.abs(o.gx - o.x) < 5 || o.out;
    if (out) o.out = true;
    o.s += ((out ? drv.v * 2.6 : drv.v * 0.9) - o.s) * Math.min(1, dt * (out ? 3 : 8));   // während des Ausscherens kurz zurückfallen
    o.wheelie = out ? Math.max(o.wheelie, 0.5) : 0;
    if (o.wy > drv.dist + 45) { o.aggr = 0; o.out = false; o.noHit = false; o.blockT = 0; o.mode = 'lane'; o.ln = o.x > L + RW * 3 / 4 ? 3 : 2; o.decided = false; o.base = drv.v * 2.3; }
    return;
  }
  // freie Lücke (Mittellinie, Spurgrenze, Fahrbahnrand) – nichts auf Höhe des Motorrads in der Nähe
  const gapFree = gx => !all.some(([bx, by]) => by > o.wy - 16 && by < o.wy + 70 && Math.abs(bx - gx) < 13);
  if (o.mode === 'filter') {   // zwischen den Spuren durch
    steer(o.gx, 2.5, 45);
    o.s += (o.base - o.s) * Math.min(1, dt * 2);
    o.filterT = (o.filterT || 0) + dt;
    const stillBeside = all.some(([bx, by]) => by > o.wy - 30 && by < o.wy + 60 && Math.abs(bx - o.x) < 24);
    if (o.filterT > 0.6 && !stillBeside) {   // vorbei: zurück in die nächste Spur
      o.mode = 'lane'; o.ln = Math.abs(o.x - laneX(2)) < Math.abs(o.x - laneX(3)) ? 2 : 3; o.decided = false;
    } else if (!gapFree(o.gx) && o.filterT > 0.3) {   // Lücke geht zu: dahinter einreihen
      o.mode = 'lane'; o.decided = true;
    }
    return;
  }
  // normal in der Spur
  const lx = laneX(o.ln);
  steer(lx, 2.2, 40);
  let lead = null, gap = 1e9;
  for (const b of all) { const d = b[1] - o.wy; if (d > 0 && d < gap && Math.abs(b[0] - lx) < 14) { gap = d; lead = b; } }
  const otherLn = o.ln === 2 ? 3 : 2;
  // fahren vorne zwei Autos genau nebeneinander, wartet es dahinter, bis sie versetzt fahren
  const abreast = lead && !lead[3] && others.some(([bx, by]) => Math.abs(bx - laneX(otherLn)) < 14 && Math.abs(by - lead[1]) < 34);
  o.retry = Math.max(0, (o.retry || 0) - dt);
  if (lead && gap < 70 && lead[2] < o.base - 5 && !o.decided && !abreast && !o.retry) {   // dicht hinter Langsamerem: entscheiden
    o.retry = rnd(0.8, 1.6);   // klappt nichts (oder will es kurz hinterherfahren), überlegt es gleich nochmal
    const other = otherLn;
    const otherFree = !all.some(([bx, by]) => Math.abs(bx - laneX(other)) < 14 && by > o.wy - 30 && by < o.wy + 90);
    const dash = L + RW * 3 / 4;   // am liebsten auf der gestrichelten Linie zwischen den beiden Spuren
    const gaps = [x0 + 6, dash, Rr - 6].filter(gapFree).sort((a, b) => (a === dash ? -1e3 : Math.abs(a - o.x)) - (b === dash ? -1e3 : Math.abs(b - o.x)));
    const r = Math.random();
    if (gaps.length && r < 0.6) { o.mode = 'filter'; o.gx = gaps[0]; o.filterT = 0; o.decided = true; Snd.bikeRev(); }
    else if (otherFree && r < 0.9) { o.ln = other; o.decided = true; Snd.bikeRev(); }
  }
  if (!lead || gap > 90) o.decided = false;
  if (lead && gap < 46) {   // hinterherfahren
    o.s += (Math.min(o.s, lead[2] * 0.98) - o.s) * Math.min(1, dt * 8);
    if (lead[3]) {   // hinter deinem Zug
      o.blockT = (o.blockT || 0) + dt;
      if (!o.flashed && o.blockT > 0.4) { o.flashed = true; if (Math.random() < 0.25) o.flash = 0.75; }   // ganz selten Lichthupe
      if (o.blockT > 1.3) {   // genug gewartet: aggressiv überholen, auf der Seite mit mehr Platz
        const lxT = Math.min(...train.map(q => q[0])) - 22;
        o.aggr = lxT >= x0 + 5 && drv.px - L > Rr - drv.px ? -1 : 1; o.noHit = true; o.wheelie = 0.5; Snd.wheelie();
        addFloat(o.x, o.wy + 16, 'BRUMM!', '#fff');
      }
    }
  } else {
    o.blockT = Math.max(0, (o.blockT || 0) - dt * 0.5);
    o.s += (o.base - o.s) * Math.min(1, dt * 2);
  }
}
const laneX = k => { const { L, RW } = roadGeom(); return L + RW * (k + 0.5) / 4; };
const laneOf = x => { const { L, RW } = roadGeom(); return clamp(Math.floor((x - L) / (RW / 4)), 0, 3); };
const sameSide = (a, b) => (a < 2) === (b < 2);
const isCar = o => o.type === 'car' && !o.hit;
const inLane = (o, k) => o.lane === k || o.to === k;
function laneFree(k, wy, gap, self) { return !drv.obs.some(o => o !== self && isCar(o) && inLane(o, k) && Math.abs(o.wy - wy) < gap + (o.semi || (self && self.semi) ? 34 : o.truck || (self && self.truck) ? 20 : 0)); }
function trainInLane(k) { const x = laneX(k), w = roadGeom().RW / 8 + 10; return Math.abs(drv.px - x) < w || drv.tp.some(p => Math.abs(p.x - x) < w); }
function spawnCar(lane, wy, sp) {
  if (!laneFree(lane, wy, 44)) return null;
  const c = { type: 'car', lane, to: lane, x: laneX(lane), wy, s: sp, base: sp, vx: 0, dir: lane < 2 ? -1 : 1, col: pick(CAR_COLS), blink: 0, cool: rnd(1, 3) };
  drv.obs.push(c); return c;
}
// in der Stadt blinkt ab und zu ein Auto auf der äußeren Spur aus dem Nichts rechts und hält am Bordstein
function maybePark(o, dt) {
  if (o.truck || o.bike || o.exit || o.cutIn != null || o.lane == null || o.to !== o.lane || !(o.lane === 3 || o.lane === 0)) return false;
  const rel = o.wy - drv.dist;
  if (rel < 70 || rel > 260 || o.wy < cityAt() + 20 || o.wy > drv.D - 140) return false;   // nur in der Stadt
  if (Math.random() > dt * 0.07) return false;
  o.park = { ph: 'blink', t: rnd(0.7, 1.2), side: o.dir > 0 ? 1 : -1 };
  return true;
}
function carPark(o, dt) {
  const P = o.park, { L, R: Rr } = roadGeom(), cx = P.side > 0 ? Rr - 8 : L + 8;
  let m = Math.abs(o.s || 0);
  if (P.ph === 'blink') { m = Math.max(m * 0.6, m - 20 * dt); P.t -= dt; if (P.t <= 0) P.ph = 'pull'; }   // vom Gas, blinken
  else if (P.ph === 'pull') {                                                                                // rüberziehen und ausrollen
    o.x += clamp(cx - o.x, -16 * dt, 16 * dt);
    m = Math.max(0, m - 28 * dt);
    if (Math.abs(cx - o.x) < 0.5 && m === 0) P.ph = 'stand';
  } else m = 0;                                                                                              // steht am Bordstein
  o.s = m * o.dir; o.vx = 0;
}
// Auffahrunfall: der Hintermann kracht dem Vordermann ins Heck – beide leicht zusammengedrückt, bleiben stehen
function rearEnd(c, lead) {
  for (const [o, end] of [[c, 'f'], [lead, 'r']]) Object.assign(o, { crump: end, s: 0, base: 0, vx: 0, to: o.lane, blink: 0, flash: 0, sd: (Math.random() * 999) | 0 });
  c.wy = lead.wy - c.dir * 20; c.x += (lead.x - c.x) * 0.5;
  const sy = scrY((c.wy + lead.wy) / 2);
  if (sy > -30 && sy < LH + 30) {
    for (let j = 0; j < 16; j++) parts.push({ x: c.x + rnd(-6, 6), y: sy + rnd(-3, 3), vx: rnd(-55, 55), vy: rnd(-55, 55), life: rnd(0.3, 0.7), col: pick([PAL.glassHi, PAL.metal, '#ffffff', c.col, lead.col]), screen: true });
    Snd.crash(); Snd.carHorn && Snd.carHorn(); addFloat(c.x, c.wy + 16, 'RUMMS!', '#fff');
  }
}
function carAI(c, dt) {
  if (c.crump) { c.s = 0; return; }
  // Vordermann in der eigenen Spur suchen
  let lead = null, gap = 1e9;
  for (const o of drv.obs) {
    if (o === c || !(isCar(o) || o.type === 'wreck' || o.type === 'cargo') || !(inLane(o, c.lane) || inLane(o, c.to))) continue;
    const d = (o.wy - c.wy) * c.dir;
    if (d > 0 && d < gap) { gap = d; lead = o; }
  }
  // auch hinter deinem Zug bremsen, statt aufzufahren
  if (c.dir > 0 && trainInLane(c.lane)) {
    const rear = drv.tp.length ? drv.tp[drv.tp.length - 1].wy - 14 : drv.dist - 14, d = rear - c.wy;
    if (d > 0 && d < gap) { gap = d; lead = { s: drv.v * 0.98, wy: rear, train: true }; }
  }
  // Lichthupe nur, wenn ein schnelles Auto von hinten kam und vom Trecker ausgebremst wurde
  const fast = c.dir > 0 && c.base > drv.v * 1.15;
  const braked = fast && lead && lead.train && gap < 60;
  c.flash = Math.max(0, (c.flash || 0) - dt);
  if (braked) {
    c.stuckT = (c.stuckT || 0) + dt;
    if (c.flashCool == null) c.flashCool = rnd(0.4, 0.9);   // kurz nach dem Ausbremsen …
    c.flashCool -= dt;
    if (c.flashCool <= 0) { c.flash = 0.75; c.flashCool = rnd(12, 20); }   // … danach lange nicht mehr
  } else c.stuckT = 0;
  let want = c.base;
  if (lead && lead.train && gap < 80) want = Math.min(c.base, lead.s + (c.base - lead.s) * clamp((gap - 16) / 64, 0, 1));
  else if (lead && gap < (lead.semi || c.semi ? 80 : lead.truck || c.truck ? 66 : 46)) want = c.dir > 0 ? Math.min(c.base, lead.s) : Math.max(c.base, lead.s);
  c.s += (want - c.s) * Math.min(1, dt * (lead && lead.train ? 8 : 4));
  const minGap = lead && lead.train ? (c.semi ? 38 : c.truck ? 26 : 14) : lead && (lead.semi || c.semi) ? 54 : lead && (lead.truck || c.truck) ? 42 : 26;
  if (lead && !lead.train && lead.type === 'car' && !lead.hit && !lead.truck && !lead.bike && !c.truck && lead.dir === c.dir && c.to === c.lane && lead.to === lead.lane && gap < minGap + 8 && Math.abs(lead.x - c.x) < 5 && Math.random() < dt * 0.035) { rearEnd(c, lead); return; }   // Drängler fährt manchmal hinten drauf
  if (lead && gap < minGap) {
    if (lead.train) c.s = Math.min(c.s, lead.s * (0.55 + 0.45 * clamp(gap / minGap, 0, 1)));   // hinter dem Zug: kräftig bremsen und zurückfallen lassen, kein Sprung
    else c.wy = lead.wy - c.dir * minGap;
  }
  // Spurwechsel (nur auf die andere Spur derselben Fahrtrichtung)
  c.cool -= dt;
  if (c.to === c.lane && c.cool <= 0) {
    const other = c.lane ^ 1, rel = c.wy - drv.dist;
    let go = false;
    if (lead && gap < 70 && Math.abs(lead.s) < Math.abs(c.s) - 4) go = true;                 // Langsamen überholen
    if (lead && lead.type === 'wreck' && gap < 110) go = true;                                // um Wracks herum
    else if (c.cutIn != null && rel > c.cutIn) { go = trainInLane(other); c.cutIn = null; }   // vor dir einscheren
    else if (Math.random() < dt * (0.8 + 1.4 * horde())) go = true;                           // einfach so (oft, in der Apokalypse ständig)
    if (c.truck) go = Math.random() < 0.3;   // LKW: nur ab und zu
    const rude = !c.truck && Math.random() < 0.35 + 0.3 * horde();   // Rüpel: kein Blinker, reißt quer rüber
    if (go && laneFree(other, c.wy, c.truck ? 60 : rude ? 28 : 40, c) && !(rel > -90 && rel < 90 && trainInLane(other) && c.truck) && !(c.dir > 0 && rel < 20 && trainInLane(other))) { c.to = other; c.blink = rude ? 0 : c.truck ? 1.2 : 0.6; c.rude = rude; }
    c.cool = c.truck ? rnd(8, 16) : rnd(0.5, 1.4) * (1 - 0.4 * horde());
  }
  // Apokalypse: Autos schlingern und geben unberechenbar Gas
  if (!c.truck && horde() > 0) {
    c.ws = c.ws ?? rnd(0, 6);
    c.x += Math.sin(t * 2.6 + c.ws) * 16 * horde() * dt;
    if (Math.random() < dt * 0.5 * horde()) c.s = c.base * rnd(0.6, 1.6);
  }
  if (c.to !== c.lane) {
    if (c.blink > 0) { c.blink -= dt; return; }
    const d = laneX(c.to) - c.x, st = (c.truck ? 13 : c.rude ? 62 : 30) * dt;
    c.x += clamp(d, -st, st);
    if (Math.abs(d) < 0.5) { c.lane = c.to; c.rude = false; c.cool = c.truck ? rnd(10, 18) : rnd(0.6, 1.6); }
  }
}
// Radfahrer von oben: Rad, Fahrer mit Shirt, neigt sich in die Lenkrichtung
function drawCyclist(o, sy) {
  if ((o.exit && Math.abs(o.exitAng) > 0.7) || o.cross) {   // biegt ab oder quert: von der Seite
    const x = Math.round(o.x), y = Math.round(sy), d = o.cross || o.exit;
    R(x - 5, y + 1, 11, 2, 'rgba(0,0,0,0.25)');
    R(x - 6, y - 1, 3, 2, PAL.out); R(x + 3, y - 1, 3, 2, PAL.out); R(x - 4, y, 8, 1, o.col);
    R(x - 2, y - 3, 4, 3, PAL.out); R(x - 1, y - 2, 2, 2, o.jc);
    R(x + d * 2 - 1, y - 4, 2, 2, '#f0c8a0'); R(x + d * 2 - 1, y - 4, 2, 1, '#e03030');
    return;
  }
  const x = Math.round(o.x), y = Math.round(sy), l = Math.round((o.lean || 0) * 1.5), d = o.dir > 0 ? -1 : 1;
  R(x - 1, y - 5, 4, 11, 'rgba(0,0,0,0.25)');
  R(x - 1, y - 6, 2, 3, PAL.out); R(x - 1, y + 3, 2, 3, PAL.out);                           // Räder
  R(x, y - 4, 1, 8, o.col); R(x - 2 + l, y + d * 3, 5, 1, PAL.metal);                        // Rahmen, Lenker
  R(x - 2 + l, y - 2, 4, 4, PAL.out); R(x - 1 + l, y - 1, 3, 2, o.jc);                       // Oberkörper
  R(x - 1 + l, y + d * 1 - 1, 2, 2, '#f0c8a0'); R(x - 1 + l, y + d * 1 - 1, 2, 1, '#e03030'); // Kopf mit Helm
}
// Rauch über Wracks (gezeichnet, scrollt mit)
function wreckSmoke(x, sy, sd) {
  for (let k = 0; k < 5; k++) {
    const ph = (t * 0.6 + k / 5 + hash(sd, k)) % 1, r = 2 + Math.round(ph * 5);
    const px = Math.round(x + Math.sin(ph * 6 + sd) * 4 + ph * 8), py = Math.round(sy - 6 - ph * 34);
    R(px - r, py - r, r * 2, r * 2, 'rgba(60,60,60,' + (0.45 * (1 - ph)).toFixed(2) + ')');
  }
}
// Flammen (Häuser, Windmühle)
// Feuer: warmer Schein, züngelnde Flammen mit hellem Kern, aufsteigende Funken und eine dicke Rauchsäule
// Feuer im Fahrtwind: die Flammen schlagen nach hinten (im Bild nach unten), je schneller, desto länger und flacher
function windFlames(cx, y, w, len, sd, wind) {
  cx = Math.round(cx); y = Math.round(y); wind = clamp(wind, 0, 1.4);
  const L = Math.round(len * (0.55 + 0.6 * wind));
  { const rr = w + L * 0.6, gl = g.createRadialGradient(cx, y + L * 0.3, 1, cx, y + L * 0.3, rr), a = 0.24 + 0.07 * Math.sin(t * 11 + sd);
    gl.addColorStop(0, 'rgba(255,140,40,' + a.toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = gl; g.fillRect(Math.round(cx - rr), Math.round(y + L * 0.3 - rr), Math.round(rr * 2), Math.round(rr * 2)); }
  // Rauchfahne weht lang nach hinten
  for (let k = 0; k < 9; k++) {
    const ph = (t * (0.9 + wind * 0.8) + k / 9 + hash(sd, k)) % 1, r = Math.round(2 + ph * (3 + w * 0.4));
    const px = Math.round(cx + Math.sin(ph * 6 + k + t * 3) * (2 + ph * 6)), py = Math.round(y + L * 0.6 + ph * (40 + 70 * wind));
    g.fillStyle = 'rgba(' + (ph < 0.2 ? '58,40,30' : '36,36,40') + ',' + (0.55 * (1 - ph)).toFixed(2) + ')';
    g.fillRect(px - r, py - r + 1, r * 2, r * 2 - 2); g.fillRect(px - r + 1, py - r, r * 2 - 2, r * 2);
  }
  fireTongues(cx, y, w, L, sd, 1, wind);   // runde Feuerzungen wehen nach hinten
  // Funken fliegen nach hinten weg
  for (let k = 0; k < 6; k++) {
    const ph = (t * (1.2 + hash(sd, k + 20)) + hash(k, sd)) % 1;
    R(Math.round(cx + (hash(sd, k + 30) - 0.5) * w * 1.6 + Math.sin(ph * 9 + k) * 4), Math.round(y + ph * (L + 40 * (0.5 + wind))), 1, 1, ph < 0.5 ? '#ffe070' : '#ff8a30');
  }
}
// runde Scheibe aus ganzen Pixeln (passt zum Pixel-Look, kein weicher Rand)
function pixDisc(x0, y0, r, c) {
  if (r < 0.6) return;
  const cx = Math.round(x0), cy = Math.round(y0), ri = Math.round(r);
  for (let dy = -ri; dy <= ri; dy++) { const hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)) - 0.25); if (hw >= 0) R(cx - hw, cy + dy, hw * 2 + 1, 1, c); }
}
// rundliche Pixel-Feuerzungen, die so wild flackern wie die zackigen: Höhe zuckt schnell, Ränder zittern, Spitzen reißen ab
// dir: -1 = steigen nach oben, +1 = wehen nach hinten (Fahrtwind)
function fireTongues(cx, y, w, len, sd, dir, wind = 0) {
  const nT = 1 + Math.floor(hash(sd, 5) * 3), q = Math.floor(t * 16), T = [];   // 1–3 Zungen, verstreut
  const layers = [['#6a1406', 1], ['#d02c14', 0.8], ['#ff7a1c', 0.6], ['#ffd040', 0.4], ['#fff6c8', 0.2]];
  for (let k = 0; k < nT; k++) {
    const sz = nT === 1 ? 1 : 0.55 + 0.45 * hash(sd, k + 21), off = nT === 1 ? (hash(sd, 9) - 0.5) * w * 0.3 : (hash(sd, k + 11) - 0.5) * w * 0.9, base = w * (nT === 1 ? 0.28 : 0.2) * sz + 1;
    const tongue = 0.55 + 0.45 * Math.sin(k * 0.9 + sd * 1.3 + t * 7) * Math.sin(k * 0.37 - t * 4.3 + sd);
    const L = len * sz * (0.55 + 0.45 * tongue) * (0.82 + 0.18 * Math.sin(t * 23 + k * 2.1 + sd)), n = Math.max(2, Math.round(L / 2)), pts = [];
    for (let j = 0; j <= n; j++) {
      const f = j / n, jit = 0.8 + 0.4 * hash(k * 31 + j + sd, q);
      const sw = Math.sin(t * 11 + k * 1.7 + sd - f * 5) * f * (1.5 + 3 * wind);
      pts.push([cx + off + sw, y + dir * f * L, Math.max(0.5, base * Math.pow(1 - f, 1.5) * jit + 0.4)]);
    }
    T.push(pts);
    // abreißende Spitze: kleiner Fetzen löst sich und verglüht
    const ph = (t * (2.2 + hash(sd, k) * 1.5) + hash(k, sd)) % 1, tip = pts[pts.length - 1];
    if (ph < 0.7) T.push([[tip[0] + Math.sin(t * 13 + k) * 1.5, tip[1] + dir * (2 + ph * (6 + 10 * wind)), Math.max(0.6, base * 0.35 * (1 - ph))]]);
  }
  for (const [c, m] of layers) for (const pts of T) for (let j = 0; j < pts.length; j++) { const [px, py, r] = pts[j]; if (m < 0.25 && j > 1) break; pixDisc(px, py, r * m + (m === 1 ? 0.5 : 0), c); }
}
function roundTongues(cx, y, w, h, sd) { fireTongues(cx, y - 1, w, h, sd, -1); }   // aufsteigende runde Feuerzungen
function flames(x, y, w, h, sd) {
  x = Math.round(x); y = Math.round(y);
  const cx = x + w / 2;
  // Schein ums Feuer
  { const rr = (w + h) * 0.75 + 4, gl = g.createRadialGradient(cx, y - h * 0.35, 1, cx, y - h * 0.35, rr), a = 0.26 + 0.06 * Math.sin(t * 9 + sd);
    gl.addColorStop(0, 'rgba(255,140,40,' + a.toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = gl; g.fillRect(Math.round(cx - rr), Math.round(y - h * 0.35 - rr), Math.round(rr * 2), Math.round(rr * 2)); }
  // Rauch (hinter den Flammen)
  for (let k = 0; k < 7; k++) {
    const ph = (t * 0.32 + k / 7 + hash(sd, k)) % 1, r = Math.round(2 + ph * (5 + w * 0.35));
    const px = Math.round(cx + Math.sin(ph * 4 + k) * 4 + ph * 18), py = Math.round(y - h * 0.8 - ph * (55 + h));
    g.fillStyle = 'rgba(' + (ph < 0.25 ? '58,40,30' : '36,36,40') + ',' + (0.6 * (1 - ph)).toFixed(2) + ')';
    g.fillRect(px - r, py - r + 1, r * 2, r * 2 - 2); g.fillRect(px - r + 1, py - r, r * 2 - 2, r * 2);
  }
  // Flammenzungen: manche Feuer rundlich und weich, andere pixelig-zackig
  if (hash(sd, 97) < 0.5) roundTongues(cx, y, w, h, sd);
  else for (let k = 0; k < w; k++) {
    const u = (k + 0.5) / w, env = Math.max(0, 1 - Math.pow(Math.abs(u - 0.5) * 2, 1.6));
    const tongue = 0.55 + 0.45 * Math.sin(k * 0.9 + sd * 1.3 + t * 7) * Math.sin(k * 0.37 - t * 4.3 + sd);
    const hh = Math.round(h * env * (0.5 + 0.5 * tongue) * (0.82 + 0.18 * Math.sin(t * 23 + k * 2.1 + sd)));
    if (hh <= 0) continue;
    R(x + k, y - hh - 1, 1, 1, '#6a1406');
    R(x + k, y - hh, 1, hh, '#d02c14');
    const o = Math.round(hh * 0.72); if (o > 0) R(x + k, y - o, 1, o, '#ff7a1c');
    const yl = Math.round(hh * 0.45 * env); if (yl > 0) R(x + k, y - yl, 1, yl, '#ffd040');
    const wc = Math.round(hh * 0.18 * env); if (wc > 0) R(x + k, y - wc, 1, wc, '#fff6c8');
    if (Math.sin(t * 13 + k * 1.9 + sd * 3) > 0.72) R(x + k, y - hh - 3 - (((t * 20 + k) % 3) | 0), 1, 2, '#ff9a30');   // abreißende Spitzen
  }
  // Funken
  for (let k = 0; k < Math.max(3, Math.round(w / 3)); k++) {
    const ph = (t * (0.6 + hash(sd, k + 20) * 0.6) + hash(k, sd)) % 1;
    const px = x + w * hash(sd, k + 30) + Math.sin(ph * 9 + k) * 3 + ph * 7, py = y - h * 0.5 - ph * (h + 28);
    R(Math.round(px), Math.round(py), 1, 1, ph < 0.45 ? '#ffe070' : ph < 0.8 ? '#ff8a30' : '#a03010');
  }
}
// ---------- Wracks: dieselben Fahrzeuge wie heil, nur verschrottet ----------
const shadeCol = (c, f) => {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
  const n = parseInt(c.slice(1), 16), ch = s => clamp(Math.round(((n >> s) & 255) * f), 0, 255);
  return 'rgb(' + ch(16) + ',' + ch(8) + ',' + ch(0) + ')';
};
// Ölpfütze unterm Wrack (dreht nicht mit)
function wreckGround(x, sy, sd, r, len) {
  x = Math.round(x); sy = Math.round(sy);
  const ox = Math.round((hash(sd, 11) - 0.5) * 6);
  R(x - r + ox, sy - len + 2, 2 * r, 2 * len - 4, 'rgba(14,11,9,0.35)');
  R(x - r + 2 + ox, sy - len, 2 * r - 4, 2 * len, 'rgba(14,11,9,0.3)');
  R(x - 2 + ox, sy + len - 3, 3, 1, 'rgba(120,110,160,0.35)');   // Ölschimmer
}
// Glassplitter und Blechteile drumherum
function wreckDebris(x, sy, sd, r, col) {
  x = Math.round(x); sy = Math.round(sy);
  for (let k = 0; k < 9; k++) {
    const a = hash(k, sd) * 6.283, d = r + hash(sd, k + 9) * 6;
    const px = Math.round(x + Math.cos(a) * d), py = Math.round(sy + Math.sin(a) * d * 1.3);
    if (k % 3 === 0) { R(px, py, 3, 2, PAL.out); R(px, py, 2, 1, col); }     // Blechteil in Wagenfarbe
    else R(px, py, k & 1 ? 1 : 2, 1, k & 1 ? '#e8f4ff' : PAL.metal);       // Glas / Metall
  }
}
function drawWreckSpr(key, build, x, sy, a) {
  const r = rotFine(key, build, a - Math.PI / 2);
  const X = Math.round(x) - RSPR / 2, Y = Math.round(sy) - RSPR / 2;
  g.drawImage(r.sh, X + 2, Y + 3); g.drawImage(r.spr, X, Y);
}
// Auto-Wrack, Front oben wie beim heilen Auto. v: 0 Frontcrash, 1 Seitenaufprall, 2 ausgebrannt; flat: platt gewalzt
function wreckCarPx(R, col, v, flat) {
  const md = shadeCol(col, 0.8), hi = shadeCol(col, 1.25), dk = shadeCol(col, 0.55), burnt = v === 2 && !flat;
  const H0 = flat ? -10 : -12, H1 = flat ? 10 : 12, W = flat ? 8 : 7;
  const edge = y => {   // linker/rechter Rand je Zeile: Knautschzonen
    let l = -W, r = W;
    if ((v === 0 || flat) && y < H0 + 4) { const k = 3 - (y - H0); l += [0, 1, 2, 3][k]; r -= [0, 1, 1, 2][k]; }
    if (v === 1 && y > -5 && y < 5) l += y > -3 && y < 3 ? 3 : 1;
    if ((v === 2 || flat) && y > H1 - 4) r -= y > H1 - 3 ? 2 : 1;
    if (flat && ((y - H0) & 3) === 1) { l--; r++; }
    return [l, r];
  };
  // Räder: eins abgerissen, eins steht schief raus, ausgebrannt nur noch Felgen
  [[-W - 1, H0 + 3], [W, H0 + 3], [-W - 1, H1 - 8], [W, H1 - 8]].forEach(([wx, wy], i) => {
    if (i === v) return;
    const off = i === (v + 2) % 4 ? (wx < 0 ? -1 : 1) : 0;
    R(wx + off, wy + (off ? 1 : 0), 1, 5, burnt ? '#5a5a5a' : PAL.out);
    if (off) R(wx + off - (wx < 0 ? -1 : 1) * 0, wy + 3, 1, 1, '#8a8a8a');
  });
  // Karosserie Zeile für Zeile mit verbeulten Rändern
  const E = []; for (let y = H0; y < H1; y++) E.push(edge(y));
  for (let i = 0; i < E.length; i++) {
    const y = H0 + i, [l, r] = E[i];
    R(l, y, r - l, 1, PAL.out);
    if (i === 0 || i === E.length - 1) continue;
    const [pl, pr] = E[i - 1], [nl, nr] = E[i + 1];
    const a = Math.max(l + 1, pl, nl), b = Math.min(r - 2, pr - 1, nr - 1);
    if (b < a) continue;
    R(a, y, b - a + 1, 1, burnt ? '#3a322c' : md);
    if ((y & 3) !== 0) R(a, y, 1, 1, burnt ? '#5a4a3a' : hi);              // gebrochener Glanzstreifen
    if (((y + 1) & 3) === 0) R(b, y, 1, 1, burnt ? '#1e1814' : dk);        // Dellen rechts
  }
  const ws = H0 + 4, rw = H1 - 6;
  if (burnt) {   // ausgebrannt: nur noch Reste vom Lack, Rost, schwarze Löcher statt Scheiben
    R(-W + 1, 1, 2, 6, md); R(W - 3, -6, 2, 4, dk); R(-W + 2, H0 + 2, 3, 1, md);
    R(-3, H0 + 2, 1, 6, '#8a4a20'); R(2, 4, 1, 5, '#8a4a20'); R(-4, 8, 3, 1, '#a05a28');
    R(-5, ws, 10, 4, '#120e0b'); R(-5, rw, 10, 3, '#120e0b');
    R(-4, ws + 6, 8, 5, 'rgba(0,0,0,0.35)');
    return;
  }
  // Motorhaube: aufgesprungen (Seitenaufprall) oder verkohlt (Frontcrash)
  if (v === 1) { R(-W + 2, ws - 3, 2 * W - 5, 2, hi); R(-W + 2, ws - 1, 2 * W - 4, 1, PAL.out); }
  else { R(-2, H0 + 1, 5, 3, '#3a2a1a'); R(-1, H0 + 2, 3, 1, '#1a1008'); R(-3, H0 + 2, 1, 2, '#8a4a20'); R(3, H0 + 1, 1, 1, '#8a4a20'); }
  // Frontscheibe mit Spinnennetz-Sprung
  const cx = v === 0 ? -2 : 2;
  R(-5, ws, 10, 4, '#2a3a44');
  R(cx, ws, 1, 4, '#e8f4ff'); R(cx - 2, ws + 1, 5, 1, '#e8f4ff'); R(cx - 3, ws + 3, 1, 1, '#c8dce8'); R(cx + 3, ws, 1, 1, '#c8dce8'); R(cx + 1, ws + 2, 2, 1, '#a8c0d0');
  // Dach eingedellt
  R(-4, ws + 6, 8, 5, 'rgba(0,0,0,0.22)'); R(-2, ws + 7, 4, 3, 'rgba(0,0,0,0.25)'); R(-3, ws + 5, 6, 1, 'rgba(255,255,255,0.2)');
  // Heckscheibe zersplittert
  R(-5, rw, 10, 3, '#3a5a7a'); R(-3, rw, 2, 2, '#1a2a38'); R(1, rw + 1, 1, 1, '#e8f4ff'); R(3, rw, 1, 1, '#c8dce8');
  // Lichter: vorne eins kaputt, eins baumelt raus; hinten eins kaputt
  if (v !== 0 && !flat) { R(-6, H0, 2, 1, '#5a5440'); R(W - 1, H0 + 1, 1, 2, '#fff6b0'); }
  R(-6, H1 - 1, 2, 1, '#e03030'); R(4, H1 - 1, 2, 1, '#4a1010');
  // Kratzer
  R(-W + 2, 4, 3, 1, '#c8c8c0'); R(W - 4, -1, 2, 1, '#c8c8c0');
  if (v === 0 && !flat) { R(W, -3, 3, 7, PAL.out); R(W + 1, -2, 1, 5, md); }   // Tür hängt offen raus
  if (flat) for (let y = H0 + 3; y < H1 - 2; y += 4) R(-W + 1, y, 2 * W - 2, 1, 'rgba(0,0,0,0.3)');   // Knicke vom Plattwalzen
}
// Koffer-LKW-Wrack: Führerhaus eingedrückt, Koffer aufgerissen mit Kisten drin
function wreckTruckPx(R, col, v) {
  const md = shadeCol(col, 0.8), hi = shadeCol(col, 1.2);
  [-20, -4, 6, 16].forEach((wy, i) => { if (i !== v) R(-11, wy, 2, 5, PAL.out); if (i !== v + 1) R(9, wy, 2, 5, PAL.out); });
  R(-9, -21, 18, 11, PAL.out); R(-7, -23, 13, 2, PAL.out); R(-8, -20, 16, 9, md); R(-6, -22, 11, 2, md); R(-8, -20, 1, 9, hi);
  R(-7, -19, 14, 3, '#2a3a44'); R(-3, -19, 1, 3, '#e8f4ff'); R(-5, -18, 5, 1, '#e8f4ff'); R(3, -19, 1, 1, '#c8dce8');
  R(-6, -15, 12, 3, 'rgba(0,0,0,0.2)'); R(-1, -22, 4, 2, '#3a2a1a');
  R(-8, -21, 2, 1, '#5a5440'); R(9, -20, 1, 2, '#fff6b0');
  R(-10, -9, 20, 33, PAL.out); R(-9, -8, 18, 31, '#b8b8b0'); R(-9, -8, 1, 31, '#d8d8d0'); R(8, -8, 1, 31, '#8a8a84');
  for (let k = 0; k < 5; k++) R(-8, -4 + k * 6, 16, 1, '#9c9c94');
  R(-9, 5, 18, 3, md);
  const hy = -3 + v * 3;   // Riss im Dach, Ladung sichtbar
  R(-7, hy, 12, 12, PAL.out); R(-6, hy + 1, 10, 10, '#1a1612');
  R(-5, hy + 2, 4, 3, '#b07a3a'); R(-5, hy + 2, 4, 1, '#d8a860'); R(0, hy + 5, 4, 3, '#b07a3a'); R(0, hy + 5, 4, 1, '#d8a860'); R(-4, hy + 7, 3, 3, '#8a5a2a');
  R(-8, hy, 2, 1, '#e8e8e0'); R(5, hy + 11, 3, 1, '#e8e8e0'); R(9, hy + 2, 2, 1, '#b8b8b0'); R(-11, hy + 6, 2, 1, '#d8d8d0');   // Blechfetzen
  R(-9, 15, 7, 6, '#3a3028'); R(-8, 16, 4, 3, '#1a1410'); R(3, -8, 5, 3, '#4a3a2a');   // Brandspuren
  R(-8, 23, 3, 1, '#4a1010'); R(5, 23, 3, 1, '#e03030');
}
// Sattelzug-Wrack in zwei Teilen (Ursprung am Königszapfen), Stämme größtenteils verloren
function wreckSemiPx(R, col, part, v) {
  const md = shadeCol(col, 0.8), hi = shadeCol(col, 1.2);
  const Q = (dx, dy, w, h, c) => R(dx, dy + 20, w, h, c);
  if (part === 'cab') {
    Q(-11, -24, 2, 5, PAL.out); if (v !== 1) Q(9, -24, 2, 5, PAL.out); Q(-11, -32, 2, 5, PAL.out); Q(10, -31, 2, 5, PAL.out);
    Q(-3, -22, 6, 4, PAL.out); Q(-2, -21, 4, 2, '#555');
    Q(-9, -33, 18, 12, PAL.out); Q(-7, -35, 13, 2, PAL.out);
    Q(-8, -32, 16, 10, md); Q(-6, -34, 11, 2, md); Q(-8, -32, 1, 10, hi);
    Q(-7, -31, 14, 3, '#2a3a44'); Q(-2, -31, 1, 3, '#e8f4ff'); Q(-4, -30, 5, 1, '#e8f4ff'); Q(4, -31, 1, 1, '#c8dce8');
    Q(-6, -27, 12, 4, 'rgba(0,0,0,0.2)'); Q(-9, -26, 1, 3, PAL.metal);
    Q(-1, -34, 5, 2, '#3a2a1a'); Q(0, -33, 2, 1, '#1a1008');
    Q(9, -33, 1, 2, '#fff6b0'); Q(-8, -33, 2, 1, '#5a5440');
    return;
  }
  [18, 24, 30].forEach((wy, i) => { if (i !== v) Q(-11, wy, 2, 5, PAL.out); Q(9, wy, 2, 5, PAL.out); });
  Q(-10, -19, 20, 55, PAL.out); Q(-9, -18, 18, 53, '#4a4a50'); Q(-9, -18, 1, 53, '#5a5a62');
  for (let k = -16; k < 34; k += 5) Q(-8, k, 16, 1, '#3a3a40');   // Ladefläche, Bohlen
  // ein Stamm liegt noch schief drauf
  for (let k = 0; k < 9; k++) { const lx = -6 + (k >> 2), ly = -12 + k * 4; Q(lx, ly, 4, 4, '#6a4020'); Q(lx + 1, ly, 1, 4, '#8e5c30'); Q(lx + 3, ly, 1, 4, '#4a2c14'); }
  Q(-4, 24, 4, 3, PAL.out); Q(-3, 24, 2, 2, '#e8c890');
  // Rungen: eine abgeknickt
  [-16, -2, 12, 26].forEach((ry, i) => { if (i === v) Q(-14, ry, 4, 1, '#2a2a2a'); else Q(-11, ry, 2, 3, '#2a2a2a'); Q(9, ry, 2, 3, '#2a2a2a'); });
  for (const sy2 of [-6, 18]) Q(-9, sy2, 18, 1, '#a08018');
  Q(2, 4, 6, 9, '#2a2622'); Q(3, 6, 3, 4, '#141210');   // Brandfleck
  Q(-9, 35, 3, 1, '#4a1010'); Q(6, 35, 3, 1, '#e03030');
}
function drawTruckWreck(x, sy, sd, col, semi, ang) {
  const v = sd % 3, a = ang ?? (hash(sd, 7) - 0.5) * 0.7 + (hash(sd, 5) < 0.5 ? Math.PI : 0);
  if (!semi) {
    wreckGround(x, sy, sd, 11, 22);
    drawWreckSpr('wt' + col + v, () => sprCanvas(Rr => wreckTruckPx(Rr, col, v)), x, sy, a);
    wreckDebris(x, sy, sd, 16, col);
    return;
  }
  wreckGround(x, sy, sd, 12, 30);
  const px = x + 20 * Math.sin(a), py = sy - 20 * Math.cos(a), jk = (hash(sd, 8) < 0.5 ? -1 : 1) * (0.5 + hash(sd, 9) * 0.5);
  drawWreckSpr('wsT' + v, () => sprCanvas(Rr => wreckSemiPx(Rr, col, 'trl', v)), px, py, a);
  drawWreckSpr('wsC' + col + v, () => sprCanvas(Rr => wreckSemiPx(Rr, col, 'cab', v)), px, py, a + jk);   // abgeknickte Zugmaschine
  for (let k = 0; k < 3; k++) {   // verlorene Stämme neben dem Wrack
    const lx = Math.round(x + (hash(sd, k + 40) - 0.5) * 40), ly = Math.round(sy + (hash(k, sd + 3) - 0.5) * 50), L = 12 + Math.round(hash(sd, k + 50) * 8);
    R(lx - 1, ly - 1, L + 2, 5, PAL.out); R(lx, ly, L, 3, '#6a4020'); R(lx, ly, L, 1, '#8e5c30'); R(lx + L - 2, ly, 2, 3, '#e8c890');
  }
  wreckDebris(x, sy, sd, 18, col);
}
// Motorrad-Wrack: liegt auf der Seite, Lenker verbogen
function wreckMotoPx(R, col) {
  const hi = shadeCol(col, 1.25), dk = shadeCol(col, 0.6);
  R(-3, -11, 5, 6, PAL.out); R(-2, -10, 3, 4, '#3a3a3a'); R(-1, -9, 1, 2, '#8a8a8a');   // Vorderrad
  R(-1, 5, 5, 6, PAL.out); R(0, 6, 3, 4, '#3a3a3a'); R(1, 7, 1, 2, '#8a8a8a');          // Hinterrad
  R(-6, -6, 10, 1, PAL.out); R(4, -7, 1, 2, PAL.out); R(-6, -5, 1, 2, PAL.out);        // Lenker, verbogen
  R(-3, -5, 6, 11, PAL.out);
  R(-2, -4, 4, 4, col); R(-2, -4, 4, 1, hi); R(-2, -1, 4, 1, dk);                      // Tank
  R(-2, 0, 4, 4, '#2a2a2a'); R(-2, 0, 4, 1, '#4a4a4a');                                 // Sitzbank
  R(2, -2, 3, 4, PAL.out); R(2, -1, 2, 2, PAL.metal);                                  // Motorblock
  R(-5, 1, 2, 7, PAL.out); R(-4, 2, 1, 5, '#9a9a9a');                                  // Auspuff
}
function drawMotoWreck(x, sy, sd, col, ang) {
  wreckGround(x, sy, sd, 6, 9);
  drawWreckSpr('wm' + col, () => sprCanvas(Rr => wreckMotoPx(Rr, col)), x, sy, ang ?? hash(sd, 7) * 6.283);
  wreckDebris(x, sy, sd, 8, col);
}
function drawWreck(x, sy, sd, col, flat, ang) {
  const v = sd % 3, a = ang ?? (hash(sd, 7) - 0.5) * 0.9 + (hash(sd, 5) < 0.5 ? Math.PI : 0);
  wreckGround(x, sy, sd, 9, 13);
  drawWreckSpr('wc' + col + v + (flat ? 'f' : ''), () => sprCanvas(Rr => wreckCarPx(Rr, col, v, flat)), x, sy, a);
  wreckDebris(x, sy, sd, 13, col);
}
// ---------- Überreste von Menschen, Zombies, Tieren und Zweirädern ----------
// was überfahren wurde, damit die Überreste dazu passen
const victim = o => o.bike ? { kind: 'moto', col: o.col, jc: o.jc, hc: o.hc }
  : o.type === 'cyclist' ? { kind: 'cyclist', col: o.col, jc: o.jc }
  : o.type === 'hare' ? { kind: 'hare', z: !!o.z }
  : o.type === 'deer' ? { kind: 'deer', z: !!o.z }
  : o.type === 'ped' || o.type === 'walker' ? { kind: 'ped', col: o.col, z: !!o.z } : {};
// Zeichnen in 4 Lagen (liegt nach links/rechts, längs nach oben/unten), Ursprung Mitte
function orientR(x, y, o) {
  return (dx, dy, w, h, c) => {
    if (o === 1) dx = -dx - w;
    if (o >= 2) { [dx, dy, w, h] = [dy, dx, h, w]; if (o === 3) dy = -dy - h; }
    R(x + dx, y + dy, w, h, c);
  };
}
// unregelmäßige Blutlache
function bloodPool(x, sy, sd, rx, ry, dark) {
  const c1 = dark ? '#3a0a06' : '#5a0a0a', c2 = dark ? '#5a1408' : '#9a1616';
  R(x - rx, sy - ry + 1, 2 * rx, 2 * ry - 2, c1); R(x - rx + 2, sy - ry, 2 * rx - 4, 2 * ry, c1);
  R(x - rx + 1, sy - ry + 2, 2 * rx - 2, 2 * ry - 4, c2);
  for (let k = 0; k < 7; k++) { const a = hash(sd, k + 60) * 6.283, d = Math.max(rx, ry) + 1 + hash(k, sd + 61) * 4; R(Math.round(x + Math.cos(a) * d), Math.round(sy + Math.sin(a) * d * ry / rx), k & 1 ? 1 : 2, 1, k % 3 ? c1 : c2); }
  R(x - 2, sy - 1, 2, 1, dark ? '#7a2a10' : '#e04848');   // Glanz
}
function drawRemains(sp, sy) {
  const x = Math.round(sp.x), y = Math.round(sy), sd = sp.seed | 0, o = sd % 4;
  if (sp.kind === 'ped') {
    const z = sp.z, skin = z ? '#8aa070' : PAL.skin, col = sp.col || '#888';
    bloodPool(x, y, sd, 8, 6, z);
    const P = orientR(x, y, o);
    P(-8, -3, 5, 3, PAL.out); P(-8, 1, 5, 3, PAL.out);                                     // Beine (eins angewinkelt)
    P(-7, -2, 4, 1, '#2a2a40'); P(-7, 2, 3, 1, '#2a2a40'); P(-5, 3, 1, 1, '#2a2a40'); P(-8, -2, 1, 1, '#141414'); P(-5, 3, 1, 1, '#141414');
    P(-3, -3, 7, 7, PAL.out); P(-2, -2, 5, 5, col); P(-2, -2, 5, 1, 'rgba(255,255,255,0.25)');   // Oberkörper
    P(-1, -6, 3, 4, PAL.out); P(0, -5, 1, 3, col); P(0, -6, 1, 1, skin);                   // Arm ausgestreckt
    P(1, 3, 4, 3, PAL.out); P(2, 4, 2, 1, col); P(4, 4, 1, 1, skin);
    P(3, -2, 5, 5, PAL.out); P(4, -1, 3, 3, skin);                                         // Kopf
    if (z) {
      P(5, -1, 1, 1, '#ff2020'); P(4, 1, 2, 1, '#5a1010'); P(-1, 0, 2, 2, '#5a1010'); P(1, -1, 1, 3, '#d8d0b8');   // Auge, Wunde, Rippe
      P(-11, 5, 4, 1, PAL.out); P(-10, 5, 3, 1, skin); P(-11, 5, 1, 1, '#5a1010');          // abgerissener Arm daneben
      P(7, 3, 2, 1, '#5a7a30'); P(-4, -5, 1, 1, '#5a7a30');                                 // grüner Schleim
    } else { P(6, -1, 1, 3, '#5a3618'); P(4, 0, 1, 1, '#a06048'); }                        // Haare
    return;
  }
  if (sp.kind === 'hare') {
    const z = sp.z, fur = z ? '#6a7458' : '#9a8468', belly = z ? '#8a1818' : '#c8b494';
    bloodPool(x, y, sd, 5, 4, false);
    const P = orientR(x, y, o & 1);
    P(-4, -2, 8, 5, PAL.out); P(-3, -1, 6, 3, fur); P(-3, 1, 6, 1, belly);                 // auf der Seite
    P(3, -2, 4, 4, PAL.out); P(4, -1, 2, 2, fur); P(5, -1, 1, 1, z ? '#ff2020' : PAL.out);
    P(6, -3, 4, 1, PAL.out); P(7, -2, 3, 1, '#b8a080');                                    // Ohren flach
    P(-2, 3, 1, 2, PAL.out); P(1, 3, 1, 2, PAL.out); P(-5, -1, 2, 2, '#fff');                // Läufe, Puschel
    if (z) { P(-1, -1, 2, 2, '#d8d0b8'); P(0, 0, 1, 1, '#5a1010'); }
    return;
  }
  if (sp.kind === 'deer') {
    const z = sp.z, fur = z ? '#6a6450' : '#a0682e';
    bloodPool(x, y, sd, 11, 6, false);
    const P = orientR(x, y, o & 1);
    for (const lx of [-5, -3, 3, 5]) { P(lx, 2, 1, 5, PAL.out); P(lx, 6, 1, 1, '#2a2a2a'); }   // Beine stehen ab
    P(-7, -4, 14, 7, PAL.out); P(-6, -3, 12, 5, fur); P(-6, 1, 12, 1, z ? '#8a1818' : '#c89a60'); P(-6, -3, 12, 1, 'rgba(255,255,255,0.18)');
    P(6, -6, 6, 5, PAL.out); P(7, -5, 4, 3, fur); P(10, -4, 1, 1, PAL.out); P(9, -5, 1, 1, z ? '#ff2020' : PAL.out);   // Kopf
    P(7, -8, 1, 2, '#6a4020'); P(9, -8, 1, 2, '#6a4020'); P(6, -8, 1, 1, '#6a4020');                                   // Geweih
    P(-8, -2, 1, 2, '#fff');
    if (z) { for (const rx of [-3, -1, 1, 3]) P(rx, -3, 1, 4, '#d8d0b8'); P(-5, -2, 2, 2, '#5a1010'); }
    else P(-1, -2, 3, 2, '#7a1010');   // Wunde
    return;
  }
  if (sp.kind === 'cyclist') {
    bloodPool(x + 4, y + 2, sd, 7, 5, false);
    const P = orientR(x, y, o & 1);
    const ring = (cx, cy, w, h) => { P(cx, cy, w, 1, '#2a2a2a'); P(cx, cy + h - 1, w, 1, '#2a2a2a'); P(cx, cy, 1, h, '#2a2a2a'); P(cx + w - 1, cy, 1, h, '#2a2a2a'); };
    ring(-12, -4, 6, 6); ring(-5, -6, 7, 4);                                               // Räder, eins verbogen (8er)
    P(-9, -2, 6, 1, sp.col || '#c03028'); P(-4, -3, 1, 2, sp.col || '#c03028'); P(-7, -5, 3, 1, PAL.metal);   // Rahmen geknickt, Lenker
    P(-11, 3, 2, 1, PAL.metal);                                                             // Pedal abgebrochen
    P(1, -1, 6, 6, PAL.out); P(2, 0, 4, 4, sp.jc || '#3c6ed2');                             // Fahrer
    P(6, 0, 4, 4, PAL.out); P(7, 1, 2, 2, '#f0c8a0'); P(7, 1, 2, 1, '#e03030');              // Kopf mit Helm
    P(2, 5, 1, 3, '#2a2a40'); P(4, 5, 1, 2, '#2a2a40'); P(1, -3, 1, 2, '#f0c8a0');
    return;
  }
  if (sp.kind === 'moto') {
    const P = orientR(x, y, o & 1), col = sp.col || '#202020';
    for (let k = 0; k < 18; k++) P(-14 - k, -1 + (k >> 3), 1, 1, k & 1 ? 'rgba(20,20,20,0.5)' : 'rgba(40,40,40,0.4)');   // Schleifspur
    for (let k = 0; k < 5; k++) P(-12 + k * 2 + Math.round(hash(sd, k) * 2), 3 + Math.round(hash(k, sd) * 3), 1, 1, '#e8a020');   // Funkenreste/Splitter
    P(-13, -3, 5, 5, PAL.out); P(-12, -2, 3, 3, '#2a2a2a'); P(-11, -1, 1, 1, PAL.metal);      // Hinterrad
    P(-1, -3, 5, 5, PAL.out); P(0, -2, 3, 3, '#2a2a2a'); P(1, -1, 1, 1, PAL.metal);           // Vorderrad
    P(-9, -3, 9, 4, PAL.out); P(-8, -2, 7, 2, col); P(-6, -2, 3, 1, shadeCol(col, 1.3));      // Rahmen, Tank
    P(-7, 1, 4, 1, PAL.metal); P(-9, 1, 2, 1, '#9a9a9a');                                    // Auspuff
    P(1, -5, 1, 2, PAL.metal); P(3, -1, 1, 1, '#fff6b0'); P(-10, -3, 1, 1, '#4a1010');        // Lenker verbogen, Lichter
    bloodPool(x + 8, y + 4, sd, 5, 4, false);
    const Q = orientR(x + 9, y + 4, (o >> 1) & 1);                                           // Fahrer etwas weggeschleudert
    Q(-3, -3, 6, 6, PAL.out); Q(-2, -2, 4, 4, sp.jc || '#202020');
    Q(2, -2, 4, 4, PAL.out); Q(3, -1, 2, 2, sp.hc || '#d02020');
    Q(-5, -2, 3, 1, '#2a2a40'); Q(-5, 1, 2, 1, '#2a2a40');
    return;
  }
  drawSplat(x, y, sd);
}
function drawSplat(x, sy, sd) {
  x = Math.round(x); sy = Math.round(sy);
  const c1 = '#6a0c0c', c2 = '#b41c1c', c3 = '#e04848';
  R(x - 7, sy - 3, 14, 6, c1); R(x - 4, sy - 5, 8, 10, c1);
  R(x - 6, sy - 2, 12, 4, c2); R(x - 3, sy - 4, 6, 8, c2);
  for (let k = 0; k < 6; k++) { const a = hash(sd, k) * 6.283, d = 6 + hash(k, sd) * 5; R(Math.round(x + Math.cos(a) * d), Math.round(sy + Math.sin(a) * d * 0.7), 2, 2, k & 1 ? c1 : c2); }
  R(x - 2, sy - 2, 3, 1, c3); R(x + 2, sy + 1, 1, 1, c3);
}
function rageSmash(o, free) {   // free: ohne Road Rage - wird trotzdem platt gefahren, kostet aber nichts
  if (o.type === 'cargo') {   // Stamm oder Kiste wird weggeschleudert und zersplittert
    if (!free && !(drv.god > 0)) drv.rage = Math.max(0, drv.rage - 1); o.dead = true;
    burst(o.x, scrY(o.wy), 14, o.log ? ['#6a4020', '#8e5c30', '#e8c890'] : ['#b07a3a', '#d8a860', '#6a4020'], 60); parts.forEach(q => { if (q.x === o.x) q.screen = true; });
    Snd.crash(); shake = 0.2; if (!free) drv.rageFlash = 0.4; return;
  }
  if (!free && !(drv.god > 0)) drv.rage = Math.max(0, drv.rage - rageCost(o)); o.dead = true;   // blaue Wut: kostet nichts if (victim(o).kind) addGore();
  const car = o.type === 'car', tree = o.type === 'tree', sy = scrY(o.wy);
  const wreck = o.type === 'wreck';
  drv.splats.push(Object.assign({ x: o.x, wy: o.wy, seed: (Math.random() * 1000) | 0, car: (car || wreck) && !o.bike ? o.col : null, tree, truck: !!o.truck, semi: !!o.semi, flat: wreck && !o.bike }, victim(o)));
  const cols = car || wreck ? [o.col, PAL.metal, '#ffb030', '#ff6020', PAL.glassHi] : tree ? ['#2f7a2a', '#4fa040', '#1e4a1a', '#8a5a2a'] : ['#b41c1c', '#e04848', '#6a0c0c', '#ff9a30'];
  for (let j = 0; j < (car ? 26 : 16); j++) parts.push({ x: o.x + rnd(-4, 4), y: sy + rnd(-4, 4), vx: rnd(-60, 60), vy: rnd(-60, 60), life: rnd(0.3, 0.8), col: pick(cols), screen: true });
  if (car || wreck) { Snd.crash(); shake = 0.35; vibrate([40, 30, 60]); } else { shake = 0.15; vibrate(50); }
  Snd.splat();
  if (!free) drv.rageFlash = 0.4;
}
// Autos, LKW und Motorräder überfahren Fußgänger und Tiere, die ihnen vor die Räder laufen -> rote Pfütze
function npcRunOver() {
  const cars = drv.obs.filter(c => isCar(c) && !c.exit);
  for (const v of drv.obs) {
    if (v.dead || v.hit || !(v.type === 'ped' || v.type === 'hare' || v.type === 'deer' || v.type === 'cyclist')) continue;
    for (const c of cars) {
      const hw = c.bike ? 3 : c.truck ? 9 : 7, hh = c.bike ? 9 : c.truck ? truckHH(c) : 12;
      if (Math.abs(c.x - v.x) >= hw + 3 || Math.abs(c.wy - v.wy) >= hh + 3) continue;
      v.dead = true;
      drv.splats.push(Object.assign({ x: v.x, wy: v.wy, seed: (Math.random() * 1000) | 0 }, victim(v)));
      const sy = scrY(v.wy);
      for (let j = 0; j < 12; j++) parts.push({ x: v.x + rnd(-3, 3), y: sy + rnd(-3, 3), vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.3, 0.6), col: pick(['#b41c1c', '#e04848', '#6a0c0c']), screen: true });
      if (sy > -20 && sy < LH + 20) Snd.splat();
      if (c.bike && !c.noHit) { c.wheelie = 0.35; }   // Motorrad hüpft kurz
      break;
    }
  }
  for (let i = drv.obs.length - 1; i >= 0; i--) if (drv.obs[i].dead) drv.obs.splice(i, 1);
}
// Apokalypse: Geisterfahrer schlingern und hupen; stoßen zwei Autos zusammen, bleiben beide als (oft brennende) Wracks liegen
// ---------- Hubschrauber: versperrt kurz die Sicht ----------
const HELI = { tin: 1.5, tgo: 4, hov: 4, out: 2.4 };   // Scheinwerfer voraus, Anflug, 3 s Schweben, Abflug
function startHeli() {
  drv.heli = { t: 0, a0: rnd(0, 6.283), a1: rnd(0, 6.283), ph: rnd(0, 6), lp: rnd(0, 6), hov: HELI.hov * rnd(1, 1.4) };   // bleibt mal kürzer, mal etwas länger
  Snd.heli(HELI.tgo + drv.heli.hov + HELI.out);
}
function heliPos(h, tt) {   // Bildschirm-Position zur Zeit tt
  const cx = LW / 2, cy = LH * 0.45, Rr = Math.hypot(LW, LH) * 0.5 + 470, e = k => k * k * (3 - 2 * k);
  const hx = cx + Math.sin(tt * 0.85 + h.ph) * LW * 0.24, hy = cy + Math.sin(tt * 1.15 + h.ph * 2) * LH * 0.1;   // schwebt hin und her
  if (tt < HELI.tgo) { const k = e(clamp((tt - 0.4) / (HELI.tgo - 0.4), 0, 1)); return [cx + Math.cos(h.a0) * Rr * (1 - k) + (hx - cx) * k, cy + Math.sin(h.a0) * Rr * (1 - k) + (hy - cy) * k]; }
  if (tt < HELI.tgo + h.hov) return [hx, hy];
  const k = e(clamp((tt - HELI.tgo - h.hov) / HELI.out, 0, 1)); return [hx + Math.cos(h.a1) * Rr * k, hy + Math.sin(h.a1) * Rr * k];
}
function drawHeli() {
  const h = drv.heli; if (!h) return;
  const [x, y] = heliPos(h, h.t), [x2, y2] = heliPos(h, h.t + 0.05);
  // Suchscheinwerfer: eilt voraus und tastet dabei selbst hin und her
  const [fx, fy] = heliPos(h, Math.min(h.t + 1.6, HELI.tgo + h.hov + HELI.out));
  const lx = fx + Math.sin(h.t * 1.7 + h.lp) * 46 + Math.sin(h.t * 0.7) * 24, ly = fy + 20 + Math.cos(h.t * 1.3 + h.lp) * 44;
  const fade = clamp(h.t / 0.5, 0, 1) * clamp((HELI.tgo + h.hov + HELI.out - h.t) / 0.6, 0, 1);
  g.save();
  g.globalAlpha = fade;
  const gr = g.createRadialGradient(lx, ly, 6, lx, ly, 84); gr.addColorStop(0, 'rgba(255,254,235,0.95)'); gr.addColorStop(0.3, 'rgba(255,250,210,0.8)'); gr.addColorStop(0.65, 'rgba(255,246,190,0.5)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(lx, ly, 84, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(255,248,200,0.17)'; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(lx - 70, ly); g.lineTo(lx + 70, ly); g.lineTo(x + 6, y); g.fill();   // Lichtkegel
  g.globalAlpha = 1;
  // Schatten und Maschine, in Flugrichtung gedreht, 3-fach vergrößert
  // Nase immer ungefähr in Fahrtrichtung des Treckers (nach oben), neigt sich nur leicht in die Seitwärtsbewegung
  const want = clamp((x2 - x) / 0.05 * 0.0035, -0.3, 0.3); h.ang = (h.ang ?? want) + (want - (h.ang ?? want)) * 0.05;
  // Schatten am Boden
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(x + 60, y + 80, 85, 215, h.ang, 0, 6.283); g.fill();
  g.translate(Math.round(x), Math.round(y)); g.rotate(h.ang + Math.sin(h.t * 1.1) * 0.05); g.scale(3.7, 3.7);
  const B = (bx, by, w, hh, c) => { g.fillStyle = c; g.fillRect(bx, by, w, hh); };
  const OUT = '#0a0c0e', C0 = '#34443a', C1 = '#4c6050', C2 = '#222c26', C3 = '#2a362e';
  // Kufen mit Querrohren und Trittstufen
  for (const sx of [-19, 17]) { B(sx, -30, 3, 74, OUT); B(sx + 1, -29, 1, 72, '#5a646c'); B(sx, -32, 3, 3, OUT); }
  for (const qy of [-18, 22]) { B(-19, qy, 38, 3, OUT); B(-18, qy + 1, 36, 1, '#4a545c'); }
  B(-22, -6, 4, 12, OUT); B(-21, -5, 2, 10, '#6a747c'); B(18, -6, 4, 12, OUT); B(19, -5, 2, 10, '#6a747c');
  // Rumpf Zeile für Zeile: runde Nase, gerade Kabine, Verjüngung zum Heck
  const hw = yy => yy < -28 ? 6 + (yy + 42) * 0.62 : yy > 20 ? 14.7 - (yy - 20) * 0.62 : 14.7;
  for (let yy = -42; yy <= 36; yy++) { const w = Math.round(hw(yy)); B(-w - 1, yy, 2 * w + 2, 1, OUT); }
  B(-5, -43, 10, 1, OUT);
  for (let yy = -41; yy <= 35; yy++) { const w = Math.round(hw(yy)); B(-w, yy, 2 * w, 1, C0); B(-w, yy, 3, 1, C1); B(w - 4, yy, 4, 1, C2); if ((yy & 7) === 0) B(-w + 3, yy, 2 * w - 7, 1, C3); }
  // Kanzel: Scheiben mit Streben, Spiegelung, zwei Piloten
  for (let yy = -39; yy <= -19; yy++) { const w = Math.round(hw(yy)) - 2; B(-w - 1, yy, 2 * w + 2, 1, OUT); }
  for (let yy = -38; yy <= -20; yy++) { const w = Math.round(hw(yy)) - 3; B(-w, yy, 2 * w, 1, yy < -30 ? '#8fd0e8' : '#5fa6c6'); B(-w, yy, 2, 1, '#c8ecf8'); }
  for (let k = 0; k < 9; k++) { B(-8 + k, -37 + k, 2, 1, 'rgba(255,255,255,0.55)'); B(-3 + k, -37 + k, 1, 1, 'rgba(255,255,255,0.35)'); }
  B(-1, -39, 2, 20, OUT); B(-12, -29, 24, 1, OUT);
  for (const px of [-7, 4]) { B(px - 1, -27, 5, 5, OUT); B(px, -26, 3, 3, '#e8e8e8'); B(px, -26, 3, 1, '#ffffff'); B(px, -22, 3, 2, '#3a3a44'); }
  // Türen, Seitenfenster, Griffe
  for (const sd of [-1, 1]) { const dx = sd < 0 ? -14 : 12; B(dx, -17, 2, 26, OUT); B(sd < 0 ? -12 : 11, -16, 1, 24, C2); B(sd < 0 ? -13 : 10, -14, 3, 8, OUT); B(sd < 0 ? -13 : 11, -13, 2, 6, '#6fb8d8'); B(sd < 0 ? -11 : 10, -2, 1, 3, '#c8ced4'); }
  // Triebwerksverkleidung mit Lüftungsgittern, Auspuffrohren, Nieten
  B(-9, -8, 18, 28, OUT); B(-8, -7, 16, 26, C3); B(-8, -7, 16, 1, C1); B(-8, -7, 1, 26, C1); B(7, -7, 1, 26, OUT);
  for (let k = 0; k < 6; k++) { B(-6, 4 + k * 2, 5, 1, OUT); B(1, 4 + k * 2, 5, 1, OUT); }
  for (const ex of [-7, 4]) { B(ex, 17, 4, 5, OUT); B(ex + 1, 18, 2, 3, '#6a5a4a'); B(ex + 1, 19, 2, 1, '#1a1410'); }
  for (let k = 0; k < 5; k++) { B(-7 + k * 3, -5, 1, 1, '#8a949c'); B(-12, -12 + k * 9, 1, 1, '#6a747c'); B(11, -12 + k * 9, 1, 1, '#6a747c'); }
  // Streifen und Kennung
  B(-14, 24, 28, 3, '#e8e8e8'); B(-13, 27, 26, 1, '#b41c1c'); B(-14, 24, 28, 1, '#ffffff');
  B(-4, -4, 8, 8, OUT); B(-3, -3, 6, 6, '#e8e8e8'); B(-1, -3, 2, 6, '#b41c1c'); B(-3, -1, 6, 2, '#b41c1c');
  // Heckausleger mit Ringen, Höhenleitwerk, Seitenflosse, Heckrotor
  for (let yy = 36; yy <= 98; yy++) { const w = yy < 60 ? 5 : yy < 84 ? 4 : 3; B(-w - 1, yy, 2 * w + 2, 1, OUT); }
  for (let yy = 36; yy <= 97; yy++) { const w = yy < 60 ? 5 : yy < 84 ? 4 : 3; B(-w, yy, 2 * w, 1, C0); B(-w, yy, 2, 1, C1); B(w - 2, yy, 2, 1, C2); if (yy % 12 === 0) B(-w, yy, 2 * w, 1, OUT); }
  B(-2, 50, 4, 14, '#e8e8e8'); B(-2, 50, 4, 1, '#ffffff');
  B(-17, 80, 34, 6, OUT); B(-16, 81, 32, 4, C0); B(-16, 81, 32, 1, C1); B(-18, 77, 3, 12, OUT); B(15, 77, 3, 12, OUT);
  B(-17, 78, 1, 2, '#ff3030'); B(16, 78, 1, 2, '#30e060');
  B(-2, 92, 4, 14, OUT); B(-1, 93, 2, 12, C3);
  { const tl = 6 + Math.abs(Math.sin(h.t * 40)) * 9; B(4, 98 - tl, 3, 2 * tl, 'rgba(10,12,14,0.45)'); B(3, 96, 5, 4, OUT); B(4, 97, 3, 2, '#8a929a'); }
  if (Math.floor(h.t * 3) % 2) { B(-2, 104, 4, 4, '#ff3030'); g.fillStyle = 'rgba(255,60,40,0.25)'; g.beginPath(); g.arc(0, 106, 9, 0, 6.283); g.fill(); }
  // Suchscheinwerfer unter der Nase
  B(-4, -47, 8, 5, OUT); B(-3, -46, 6, 3, '#fff6b0'); B(-2, -46, 4, 1, '#ffffff');
  g.fillStyle = 'rgba(255,246,190,0.3)'; g.beginPath(); g.arc(0, -45, 10, 0, 6.283); g.fill();
  // Rotor: Wischscheibe, vier Blätter mit gelben Spitzen, Nachzieher, Rotorkopf
  g.fillStyle = 'rgba(20,24,28,0.13)'; g.beginPath(); g.arc(0, 0, 82, 0, 6.283); g.fill();
  g.strokeStyle = 'rgba(240,200,60,0.18)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 80, 0, 6.283); g.stroke();
  g.save(); g.rotate(h.t * 23);
  for (let gh = 2; gh >= 0; gh--) { g.save(); g.rotate(-gh * 0.16);
    for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.fillStyle = 'rgba(10,12,14,' + (gh ? 0.16 : 0.62) + ')'; g.fillRect(-2, 4, 4, 78); if (!gh) { g.fillStyle = 'rgba(160,170,180,0.35)'; g.fillRect(-2, 4, 1, 78); g.fillStyle = 'rgba(240,200,60,0.7)'; g.fillRect(-2, 74, 4, 8); } }
    g.restore(); }
  g.restore();
  B(-5, -5, 10, 10, OUT); B(-4, -4, 8, 8, '#5a646c'); B(-4, -4, 8, 2, '#8a949c'); B(-2, -2, 4, 4, OUT); B(-1, -1, 2, 2, '#c8ced4');
  g.restore();
}
// Apokalypse-Kulisse: je schlimmer es wird, desto mehr Gehupe, dazu immer wieder Explosionen und Brände
function apocAmbience(dt) {
  const hz = horde(), zk = apoc();
  // Hupen: Woche 1 selten, am Ende Dauerhupen
  if (Math.random() < dt * (0.12 + 3.2 * hz * hz + 0.9 * hz)) {
    const cs = drv.obs.filter(o => isCar(o) && !o.crump && !o.bike && Math.abs(o.wy - drv.dist) < 260);
    if (cs.length) { const c = pick(cs), long = Math.random() < 0.25 + 0.4 * hz; Snd.carHorn(c.truck ? rnd(0.5, 0.62) : rnd(0.85, 1.25), long ? rnd(0.45, 0.9) : rnd(0.12, 0.22), 0.05 + 0.04 * Math.random()); if (Math.random() < 0.07) c.flash = Math.max(c.flash || 0, 0.3); }   // ganz selten mit Lichthupe
  }
  // Explosionen: ab Woche 3, immer häufiger
  drv.booms ??= []; drv.fires ??= [];
  if (zk > 0 && Math.random() < dt * (0.05 + 0.3 * hz)) {
    const { L, R: Rr } = roadGeom(), wrecks = drv.obs.filter(o => o.type === 'wreck' && scrY(o.wy) > 20 && scrY(o.wy) < LH * 0.6 && Math.abs(o.x - drv.px) > 24);
    const far = Math.random() < 0.3;   // manchmal nur zu hören, irgendwo außerhalb des Bildes
    if (far) Snd.explode(rnd(0.15, 0.4));
    else {
      const kr = Math.random(), w = wrecks.length && kr < 0.35 ? pick(wrecks) : null, road = !w && kr < 0.55 && roadAheadOK(), side = Math.random() < 0.5 ? -1 : 1;   // Wrack, mitten auf der Straße oder am Rand
      const x = w ? w.x : road ? rnd(L + 10, Rr - 10) : side < 0 ? L - rnd(8, Math.max(10, L - 6)) : Rr + rnd(8, Math.max(10, LW - Rr - 6));
      const wy = w ? w.wy : road ? drv.dist + rnd(150, Math.max(170, PY() - 30)) : drv.dist + rnd(60, LH * 0.75);   // auf der Straße weit genug voraus zum Ausweichen
      drv.booms.push({ x, wy, t: 0, r: rnd(16, 28), sd: (Math.random() * 999) | 0 });
      drv.fires.push({ x, wy, t: 0, life: road || w ? rnd(8, 14) : rnd(5, 11), sd: (Math.random() * 999) | 0, road: road || !!w });
      const sy = scrY(wy);
      for (let j = 0; j < 26; j++) parts.push({ x: x + rnd(-4, 4), y: sy + rnd(-4, 4), vx: rnd(-90, 90), vy: rnd(-110, 50), life: rnd(0.4, 1.1), col: pick(['#fff6b0', '#ffd040', '#ff8020', '#e03010', '#3a3a3a', '#1a1a1a']), screen: true });
      Snd.explode(rnd(0.55, 1)); shake = Math.max(shake, 0.3); vibrate([60, 30, 90]);
    }
  }
  // Trecker fährt durchs Feuer: brennt kurz und nimmt Schaden wie bei einem Auto-Wrack
  drv.burn = Math.max(0, (drv.burn || 0) - dt);
  for (const f of drv.fires) if (!f.used && f.t > 0.5 && Math.abs(f.x - drv.px) < 12 && Math.abs(f.wy - drv.dist) < 13) {
    f.used = true; drv.burn = 1.8; drv.burnSd = (Math.random() * 9999) | 0; drv.hitK = -1; Snd.explode(0.35);
    if (drv.rage > 0) { if (!(drv.god > 0)) drv.rage = Math.max(0, drv.rage - 1); shake = 0.3; }   // Road Rage: durchs Feuer ohne Schaden, kostet nur etwas Wut
    else driveHit({ type: 'fire', fire: true, x: drv.px, wy: drv.dist });
    for (let j = 0; j < 14; j++) parts.push({ x: drv.px + rnd(-6, 6), y: PY() + rnd(-8, 8), vx: rnd(-50, 50), vy: rnd(-80, 10), life: rnd(0.3, 0.8), col: pick(['#fff6b0', '#ffd040', '#ff8020', '#e03010']), screen: true });
  }
  for (let i = drv.booms.length - 1; i >= 0; i--) if ((drv.booms[i].t += dt) > 0.7) drv.booms.splice(i, 1);
  for (let i = drv.fires.length - 1; i >= 0; i--) { const f = drv.fires[i]; if ((f.t += dt) > f.life || scrY(f.wy) > LH + 40) drv.fires.splice(i, 1); else if (Math.random() < dt * 5) Snd.crackle(); }
}
const roadAheadOK = () => { const a = drv.dist + 150; return a > ruralEnd() + RTAPER + 30 && a < drv.D - 200; };
// 1–3 Brandstellen an zufälligen, aber festen Stellen am Trecker (je Brand neu ausgewürfelt)
function burnSpots(x, y, sd, k, wind, big = 1) {
  const n = 1 + Math.floor(hash(sd, 61) * 3);
  for (let i = 0; i < n; i++) {
    // nur überm Motor (vorn) oder hinten am Trecker, nie an den Rädern
    const ox = Math.round((hash(sd, 62 + i) - 0.5) * 5), oy = (hash(sd, 66 + i) < 0.5 ? -9 : 6) + Math.round((hash(sd, 74 + i) - 0.5) * 4);
    const sz = (i === 0 ? 1 : 0.6 + 0.35 * hash(sd, 70 + i)) * big;
    windFlames(x + ox, y + oy, Math.max(4, Math.round(11 * k * sz)), Math.max(5, Math.round(17 * k * sz)), sd + i * 13, wind);
  }
}
function drawTractorBurn() {   // der Trecker steht kurz in Flammen
  if (!(drv.burn > 0)) return;
  const k = clamp(drv.burn / 0.5, 0.35, 1), x = Math.round(drv.px), y = Math.round(PY());
  burnSpots(x, y, drv.burnSd || 7, k, drv.v / 75);   // rundliche Pixelflammen an zufälligen Stellen, im Fahrtwind nach hinten
  if (Math.random() < 0.5) parts.push({ x: x + rnd(-5, 5), y: y - 10, vx: rnd(-10, 10), vy: rnd(10, 40), life: rnd(0.4, 0.9), col: pick(['#3a3a3a', '#1a1a1a', '#5a5a5a']), screen: true });
}
function drawApocFx() {
  for (const f of drv.fires || []) { const sy = scrY(f.wy); if (sy < -30 || sy > LH + 30) continue;
    R(Math.round(f.x) - 7, Math.round(sy) - 3, 14, 7, 'rgba(10,8,6,0.5)'); R(Math.round(f.x) - 5, Math.round(sy) - 5, 10, 11, 'rgba(10,8,6,0.4)');   // Brandfleck
    const k = clamp((f.life - f.t) / 1.5, 0.3, 1), w = Math.round(12 * k), h = Math.round(13 * k);
    flames(Math.round(f.x) - (w >> 1), Math.round(sy) - h + 4, w, h, f.sd); wreckSmoke(f.x, sy - 4, f.sd); }
  for (const b of drv.booms || []) { const sy = scrY(b.wy), p = b.t / 0.7, r = b.r * (0.35 + 0.65 * Math.min(1, p * 2.4));
    if (p < 0.12) { g.fillStyle = 'rgba(255,240,200,' + (0.35 * (1 - p / 0.12)).toFixed(2) + ')'; g.fillRect(0, 0, LW, LH); }   // Blitz übers ganze Bild
    disc(b.x, sy, r, p < 0.5 ? '#e03010' : '#3a3a3a'); if (p < 0.55) disc(b.x, sy, r * 0.75, '#ff8020'); if (p < 0.4) disc(b.x, sy, r * 0.5, '#ffd040'); if (p < 0.22) disc(b.x, sy, r * 0.28, '#fff6b0');
    if (p >= 0.5) { g.globalAlpha = 1 - (p - 0.5) / 0.5; disc(b.x + 2, sy - (p - 0.5) * 30, r * 0.8, '#2a2a2a'); g.globalAlpha = 1; } }
}
function carChaos(dt) {
  apocAmbience(dt);
  if (drv.heli) { drv.heli.t += dt; shake = Math.max(shake, 0.06 * clamp((drv.heli.t - 2.2) / 1.5, 0, 1)); if (drv.heli.t > HELI.tgo + drv.heli.hov + HELI.out) drv.heli = null; }
  if (!(apoc() > 0)) return;
  for (const c of drv.obs) {
    if (!c.ghost || c.type !== 'car' || c.hit) continue;
    c.x = c.gx0 + Math.sin(t * 2.2 + c.ws) * 9;
    const sy = scrY(c.wy);
    if (!c.told && sy > 30) { c.told = true; addFloat(c.x, c.wy + 14, 'GEISTERFAHRER!', PAL.redHi); Snd.carHorn(); }
    if (sy > 0 && (c.flashT = (c.flashT ?? 0) - dt) <= 0) { c.flash = 0.75; c.flashT = 1.2; }
  }
  // LKW verlieren in der Apokalypse ihre Ladung: der Holz-Sattelzug Baumstämme, der Kasten-LKW Kisten
  for (const c of drv.obs) {
    if (c.type === 'cargo') {
      const f = Math.max(0, 1 - 2.2 * dt); c.s *= f; c.vx *= Math.max(0, 1 - 3 * dt); c.rot += (c.spinV || 0) * dt; c.spinV = (c.spinV || 0) * f;
      c.lane = c.to = laneOf(c.x); continue;
    }
    if (!c.truck || c.type !== 'car' || c.hit || c.exit || c.spilled) continue;
    const sy = scrY(c.wy);
    if (sy < 20 || sy > PY() - 50 || Math.random() >= dt * 0.35 * horde()) continue;
    c.spilled = true;
    const rear = c.wy - c.dir * truckHH(c), n = c.semi ? 3 + ((Math.random() * 2) | 0) : 3 + ((Math.random() * 3) | 0);
    for (let k = 0; k < n; k++) drv.obs.push({ type: 'cargo', log: !!c.semi, x: c.x + rnd(-7, 7), wy: rear - c.dir * k * rnd(6, 11), s: c.s * rnd(0.25, 0.55), vx: rnd(-35, 35),
      rot: c.semi ? rnd(-0.5, 0.5) + (Math.random() < 0.35 ? Math.PI / 2 : 0) : rnd(-0.6, 0.6), spinV: rnd(-2, 2), sd: (Math.random() * 999) | 0, lane: laneOf(c.x), to: laneOf(c.x) });
    Snd.crash(); addFloat(c.x, rear + 10, c.semi ? 'STÄMME!' : 'LADUNG!', '#ffb030');
  }
  const cars = drv.obs.filter(c => isCar(c) && !c.exit && !c.park && !c.convoy);
  const hw = c => c.bike ? 3 : c.truck ? 9 : 7, hh = c => c.bike ? 9 : c.truck ? truckHH(c) : 12;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    if (a.type !== 'car' || b.type !== 'car') continue;
    if (Math.abs(a.x - b.x) >= hw(a) + hw(b) - 2 || Math.abs(a.wy - b.wy) >= hh(a) + hh(b) - 4) continue;
    if (!(a.ghost || b.ghost || a.dir !== b.dir || Math.abs(a.s - b.s) > 25)) continue;
    const mx = (a.x + b.x) / 2, mwy = (a.wy + b.wy) / 2, sy = scrY(mwy);
    carCrash(a); carCrash(b);
    for (let k = 0; k < 30; k++) parts.push({ x: mx + rnd(-6, 6), y: sy + rnd(-6, 6), vx: rnd(-80, 80), vy: rnd(-80, 80), life: rnd(0.3, 0.9), col: pick([a.col || PAL.metal, b.col || PAL.metal, '#ffb030', '#ff6020', '#fff0a0', PAL.glassHi]), screen: true });
    if (sy > -30 && sy < LH + 30) { Snd.crash(); Snd.boom(); shake = Math.max(shake, 0.3); addFloat(mx, mwy + 16, 'CRASH!', '#ffb030'); }
  }
  for (let i = drv.obs.length - 1; i >= 0; i--) if (drv.obs[i].dead) drv.obs.splice(i, 1);
}
// verlorene Ladung: Größe für Zusammenstöße (Stamm je nach Lage längs oder quer)
const cargoHW = o => o.log ? Math.abs(Math.sin(o.rot)) * 12 + 3 : 4;
const cargoHH = o => o.log ? Math.abs(Math.cos(o.rot)) * 12 + 3 : 4;
function drawCargo(o, sy) {
  g.save(); g.translate(Math.round(o.x), Math.round(sy)); g.rotate(o.rot);
  const F = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (o.log) {
    F(-2, -12, 7, 26, 'rgba(0,0,0,0.25)');
    F(-3, -14, 7, 28, PAL.out); F(-2, -13, 5, 26, '#6a4020'); F(-1, -13, 1, 26, '#8e5c30'); F(2, -13, 1, 26, '#4a2c14');
    for (let k = -9; k < 12; k += 7) F(0, k, 1, 2, '#4a2c14');
    F(-2, -13, 5, 2, '#e8c890'); F(-1, -13, 2, 1, '#c89a60'); F(-2, 11, 5, 2, '#e8c890');
  } else {
    F(-3, -3, 9, 9, 'rgba(0,0,0,0.25)');
    F(-5, -5, 10, 10, PAL.out); F(-4, -4, 8, 8, '#b07a3a'); F(-4, -4, 8, 1, '#d8a860');
    F(-4, -1, 8, 1, '#6a4020'); F(-1, -4, 1, 8, '#6a4020');
  }
  g.restore();
}
function carCrash(o) {
  if (o.bike) { o.dead = true; o.type = 'gone'; drv.splats.push(Object.assign({ x: o.x, wy: o.wy, seed: (Math.random() * 1000) | 0 }, victim(o))); return; }
  const lane = laneOf(o.x);
  Object.assign(o, { type: 'wreck', lane, to: lane, s: 0, vx: 0, ghost: false, sd: (Math.random() * 999) | 0, rot: rnd(-0.6, 0.6), flash: 0 });
}
function runOver(o) {
  const away = o.x < drv.px ? -1 : 1;
  if (o.type === 'car') {   // Auto prallt vom Trecker ab – kein Schaden
    o.hit = true; o.vx = away * 60; o.spin = 0.01; o.s *= 0.3; if (o.truck) { o.vx = away * 8; o.spin = 0; }
    shake = 0.25; Snd.crash(); Snd.carHorn(); vibrate(60);
    drv.th += away * -0.08;
    return;
  }
  o.dead = true;
  drv.splats.push(Object.assign({ x: o.x, wy: o.wy, seed: (Math.random() * 1000) | 0 }, victim(o)));
  for (let j = 0; j < 14; j++) parts.push({ x: o.x + rnd(-3, 3), y: scrY(o.wy) + rnd(-3, 3), vx: rnd(-45, 45), vy: rnd(-45, 45), life: rnd(0.3, 0.7), col: pick(['#b41c1c', '#e04848', '#6a0c0c']), screen: true });
  Snd.splat(); vibrate(50); shake = 0.15;
  addFloat(o.x, o.wy + 12, 'PLATSCH!', '#e04848');
}
// Radfahrer: halten ihre Linie am Rand, wechseln ab und zu auf den Gehweg und zurück;
// in der Apokalypse kreuzen einzelne auch mal quer über die Straße
function cyclistAI(o, dt) {
  if (o.cross) { o.lean = 0; return; }   // Querfahrer: fährt einfach stur rüber
  const { L, R: Rr } = roadGeom();
  if ((o.turnT -= dt) <= 0) {
    o.turnT = rnd(2, 5);
    if (!o.grp) {
      const r = Math.random();
      if (r < 0.25) o.ex = o.dir > 0 ? (o.ex > Rr ? Rr - 5 : Rr + 6) : (o.ex < L ? L + 5 : L - 7);   // Gehweg rauf / runter
      else if (r < 0.35 + 0.2 * apoc()) o.ex = rnd(L + 10, Rr - 10);                                // quer rüber
      else if (o.ex > L + 6 && o.ex < Rr - 6 && Math.random() < 0.6) o.ex = o.dir > 0 ? Rr - 5 : L + 5;   // zurück an den Rand
    }
    if (o.grp) {   // auch Gruppenfahrer ziehen manchmal quer über die Spuren und kommen später zurück
      o.home ??= o.ex;
      if (o.ex !== o.home) { if (Math.random() < 0.6) o.ex = o.home; }
      else if (Math.random() < 0.14) o.ex = Math.random() < 0.5 ? rnd(L + 10, Rr - 10) : (o.home > (L + Rr) / 2 ? L + 6 : Rr - 6);
    }
    if (Math.random() < 0.12) Snd.bikeBell && Snd.bikeBell();
  }
  const want = o.ex + Math.sin(t * 2 + (o.wob || 0)) * 1.2;
  o.vx = clamp((want - o.x) * 2.5, -35, 35);
  o.lean = clamp(o.vx / 40, -1, 1);
}
// Radfahrer erwischt: kein Schaden, aber +3 Road Rage (nicht über das Maximum)
function softSplat(o) {
  o.dead = true;
  drv.splats.push(Object.assign({ x: o.x, wy: o.wy, seed: (Math.random() * 1000) | 0 }, victim(o)));
  const sy = scrY(o.wy);
  for (let j = 0; j < 14; j++) parts.push({ x: o.x + rnd(-3, 3), y: sy + rnd(-3, 3), vx: rnd(-50, 50), vy: rnd(-50, 50), life: rnd(0.3, 0.7), col: pick(['#b41c1c', '#e04848', '#6a0c0c']), screen: true });
  Snd.splat(); vibrate(30); shake = Math.max(shake, 0.1);
}
function cyclistSplat(o) {
  drv.splats.push(Object.assign({ x: o.x, wy: o.wy, seed: (Math.random() * 1000) | 0 }, victim(o)));
  const sy = scrY(o.wy);
  for (let j = 0; j < 18; j++) parts.push({ x: o.x + rnd(-3, 3), y: sy + rnd(-3, 3), vx: rnd(-60, 60), vy: rnd(-60, 60), life: rnd(0.3, 0.8), col: pick(['#b41c1c', '#e04848', '#6a0c0c', PAL.metal, o.col]), screen: true });
  drv.rage = Math.min(rageMax(), drv.rage + 3);
  addFloat(o.x, o.wy + 14, '+3', '#ffb030', false, 'flame');
  Snd.splat(); Snd.crash(); vibrate([40, 20, 40]); shake = 0.2; drv.rageFlash = 0.4;
}
function deerAI(o, dt) {
  if (o.phase === 'wait') { if (o.wy - drv.dist < o.trig) { o.phase = 'run'; o.vx = o.dir * o.spd; if (!o.told) { o.told = true; addFloat(o.x, o.wy + 12, 'REH!', PAL.y1); } } }
  else if (o.phase === 'run' && !o.stood && (o.x - o.stopX) * o.dir >= 0) { o.phase = 'stand'; o.stood = true; o.vx = 0; }
  else if (o.phase === 'stand' && (o.pause -= dt) <= 0) { o.phase = 'run'; o.vx = o.dir * o.spd * 1.3; }
}
function driveHit(o) {
  o.hit = true; const away = o.x < drv.px ? -1 : 1;
  // Bäume und Wracks bleiben stehen, alles andere wird auch ohne Road Rage platt gefahren (Schaden gibt es trotzdem)
  if (o.type === 'tree') { o.vx = 0; o.shake = 0.5; burst(o.x, scrY(o.wy), 10, ['#2f7a2a', '#4fa040', '#1e4a1a']); parts.forEach(q => { if (q.x === o.x) q.screen = true; }); }
  else if (o.type === 'wreck') { o.vx = 0; o.shake = 0.5; }
  else if (o.fire) { /* Feuer: nichts zum Plattfahren */ }
  else rageSmash(o, true);
  if (drv.inv > 0) return;
  drv.inv = 1.0; drv.blinkK = drv.hitK ?? -1; shake = 0.4; Snd.crash(); vibrate(120);   // es blinkt nur das getroffene Teil (-1 = Trecker, sonst Hänger-Nummer)
  if (o.type === 'car') Snd.carHorn();
  if (!o.bike && !o.fire) {   // ein Motorrad ist zu leicht, um den Zug zu verschieben
    drv.th += away * -0.12;
    for (const tr of drv.tr) tr.w += -away * rnd(0.6, 1.4);
  }
  if (drv.trailers === 0) return;
  drv.dmg += hitDamage(o);
  addFloat(drv.px, drv.dist + 22, 'AUTSCH!', PAL.redHi);
  loseTrailers();
}
function loseTrailers() {
  while (drv.dmg >= DMG_MAX && drv.trailers > 0) {
    drv.dmg -= DMG_MAX;
    const k = drv.trailers - 1;
    drv.lost.push({ x: trailerX(k), wy: trailerWy(k), tilt: Math.random() < 0.5 ? -1 : 1 });
    drv.trailers--; drv.tp.length = drv.trailers;
    const sy = scrY(trailerWy(k));
    for (let j = 0; j < 30; j++) parts.push({ x: trailerX(k) + rnd(-6, 6), y: sy + rnd(-6, 6), vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.5, 1.2), col: pick([PAL.grain, PAL.grainHi, PAL.y2]), screen: true });
    addFloat(drv.px, drv.dist + 34, 'HÄNGER VERLOREN!', PAL.redHi, true);
    Snd.boom();
  }
  if (drv.trailers === 0) drv.dmg = 0;
}

// ---------- Blauer Rivale beim Liefern ----------
// ganz selten (etwa jede dritte Lieferfahrt) holt ein blauer Trecker mit 1–3 dunkelgrünen Hängern auf, fährt eine Weile neben dir her und rammt.
// Rammst du ihn: 6 Punkte bis ein Hänger abfällt (leicht 1, mit Schwung 2). Sein Korn fliegt dann im Bogen auf deine Hänger.
// Ohne Hänger fängt er beim nächsten Mal Feuer und bleibt brennend liegen – dafür gibt es volle Road Rage.
const RV_PTS = 5;   // jeder Rempler zählt mindestens 1, mit Schwung 2
const rivalMax = () => clamp(Math.ceil((save.week || 1) / 2), 1, 5);   // höchstens Woche / 2 Hänger (aufgerundet), mindestens 1
function spawnRival() {
  const { x0 } = roadGeom(), side = drv.px > x0 ? -1 : 1, n = drv.rvN || 1 + Math.floor(Math.random() * rivalMax());   // rvN nur zum Testen
  drv.rv = { x: drv.px + side * 38, wy: drv.dist - (LH - PY()) - 40 - n * 30, v: drv.v * 1.4, vx: 0, th: 0, side, n, n0: n, pts: 0, dmg: 0, ph: 'come', t: 0,
             stay: drv.rvLong === true ? 16 : drv.rvLong === false ? 9 : rnd(9, 16), dy: rnd(-8, 8), ramT: rnd(0.8, 1.6), ram: 0, hard: 0, wind: 0, cd: 0, sd: (Math.random() * 999) | 0,   // bleibt mal kurz, mal lange
             tr: Array.from({ length: n }, () => ({ phi: 0, w: 0, korn: Math.round(rnd(60, 100)) })), tp: [] };
  rivalTrainPos(drv.rv);
  Snd.carHorn(0.55, 0.5, 0.1); setTimeout(() => Snd.carHorn(0.55, 0.3, 0.1), 650);
}
function rivalTrainPos(r) {
  let hx = r.x - Math.sin(r.th) * HITCH_T, hy = r.wy - Math.cos(r.th) * HITCH_T;
  r.tp = r.tr.slice(0, r.n).map(tr => {
    const sx = Math.sin(tr.phi), cy = Math.cos(tr.phi), x = hx - sx * BAR, wy = hy - cy * BAR;
    hx = x - sx * TAIL; hy = wy - cy * TAIL;
    return { x, wy, a: tr.phi };
  });
}
const rivalLv = r => r.ph === 'burn' || r.ph === 'dead' ? 4 : Math.min(3, Math.floor(r.dmg / ((r.n0 + 1) * RV_PTS) * 4));
function updateRival(dt) {
  const r = drv.rv; if (!r) return;
  r.t += dt; r.cd -= dt; if (r.blink > 0) r.blink -= dt;
  if ((r.ph === 'dead' || r.ph === 'burn') && scrY(r.wy) > LH - 34) { rivalExplode(r); return; }   // kurz vor dem unteren Rand fliegt das Wrack in die Luft
  if (r.ph === 'dead') { if (!drv.outro && !drv.turn) rivalSolidWreck(r); return; }   // liegt brennend auf der Straße (das Feuer macht den Schaden)
  if (r.ph === 'burn') {   // rollt brennend aus
    r.v = Math.max(0, r.v - 70 * dt); r.vx *= Math.pow(0.1, dt); r.x += r.vx * dt; r.wy += r.v * dt; r.th *= Math.pow(0.2, dt);
    if (r.v <= 0) { r.ph = 'dead'; drv.fires.push({ x: r.x, wy: r.wy, t: 1, life: 999, sd: r.sd, road: true }); }
    rivalTrainPos(r); if (!drv.outro && !drv.turn) rivalSolidWreck(r); return;
  }
  if (drv.outro && r.ph !== 'leave') { r.ph = 'leave'; r.lv = -1; }
  // längs: aufholen, auf gleicher Höhe bleiben, dann davon oder zurückfallen
  if (r.ph === 'come') { r.v = drv.v * 1.45; if (r.wy >= drv.dist + r.dy - 4) { r.ph = 'side'; r.t = 0; } }
  else if (r.ph === 'side') {   // schwankt neben dir vor und zurück
    const sway = r.dy + Math.sin(r.t * 0.8 + r.sd) * 34 + Math.sin(r.t * 2.1 + r.sd * 0.7) * 10;
    r.v = drv.v + clamp((drv.dist + sway - r.wy) * 2.5, -70, 70);
    if (r.t > r.stay && !(r.ram > 0) && !(r.wind > 0)) { r.ph = 'leave'; r.lv = Math.random() < 0.5 ? 1 : -1; }
  }
  else { r.v = drv.v * (r.lv > 0 ? 1.6 : 0.5); const sy = scrY(r.wy); if (sy < -160 || sy > LH + 160) { drv.rv = null; return; } }
  r.wy += r.v * dt;
  // quer: neben dir halten, ab und zu ausholen und reinrammen
  // ab und zu holt er weit aus, hupt lange und kracht aggressiv rein
  if (r.ph === 'side') {
    if (r.wind > 0) { r.wind -= dt; if (r.wind <= 0) { r.ram = 0.6; r.hard = 1; } }
    else if (r.ram > 0) { r.ram -= dt; if (r.ram <= 0) r.hard = 0; }
    else if ((r.ramT -= dt) <= 0) {
      r.ramT = rnd(1.1, 2.6);
      if (Math.random() < 0.35) { r.wind = 0.55; Snd.carHorn(0.6, 0.6, 0.12); }
      else { r.ram = 0.45; Snd.carHorn(0.55, 0.25, 0.08); }
    }
  }
  let tx = r.ph === 'leave' && r.lv > 0 ? r.x : drv.px + r.side * (r.wind > 0 ? 44 : r.ram > 0 ? (r.hard ? -4 : 8) : 30);   // bleibt dicht dran
  // Verkehr vor ihm: weicht seitlich aus
  for (const o of drv.obs) {
    if (o.hit || o.dead || o.type === 'walker') continue;
    const ahead = o.wy - r.wy; if (ahead < 0 || ahead > 70 || Math.abs(o.x - r.x) > 14) continue;   // weicht nur knapp und spät aus
    const [a, b] = driveLims(r.wy), dir = o.x > r.x ? -1 : 1;
    tx = clamp(o.x + dir * 17, a, b); if (Math.abs(tx - o.x) < 14) tx = clamp(o.x - dir * 17, a, b);
    break;
  }
  const vmax = r.hard ? 160 : 75;
  r.vx += (clamp((tx - r.x) * (r.hard ? 8 : 4), -vmax, vmax) - r.vx) * Math.min(1, dt * (r.hard ? 10 : 6));
  r.x += r.vx * dt;
  { const [a, b] = driveLims(r.wy); r.x = clamp(r.x, a, b); }
  r.th = clamp(Math.atan2(r.vx, Math.max(40, r.v)) * 0.6, -0.35, 0.35);
  r.tr.slice(0, r.n).forEach((tr, i, arr) => { const lead = i === 0 ? r.th : arr[i - 1].phi; tr.w += (r.v / BAR * Math.sin(lead - tr.phi) - tr.w) * Math.min(1, dt * 5); tr.phi += tr.w * dt; });
  rivalTrainPos(r);
  // er walzt kleinen Verkehr einfach platt (zählt nicht für dich)
  for (let i = drv.obs.length - 1; i >= 0; i--) {
    const o = drv.obs[i]; if (o.hit || o.dead || o.noHit || o.type === 'walker') continue;
    if (o.type === 'tree' || o.type === 'wreck') {   // Bäume und Wracks bleiben stehen, er kracht dagegen
      if (!(o.rvT > t) && [[r.x, r.wy]].concat(r.tp.map(q => [q.x, q.wy])).some(([bx, by]) => Math.abs(o.x - bx) < 11 && Math.abs(o.wy - by) < 16)) { o.rvT = t + 1; o.shake = 0.5; Snd.crash(); r.vx = (r.x < o.x ? -1 : 1) * 60; rivalDamage(r, 2, o.x, o.wy); if (!drv.rv || r.ph === 'burn') return; }
      continue;
    }
    if ([[r.x, r.wy]].concat(r.tp.map(q => [q.x, q.wy])).some(([bx, by]) => Math.abs(o.x - bx) < 11 && Math.abs(o.wy - by) < 16)) {
      const g0 = gore; rageSmash(o, true); gore = g0; drv.obs.splice(i, 1);
      if (o.type === 'car' && !o.bike) { Snd.crash(); rivalDamage(r, 1, o.x, o.wy); if (!drv.rv || r.ph === 'burn') return; }   // Autos und Co. beschädigen ihn
    }
  }
  if (drv.outro || drv.turn) return;
  // fest: man kann schieben und rammen, aber nie über ihn oder seine Hänger fahren
  rivalSolid(r);
  // Kontakt zwischen deinem Zug und seinem
  const mine = [[drv.px, drv.dist, -1]].concat(drv.tp.map((q, k) => [q.x, q.wy, k])), his = [[r.x, r.wy]].concat(r.tp.map(q => [q.x, q.wy]));
  let hk = null, cx = 0, cy = 0;
  for (const [ax, ay, k] of mine) { for (const [bx, by] of his) if (Math.abs(ax - bx) < 15 && Math.abs(ay - by) < 22) { hk = k; cx = (ax + bx) / 2; cy = (ay + by) / 2; break; } if (hk !== null) break; }
  if (hk === null || r.cd > 0) return;
  r.cd = 0.5;
  const s = Math.sign(r.x - drv.px) || r.side, close = drv.lat * s;   // wie stark du zu ihm hin drückst
  const pts = close > 24 ? 2 : 1;   // jeder Kontakt beschädigt ihn, mit Schwung doppelt
  const hard = r.hard; r.x += s * 3; r.vx = s * (hard ? 30 : 18); r.ram = 0; r.hard = 0; r.ramT = Math.min(r.ramT, rnd(0.5, 1.2));   // prallt kaum ab und kommt schnell wieder drv.lat = -s * Math.max(hard ? 40 : 10, Math.abs(drv.lat) * 0.35);
  if (hard) { shake = 0.7; drv.th += -s * 0.15; }
  for (let j = 0; j < 14; j++) parts.push({ x: cx + rnd(-3, 3), y: scrY(cy) + rnd(-4, 4), vx: rnd(-60, 60), vy: rnd(-60, 60), life: rnd(0.2, 0.5), col: pick(['#fff6b0', '#ffd040', PAL.metal, '#2f5fb8']), screen: true });
  rivalBump(s, hk, hard ? 2 : 1);
  if (pts) rivalDamage(r, pts, cx, cy);
}
function rivalSolidWreck(r) {   // das Wrack bewegt sich nicht mehr: nur du wirst seitlich abgedrängt
  const dx = r.x - drv.px, dy = r.wy - drv.dist;
  if (Math.abs(dx) < 13 && Math.abs(dy) < 21) { const sd = Math.sign(dx) || 1; drv.px -= sd * (13 - Math.abs(dx)); const [c, d] = driveLims(drv.dist); drv.px = clamp(drv.px, c, d); if (drv.lat * sd > 0) drv.lat *= 0.3; }
}
function rivalSolid(r) {
  const SW = 13, SH = 21;   // etwas enger als die Rempel-Erkennung (15/22), damit Rammen weiter zählt
  for (let pass = 0; pass < 3; pass++) {
    const mine = [[drv.px, drv.dist, -1]].concat(drv.tp.map((q, k) => [q.x, q.wy, k])), his = [[r.x, r.wy]].concat(r.tp.slice(0, r.n).map(q => [q.x, q.wy]));
    let moved = false;
    for (const [ax, ay, k] of mine) for (const [bx, by] of his) {
      const dx = bx - ax, dy = by - ay; if (Math.abs(dx) >= SW || Math.abs(dy) >= SH) continue;
      const sd = Math.sign(dx) || r.side, ox = SW - Math.abs(dx);
      const [a, b] = driveLims(r.wy), rx0 = r.x;
      r.x = clamp(r.x + sd * ox * (pass === 2 ? 1 : k === -1 ? 0.3 : 0.4), a, b);   // er hält dagegen und gibt nur wenig nach (im letzten Durchgang ganz, damit nie etwas überlappt)
      const rest = ox - Math.abs(r.x - rx0);                      // was er nicht ausweichen kann (Straßenrand), schiebt dich zurück
      if (rest > 0.01 && (k === -1 || pass === 2)) { drv.px -= sd * rest; const [c, d] = driveLims(drv.dist); drv.px = clamp(drv.px, c, d); }
      if (drv.lat * sd > 0) drv.lat *= 0.3;                       // du rutschst an ihm entlang statt durch
      if (r.vx * sd > -25) r.vx = -sd * 25;                       // und drückt zurück
      moved = true;
    }
    if (!moved) break;
    rivalTrainPos(r);
  }
}
// Rempler kostet dich 1 Schaden
function rivalBump(away, hk, dmg = 1) {
  if (drv.inv > 0) { Snd.crash(); return; }
  drv.inv = 1.0; drv.blinkK = hk; shake = 0.4; Snd.crash(); vibrate(120);
  drv.th += away * -0.12; for (const tr of drv.tr) tr.w += -away * rnd(0.6, 1.4);
  if (drv.trailers === 0) return;
  if (drv.rage > 0) { if (!(drv.god > 0)) drv.rage = Math.max(0, drv.rage - 1); return; }   // Road Rage schützt: kein Schaden, kostet nur etwas Wut
  drv.dmg += dmg; loseTrailers();   // harter Rammstoß: 2 Schaden
}
function rivalDamage(r, pts, cx, cy) {
  // das getroffene Teil blinkt (-1 = Trecker, sonst Hänger-Nummer)
  { let bk = -1, bd = Math.hypot(r.x - cx, r.wy - cy); r.tp.slice(0, r.n).forEach((q, k) => { const d = Math.hypot(q.x - cx, q.wy - cy); if (d < bd) { bd = d; bk = k; } }); r.blink = 0.8; r.blinkK = bk; }
  r.pts += pts; r.dmg += pts; shake = Math.max(shake, pts > 1 ? 0.45 : 0.25);
  burst(cx, scrY(cy), pts > 1 ? 16 : 8, ['#2f5fb8', '#5a8ae0', PAL.metal, '#3a3a3a'], 50); parts.forEach(q => { if (!q.screen && q.life > 0.2) q.screen = true; });
  while (r.pts >= RV_PTS) {
    r.pts -= RV_PTS;
    if (r.n > 0) rivalDropTrailer(r);
    else { rivalIgnite(r); break; }
  }
}
function rivalDropTrailer(r) {
  const k = r.n - 1, tp = r.tp[k], amt = r.tr[k].korn;
  r.n--; drv.lost.push({ x: tp.x, wy: tp.wy, tilt: Math.random() < 0.5 ? -1 : 1, green: true });
  Snd.boom(); addFloat(tp.x, tp.wy + 14, '+' + amt, PAL.y1, true);
  for (let j = 0; j < 20; j++) parts.push({ x: tp.x + rnd(-6, 6), y: scrY(tp.wy) + rnd(-6, 6), vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.4, 0.9), col: pick([PAL.grain, PAL.grainHi, '#2e5a2a']), screen: true });
  if (!drv.trailers) return;
  const N = 14;   // Korn fliegt in kleinen Häufchen im Bogen auf deine Hänger
  for (let j = 0; j < N; j++) drv.kf.push({ x: tp.x + rnd(-4, 4), wy: tp.wy + rnd(-5, 5), k: j % drv.trailers, t: -j * 0.06, dur: rnd(0.65, 0.95), h: rnd(22, 42), amt: amt / N });
}
function rivalExplode(r) {
  const sy = scrY(r.wy);
  drv.fires = drv.fires.filter(f => !(f.life === 999 && f.sd === r.sd));   // das Dauerfeuer am Wrack geht mit hoch
  drv.booms.push({ x: r.x, wy: r.wy, t: 0, r: 36, sd: r.sd });
  drv.fires.push({ x: r.x, wy: r.wy, t: 0, life: 3, sd: r.sd + 1, road: true });
  for (let j = 0; j < 50; j++) parts.push({ x: r.x + rnd(-6, 6), y: sy + rnd(-6, 6), vx: rnd(-130, 130), vy: rnd(-170, 40), life: rnd(0.5, 1.3), col: pick(['#fff6b0', '#ffd040', '#ff8020', '#e03010', '#2f5fb8', '#5a8ae0', '#3a3a3a', '#1a1a1a']), screen: true });
  Snd.explode(1); shake = Math.max(shake, 0.6); vibrate([80, 30, 120]);
  drv.rv = null;
}
function rivalIgnite(r) {
  r.ph = 'burn'; Snd.explode(0.9); vibrate([60, 30, 90]); shake = 0.5;
  burst(r.x, scrY(r.wy), 26, ['#fff6b0', '#ffd040', '#ff8020', '#e03010', '#2f5fb8'], 80); parts.forEach(q => { if (!q.screen && q.life > 0.2) q.screen = true; });
  drv.rage = rageMax(); drv.rageFlash = 0.6; drv.god = 8;   // blaue Wut: 8 Sekunden unzerstörbar
  addFloat(r.x, r.wy + 16, '+100', '#ffb030', false, 'flame');   // immer +100 Road Rage
}
function updateKornFly(dt) {
  const F = drv.kf || (drv.kf = []);
  for (let i = F.length - 1; i >= 0; i--) {
    const c = F[i]; c.t += dt;
    if (c.t < c.dur) continue;
    F.splice(i, 1);
    if (!drv.trailers) continue;
    const k = Math.min(c.k, drv.trailers - 1); wk.loads = wk.loads || []; wk.loads[k] = (wk.loads[k] || 0) + c.amt;
    if ((sndT.unload -= 1) <= 0 || Math.random() < 0.3) { Snd.pling(); sndT.unload = 3; }
    for (let j = 0; j < 4; j++) parts.push({ x: trailerX(k) + rnd(-4, 4), y: scrY(trailerWy(k)) + rnd(-4, 4), vx: rnd(-20, 20), vy: rnd(-25, 5), life: 0.3, col: pick([PAL.grain, PAL.grainHi]), screen: true });
  }
}
function drawKornFly() {
  for (const c of drv.kf || []) {
    const u = clamp(c.t / c.dur, 0, 1), k = Math.min(c.k, Math.max(0, drv.trailers - 1));
    const x = c.x + (trailerX(k) - c.x) * u, wy = c.wy + (trailerWy(k) - c.wy) * u, gy = Math.round(scrY(wy)), y = gy - Math.round(Math.sin(Math.PI * u) * c.h), xi = Math.round(x);
    R(xi - 1, gy, 3, 1, 'rgba(0,0,0,0.25)');
    R(xi - 2, y - 2, 5, 4, PAL.out); R(xi - 1, y - 1, 3, 2, PAL.grain); R(xi - 1, y - 1, 1, 1, PAL.grainHi);
  }
}
// blauer Trecker: rote Lackteile umfärben, Schaden als Ruß und Beulen
function recolorBlue(c) {
  const x2 = c.getContext('2d'), im = x2.getImageData(0, 0, c.width, c.height), d = im.data;
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const M = [[hex(PAL.red), hex('#2f5fb8')], [hex(PAL.redHi), hex('#5a8ae0')], [hex(PAL.redDk), hex('#1a3470')]];
  for (let i = 0; i < d.length; i += 4) for (const [a, b] of M) if (d[i] === a[0] && d[i + 1] === a[1] && d[i + 2] === a[2]) { d[i] = b[0]; d[i + 1] = b[1]; d[i + 2] = b[2]; break; }
  x2.putImageData(im, 0, 0); return c;
}
function damageify(c, lv) {
  if (!lv) return c;
  const x2 = c.getContext('2d'), im = x2.getImageData(0, 0, c.width, c.height), d = im.data, S = c.width;
  const p = [0, 0.08, 0.17, 0.28, 0.55][lv], cols = lv >= 4 ? [[30, 28, 28], [58, 50, 46], [90, 60, 40]] : [[40, 40, 44], [70, 70, 76], [120, 120, 126]];
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
    if (hash(x * 3 + 11, y * 7 + 5) >= p) continue;
    const col = cols[(hash(x, y * 5) * cols.length) | 0];
    for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) { const i = (yy * S + xx) * 4; if (d[i + 3] < 200 || d[i] + d[i + 1] + d[i + 2] < 90) continue; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
  }
  x2.putImageData(im, 0, 0); return c;
}
function drawRival() {
  const r = drv.rv; if (!r) return;
  const wf = r.ph === 'dead' ? 0 : wheelFrame(r.wy), lv = rivalLv(r), blink = r.blink > 0 && Math.floor(t * 12) % 2;
  for (let k = r.n - 1; k >= 0; k--) {
    const tp = r.tp[k]; if (!tp || (blink && r.blinkK === k)) continue;
    const l = clamp(Math.round(4 * r.tr[k].korn / 100), 0, 4), w = rotFine('wg_' + wf + '_' + l, () => buildWagon(wf, l, true), -Math.PI / 2 + tp.a);
    const x = Math.round(tp.x) - RSPR / 2, y = Math.round(scrY(tp.wy)) - RSPR / 2; g.drawImage(w.sh, x + 2, y + 3); g.drawImage(w.spr, x, y);
  }
  const sy = Math.round(scrY(r.wy)), s = rotFine('rv_' + wf + '_' + lv, () => damageify(recolorBlue(buildTractor('none', 0, wf, 0)), lv), -Math.PI / 2 + r.th);
  if (!(blink && r.blinkK === -1)) { g.drawImage(s.sh, Math.round(r.x) - RSPR / 2 + 2, sy - RSPR / 2 + 3); g.drawImage(s.spr, Math.round(r.x) - RSPR / 2, sy - RSPR / 2); }
  if (lv >= 1 && lv < 4) wreckSmoke(r.x, sy - 4, r.sd);
  const wind = r.v / 75;   // Fahrtwind
  if (lv === 3) burnSpots(r.x, sy - 2, r.sd, 0.8, wind);
  if (r.ph === 'burn') { if (wind > 0.15) burnSpots(r.x, sy - 2, r.sd + 5, 1, wind, 1.6); else flames(r.x - 8, sy, 16, 14, r.sd); }
}

// ---------- Update allgemein ----------
function update(dt) {
  t += dt;
  shake = Math.max(0, shake - dt);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; p.life -= dt;
    if (p.chunk) { p.vz -= 240 * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.45; p.vy *= 0.45; if (p.vz < 8) p.vz = 0; } }
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.y -= 18 * dt * (mode() === 'drive' && state !== 'menu' ? -1 : 1); f.life -= dt; if (f.life <= 0) floats.splice(i, 1); }
  if (state === 'menu') updateField(dt, false);
  else if (state === 'play') {
    const m = mode();
    if (m === 'drive') updateDrive(dt);
    else { if (m === 'bale') updateBaler(dt); if (state === 'play') updateField(dt, true); }
    // Motorgeräusch folgt dem Tempo
    const ev = m === 'drive' ? drv.v / 75 : (cb.moving && !(cb.stall > 0) && !cb.home ? 0.55 + 0.35 * (cb.kind === 'plow' || cb.kind === 'seeder' ? 1 : 0.6) : 0);
    Snd.engineSet(ev);
  } else if (state === 'dayend' && endReason === 'broken') smoke(1, dt);
  else if (state === 'pay') updatePay(dt);
  else if (state === 'finale') updateFinale(dt);
}

// ---------- Tageszeit ----------
const SKY = [[0, 118, 120, 188], [0.07, 232, 160, 148], [0.16, 255, 222, 185], [0.28, 255, 255, 255],
             [0.72, 255, 255, 255], [0.84, 255, 205, 150], [0.93, 222, 148, 140], [1, 104, 108, 170]];
// Anteil des gespielten Tages (0 = Aufstehen, 1 = 21 Uhr) -> auf die Uhr ab Aufstehzeit umgerechnet
function dayProgress() {
  if (state === 'menu') return 0.2;
  const m = mode(), s0 = m === 'plow' || m === 'sow' || m === 'harvest' ? (startHour() - DAY_START) / (DAY_END - DAY_START) : 0;
  return s0 + (1 - s0) * dayPlay();
}
function dayPlay() {
  const m = mode();
  if (state === 'intro') return m === 'drive' ? 0.02 : 0;
  if (m === 'drive') return drv.turn ? drv.turn.p0 + (1 - drv.turn.p0) * Math.min(1, drv.turn.t / 2) : (drv.outro ? 13 / 16 + 3 / 16 * clamp((drv.dist - drv.D) / FAB_OFF, 0, 1) : clamp(drv.dist / drv.D, 0, 1) * 13 / 16);
  if (cb.home && (m === 'plow' || m === 'sow' || m === 'harvest' || m === 'bale')) return cb.home.p0 + (1 - cb.home.p0) * Math.min(1, cb.home.t / 0.6);
  if (m === 'plow' || m === 'sow' || m === 'harvest' || m === 'bale') return clamp(1 - time / (m === 'bale' && wk.baleLen ? wk.baleLen : dayLen()), 0, 1);
  return 0.4;
}
function skyColor(p) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const a = SKY[i], b = SKY[i + 1];
    if (p <= b[0]) { const k = (p - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => Math.round(a[j] + (b[j] - a[j]) * k)); }
  }
  return SKY[SKY.length - 1].slice(1);
}
function clockText() {
  const m = Math.floor((DAY_START + dayProgress() * (DAY_END - DAY_START)) * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m / 10) * 10 % 60).padStart(2, '0');
}
function applyLight() {
  const sky = skyColor(dayProgress());
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgb(' + sky.join(',') + ')'; g.fillRect(0, 0, LW, LH); g.restore();
  return 1 - (sky[0] * 0.3 + sky[1] * 0.5 + sky[2] * 0.2) / 255;
}

// ---------- Zeichnen: Feld ----------
const blitRot = (sp, x, y) => { const X = Math.round(x) - RSPR / 2, Y = Math.round(y) - RSPR / 2; g.drawImage(sp.sh, X + 2, Y + 3); g.drawImage(sp.spr, X, Y); };
function drawTrainHead(tr) { if (tr.head) blitRot(rotFine('t_0_0', () => buildTractor('none', 0, 0, 0), -Math.PI / 2), tr.x, tr.y - 41); }
// großer Feld-Hänger (so groß wie früher), gleicher Stil wie die Liefer-Hänger
function bigWagonFrame(R) {
  R(-1, -28, 2, 9, PAL.out); R(-2, -29, 4, 2, PAL.out);                              // Deichsel
  R(-15, 0, 4, 10, PAL.out); R(12, 0, 4, 10, PAL.out);
  for (let y = 1; y < 9; y++) { const c = tread(y, 0); R(-14, y, 2, 1, c); R(13, y, 2, 1, c); }
  R(-12, -20, 25, 43, PAL.out); R(-11, -19, 23, 41, PAL.wood); R(-11, -19, 23, 1, PAL.woodHi); R(-11, -19, 1, 41, PAL.woodHi);
  R(-1, 23, 2, 2, PAL.out);
}
function buildBigWagon(fh) {
  return sprCanvas(R => {
    bigWagonFrame(R);
    R(-9, -17, 19, 37, PAL.woodDk);
    if (fh > 0) { R(-9, 20 - fh, 19, fh, PAL.grain); for (let k = 0; k < fh; k += 3) R(-8 + ((k * 7) % 15), 20 - fh + k, 2, 1, PAL.grainHi); R(-9, 20 - fh, 19, 1, PAL.grainHi); }
  });
}
function drawTrailer(tr) {
  drawTrainHead(tr);
  const fh = Math.round(37 * clamp(tr.fill, 0, 1));
  blitRot(rotFine('W_' + fh, () => buildBigWagon(fh), -Math.PI / 2), tr.x, tr.y);
}
function drawZone(tr) {
  if (!tr) return;
  const x = Math.round(tr.x) - 18, y = Math.round(tr.y) - 23, w = 37, h = 50, ph = Math.floor(t * 8);
  for (let k = 0; k < w; k += 2) { if ((k / 2 + ph) % 4 < 2) { R(x + k, y, 2, 2, PAL.y1); R(x + w - k - 2, y + h - 2, 2, 2, PAL.y1); } }
  for (let k = 0; k < h; k += 2) { if ((k / 2 + ph) % 4 < 2) { R(x + w - 2, y + k, 2, 2, PAL.y1); R(x, y + h - k - 2, 2, 2, PAL.y1); } }
}
function crumbleStone(st) {
  const sz = stoneSz(st), n = [0, 6, 9, 13][sz], R0 = [0, 3, 5, 7][sz];
  for (let k = 0; k < n; k++) {
    const a = rnd(0, Math.PI * 2), v = rnd(18, 55) * (0.7 + sz * 0.15), life = rnd(1.1, 1.7);
    parts.push({ chunk: true, x: st.x + Math.cos(a) * rnd(0, R0), y: st.y + Math.sin(a) * rnd(0, R0), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      z: rnd(0, 3), vz: rnd(25, 70), cs: k < sz * 2 ? 3 : pick([1, 2, 2]), life, max: life, col: pick([PAL.stone, PAL.stone, PAL.stoneHi, PAL.stoneDk]) });
  }
  for (let k = 0; k < 10 + sz * 4; k++) { const a = rnd(0, Math.PI * 2), v = rnd(6, 26), life = rnd(0.7, 1.4);
    parts.push({ x: st.x + rnd(-3, 3), y: st.y + rnd(-3, 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, life, max: life, smoke: true, big: sz === 3,
      col: pick(['rgba(170,160,140,0.75)', 'rgba(140,128,108,0.7)', 'rgba(200,192,175,0.65)']) }); }
}
function drawStone(s) {
  const x = Math.round(s.x), y = Math.round(s.y), sz = stoneSz(s);
  R(...(sz === 3 ? [x - 8, y + 4, 18, 4] : sz === 2 ? [x - 6, y + 2, 13, 3] : [x - 4, y + 1, 9, 2]), 'rgba(0,0,0,0.3)');
  stonePix(x, y, sz);
}
function stonePix(x, y, sz) {
  if (sz === 3) {
    R(x - 9, y - 5, 18, 11, PAL.out); R(x - 7, y - 7, 14, 15, PAL.out); R(x - 8, y - 6, 16, 13, PAL.out);
    R(x - 8, y - 5, 16, 10, PAL.stone); R(x - 6, y - 6, 12, 12, PAL.stone);
    R(x - 6, y - 6, 7, 2, PAL.stoneHi); R(x - 7, y - 4, 3, 2, PAL.stoneHi);
    R(x + 1, y + 3, 6, 2, PAL.stoneDk); R(x + 5, y - 1, 2, 4, PAL.stoneDk); R(x - 2, y - 1, 3, 1, PAL.stoneDk); R(x - 1, y, 1, 2, PAL.stoneDk);
  } else if (sz === 2) {
    R(x - 6, y - 4, 12, 8, PAL.out); R(x - 5, y - 5, 10, 10, PAL.out);
    R(x - 5, y - 4, 10, 7, PAL.stone); R(x - 4, y - 4, 5, 2, PAL.stoneHi); R(x, y + 1, 5, 2, PAL.stoneDk);
  } else {
    R(x - 4, y - 3, 8, 6, PAL.out); R(x - 3, y - 2, 6, 4, PAL.stone); R(x - 3, y - 2, 3, 1, PAL.stoneHi); R(x, y + 1, 3, 1, PAL.stoneDk);
  }
}
function drawBarnAt(x, y, w, h, doorOpen) {
  const l = Math.round(x - w / 2);
  R(l + 4, y + 4, w, h, 'rgba(0,0,0,0.3)');
  R(l - 1, y - 1, w + 2, h + 2, PAL.out);
  R(l, y, Math.floor(w / 2), h, '#b8452e'); R(l + Math.floor(w / 2), y, Math.ceil(w / 2), h, '#8e3020');
  for (let k = y + 4; k < y + h; k += 4) { R(l, k, Math.floor(w / 2), 1, '#9c3824'); R(l + Math.floor(w / 2), k, Math.ceil(w / 2), 1, '#6e2418'); }
  R(Math.round(x) - 1, y, 2, h, '#e0d6c0');
  R(l, y, w, 2, PAL.white); R(l, y + h - 2, w, 2, '#d8cfb8');
  const ang = doorOpen * Math.PI / 2, len = (w - 12) / 2;
  for (const pass of [0, 1]) for (const [hx, dir] of [[l + 6, 1], [l + w - 6, -1]]) for (let k = 0; k <= len; k++) {
    const qx = Math.round(hx + dir * Math.cos(ang) * k), qy = Math.round(y - Math.sin(ang) * k);
    if (pass === 0) R(qx - 1, qy - 1, 3, 3, PAL.out); else R(qx, qy, 1, 1, k % 4 === 0 ? PAL.woodDk : PAL.woodHi);
  }
}
function drawVehicle() {
  const moved = Math.hypot(cb.x - (cb.lx ?? cb.x), cb.y - (cb.ly ?? cb.y));
  if (moved < 20) cb.odo = (cb.odo || 0) + moved;
  cb.lx = cb.x; cb.ly = cb.y;
  const wf = wheelFrame(cb.odo || 0), st = steerVis(cb, cb.a);
  let key, build, post;
  const gl = goreLv();
  if (cb.kind === 'plow') { const w = plowHalf(), bl = cb.plowBlood > 1.5 ? 2 : cb.plowBlood > 0 ? 1 : 0; key = 'p' + w + 'b' + bl; build = () => buildTractor('plow', w, wf, st, bl); }
  else if (cb.kind === 'loader') { const cr = cb.carry, rd = cb.redBale; key = 'l' + (cr ? 'b' : '') + (cr && rd ? 'r' : ''); build = () => buildTractor('loader', 0, wf, st);
    if (cr) post = c => { const x2 = c.getContext('2d'); loaderBalePx((x, y, w, h, col) => { x2.fillStyle = col; x2.fillRect(x + SPR / 2, y + SPR / 2, w, h); }, rd); }; }
  else if (cb.kind === 'seeder') { const w = seedHalf(); key = 's' + w; build = () => buildTractor('seeder', w, wf, st); }
  else { const hh = headerHalf(), r = cb.reel, au = cb.unloading || cb.dump ? 1 : 0, bl = cb.blood ? 1 : 0; key = 'c' + r + au + hh + 'b' + bl; build = () => buildCombine(r, au, hh, wf, st, bl); }
  const s = rotFine(key + '_' + wf + '_' + st + 'g' + gl, () => { const c = goreify(build(), gl); if (post) post(c); return c; }, cb.a);
  const x = Math.round(cb.x) - RSPR / 2, y = Math.round(cb.y) - RSPR / 2;
  g.drawImage(s.sh, x + 2, y + 3); g.drawImage(s.spr, x, y);
}
function drawLights(k) {
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx;
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let d = 30; d < 96; d += 2) {
    const half = 10 + (d - 30) * 0.55, a = k * 0.3 * (1 - (d - 30) / 70);
    g.fillStyle = 'rgba(255,230,150,' + a.toFixed(3) + ')';
    for (let l = -half; l <= half; l += 2) g.fillRect(Math.round(cb.x + fx * d + rx * l), Math.round(cb.y + fy * d + ry * l), 2, 2);
  }
  g.restore();
}
function drawParts(offX = 0, offY = 0) {
  for (const p of parts) {
    if (p.coin) { bitmap(COIN, Math.round(p.x), Math.round(p.y), ch => ch === 'y' ? PAL.y1 : PAL.y2); continue; }
    if (p.chunk) {   // Steinbrocken mit Umriss und Schatten, wird am Ende kleiner
      const c = p.life < 0.3 ? Math.max(1, p.cs - 1) : p.cs, x = Math.round(p.x - c / 2) + offX, y = Math.round(p.y - c / 2) + offY;
      if (p.z > 0.5) R(x + 1, y + 1, c, c, 'rgba(0,0,0,0.3)');
      const yz = y - Math.round(p.z);
      if (c > 1) R(x - 1, yz - 1, c + 2, c + 2, PAL.out);
      R(x, yz, c, c, p.col);
      continue;
    }
    const sz = p.smoke ? (p.big ? 4 + Math.floor((1 - p.life / p.max) * 9) : 2 + Math.floor((1 - p.life / p.max) * 4)) : 1;
    R(Math.round(p.x - sz / 2) + (p.screen ? 0 : offX), Math.round(p.y - sz / 2) + (p.screen ? 0 : offY), sz, sz, p.col);
  }
}
function drawFieldWorld() {
  R(0, 0, LW, LH, '#2f5a1e');
  const tx = cb.x + Math.cos(cb.a) * 24, ty = cb.y + Math.sin(cb.a) * 24;
  const k = Math.min(1, dtLast * 4);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  const cx = LW >= W ? W / 2 : clamp(cam.x, LW / 2, W - LW / 2);
  const cy = LH >= H ? H / 2 : clamp(cam.y, LH / 2, H - LH / 2);
  let ox = Math.round(LW / 2 - cx), oy = Math.round(LH / 2 - cy); cam.oy = oy;
  if (shake > 0) { ox += Math.round(rnd(-3, 3) * shake * 2.5); oy += Math.round(rnd(-3, 3) * shake * 2.5); }
  g.setTransform(1, 0, 0, 1, ox, oy);
  const x0 = Math.max(0, -ox), y0 = Math.max(0, -oy), x1 = Math.min(W, LW - ox), y1 = Math.min(H, LH - oy);
  if (x1 > x0 && y1 > y0) g.drawImage(field, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  const m = state === 'menu' ? 'harvest' : mode();
  const playing = state === 'play';
  if (m === 'harvest' && state !== 'menu') { if (playing && cb.tank > 0 && wk.harvest < harvestCap()) drawZone(curTrailer()); for (const tr of trailers) drawTrailer(tr); }
  if (m !== 'bale') for (const s of wk.stones) drawStone(s);   // Steine liegen am Boden (beim Strohpressen ist das Feld steinfrei): alle Fahrzeuge fahren darüber
  if (m === 'bale' && state !== 'menu') {
    if (playing && cb.carry) drawZone(freeBaleTrailer());
    for (const tr of trailers) drawBaleTrailer(tr);
    for (const b of wk.bales) drawBale(b.x, b.y);
    drawBalerVehicle();
  }
  if (state !== 'menu' && wk.zombies) for (const z of wk.zombies) zombiePix(z.x, z.y, z.anim, z.sd);
  if (state !== 'menu' && m === 'sow' && wk.crows) for (const c of wk.crows) if (c.ph === 'eat') drawCrow(c);
  drawVehicle();
  if (state !== 'menu' && m === 'sow' && wk.crows) for (const c of wk.crows) if (c.ph !== 'eat') drawCrow(c);
  if (state !== 'menu' && cb.imp && !cb.imp.bale && cb.imp.ph !== 'go') zombiePix(cb.x + Math.cos(cb.a) * 37, cb.y + Math.sin(cb.a) * 37 - 2, cb.imp.anim, cb.imp.sd, true);
  if (state !== 'menu' && wk.drops) for (const q of wk.drops) R(Math.round(q.x), Math.round(q.y), 2, 2, q.c);
  drawBarnAt(BARN.x, BARN.top, BARN.w, BARN.h, door);
  g.setTransform(1, 0, 0, 1, 0, 0);
  drawParts(ox, oy);
  g.setTransform(1, 0, 0, 1, ox, oy);
  if (playing && m === 'bale' && cb.carry && freeBaleTrailer()) drawArrowTo(freeBaleTrailer());
  if (playing && m === 'harvest' && cb.tank >= tankMax() && !cb.unloading && trailers[0] && wk.harvest < harvestCap()) drawArrowTo(curTrailer());
  const dark = applyLight();
  // in der Scheune geht das Licht aus: blendet aus, während die Maschine hineinfährt
  const barnK = Math.abs(cb.x - BARN.x) < BARN.w / 2 ? 1 - clamp((cb.y - BARN.top - 6) / (IN_BARN - 10), 0, 1) : 1;
  if (dark > 0.2 && barnK > 0) drawLights(Math.min(1, (dark - 0.2) * 2.2) * barnK);
  for (const f of floats) {
    if (f.icon) { const tw = textW(f.txt, 1), x = Math.round(f.x - (tw + 9) / 2); drawText(f.txt, x, f.y, 1, f.col, PAL.out); drawSprout(x + tw + 2, Math.round(f.y) - 1); }
    else drawText(f.txt, f.x, f.y, f.big ? 2 : 1, f.col, PAL.out, 'center');
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
function drawArrowTo(tr) {
  if (Math.floor(t * 4) % 2) return;
  const dx = tr.x - cb.x, dy = tr.y - cb.y, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d, tx = cb.x + ux * 44, ty = cb.y + uy * 44;
  // dicker gelber Pfeil: Spitze (zwei Schenkel) + Schaft, erst schwarzer Rand, dann gelb
  const pts = [];
  for (let k = 0; k < 10; k++) for (const s of [-1, 1]) pts.push([tx - ux * k - uy * k * 0.8 * s, ty - uy * k + ux * k * 0.8 * s]);
  for (let k = 2; k < 18; k++) pts.push([tx - ux * k, ty - uy * k]);
  for (const [qx, qy] of pts) R(Math.round(qx) - 2, Math.round(qy) - 2, 5, 5, PAL.out);
  for (const [qx, qy] of pts) R(Math.round(qx) - 1, Math.round(qy) - 1, 3, 3, '#ffd820');
}

// ---------- Zeichnen: Lieferfahrt ----------
function makePat(w, h, gen) { const c = mkCanvas(w, h), s = c.getContext('2d'); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { s.fillStyle = gen(x, y, hash(x * 3 + 7, y * 5 + 11)); s.fillRect(x, y, 1, 1); } return g.createPattern(c, 'repeat'); }
let PATS = null;
function pats() {
  const zk = apoc();
  if (PATS && PATS.zk !== zk) PATS = null;
  const sk = (c, s) => mixHex(c, s, zk);
  if (!PATS) PATS = {
    zk,
    grass: makePat(64, 64, (x, y, n) => n < 0.5 ? sk('#4a8a2e', '#7a7438') : n < 0.8 ? sk('#57993a', '#8a8044') : n < 0.97 ? sk('#3f7a28', '#5e5a2c') : n < 0.985 + 0.01 * zk ? sk('#66a845', '#6a1010') : sk('#66a845', '#948a4c')),
    road: makePat(64, 64, (x, y, n) => n < 0.6 ? '#5a5d62' : n < 0.9 ? '#52555a' : '#666a70'),
    walk: makePat(16, 16, (x, y, n) => (x % 8 === 0 || y % 8 === 0) ? '#9a9a92' : n < 0.5 ? '#b8b8ae' : '#c2c2b8'),
    yard: makePat(32, 32, (x, y, n) => n < 0.6 ? sk('#5a9a3a', '#7a7040') : sk('#4a8a2e', '#5e5a2c'))
  };
  return PATS;
}
function fillPat(pat, x, y, w, h, off) {
  if (h <= 0 || w <= 0) return;
  g.save(); g.translate(0, off); g.fillStyle = pat; g.fillRect(x, y - off, w, h); g.restore();
}
// Baum von oben. Mit der Apokalypse verfärbt sich das Laub krank (gelb-braun, fahl), manche Bäume stehen kahl und ästelig da
function drawTree(x, y, r, sd = x) {
  const zk = apoc(), h1 = hash(sd * 3 + 1, r + 7), h2 = hash(sd + 5, r * 3 + 2);
  if (zk > 0 && h1 < zk * 0.4) {   // kahl: Stamm, Äste, Zweige, ein paar tote Blätter
    const br = (ox, oy, c) => { for (let k = 0; k < 7; k++) { const a = k * 0.898 + h2 * 6.283 + (hash(sd + k, r) - 0.5) * 0.5, L = r * (0.75 + 0.45 * hash(sd, k + 3)), ex = Math.cos(a) * L, ey = Math.sin(a) * L;
      line(x + ox, y + oy, Math.round(x + ex) + ox, Math.round(y + ey) + oy, c); if (!ox) line(x + 1, y, Math.round(x + ex * 0.5) + 1, Math.round(y + ey * 0.5), c);
      for (const tw of [-0.7, 0.6]) { const m = 0.55 + 0.2 * hash(k, sd + tw), tl = r * 0.42; line(Math.round(x + ex * m) + ox, Math.round(y + ey * m) + oy, Math.round(x + ex * m + Math.cos(a + tw) * tl) + ox, Math.round(y + ey * m + Math.sin(a + tw) * tl) + oy, c); } } };
    br(3, 3, 'rgba(0,0,0,0.22)'); br(0, 0, '#2a1c12');
    R(x - 2, y - 2, 5, 5, '#1a100a'); R(x - 1, y - 1, 3, 3, '#4a3424'); R(x - 1, y - 1, 2, 1, '#6a4c34');
    for (let k = 0; k < 4; k++) if (hash(sd + k, 41) < 0.6) { const a = hash(k, sd + 9) * 6.283, d = r * (0.4 + 0.5 * hash(sd, k + 50)); R(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 1, k & 1 ? '#7a5a22' : '#8a3a1a'); }
    return;
  }
  // Laubfarben: je weiter die Apokalypse, desto kränker – jeder Baum kippt in eine andere Richtung
  const sick = [['#6a6020', '#a89a34', '#847a28', '#3e3a14'], ['#5a4426', '#8a6a3a', '#6e5430', '#33261a'], ['#4a5040', '#6e7a5a', '#58604a', '#2a2e26'], ['#5a2e20', '#8a4a2c', '#6e3a24', '#33180f']][(h2 * 4) | 0];
  const k = zk * (0.45 + 0.55 * hash(sd, r + 19)), mx = (c, q) => k > 0 ? mixHex(c, sick[q], k) : c;
  const cM = mx('#2f7a2a', 0), cH = mx('#4fa040', 1), cS = mx('#3a8a34', 2), cE = mx('#1e4a1a', 3), hole = zk > 0 ? 0.03 + 0.14 * k : 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy); if (d > r) continue;
    R(x + dx + 3, y + dy + 3, 1, 1, 'rgba(0,0,0,0.25)');
  }
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy); if (d > r) continue;
    const hh = hash(sd + dx, r * 31 + dy);
    if (hole && d < r - 1.2 && hh > 1 - hole) { R(x + dx, y + dy, 1, 1, '#2a1c12'); continue; }   // lichte Stellen: Äste scheinen durch
    R(x + dx, y + dy, 1, 1, d > r - 1.2 ? cE : (dx + dy < -r * 0.4 ? cH : (hh < 0.2 ? cS : cM)));
  }
}
function drawHouse(x0, x1, y, h, col, colDk, mirror, sd = 0) {
  const w = x1 - x0; if (w < 6) return;
  const zk = apoc(), dmg = zk > 0 && hash(sd, 31) < zk * 1.05, fire = zk > 0 && hash(sd, 37) < zk * 0.35;
  if (dmg) { col = mixHex(col, '#5a5048', 0.45); colDk = mixHex(colDk, '#3a3430', 0.45); }
  R(x0, y, w, h, PAL.out);
  const mid = Math.round(x0 + w / 2);
  R(x0 + 1, y + 1, mid - x0 - 1, h - 2, col); R(mid, y + 1, x1 - mid - 1, h - 2, colDk);
  for (let k = y + 3; k < y + h - 1; k += 3) { R(x0 + 1, k, mid - x0 - 1, 1, colDk); R(mid, k, x1 - mid - 1, 1, PAL.out); }
  R(mid - 1, y + 1, 2, h - 2, '#e0d6c0');
  const cx = mirror ? x0 + Math.round(w * 0.25) : x0 + Math.round(w * 0.7);
  R(cx, y + 6, 4, 5, PAL.out); R(cx + 1, y + 7, 2, 3, '#7a4a3a');
  if (dmg) {   // eingestürzte Dachteile, Brandflecken, kaputtes Fenster
    for (let k = 0; k < 2 + ((hash(sd, 33) * 3) | 0); k++) {
      const hx = x0 + 2 + Math.round(hash(sd, k + 40) * (w - 10)), hy = y + 2 + Math.round(hash(k, sd + 3) * (h - 12)), hw = 3 + ((hash(sd, k + 50) * 5) | 0), hh = 3 + ((hash(sd, k + 60) * 4) | 0);
      R(hx, hy, hw, hh, '#1a1410'); R(hx + 1, hy + 1, hw - 2, 1, '#3a2a1a'); R(hx - 1, hy + hh, hw + 2, 1, '#2a2420');
    }
    R(cx + 1, y + 7, 2, 3, '#111'); R(cx + 1, y + 8, 1, 1, PAL.glassHi);
  }
  if (fire) {   // Dach brennt durch: schwarzes Loch mit Glut, Ruß drumherum, großes Feuer plus kleiner Brandherd
    const fw = Math.max(6, Math.round(w * 0.5)), fx = x0 + Math.round(w * 0.2), fy = y + Math.round(h * 0.55);
    R(fx - 4, fy - 11, fw + 8, 14, 'rgba(20,10,6,0.45)');
    R(fx - 1, fy - 7, fw + 2, 9, '#1a0c06');
    for (let k = 0; k < fw; k += 2) R(fx + k, fy - 6 + ((hash(sd, k) * 7) | 0), 1, 1, Math.sin(t * 8 + k + sd) > 0 ? '#ff6020' : '#ffb030');
    flames(fx, fy + 2, fw, 18 + Math.round(h * 0.12), sd);
    if (w > 28) { const sx = mirror ? x0 + Math.round(w * 0.78) : x0 + Math.round(w * 0.12); R(sx - 1, y + 4, 8, 5, '#1a0c06'); flames(sx, y + 9, 7, 10, sd + 7); }
  }
}
// Lichthupe der Autos (über allem, auch nachts sichtbar)
function drawFlashes() {
  for (const o of drv.obs) {
    if (o.type !== 'car' || o.hit || !(o.flash > 0) || ((0.75 - o.flash) % 0.4) >= 0.2) continue;
    const x = Math.round(o.x), sy = Math.round(scrY(o.wy)), hl = o.truck ? truckHH(o) + 1 : o.bike ? 11 + (o.wheelie > 0 ? 5 : 0) : 12, fy = o.dir > 0 ? sy - hl : sy + hl - 1;
    if (o.bike) {   // Motorrad: Lichtkegel zeigt immer in Fahrtrichtung (auch schräg und beim Abbiegen)
      const ang = o.exit ? o.exitAng : clamp(Math.atan2(o.vx || 0, Math.max(40, o.s || 0)), -0.5, 0.5);
      const fx = Math.sin(ang), fyv = -Math.cos(ang), px = -fyv, py = fx, lift = o.wheelie > 0 ? 3 : 0;
      const hx = x + fx * hl, hy = sy - lift + fyv * hl;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let d = 1; d < 30; d += 1.5) {
        const hw = 2 + d * 0.45; g.fillStyle = 'rgba(255,250,210,' + (0.5 * (1 - d / 30)).toFixed(3) + ')';
        for (let l = -hw; l <= hw; l += 1.5) g.fillRect(Math.round(hx + fx * d + px * l), Math.round(hy + fyv * d + py * l), 2, 2);
      }
      g.restore();
      R(Math.round(hx) - 1, Math.round(hy) - 1, 3, 3, '#fff');
      continue;
    }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let d = 1; d < 30; d += 2) { const hw = 4 + d * 0.5; g.fillStyle = 'rgba(255,250,210,' + (0.55 * (1 - d / 30)).toFixed(3) + ')'; g.fillRect(Math.round(x - hw), o.dir > 0 ? fy - d - 1 : fy + d, Math.round(hw * 2), 2); }
    g.restore();
    if (o.bike) R(x - 2, fy - 1, 4, 3, '#fff'); else { R(x - 7, fy - 1, 4, 3, '#fff'); R(x + 3, fy - 1, 4, 3, '#fff'); }
  }
}
function drawCar(x, sy, col, dir, spin, o) {
  let ang = 0;
  if (o) {   // Richtung aus der seitlichen Bewegung: beim Spurwechsel schräg, beim Schleudern dreht es sich
    const vx = (x - (o.lx ?? x)) / Math.max(0.001, dtLast); o.lx = x;
    const want = clamp(Math.atan2(vx, Math.max(25, Math.abs(o.s || 0) + 25)), -0.6, 0.6) * (dir > 0 ? 1 : -1);
    o.tilt = (o.tilt || 0) + (want - (o.tilt || 0)) * Math.min(1, dtLast * 10);
    ang = o.exit ? o.exitAng : o.tilt + (spin ? spin * 0.9 : 0);
  }
  const bl = o && !o.hit && Math.floor(t * 5) % 2 === 0 ? (o.park ? o.park.side : o.to !== o.lane ? (laneX(o.to) > x ? 1 : -1) : 0) : 0;
  if (Math.abs(ang) > 0.02) {
    const r = rotFine('car' + col + dir + bl, () => sprCanvas(Rr => carPixels(Rr, 0, 0, col, dir, bl)), ang - Math.PI / 2);
    const X = Math.round(x) - RSPR / 2, Y = Math.round(sy) - RSPR / 2;
    g.drawImage(r.spr, X, Y);
    return;
  }
  carPixels(R, Math.round(x), Math.round(sy), col, dir, bl);
}
function carPixels(R, x, sy, col, dir, bl) {
  R(x - 8, sy - 9, 1, 5, PAL.out); R(x + 7, sy - 9, 1, 5, PAL.out); R(x - 8, sy + 5, 1, 5, PAL.out); R(x + 7, sy + 5, 1, 5, PAL.out);
  R(x - 7, sy - 12, 14, 24, PAL.out); R(x - 6, sy - 11, 12, 22, col); R(x - 6, sy - 11, 1, 22, 'rgba(255,255,255,0.35)');
  const front = dir > 0 ? sy - 8 : sy + 4;
  R(x - 5, front, 10, 4, PAL.glass); R(x - 5, front, 3, 1, PAL.glassHi);
  R(x - 5, dir > 0 ? sy + 6 : sy - 9, 10, 3, '#3a5a7a');
  R(x - 5, sy - 3, 10, 7, 'rgba(0,0,0,0.18)');
  const fy = dir > 0 ? sy - 12 : sy + 11, ry = dir > 0 ? sy + 11 : sy - 12;
  R(x - 6, fy, 2, 1, '#fff6b0'); R(x + 4, fy, 2, 1, '#fff6b0'); R(x - 6, ry, 2, 1, '#e03030'); R(x + 4, ry, 2, 1, '#e03030');
  if (bl) { const bx = bl > 0 ? x + 6 : x - 8; R(bx, sy - 12, 2, 2, '#ffa020'); R(bx, sy + 10, 2, 2, '#ffa020'); }
}
function truckPixels(R, x, y, col, dir) {
  const Q = (dx, dy, w, h, c) => R(x + dx, dir > 0 ? y + dy : y - dy - h, w, h, c);   // dir < 0: gespiegelt (Front unten)
  for (const wy of [-20, -4, 6, 16]) { Q(-11, wy, 2, 5, PAL.out); Q(9, wy, 2, 5, PAL.out); }   // Räder
  Q(-9, -24, 18, 14, PAL.out); Q(-8, -23, 16, 12, col); Q(-8, -23, 1, 12, 'rgba(255,255,255,0.35)');   // Führerhaus
  Q(-7, -21, 14, 3, PAL.glass); Q(-7, -21, 4, 1, PAL.glassHi);
  Q(-6, -16, 12, 4, 'rgba(0,0,0,0.18)');
  Q(-8, -24, 3, 1, '#fff6b0'); Q(5, -24, 3, 1, '#fff6b0');
  Q(-10, -9, 20, 33, PAL.out); Q(-9, -8, 18, 31, '#d8d8d0'); Q(-9, -8, 1, 31, '#f4f4ee'); Q(8, -8, 1, 31, '#a8a8a0');   // Auflieger
  for (let k = 0; k < 5; k++) Q(-8, -4 + k * 6, 16, 1, '#bcbcb4');
  Q(-9, 5, 18, 3, col);
  Q(-8, 23, 3, 1, '#e03030'); Q(5, 23, 3, 1, '#e03030');
}
// Sattelzug mit Holz: Zugmaschine vorne, langer Auflieger mit Rungen und Baumstämmen
// Sattelzug in zwei Teilen, Ursprung jeweils am Königszapfen (Knickpunkt): part 'cab' = Zugmaschine, 'trl' = Auflieger
function semiPixels(R, x, y, col, dir, part, empty) {
  const Q = (dx, dy, w, h, c) => { dy += 20; R(x + dx, dir > 0 ? y + dy : y - dy - h, w, h, c); };
  if (part === 'cab') {
    for (const wy of [-32, -24]) { Q(-11, wy, 2, 5, PAL.out); Q(9, wy, 2, 5, PAL.out); }
    Q(-3, -22, 6, 4, PAL.out); Q(-2, -21, 4, 2, '#555');                                              // Sattelkupplung
    Q(-9, -36, 18, 15, PAL.out); Q(-8, -35, 16, 13, col); Q(-8, -35, 1, 13, 'rgba(255,255,255,0.35)');
    Q(-7, -33, 14, 3, PAL.glass); Q(-7, -33, 4, 1, PAL.glassHi);
    Q(-6, -28, 12, 5, 'rgba(0,0,0,0.18)'); Q(-9, -27, 1, 3, PAL.metal); Q(8, -27, 1, 3, PAL.metal);
    Q(-8, -36, 3, 1, '#fff6b0'); Q(5, -36, 3, 1, '#fff6b0');
    return;
  }
  for (const wy of [18, 24, 30]) { Q(-11, wy, 2, 5, PAL.out); Q(9, wy, 2, 5, PAL.out); }
  Q(-10, -19, 20, 55, PAL.out); Q(-9, -18, 18, 53, '#4a4a50');
  for (let i = 0; i < 4; i++) {
    if (empty && i !== 1) continue;   // Stämme verloren: nur einer liegt noch drauf
    const lx = -8 + i * 4, L0 = -17 + (i & 1), L1 = 33 - ((i * 3) % 4);
    Q(lx, L0, 4, L1 - L0, '#6a4020'); Q(lx + 1, L0, 1, L1 - L0, '#8e5c30'); Q(lx + 3, L0, 1, L1 - L0, '#4a2c14');
    for (let k = L0 + 4; k < L1 - 2; k += 7) Q(lx + 2, k, 1, 2, '#4a2c14');
    Q(lx, L1, 4, 3, PAL.out); Q(lx + 1, L1, 2, 2, '#e8c890'); Q(lx + 1, L1, 1, 1, '#c89a60');
  }
  for (const ry of [-16, -2, 12, 26]) { Q(-11, ry, 2, 3, '#2a2a2a'); Q(9, ry, 2, 3, '#2a2a2a'); }
  for (const sy2 of [-6, 18]) Q(-9, sy2, 18, 1, '#e0b020');
  Q(-9, 35, 3, 1, '#e03030'); Q(6, 35, 3, 1, '#e03030');
}
// Zugmaschine lenkt (cA), der Auflieger läuft je nach gefahrener Strecke hinterher -> der Zug knickt
function drawSemi(o, sy, cA) {
  if (o.tA == null) o.tA = cA;
  const sp = Math.abs(o.exit ? o.exitSp : o.s || 0);
  o.tA += (cA - o.tA) * Math.min(1, sp * dtLast / 34);
  const k = o.dir > 0 ? -20 : 20, px = o.x - k * Math.sin(o.tA), py = sy + k * Math.cos(o.tA);
  if (Math.abs(cA) < 0.02 && Math.abs(o.tA) < 0.02) {
    R(Math.round(o.x) - 8, Math.round(sy) - 33, 20, 72, 'rgba(0,0,0,0.25)');
    for (const part of ['cab', 'trl']) semiPixels(R, Math.round(px), Math.round(py), o.col, o.dir, part, o.spilled);
    return;
  }
  const X = Math.round(px) - RSPR / 2, Y = Math.round(py) - RSPR / 2;
  const rc = rotFine('semiC' + o.col + o.dir, () => sprCanvas(Rr => semiPixels(Rr, 0, 0, o.col, o.dir, 'cab')), cA - Math.PI / 2);
  const rt = rotFine('semiT' + o.dir + (o.spilled ? 'e' : ''), () => sprCanvas(Rr => semiPixels(Rr, 0, 0, o.col, o.dir, 'trl', o.spilled)), o.tA - Math.PI / 2);
  g.drawImage(rt.sh, X + 2, Y + 3); g.drawImage(rc.sh, X + 2, Y + 3);
  g.drawImage(rc.spr, X, Y); g.drawImage(rt.spr, X, Y);
}
function drawTruck(o, sy) {
  drawTruckBody(o, sy);
  if (!o.hit && o.to !== o.lane && Math.floor(t * 5) % 2 === 0) {   // Blinker
    const bx = Math.round(o.x) + (laneX(o.to) > o.x ? 9 : -11), h = truckHH(o), y = Math.round(sy);
    R(bx, y - h, 2, 2, '#ffa020'); R(bx, y + h - 2, 2, 2, '#ffa020');
  }
}
function drawTruckBody(o, sy) {
  const vx = (o.x - (o.lx ?? o.x)) / Math.max(0.001, dtLast); o.lx = o.x;
  const want = clamp(Math.atan2(vx * (o.semi ? 1.6 : 1), Math.max(25, Math.abs(o.s || 0) + 25)), -0.45, 0.45) * (o.dir > 0 ? 1 : -1);
  o.tilt = (o.tilt || 0) + (want - (o.tilt || 0)) * Math.min(1, dtLast * 6);
  const ang = o.exit ? o.exitAng : o.tilt;
  if (o.semi) { drawSemi(o, sy, ang); return; }
  if (Math.abs(ang) > 0.02) {
    const r = rotFine('truck' + o.col + o.dir, () => sprCanvas(Rr => truckPixels(Rr, 0, 0, o.col, o.dir)), ang - Math.PI / 2);
    g.drawImage(r.sh, Math.round(o.x) - RSPR / 2 + 2, Math.round(sy) - RSPR / 2 + 3);
    g.drawImage(r.spr, Math.round(o.x) - RSPR / 2, Math.round(sy) - RSPR / 2);
    return;
  }
  R(Math.round(o.x) - 8, Math.round(sy) - 21, 20, 48, 'rgba(0,0,0,0.25)');
  truckPixels(R, Math.round(o.x), Math.round(sy), o.col, o.dir);
}
// Motorrad von oben mit kleinem Fahrer (Jacke jc, Helm hc); beim Wheelie ist das Vorderrad oben und der Fahrer lehnt nach hinten
function bikePixels(R, x, y, col, wh, jc = '#2a2a34', hc = '#f0f0f0') {
  const fr = wh ? -15 : -10, hb = wh ? -8 : -5, ry = wh ? 2 : 0;
  R(x - 2, y + fr, 4, 21 - (fr + 10), PAL.out);
  if (wh) { R(x - 3, y - 15, 6, 6, PAL.out); R(x - 2, y - 14, 4, 4, '#4a4a58'); R(x - 1, y - 13, 2, 2, '#8a8a98'); }
  else R(x - 1, y - 10, 2, 4, PAL.tire);                                                     // Vorderrad
  R(x - 1, y + 7, 2, 4, PAL.tire);                                                            // Hinterrad
  R(x - 1, y + (wh ? -4 : -6), 2, wh ? 11 : 13, col); R(x - 1, y + (wh ? -4 : -6), 1, wh ? 11 : 13, 'rgba(255,255,255,0.35)');
  R(x - 4, y + hb, 8, 2, PAL.out); R(x - 4, y + hb, 2, 1, PAL.metal); R(x + 2, y + hb, 2, 1, PAL.metal);   // Lenker
  // Fahrer
  const ay = y + hb + 1, sy2 = y - 1 + ry;
  R(x - 5, ay, 2, sy2 - ay + 1, PAL.out); R(x + 3, ay, 2, sy2 - ay + 1, PAL.out);            // Arme zum Lenker
  R(x - 4, ay, 1, sy2 - ay, jc); R(x + 3, ay, 1, sy2 - ay, jc);
  R(x - 5, sy2 - 1, 10, 4, PAL.out); R(x - 4, sy2, 8, 2, jc);                                  // Schultern
  R(x - 4, sy2 + 2, 8, 5, PAL.out); R(x - 3, sy2 + 2, 6, 4, jc); R(x - 3, sy2 + 5, 6, 1, 'rgba(0,0,0,0.3)');   // Rücken
  R(x - 3, sy2 + 6, 1, 3, '#2a2a38'); R(x + 2, sy2 + 6, 1, 3, '#2a2a38');                     // Beine
  R(x - 3, sy2 - 4, 6, 6, PAL.out); R(x - 2, sy2 - 3, 4, 4, hc);                               // Helm
  R(x - 2, sy2 - 3, 4, 1, '#203040'); R(x - 1, sy2 - 2, 1, 1, 'rgba(255,255,255,0.6)');        // Visier, Glanz
  R(x - 1, y + fr - 1, 2, 1, '#fff6b0'); R(x - 1, y + 11, 2, 1, '#e03030');                     // Licht vorne, Rücklicht
}
function drawBike(o, sy) {
  const ang = o.exit ? o.exitAng : (o.spin ? o.spin * 0.9 : clamp(Math.atan2(o.vx || 0, Math.max(40, o.s || 0)), -0.5, 0.5));
  const wh = o.wheelie > 0 && !o.hit, lift = wh ? 3 : 0, sh = wh ? 4 : 2;
  if (wh && Math.random() < 0.5) parts.push({ x: o.x + rnd(-1, 1), y: sy + 12, vx: rnd(-12, 12), vy: rnd(30, 60), life: rnd(0.2, 0.4), col: pick(['#9a9a9a', '#c0c0c0', '#7a7a7a']), screen: true });
  if (Math.abs(ang) > 0.03) {
    const r = rotFine('bike' + (wh ? 'W' : '') + o.col + o.jc + o.hc, () => sprCanvas(Rr => bikePixels(Rr, 0, 0, o.col, wh, o.jc, o.hc)), ang - Math.PI / 2);
    g.drawImage(r.sh, Math.round(o.x) - RSPR / 2 + sh - 1, Math.round(sy) - RSPR / 2 + sh);
    g.drawImage(r.spr, Math.round(o.x) - RSPR / 2, Math.round(sy) - RSPR / 2 - lift);
  } else { R(Math.round(o.x) - 1 + sh - 2, Math.round(sy) - 8 + sh - 2, 4, 20, 'rgba(0,0,0,0.25)'); bikePixels(R, Math.round(o.x), Math.round(sy) - lift, o.col, wh, o.jc, o.hc); }
}
function drawHare(x, sy, dir, hop, z) {
  x = Math.round(x); sy = Math.round(sy);
  const y = sy - Math.round(hop), fur = z ? '#6a7458' : '#9a8468', belly = z ? '#8a1818' : '#c8b494';
  R(x - 3, sy + 2, 7, 2, 'rgba(0,0,0,0.25)');                       // Schatten bleibt am Boden
  R(x - 4, y - 2, 8, 5, PAL.out); R(x - 3, y - 1, 6, 3, fur); R(x - 3, y + 1, 6, 1, belly);
  const hx = dir > 0 ? x + 3 : x - 5;
  R(hx - 1, y - 3, 4, 4, PAL.out); R(hx, y - 2, 2, 2, fur); R(hx + (dir > 0 ? 1 : 0), y - 2, 1, 1, z ? '#ff2020' : PAL.out);
  R(hx + (dir > 0 ? 0 : 1), y - 7, 1, 4, PAL.out); R(hx + (dir > 0 ? 1 : 0) + (dir > 0 ? 0 : 0), y - 6, 1, 3, '#b8a080');   // Ohren
  R(dir > 0 ? x - 5 : x + 4, y - 1, 2, 2, '#fff');                     // Puschel
  if (!hop) { R(x - 2, y + 2, 1, 1, PAL.out); R(x + 2, y + 2, 1, 1, PAL.out); }
}
function drawStump(x, sy, sd) {
  x = Math.round(x); sy = Math.round(sy);
  for (let k = 0; k < 8; k++) { const a = hash(sd, k) * 6.283, d = 4 + hash(k, sd) * 8; R(Math.round(x + Math.cos(a) * d), Math.round(sy + Math.sin(a) * d * 0.8), 2, 2, k % 3 ? '#2f7a2a' : '#4fa040'); }
  R(x - 3, sy - 2, 7, 5, PAL.out); R(x - 2, sy - 1, 5, 3, '#8a5a2a'); R(x - 1, sy, 3, 1, '#c8955a');
}
function drawDeer(x, sy, dir, anim, z) {
  x = Math.round(x); sy = Math.round(sy);
  const leg = Math.floor(anim * (z ? 14 : 10)) % 2, fur = z ? '#6a6450' : '#a0682e';
  R(x - 6, sy - 3, 12, 6, PAL.out); R(x - 5, sy - 2, 10, 4, fur); R(x - 5, sy + 1, 10, 1, z ? '#8a1818' : '#c89a60');
  if (z) { R(x - 3, sy - 2, 1, 3, '#d8d0b8'); R(x - 1, sy - 2, 1, 3, '#d8d0b8'); R(x + 1, sy - 2, 1, 3, '#d8d0b8'); R(x + 3, sy - 1, 2, 2, '#8a1010'); }   // Rippen, Wunde
  const hx = dir > 0 ? x + 5 : x - 8;
  R(hx - 1, sy - 5, 5, 5, PAL.out); R(hx, sy - 4, 3, 3, fur); R(hx + (dir > 0 ? 2 : 0), sy - 3, 1, 1, z ? '#ff2020' : PAL.out);
  R(hx + 1, sy - 7, 1, 2, '#6a4020');
  R(dir > 0 ? x - 6 : x + 5, sy - 2, 1, 2, '#fff');
  R(x - 4 + leg, sy + 3, 1, 2, PAL.out); R(x + 3 - leg, sy + 3, 1, 2, PAL.out);
}
function drawPed(x, sy, col, anim, still, z) {
  x = Math.round(x); sy = Math.round(sy);
  const leg = still ? 0 : Math.floor(anim * 8) % 2;
  if (z) {   // Zombie: grüne Haut, rote Augen, Arme nach vorn, zerrissen
    const sw = Math.round(Math.sin(anim * 5));
    R(x - 1 + sw, sy - 4, 3, 3, '#8aa070'); R(x - 1 + sw, sy - 3, 1, 1, '#ff2020'); R(x + 1 + sw, sy - 3, 1, 1, '#ff2020');
    R(x - 2, sy - 1, 5, 4, col); R(x - 1, sy, 1, 2, '#8a1010'); R(x + 1, sy + 1, 1, 1, '#8aa070');
    R(x - 4, sy - 1 + sw, 2, 1, '#8aa070'); R(x + 3, sy - 1 - sw, 2, 1, '#8aa070');
    R(x - 1 + leg, sy + 3, 1, 2, '#2a2a40'); R(x + 1 - leg, sy + 3, 1, 2, '#2a2a40');
    return;
  }
  R(x - 1, sy - 4, 3, 3, PAL.skin); R(x - 1, sy - 4, 3, 1, '#5a3618');
  R(x - 2, sy - 1, 5, 4, col); R(x - 2, sy - 1, 5, 1, 'rgba(255,255,255,0.3)');
  R(x - 1 + leg, sy + 3, 1, 2, '#2a2a40'); R(x + 1 - leg, sy + 3, 1, 2, '#2a2a40');
}
function drawWagon(x, sy, fill, broken, green) {
  x = Math.round(x); sy = Math.round(sy);
  R(x - 11, sy - 4, 4, 8, PAL.out); R(x + 7, sy - 4, 4, 8, PAL.out);
  if (!broken) for (let y = -3; y < 3; y++) { const c = tread(y, Math.floor(drv.dist / 2)); R(x - 10, sy + y, 2, 1, c); R(x + 8, sy + y, 2, 1, c); }
  R(x - 8, sy - 10, 16, 20, PAL.out); R(x - 7, sy - 9, 14, 18, green ? '#2a4a26' : broken ? '#6a5a4a' : PAL.wood); R(x - 7, sy - 9, 14, 1, green ? '#3e6a34' : PAL.woodHi);
  R(x - 5, sy - 7, 10, 14, green ? '#16301a' : broken ? '#3a3028' : PAL.woodDk);
  if (fill) { R(x - 5, sy - 7, 10, 14, PAL.grain); R(x - 3, sy - 5, 3, 2, PAL.grainHi); R(x + 1, sy, 2, 1, PAL.grainHi); R(x - 2, sy + 3, 2, 1, PAL.grainHi); }
  R(x - 1, sy - 13, 2, 3, PAL.out);
}
// Wiese hinter der Stadt mit S-förmiger Landstraße (Bildschirm 0..endY)
function drawCountry(endY, off) {
  const P = pats();
  fillPat(P.grass, -4, 0, LW + 8, endY, off);
  for (let y = 0; y < endY; y++) {
    const wy = drv.dist + PY() - y, cx = sRoadX(wy), hw = sRoadHalf(wy);
    if (wy > drv.D + FAB_OFF + 4) continue;
    const l = Math.round(cx - hw), w = Math.round(hw * 2), mx = Math.round(cx);
    const u = clamp((wy - drv.D) / TAPER, 0, 1);
    if (u >= 1) { dirtRow(y, mx, wy, off); continue; }
    R(l - 3, y, w + 6, 1, '#8a6a3a'); R(l - 3, y, 1, 1, '#6e5228'); R(l + w + 2, y, 1, 1, '#6e5228');   // Bankett
    R(l - 1, y, w + 2, 1, PAL.out);
    fillPat(P.road, l, y, w, 1, off);                                                         // gleicher Belag wie die Hauptstraße
    if (u > 0.6) for (let x = l; x < l + w; x += 2) if (hash(x, Math.floor(wy)) < (u - 0.6) / 0.4) R(x, y, 2, 1, (x + Math.floor(wy)) % 5 ? '#a08050' : '#8a6a40');   // Asphalt geht in Erde über
    if (u < 0.7) { R(l + 1, y, 1, 1, '#f0f0e0'); R(l + w - 2, y, 1, 1, '#f0f0e0'); }            // Randlinien laufen aus
    if (u < 0.7) { R(mx - 3, y, 2, 1, '#f0e070'); R(mx + 1, y, 2, 1, '#f0e070'); }             // gelbe Mittellinie läuft im Übergang aus
  }
  // Bäume und Büsche neben der Landstraße
  const wTop = drv.dist + PY() + 40;
  for (let k = Math.ceil((drv.D + TAPER + 20) / 28); k <= Math.ceil(wTop / 28); k++) {
    const wy = k * 28, sy = Math.round(scrY(wy));
    if (sy < -30 || sy > endY + 10 || wy > drv.D + FAB_OFF - 70) continue;
    for (const side of [-1, 1]) {
      const h = hash(k * 2 + (side > 0 ? 1 : 0), 41);
      if (h > 0.55) continue;
      const x = Math.round(sRoadX(wy) + side * (32 + hash(k, side + 7) * (LW / 2 - 40)));
      if (x < 4 || x > LW - 4) continue;
      if (h < 0.35) drawTree(x, sy + 12, 5 + ((hash(k, side + 9) * 4) | 0)); else { R(x - 3, sy + 8, 7, 4, '#2f6a2a'); R(x - 2, sy + 7, 5, 1, '#4fa040'); }
    }
  }
}
// Große Windmühle am Ende des Feldwegs: weißer Turm, Holzkappe, vier drehende Flügel, Tor unten mittig (by = Unterkante)
function drawFactory(x, by) {
  x = Math.round(x);
  const H = 74, wb = 52, wt = 30, top = by - H, zk = apoc();
  R(x - 22, by, 44, 8, '#7a7a80'); R(x - 22, by + 8, 44, 1, PAL.out);                       // Hof vor dem Tor
  // Schatten
  for (let y = top; y < by; y++) { const k = (y - top) / H, hw = Math.round((wt + (wb - wt) * k) / 2); R(x - hw + 5, y + 4, hw * 2, 1, 'rgba(0,0,0,0.3)'); }
  // Turm (verjüngt sich nach oben), weiß getüncht mit Steinfugen
  for (let y = top; y < by; y++) {
    const k = (y - top) / H, hw = Math.round((wt + (wb - wt) * k) / 2), l = x - hw;
    R(l - 1, y, hw * 2 + 2, 1, PAL.out);
    R(l, y, hw * 2, 1, '#ece4d2'); R(l, y, 3, 1, '#fff8ea'); R(x + hw - 6, y, 6, 1, '#cfc4ae');
    if ((y - top) % 7 === 0) R(l + 1, y, hw * 2 - 2, 1, '#d8ceb8');
  }
  R(x - wb / 2 - 1, by - 1, wb + 2, 2, PAL.out);
  // Fenster (in der Apokalypse dunkel und kaputt)
  for (const [wx, wy] of [[x - 4, top + 14], [x - 4, top + 32]]) { R(wx - 1, wy - 1, 10, 10, PAL.out); R(wx, wy, 8, 8, zk > 0.5 ? (Math.sin(t * 9 + wy) > 0 ? '#ff7a1c' : '#d83a14') : '#ffe8a0'); R(wx + 3, wy, 1, 8, PAL.out); R(wx, wy + 3, 8, 1, PAL.out); }
  if (zk > 0) {   // Löcher und Brandspuren im Turm
    for (let k = 0; k < Math.round(zk * 7); k++) { const hx = x - 14 + Math.round(hash(k, 70) * 24), hy = top + 6 + Math.round(hash(71, k) * (H - 36)), s2 = 3 + ((hash(k, 72) * 5) | 0); R(hx, hy, s2, s2 - 1, '#2a2018'); R(hx + 1, hy + 1, s2 - 2, 1, '#100c08'); }
    for (let y2 = top; y2 < by - 26; y2 += 2) if (hash(y2, 73) < zk * 0.5) R(x - 10 + Math.round(hash(74, y2) * 18), y2, 4, 2, 'rgba(30,20,10,0.6)');
  }
  // Holztor mit Rundbogen
  const gx = x - 13;
  R(gx - 2, by - 26, 30, 26, PAL.out); R(gx, by - 24, 26, 24, '#8a5a2e');
  for (let k = 3; k < 26; k += 4) R(gx + k, by - 24, 1, 24, '#6a4220');
  R(gx, by - 24, 26, 2, '#a8743e'); R(gx + 12, by - 24, 2, 24, PAL.out);
  // Kappe (Holzdach)
  const capY = top - 16;
  for (let r = 0; r < 18; r++) { const hw = Math.round(6 + r * 1.15); R(x - hw - 1, capY + r, hw * 2 + 2, 1, PAL.out); R(x - hw, capY + r, hw * 2, 1, r < 3 ? '#7a4a2a' : '#5a3420'); R(x - hw, capY + r, 2, 1, '#8a5a34'); }
  // Flügel: vier Gitterflügel drehen sich um die Nabe
  const hx = x, hy = capY + 9, rot = zk >= 0.85 ? 0.35 + Math.sin(t * 0.7) * 0.05 : t * 1.4 * (1 - zk * 0.6);   // dreht immer müder, steht am Ende schief
  const lost = zk >= 0.85 ? 2 : zk > 0.4 ? 1 : 0;
  for (let b = 0; b < 4; b++) {
    if (b >= 4 - lost) continue;   // abgebrochene Flügel
    const a = rot + b * Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
    for (let pass = 0; pass < 2; pass++) for (let r = 5; r < 52; r++) {
      const cx = hx + dx * r, cy = hy + dy * r;
      if (pass === 0) R(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3, PAL.out);
      else R(Math.round(cx), Math.round(cy), 2, 2, '#6a4a2a');                                    // Rute
      if (r >= 12) for (let w = 2; w <= 11; w++) {
        const sx = Math.round(cx + px * w), sy = Math.round(cy + py * w);
        if (pass === 0) { if (w === 11 || r === 12 || r === 51) R(sx - 1, sy - 1, 2, 2, PAL.out); }
        else R(sx, sy, 1, 1, (r % 6 === 0 || w % 5 === 1) ? '#8a6a44' : '#efe6cc');                 // Segeltuch mit Latten
      }
    }
  }
  R(hx - 3, hy - 3, 6, 6, PAL.out); R(hx - 2, hy - 2, 4, 4, '#4a3a2a'); R(hx - 1, hy - 1, 1, 1, '#a08a6a');   // Nabe
  if (zk > 0) {   // brennt immer mehr: Kappe, Fenster, Tor und am Ende auch ein Flügel
    if (zk >= 0.6 && lost < 4) {   // brennender Flügel, Glut tropft herunter
      const a = rot, dx = Math.cos(a), dy = Math.sin(a);
      for (let r = 18; r < 50; r += 8) flames(hx + dx * r + Math.cos(a + Math.PI / 2) * 5 - 3, hy + dy * r + Math.sin(a + Math.PI / 2) * 5 + 2, 6, 7 + (r % 3), r);
      for (let k = 0; k < 4; k++) { const ph = (t * 0.8 + k / 4) % 1, r = 22 + k * 7; R(Math.round(hx + dx * r), Math.round(hy + dy * r + ph * 40), 1, 1, ph < 0.6 ? '#ffb030' : '#a03010'); }
    }
    flames(x - 14, capY + 6, 12 + Math.round(zk * 16), Math.round(12 + zk * 24), 5);
    if (zk > 0.5) for (const [k, wy] of [[0, top + 14], [1, top + 32]]) flames(x - 4, wy + 3, 8, Math.round(6 + zk * 10), 31 + k * 6);   // fester Zufallswert, sonst springt das Feuer beim Fahren
    if (zk > 0.5) flames(x + 4, top + 30, 12, Math.round(zk * 18), 9);
    if (zk >= 0.85) flames(x - 20, by - 6, 18, 18, 13);
  }
}
// Feldweg über die Wiese und Übergang zur Landstraße (Bildschirm rY..LH)
function dirtRow(y, cx, wy, off) {
  const l = cx - 14, iw = Math.floor(wy);
  R(l - 2, y, 32, 1, '#7a6038');
  R(l, y, 28, 1, '#a08050');
  R(cx - 11, y, 6, 1, '#8a6a40'); R(cx + 5, y, 6, 1, '#8a6a40');
  const gl = hash(iw, 3) < 0.5 ? 1 : 0, gr = hash(iw, 7) < 0.5 ? 1 : 0;   // Mittelstreifen: dasselbe Gras wie daneben, mit leicht ausgefransten Rändern
  fillPat(pats().grass, cx - 4 - gl, y, 8 + gl + gr, 1, off);
  if (hash(iw, 11) < 0.25) R(Math.round(l + hash(iw, 5) * 26), y, 1, 1, '#c8b088');   // Steinchen
}
function drawRural(rY, off) {
  const P = pats(), { x0, RW } = roadGeom(), RE = ruralEnd();
  for (let y = rY; y < LH; y++) {
    const wy = drv.dist + PY() - y;
    if (wy >= RE) {   // Übergang: Weg wird zur Straße
      const u = clamp((wy - RE) / RTAPER, 0, 1), k = u * u * (3 - 2 * u), hw = 15 + (RW / 2 - 15) * k;
      const l = Math.round(x0 - hw), w = Math.round(hw * 2);
      R(l - 2, y, w + 4, 1, '#7a6038'); R(l - 1, y, 1, 1, PAL.out); R(l + w, y, 1, 1, PAL.out);
      fillPat(P.road, l, y, w, 1, off);
      if (u < 0.35) for (let x = l; x < l + w; x += 2) if (hash(x, Math.floor(wy)) > u / 0.35) R(x, y, 2, 1, (x + Math.floor(wy)) % 5 ? '#a08050' : '#8a6a40');   // Erde geht in Asphalt über
      if (u > 0.3) { R(l + 1, y, 1, 1, '#f0f0e0'); R(l + w - 2, y, 1, 1, '#f0f0e0'); R(x0 - 3, y, 2, 1, '#f0e070'); R(x0 + 1, y, 2, 1, '#f0e070'); }
    } else {          // Feldweg: zwei Fahrspuren, Gras in der Mitte
      dirtRow(y, Math.round(trackX(wy)), wy, off);
    }
  }
}
function drawDriveWorld() {
  const P = pats(), { x0, RW, L, R: Rr } = roadGeom();
  let sh = 0; if (shake > 0) sh = Math.round(rnd(-3, 3) * shake * 2.5);
  g.setTransform(1, 0, 0, 1, sh, 0);
  const off = Math.round(drv.dist) % 64, cy = Math.round(scrY(cityAt()));
  const cityTop = 0, cityBot = clamp(cy, 0, LH);
  // Boden: Land unten, Stadt oben
  fillPat(P.grass, -4, cityBot, LW + 8, LH - cityBot, off);
  fillPat(P.yard, -4, cityTop, LW + 8, cityBot - cityTop, off);
  // Gehwege in der Stadt
  fillPat(P.walk, L - 14, cityTop, 14, cityBot, off); fillPat(P.walk, Rr, cityTop, 14, cityBot, off);
  // Straße
  const endY = clamp(Math.round(scrY(drv.D)), 0, LH), rY = clamp(Math.round(scrY(ruralEnd() + RTAPER)), endY, LH);
  fillPat(P.road, L, endY, RW, rY - endY, off);
  R(L, cityBot, 1, Math.max(0, rY - cityBot), '#f0f0e0'); R(Rr - 1, cityBot, 1, Math.max(0, rY - cityBot), '#f0f0e0');
  if (rY < LH) drawRural(rY, off);
  R(L - 1, endY, 1, Math.max(0, cityBot - endY), PAL.out); R(Rr, endY, 1, Math.max(0, cityBot - endY), PAL.out);
  if (endY > 0) drawCountry(endY, off);
  const wTop = drv.dist + PY() + 40, wBot = drv.dist - (LH - PY()) - 40;
  for (let k = Math.floor(wBot / 24); k <= Math.ceil(wTop / 24); k++) {
    const sy = Math.round(scrY(k * 24));
    if (k * 24 < drv.D - CROSS_LO - 6 && k * 24 >= ruralEnd() + RTAPER + 12) { R(L + Math.round(RW / 4) - 1, sy, 2, 12, '#f0f0e0'); R(L + Math.round(RW * 3 / 4) - 1, sy, 2, 12, '#f0f0e0'); }
  }
  { const ey = clamp(Math.round(scrY(drv.D)), 0, LH); R(x0 - 3, ey, 2, rY - ey, '#f0e070'); R(x0 + 1, ey, 2, rY - ey, '#f0e070'); }
  { // Querstraße
    const top = Math.round(scrY(drv.D - CROSS_HI)), h = CROSS_LO - CROSS_HI;
    if (top < LH && top + h > 0) {
      fillPat(P.road, -4, top, LW + 8, h, off);
      R(-4, top, L + 4, 1, '#f0f0e0'); R(Rr, top, LW - Rr + 4, 1, '#f0f0e0');
      R(-4, top + h - 1, L + 4, 1, '#f0f0e0'); R(Rr, top + h - 1, LW - Rr + 4, 1, '#f0f0e0');
      for (let x = -((Math.floor(t * 0) % 12)); x < LW; x += 12) if (x + 6 < L - 2 || x > Rr + 2) R(x, top + (h >> 1), 6, 1, '#f0f0e0');
    }
  }
  // rote Pfützen von Überfahrenem
  for (const sp of drv.splats) { const sy = scrY(sp.wy); if (sy > -20 && sy < LH + 20) { if (sp.car && sp.truck) drawTruckWreck(sp.x, sy, sp.seed, sp.car, sp.semi); else if (sp.car) drawWreck(sp.x, sy, sp.seed, sp.car, sp.flat); else if (sp.tree) drawStump(sp.x, sy, sp.seed); else drawRemains(sp, sy); } }
  // Apokalypse: Risse und Schlaglöcher im Asphalt
  if (apoc() > 0) for (let k = Math.floor(wBot / 24); k <= Math.ceil(wTop / 24); k++) {
    const wy = k * 24, sy = Math.round(scrY(wy));
    if (wy < ruralEnd() + RTAPER + 20 || wy > drv.D - CROSS_LO) continue;
    for (let j = 0; j < 3; j++) {
      const h = hash(k, 300 + j); if (h > apoc() * 0.8) continue;
      const x = Math.round(L + 4 + hash(j, k + 301) * (RW - 8)), y = sy + Math.round(hash(k + 7, j) * 20);
      if (h < apoc() * 0.25) { R(x - 3, y - 2, 7, 4, '#2a2c30'); R(x - 2, y - 1, 5, 2, '#1c1e22'); R(x - 3, y - 2, 7, 1, '#6a6e74'); }   // Schlagloch
      else { let cx = x; for (let q = 0; q < 8; q++) { R(cx, y + q, 1, 1, '#34363a'); cx += hash(q, k + j) < 0.5 ? -1 : 1; } }      // Riss
      if (hash(k, 310 + j) < apoc() * 0.12) { R(x + 5, y + 4, 5, 3, '#6a0c0c'); R(x + 6, y + 5, 3, 1, '#8a1010'); }                 // Blutfleck
    }
  }
  // Zebrastreifen
  for (const z of drv.zebras) { const sy = Math.round(scrY(z)); if (sy < -20 || sy > LH + 20) continue; for (let x = L + 3; x < Rr - 3; x += 7) R(x, sy - 7, 4, 14, '#f0f0e0'); }
  // Deko am Rand
  const leftW = L - 1, rightX = Rr + 1;
  for (let k = Math.floor(wBot / 24) - 2; k <= Math.ceil(wTop / 24); k++) {
    const wy = k * 24, sy = Math.round(scrY(wy));
    if (wy >= drv.D - CROSS_LO - 44) continue;
    if (wy >= cityAt()) {
      if (k % 2 === 0) {
        const hi = hash(k, 3), cols = [['#b8452e', '#8e3020'], ['#5a6a8a', '#3a4a6a'], ['#8a7a5a', '#6a5a3a'], ['#a85a3a', '#7a3a22']];
        const c1 = cols[(hi * 4) | 0], c2 = cols[(hash(k, 9) * 4) | 0];
        drawHouse(-2, L - 16, sy - 40, 40, c1[0], c1[1], true, k * 2);
        drawHouse(Rr + 16, LW + 2, sy - 40, 40, c2[0], c2[1], false, k * 2 + 1);
      }
      if (k % 4 === 0) { R(L - 12, sy, 2, 2, PAL.out); R(Rr + 10, sy, 2, 2, PAL.out); R(L - 12, sy, 1, 1, '#fff6b0'); R(Rr + 10, sy, 1, 1, '#fff6b0'); }
    } else {
      if (wy >= ruralEnd() + RTAPER) {   // Zaun an der Landstraße
        R(L - 7, sy, 1, 24, PAL.woodDk); R(Rr + 6, sy, 1, 24, PAL.woodDk);
        R(L - 8, sy, 3, 3, PAL.wood); R(Rr + 5, sy, 3, 3, PAL.wood);
      } else for (let f = 0; f < 4; f++) {   // Blumen auf der Wiese
        const fx = Math.round(hash(k, f + 20) * LW), fy = sy + Math.round(hash(f, k + 7) * 22);
        if (Math.abs(fx - x0) < 18) continue;
        R(fx, fy, 2, 2, ['#f0f0f0', '#ffe060', '#e07ab0', '#a0c0ff'][(hash(k, f) * 4) | 0]); R(fx, fy + 2, 1, 1, '#2f7a2a');
      }
      for (const side of [0, 1]) {
        const h1 = hash(k * 2 + side, 77);
        if (h1 < 0.45) {
          const area = side ? [rightX + 12, LW - 4] : [4, leftW - 12];
          if (area[1] - area[0] < 4) continue;
          const tx = Math.round(area[0] + hash(k, side + 5) * (area[1] - area[0]));
          drawTree(tx, sy + 12, 5 + ((hash(k, side + 9) * 4) | 0));
        } else if (h1 < 0.6) {
          const tx = side ? rightX + 14 + ((hash(k, 4) * 20) | 0) : leftW - 14 - ((hash(k, 4) * 20) | 0);
          R(tx - 3, sy + 8, 7, 4, '#2f6a2a'); R(tx - 2, sy + 7, 5, 1, '#4fa040');
        }
      }
    }
  }
  // Windmühle am Ende des Feldwegs
  const fy = Math.round(scrY(drv.D + FAB_OFF));
  if (fy > -10 && fy < LH + 160) drawFactory(x0, fy);
  // verlorene Hänger
  for (const l of drv.lost) drawWagon(l.x + l.tilt * 3, scrY(l.wy), false, true, l.green);
  // Hindernisse (hinter dem Zug)
  for (const o of drv.obs) {
    const sy = scrY(o.wy);
    if (o.bike && o.type !== 'wreck') drawBike(o, sy);
    else if (o.truck && o.type !== 'wreck') drawTruck(o, sy);
    else if (o.type === 'car' && o.crump) {   // nach Auffahrunfall: gestaucht, eingedrücktes Ende, Warnblinker, etwas Qualm
      const x = Math.round(o.x), y = Math.round(sy), e = y + (o.crump === 'f' ? -o.dir : o.dir) * 10, up = e < y;
      g.save(); g.translate(x, y); g.scale(1.07, 0.86); g.translate(-x, -y); carPixels(R, x, y, o.col, o.dir, 0); g.restore();
      for (let k = -6; k < 6; k += 2) { const j = (hash(o.sd, k + 9) * 3) | 0; R(x + k, e + (up ? -1 : -j), 2, 1 + j, PAL.out); R(x + k, e + (up ? j : -j - 1), 2, 1, shadeCol(o.col, 0.55)); }
      if (Math.floor(t * 2.5) % 2 === 0) for (const [bx, by] of [[-7, -9], [6, -9], [-7, 8], [6, 8]]) R(x + bx, y + by, 2, 2, '#ffb030');
      if (o.crump === 'f') wreckSmoke(x, e, o.sd);
    }
    else if (o.type === 'car') drawCar(o.x, sy, o.col, o.dir, o.spin, o);
    else if (o.type === 'deer') drawDeer(o.x, sy, o.vx ? (o.vx > 0 ? 1 : -1) : (o.dir || 1), o.anim, o.z);
    else if (o.type === 'tree') { o.shake = Math.max(0, (o.shake || 0) - 1 / 60); drawTree(Math.round(o.x + (o.shake > 0 ? Math.sin(t * 50) * 2 : 0)), Math.round(sy), o.r, Math.round(o.x)); }
    else if (o.type === 'hare') drawHare(o.x, sy, o.dir || 1, o.hop || 0, o.z);
    else if (o.type === 'cyclist') drawCyclist(o, sy);
    else if (o.type === 'wreck') { o.shake = Math.max(0, (o.shake || 0) - 1 / 60); const sx = o.x + (o.shake > 0 ? Math.sin(t * 50) * 2 : 0); if (o.truck) drawTruckWreck(sx, sy, o.sd, o.col, o.semi, o.ang); else if (o.bike) drawMotoWreck(sx, sy, o.sd, o.col, o.ang); else drawWreck(sx, sy, o.sd, o.col, false, o.ang); wreckSmoke(o.x, sy, o.sd); if (!o.bike && hash(o.sd, 3) < 0.55) flames(Math.round(o.x) - 5, Math.round(sy) + (o.truck ? -6 : 0), 10, o.truck ? 12 : 9, o.sd); }
    else if (o.type === 'cargo') drawCargo(o, sy);
    else drawPed(o.x, sy, o.col, o.anim, o.type === 'walker' && o.s === 0, o.z);
  }
  drawRival();
  drawApocFx();   // Brände und Explosionen
  // Zug: Hänger + Trecker
  const blink = drv.inv > 0 && Math.floor(t * 12) % 2, bk = drv.blinkK ?? -1;
  {
    const wf = wheelFrame(drv.dist);
    for (let k = drv.trailers - 1; k >= 0; k--) {
      const tp = drv.tp[k]; if (!tp || (blink && bk === k)) continue;
      const lv = wagonLvl(k), w = rotFine('w_' + wf + '_' + lv, () => buildWagon(wf, lv), -Math.PI / 2 + tp.a), x = Math.round(tp.x) - RSPR / 2, y = Math.round(scrY(tp.wy)) - RSPR / 2;
      g.drawImage(w.sh, x + 2, y + 3); g.drawImage(w.spr, x, y);
    }
    { // Anhängerkupplung hinten am Trecker: kurzer Zugbalken bis zum Kupplungsmaul, dort hängt der erste Hänger
      const bx = -Math.sin(drv.th), by = Math.cos(drv.th), px = drv.px, py = PY();
      for (let d = 6; d <= HITCH_T + 1; d++) R(Math.round(px + bx * d) - 1, Math.round(py + by * d) - 1, 3, 3, PAL.out);
      for (let d = 6; d <= HITCH_T; d++) R(Math.round(px + bx * d), Math.round(py + by * d), 1, 1, PAL.metal);
      const hx = Math.round(px + bx * HITCH_T), hy = Math.round(py + by * HITCH_T);
      R(hx - 2, hy - 2, 5, 5, PAL.out); R(hx - 1, hy - 1, 3, 3, '#d02818'); R(hx, hy, 1, 1, PAL.metal);
    }
    const st = steerVis(drv, drv.th), gl = goreLv(), s = rotFine('t_' + wf + '_' + st + 'g' + gl, () => goreify(buildTractor('none', 0, wf, st), gl), -Math.PI / 2 + drv.th);
    if (!(blink && bk === -1)) g.drawImage(s.sh, Math.round(drv.px) - RSPR / 2 + 2, PY() - RSPR / 2 + 3);
    if (!(blink && bk === -1)) g.drawImage(s.spr, Math.round(drv.px) - RSPR / 2, PY() - RSPR / 2);
  }
  drawKornFly();
  drawParts();
  const dark = applyLight();
  drawFlashes();
  if (dark > 0.2) {
    const k = Math.min(1, (dark - 0.2) * 2.2);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.translate(Math.round(drv.px), PY()); g.rotate(drv.th);   // Lichtkegel dreht sich mit dem Trecker
    for (let d = 24; d < 80; d += 2) { g.fillStyle = 'rgba(255,230,150,' + (k * 0.3 * (1 - (d - 24) / 56)).toFixed(3) + ')'; const hw = 6 + (d - 24) * 0.45; g.fillRect(Math.round(-hw), -d, Math.round(hw * 2), 2); }
    g.restore();
  }
  for (const f of floats) {
    if (f.icon === 'flame') { const tw = textW(f.txt, 1), x = Math.round(f.x - (tw + 8) / 2), y = Math.round(scrY(f.y)); drawText(f.txt, x, y, 1, f.col, PAL.out); miniFlame(x + tw + 2, y - 1); }
    else drawText(f.txt, f.x, scrY(f.y), f.big ? 2 : 1, f.col, PAL.out, 'center');
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
function miniFlame(x, y) {
  const w = Math.round(Math.sin(t * 14));
  R(x + 1, y, 3, 1, PAL.out); R(x, y + 1, 5, 7, PAL.out);
  R(x + 1, y + 2, 3, 5, '#e04020'); R(x + 2 + w * 0, y + 1, 1, 1, '#e04020'); R(x + 1, y + 4, 3, 3, '#ff9a30'); R(x + 2, y + 5, 1, 2, '#ffe060');
}

// ---------- HUD ----------
const BAR_SKY = [[0, '#1c2a5a'], [0.07, '#d8705a'], [0.16, '#f4c27a'], [0.28, '#7fc8f0'], [0.72, '#7fc8f0'],
                 [0.84, '#f6b45a'], [0.93, '#c8504a'], [1, '#1c2050']].map(([p, c]) => [p, hex(c)]);
const SUN = [0b0011100, 0b0111110, 0b1111111, 0b1111111, 0b1111111, 0b0111110, 0b0011100];
function barSky(p) {
  for (let i = 0; i < BAR_SKY.length - 1; i++) {
    const a = BAR_SKY[i], b = BAR_SKY[i + 1];
    if (p <= b[0]) { const k = (p - a[0]) / (b[0] - a[0]); return a[1].map((v, j) => Math.round(v + (b[1][j] - v) * k)); }
  }
  return BAR_SKY[BAR_SKY.length - 1][1];
}
const BAR_H = 22;   // Tagesleiste oben, etwas höher
// Pause-Knopf ganz oben rechts in der Blutschrift; pausiert zeigt er "weiter"
const PAUSE_W = 33;   // Kachel so groß wie die Anzeige-Kacheln (HUD_H)
let paused = false, pauseT = 0;   // pauseT: eigene Uhr für die Pause-Animation
const hudTop = () => safeT + BAR_H + 9;
const pauseRect = () => ({ x: LW - PAUSE_W - 8, y: hudTop() - 6, w: PAUSE_W + 8, h: PAUSE_W + 12 });   // etwas größer zum Treffen
function setPause(on) {
  if (paused === on) return;
  paused = on; ptrs.clear(); keys.L = keys.R = false;
  if (on) { Snd.click(); Snd.suspend(); StageMusic.pause(); } else { Snd.resume(); StageMusic.resume(); Snd.click(); last = performance.now(); }
}
function drawPauseBtn() {
  const y = hudTop(), x = LW - 4 - PAUSE_W;   // rechts oben in der Kachel-Reihe, auf Höhe von Tank und Sägeblatt
  panel(x, y, PAUSE_W, HUD_H, UI_RED);
  drawGameTitle(x + PAUSE_W / 2 - 1 + (paused ? 1 : 0), y + Math.round((HUD_H - 18) / 2) - 1, 2, paused ? '▶' : '‖', false, false);   // schlicht: ohne Blut und Feuer
}
function drawPauseScreen() {
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, LW, LH);
  const sc = Math.max(2, Math.min(7, Math.floor(LW * 0.75 / titleUnits('PAUSE')))), y = Math.round(LH * 0.36);
  const t0 = t; t += pauseT; drawGameTitle(LW / 2, y, sc, 'PAUSE', true); t = t0;   // läuft auch in der Pause weiter
  drawSunBar(); drawPauseBtn();
}
function drawSunBar() {
  const h = safeT + BAR_H;
  for (let x = 0; x < LW; x++) R(x, 0, 1, h, 'rgb(' + barSky(x / (LW - 1)).join(',') + ')');
  const p = dayProgress(), sx = Math.round(p * (LW - 11)) + 5;
  R(0, 0, sx, h, 'rgba(0,0,0,0.25)');
  R(0, h - 3, LW, 2, '#3f7a28'); R(0, h - 1, LW, 1, PAL.out);
  const k = clamp(Math.floor((h - 5) / 8), 1, 3), sz = 7 * k, sy = Math.round((h - 3 - sz) / 2), x0 = Math.round(sx - sz / 2);
  const low = p < 0.12 || p > 0.86, col = low ? '#ff8a3a' : '#ffe46a', glow = low ? '#ffb070' : '#fff6b0';
  if (Math.floor(t * 3) % 2 === 0) for (const [dx, dy] of [[-2, 3], [8, 3], [3, -2], [3, 8]]) R(x0 + Math.round((dx + 0.5) * k), sy + Math.round((dy + 0.5) * k), k, k, glow);
  for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if ((SUN[r] >> (6 - b)) & 1) R(x0 + b * k + 1, sy + r * k + 1, k, k, PAL.out);
  for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if ((SUN[r] >> (6 - b)) & 1) R(x0 + b * k, sy + r * k, k, k, r < 2 && b < 4 ? glow : col);
}
// Korntank: Kugel, die mit jedem Tank-Upgrade zur breiteren Pille wird (ext = halbe Länge des geraden Mittelteils)
function drawTankGauge(cx, cy, r, level, full, ext = 0, blood = false) {
  const fillY = cy + (r - 2) - level * (2 * (r - 2) + 1);
  const blink = full && !blood && Math.floor(t * 6) % 2;
  for (let y = -r; y <= r; y++) for (let x = -r - ext; x <= r + ext; x++) {
    const d = Math.hypot(Math.max(0, Math.abs(x) - ext), y);
    if (d > r + 0.4) continue;
    const py = cy + y;
    let c;
    if (d > r - 0.6) c = PAL.out;
    else if (d > r - 2) c = PAL.white;
    else if (py > fillY) {
      if (blood) c = py - fillY < 1.5 ? '#ff5040' : ((x + py) % 5 === 0 ? '#c01818' : (y > r * 0.5 ? '#5a0808' : '#8a1010'));
      else if (py - fillY < 1.5) c = blink ? '#fff' : PAL.grainHi;
      else c = blink ? PAL.redHi : ((x + py) % 5 === 0 ? PAL.grainHi : (y > r * 0.5 ? PAL.y2 : PAL.grain));
    } else c = uiBands()[3];
    R(cx + x, py, 1, 1, c);
  }
  // Glanz als kleiner Bogen oben links
  for (let a = 3.5; a < 4.4; a += 0.08) R(Math.round(cx - ext + Math.cos(a) * (r - 4)), Math.round(cy + Math.sin(a) * (r - 4)), 1, 1, 'rgba(255,255,255,0.55)');
  if (ext > 0) R(cx - ext, cy - r + 4, ext * 2, 1, 'rgba(255,255,255,0.35)');
}
// Brecher-Anzeige: langsam drehendes Sägeblatt, eine gebogene Klinge pro Stein, der diese Woche noch gebrochen werden kann
// cols: [Klinge hell, Klinge, Blatt hell, Blatt, Rand, Nabenring]
const SAW_METAL = ['#ffffff', '#dfe3e6', '#d8dce0', PAL.metal, PAL.metalDk, '#e04020'];
function sawPix(cx, cy, RB, TH, n, left, rot, cols) {
  const RO = RB + TH, sec = Math.PI * 2 / n, tw = Math.min(sec * 0.92, 0.95);
  const inside = (x, y) => {
    const r = Math.hypot(x, y);
    if (r <= RB) return r < 1.8 ? 0 : 1;                       // Loch in der Mitte
    if (r > RO + 0.5) return 0;
    let a = Math.atan2(y, x) - rot + (r - RB) * 0.11;           // gebogene Klingen
    a = ((a % sec) + sec) % sec;
    if (a > tw) return 0;
    const k = Math.floor((((Math.atan2(y, x) - rot + (r - RB) * 0.11) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / sec);
    const h = TH * (a / tw);                                    // Zahn steigt an und bricht vorne steil ab (Haken)
    const broken = k >= left;
    return r - RB <= (broken ? Math.min(h, 1.2) : h) ? 2 : 0;
  };
  for (let y = -RO - 1; y <= RO + 1; y++) for (let x = -RO - 1; x <= RO + 1; x++) {
    const v = inside(x + 0.5, y + 0.5);
    if (!v) { if (inside(x + 1.5, y + 0.5) || inside(x - 0.5, y + 0.5) || inside(x + 0.5, y + 1.5) || inside(x + 0.5, y - 0.5)) R(cx + x, cy + y, 1, 1, PAL.out); continue; }
    const r = Math.hypot(x + 0.5, y + 0.5), light = Math.cos(Math.atan2(y + 0.5, x + 0.5) + 2.3) > 0.55;
    let c = v === 2 ? (light ? cols[0] : cols[1]) : r < 2.8 ? PAL.out : r > RB - 1.3 ? cols[4] : light ? cols[2] : cols[3];
    if (v === 1 && r < 4.2 && r >= 2.8) c = cols[5];               // Ring an der Nabe
    R(cx + x, cy + y, 1, 1, c);
  }
}
function drawSaw(cx, cy, n, left) {
  const RB = 11, TH = 6, RO = RB + TH, sn = wk.sawSnap, since = sn ? t - sn.t : 9, sec = Math.PI * 2 / n;
  const rot = t * 0.9 + (since < 0.25 ? Math.sin(since * 60) * 0.08 : 0);   // kurzes Zittern beim Abknacken
  sawPix(cx, cy, RB, TH, n, left, rot, SAW_METAL);
  // Abknacken: die Klinge fliegt weg und fällt, kurzer Blitz
  if (sn && since < 0.7) {
    const a = rot + (sn.k + 0.5) * sec, d = RO + since * 40, fx = Math.round(cx + Math.cos(a) * d), fy = Math.round(cy + Math.sin(a) * d + since * since * 90);
    R(fx - 2, fy - 2, 4, 4, PAL.out); R(fx - 1, fy - 1, 2, 2, '#fff');
    if (since < 0.12) { const bx = Math.round(cx + Math.cos(a) * RO), by = Math.round(cy + Math.sin(a) * RO); R(bx - 3, by, 7, 1, '#fff'); R(bx, by - 3, 1, 7, '#fff'); }
  }
}
const HUD_H = 33;
function hudBox(x, y, icon, txt, alignRight) {
  // größere Kachel: Schrift Größe 3, Symbol doppelt so groß
  const iw = icon === 'sprout' ? 7 : icon === 'bale' ? 7 : icon ? 5 : 0, tx = icon ? 7 + iw * 2 + 5 : 7;
  const w = tx + textW(txt, 3) + 10;
  const bx = alignRight === 'center' ? Math.round((LW - w) / 2) : alignRight ? LW - 4 - w - (state === 'play' ? PAUSE_W + 4 : 0) : x;   // rechts sitzt der Pause-Knopf
  panel(bx, y, w, HUD_H, UI_RED);   // Anzeige-Kacheln immer dunkelrot
  if (icon) {
    g.save(); g.translate(bx + 7, y + 7); g.scale(2, 2);
    if (icon === 'ear') drawEar(0, 0); else if (icon === 'sack') drawSack(0, 1); else if (icon === 'sprout') drawSprout(0, 1);
    else if (icon === 'bale') { balePx(R, 0, 2, 6, 6); }
    g.restore();
  }
  drawText(txt, bx + tx, y + 6, 3, '#fff');
  return w;
}
function drawHUD() {
  drawSunBar();
  const top = safeT + BAR_H + 9, m = mode();   // Kacheln ein Stück unter der Leiste
  if (m === 'plow' || m === 'sow') {
    hudBox(4, top, 'sprout', String(wk.seeds));
    const plowed = cellCount(PLOWED) + cellCount(SPROUT), tot = COLS * ROWS;
    const pct = m === 'plow' ? Math.floor(100 * plowed / tot) : Math.floor(100 * cellCount(SPROUT) / Math.max(1, plowed));
    hudBox(0, top, null, pct + '%', true);   // nur der Prozentsatz, als Kachel rechts oben
  } else if (m === 'bale') {
    hudBox(4, top, 'bale', String(wk.balesDelivered));
  } else if (m === 'harvest') {
    const bw = hudBox(4, top, 'ear', String(Math.round(wk.harvest)));   // links oben wie an den anderen Tagen
    const full = cb.tank >= tankMax(), gr = 19, nSaw = 4 * (save.up.brecher || 0), sawW = nSaw ? 8 + 34 : 0, x0 = 4 + bw + 6;
    const ext = Math.max(0, Math.min(12 * (save.up.tank || 0), Math.floor((LW - x0 - 6 - sawW - PAUSE_W - 8) / 2) - gr));
    const left = Math.max(x0, Math.min(LW - PAUSE_W - 12 - (2 * (gr + ext) + sawW), Math.round((LW - (2 * (gr + ext) + sawW)) / 2))), cy = top + Math.round(HUD_H / 2);   // Tank und Sägeblatt oben auf Höhe der Korn-Kachel, rechts daneben
    drawTankGauge(left + gr + ext, cy, gr, cb.tank / tankMax(), full, ext, cb.blood);
    if (nSaw) drawSaw(left + 2 * (gr + ext) + 8 + 17, cy, nSaw, wk.crush || 0);
  } else if (m === 'drive') {
    hudBox(4, top, 'ear', String(Math.round(loadsSum(drv.trailers))));
    if (drv.rage > 0) { // Road Rage – ganz unten im Bild; der Balken startet voll und wird mit jedem Treffer leerer, ist die Wut aufgebraucht, verschwindet er
      const H = 34, mx = rageMax(), X = 40, bw = Math.round((LW - X - 6) * mx / 50), y = LH - safeB - H - 26, f = drv.rage / mx, fl = drv.rageFlash > 0 && Math.floor(t * 20) % 2;
      const fy0 = y + H - 40, fcx = 17;
      const blue = drv.god > 0 && (drv.god > 1.2 || Math.floor(t * 8) % 2);   // blaue Wut, blinkt kurz vor dem Ende
      // blaue Wut: dahinter pulsiert ein blauer Schein (der Balken selbst bleibt gleich groß)
      const pulse = drv.god > 0, pcy = y + H / 2, pcx = (2 + X + bw + 2) / 2;
      if (pulse) {
        const gr = g.createRadialGradient(pcx, pcy, 4, pcx, pcy, LW * 0.6);
        gr.addColorStop(0, 'rgba(60,140,255,' + (0.35 + 0.15 * Math.sin(t * 9)).toFixed(2) + ')'); gr.addColorStop(1, 'rgba(40,80,255,0)');
        g.fillStyle = gr; g.fillRect(0, pcy - LW * 0.6, LW, LW * 1.2);
      }
      const C = blue ? ['#1838c8', '#3c8cff', '#c8f4ff', '#ffffff', '#0a1440'] : ['#e04020', '#ff9a30', '#ffe060', '#fff6c0', '#3a1a10'];
      drawRageFlame(3, fy0, 4, C.slice(0, 3)); drawRageFace(fcx, fy0);
      R(X - 1, y - 1, bw + 2, H + 2, PAL.out); R(X, y, bw, H, C[4]);
      const fw = Math.round(bw * f);
      if (fw > 0) {
        // ein einziges Flammenband: jede Pixelspalte steigt über den Balken hinaus, die Kante wogt nach rechts weiter
        for (let k = 0; k < fw; k++) {
          const wave = (Math.sin(t * 9 - k * 0.42) + 1) * 2.6 + (Math.sin(t * 5.3 + k * 0.19) + 1) * 1.8 + (Math.sin(t * 17 - k * 1.1) + 1) * 0.8;
          const taper = Math.min(1, (fw - k) / 8, (k + 4) / 6);
          const hgt = Math.round((2 + wave) * taper), top = y - hgt, body = y + H - top;
          R(X + k, top - 1, 1, 1, PAL.out);                                                        // dunkle Kante oben
          const yl = Math.max(2, Math.round(body * 0.16)), og = Math.round(body * 0.55);
          R(X + k, top, 1, body, fl ? '#fff' : C[0]);
          R(X + k, top, 1, og, fl ? '#fff' : C[1]);
          R(X + k, top, 1, yl, fl ? '#fff' : (Math.sin(t * 23 + k * 2.3) > 0.85 ? C[3] : C[2]));
        }
        if (fw > 2) R(X + fw - 1, y - 1, 1, H + 1, PAL.out);
      }
    }
  }
}

// ---------- Bildschirme ----------
const MENU_IMG = new Image(); MENU_IMG.src = 'img/menu.jpg';
function drawMenuBg() {
  const im = MENU_IMG;
  if (!im.complete || !im.naturalWidth) { drawFieldWorld(); return false; }
  const k = Math.max(LW / im.naturalWidth, LH / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
  const dx = clamp(LW / 2 - w * 0.5, LW - w, 0), dy = clamp(LH / 2 - h * 0.44, LH - h, 0);   // Hubschrauber, Mähdrescher, Trecker und Auto im Bild
  g.imageSmoothingEnabled = true; g.drawImage(im, Math.round(dx), Math.round(dy), Math.round(w), Math.round(h)); g.imageSmoothingEnabled = false;
  return true;
}
function drawMenu() {
  uiForceRed = true;
  try { drawMenuInner(); } finally { uiForceRed = false; }
}
function drawMenuInner() {
  R(0, 0, LW, LH, MENU_IMG.naturalWidth ? 'rgba(10,4,2,0.25)' : 'rgba(8,16,4,0.45)');
  const compact = LH < 320;
  const sc = Math.max(2, Math.min(compact ? 4 : 5, Math.floor((LW - 14) / (titleUnits() + 2))));
  let y = compact ? safeT + 8 : Math.max(safeT + 10, Math.round(LH * 0.1));
  drawGameTitle(LW / 2, y + Math.round(Math.sin(t * 2.5) * 2), sc);
  y += 9 * sc + (compact ? 14 : 30);
  // Spielstand-Zeile: mitten im Spiel steht "WOCHE x MO FORTSETZEN" (Tag mit zwei Buchstaben), ganz am Anfang nur "WOCHE 1"
  const rs = save.resume, rIdx = rs && rs.week === save.week && rs.idx > 0 ? rs.idx : 0;
  const wkLine = save.week > 1 || rIdx > 0 ? 'WOCHE ' + save.week + ' ' + DAYS[rIdx].k + ' FORTSETZEN' : 'WOCHE 1';
  const hs = getHigh(), pw = Math.min(LW - 12, Math.max(150, textW(wkLine, 1) + 16)), ph = hs ? 43 : 31;
  { const bh0 = 34, by0 = LH - safeB - bh0 - 40; y = Math.max(y, by0 - 10 - ph); }   // unten über den Knöpfen
  panel((LW - pw) / 2, y, pw, ph);
  drawText(wkLine, LW / 2, y + 6, 1, '#fff', PAL.out, 'center');
  drawText('KONTO: ' + save.money + ' €', LW / 2, y + 18, 1, PAL.y1, PAL.out, 'center');
  if (hs) drawText('HIGHSCORE: ' + hs + ' €', LW / 2, y + 30, 1, '#9fe08a', PAL.out, 'center');
  y += ph + 16;
  // unten nebeneinander: NEUES SPIEL + Lautstärke, groß
  const bh = 34, by = LH - safeB - bh - 40, gap = 5, showReset = save.week > 1 || save.money > 0;
  const rl = ui.resetArmed ? 'SICHER?' : 'NEUES SPIEL', rw = showReset ? textW(rl, 2) + 12 : 0, sw = bh + 2;
  const x0 = Math.round((LW - (rw + (showReset ? gap : 0) + sw * 2 + gap)) / 2), xs = x0 + rw + (showReset ? gap : 0);
  ui.reset = showReset ? bigButton(rl, x0, by, bh, ui.resetArmed ? PAL.redHi : '#ddd') : null;
  ui.sound = bigSoundButton(xs, by, bh, Snd.muted);
  ui.music = bigMusicButton(xs + sw + gap, by, bh, Snd.musicOff);
  ui.install = null;   // kein App-installieren-Knopf mehr im Menü
  if (ui.help) {
    const lines = App.helpLines, pw = Math.min(LW - 12, 180), ph = 34 + lines.length * 11 + 14;
    const x = Math.round((LW - pw) / 2), y2 = Math.round((LH - ph) / 2);
    R(0, 0, LW, LH, 'rgba(0,0,0,0.6)');
    panel(x, y2, pw, ph);
    drawText('ALS APP INSTALLIEREN', LW / 2, y2 + 8, 1, PAL.y1, PAL.out, 'center');
    lines.forEach((l, i) => drawText(l, LW / 2, y2 + 26 + i * 11, 1, '#fff', PAL.out, 'center'));
    drawText('TIPPEN = ZURÜCK', LW / 2, y2 + ph - 12, 1, '#a8d8a0', PAL.out, 'center');
  }
}
function drawIntro() {
  R(0, 0, LW, LH, 'rgba(8,12,24,0.55)');
  const d = DAYS[dayIdx];
  const sc = Math.min(14, Math.floor((LW - 30) / 11));
  let y = Math.round(LH / 2 - 9 * sc / 2) - 14;
  const fit = (str, mx) => Math.max(1, Math.min(mx, Math.floor((LW - 24) / titleUnits(str))));   // alles in der Titel-Schrift, passend zur Breite
  const wk = 'WOCHE ' + save.week, sw = fit(wk, 3);
  drawGameTitle(LW / 2, Math.max(safeT + 8, y - 70 - 9 * sw), sw, wk);
  const pop = Math.min(1, (t - introAt) / 0.25), sk = fit(d.k, sc);
  const s2 = Math.max(2, Math.round(sk * (0.6 + 0.4 * pop)));
  drawGameTitle(LW / 2, y + Math.round((sk - s2) * 4.5) + Math.round(Math.sin(t * 2.5) * 3), s2, d.k, false);   // schwebt wie der Titel, ohne Bluttropfen
  y += 9 * sk + 86;  // Name deutlich unter den großen Buchstaben
  drawGameTitle(LW / 2, y, fit(d.name, 3), d.name);
}
function summaryLines() {
  const m = mode(), tot = COLS * ROWS;
  if (m === 'plow') return [endReason === 'done' ? 'ALLES GEPFLÜGT!' : 'FEIERABEND!', [['GEPFLÜGT: ' + Math.floor(100 * cellCount(PLOWED) / tot) + '%', PAL.y1, 2]]];
  if (m === 'sow') { const pl = cellCount(PLOWED) + cellCount(SPROUT); return [endReason === 'noseed' ? 'KEINE SAAT MEHR!' : 'GESÄT!', [['BEPFLANZT: ' + Math.floor(100 * cellCount(SPROUT) / Math.max(1, pl)) + '%', PAL.y1, 2]]]; }
  if (m === 'bale') return [endReason === 'done' ? 'ALLES GEPRESST!' : endReason === 'full' ? 'HÄNGER VOLL!' : 'FEIERABEND!', [['BALLEN: ' + wk.balesDelivered, PAL.y1, 2]]];
  if (m === 'harvest') return [endReason === 'broken' ? 'KAPUTT!' : endReason === 'done' ? 'FELD FERTIG!' : endReason === 'full' ? 'HÄNGER VOLL!' : 'FEIERABEND!', [['KORN: ' + Math.round(wk.harvest), PAL.y1, 2]]];
  return [endReason === 'turned' ? 'ALLE HÄNGER WEG!' : 'ANGEKOMMEN!', [['KORN: ' + Math.round(loadsSum(drv.trailers)), PAL.y1, 2]]];
}
function drawDayEnd() {
  R(0, 0, LW, LH, 'rgba(8,16,4,0.5)');
  const [, lines] = summaryLines(), title = 'FEIERABEND!';   // Überschrift immer gleich
  const lh = l => (l[2] || 1) === 2 ? 22 : 13;   // Zeilen mit Größe 2 brauchen mehr Platz
  const pw = Math.min(LW - 8, Math.max(190, ...lines.map(l => textW(l[0], l[2] || 1) + 16))), ph = 16 + lines.reduce((a, l) => a + lh(l), 0);
  const ts = Math.max(1, Math.min(3, Math.floor((LW - 20) / titleUnits(title))));   // Überschrift in Blutschrift über der Tafel
  const x = Math.round((LW - pw) / 2), y = Math.round(Math.max(safeT + 30 + 9 * ts + 44, (LH - ph) / 2 + 12));
  drawGameTitle(LW / 2, y - 9 * ts - 44, ts, title);   // Kasten ein Stück unter der Überschrift
  panel(x, y, pw, ph, UI_RED);   // Tagesende-Tafel immer dunkelrot
  let ly = y + 10; for (const l of lines) { drawText(l[0], LW / 2, ly, l[2] || 1, l[1], PAL.out, 'center'); ly += lh(l); }
}
let pay = { coins: [], n: 0, done: true };
const walletPos = () => { const y0 = Math.min(LH - safeB - 120, LH * 0.65), top = Math.max(safeT + 30, LH * 0.13) + 9 * 4 + 52, k = pay.lift || 0, e = k * k * (3 - 2 * k);   // bei Kosten rutscht alles nach oben
  return { x: Math.round(LW / 2), y: Math.round(y0 - e * Math.max(0, y0 - top)) }; };   // Portemonnaie + Betrag etwas tiefer im Bild
function startPay(from, earned, costs = []) {
  const n = earned > 0 ? clamp(Math.round(earned / 4), 6, 70) : 0;
  pay = { from, target: from + earned, shown: from, earned, n, spawned: 0, landed: 0, acc: 0, coins: [], bump: 0, pop: 0,
          fast: false, go: false, done: false, doneAt: 0, sparks: [] };
  // Kosten (Reparaturen): fallen nach dem Zahltag wieder aus dem Portemonnaie – höchstens so viel, wie drin ist
  let left = from + earned; costs = costs.map(c => { const e = Math.min(left, c[1]); left -= e; return { label: c[0], eur: e, icon: c[2] || 'w', n: Math.max(1, Math.min(e, clamp(Math.round(e / 5), 3, 24))), out: 0, t0: 0, endAt: 0 }; }).filter(c => c.eur > 0);
  const cost = costs.reduce((a, c) => a + c.eur, 0);
  Object.assign(pay, { costs, cost, final: from + earned - cost, phase: 0, idx: -1, lift: 0, outAcc: 0, out: [], t1: 0 });
}
function updatePay(dt) {
  const P = pay;
  if (!P.go) return;
  if (P.n === 0 && P.phase === 0) { if (P.cost > 0) { P.phase = 1; P.t1 = t; } else { if (!P.done) { P.done = true; P.doneAt = t; Snd.buzz(); } return; } }
  const w = walletPos(), G = 520;
  P.acc += dt * (P.fast ? 70 : Math.max(5, P.n / 4.5));   // Münzen lassen sich Zeit: gut 4–5 s
  while (P.acc >= 1 && P.spawned < P.n) {
    P.acc -= 1;
    const i = P.spawned++, val = Math.floor(P.earned * (i + 1) / P.n) - Math.floor(P.earned * i / P.n);
    const x0 = rnd(12, LW - 12), y0 = rnd(-30, -6), tx = w.x + rnd(-14, 14), ty = w.y - 14, T = rnd(0.8, 1.2);
    P.coins.push({ x: x0, y: y0, vx: (tx - x0) / T, vy: (ty - y0 - 0.5 * G * T * T) / T, t: 0, T, spin: rnd(0, 8), val });
  }
  for (let i = P.coins.length - 1; i >= 0; i--) {
    const c = P.coins[i];
    c.t += dt; c.x += c.vx * dt; c.vy += G * dt; c.y += c.vy * dt; c.spin += dt * 14;
    if (c.t < c.T) continue;
    P.coins.splice(i, 1);
    P.landed++; P.shown += c.val; P.bump = 1; P.pop = 1;
    Snd.clink(P.landed / P.n); vibrate(35);   // spürbares Brummen bei jeder Münze
    for (let k = 0; k < 4; k++) P.sparks.push({ x: c.x, y: w.y - 14, vx: rnd(-50, 50), vy: rnd(-70, -20), life: rnd(0.25, 0.5), col: pick(['#fff6b0', PAL.y1, '#ffffff']) });
  }
  P.bump = Math.max(0, P.bump - dt * 7); P.pop = Math.max(0, P.pop - dt * 5);
  for (let i = P.sparks.length - 1; i >= 0; i--) { const k = P.sparks[i]; k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 160 * dt; if ((k.life -= dt) <= 0) P.sparks.splice(i, 1); }
  if (P.phase >= 1) {   // Kosten: erst rutscht alles hoch, dann kommt Posten für Posten, jeweils mit roten Münzen nach unten
    const q = P.fast ? 4 : 1;
    if (P.phase === 1) { if (t - P.t1 > 0.5 / q) P.lift = Math.min(1, P.lift + dt * 1.6 * q); if (P.lift >= 1) { P.phase = 2; P.idx = 0; P.costs[0].t0 = t; Snd.ratchet && Snd.ratchet(); } }
    const c0 = P.phase === 2 ? P.costs[P.idx] : null;
    if (c0) {
      if (c0.icon === 'h') for (const [k, at] of [['x1', 0.3], ['x2', 0.5]]) if (!c0[k] && t - c0.t0 > at) { c0[k] = true; Snd.splat(); vibrate(30); }
      if (!c0.stamped && t - c0.t0 > 0.16) { c0.stamped = true; shake = Math.max(shake, 0.35); Snd.crash(); vibrate(70); }
      if (t - c0.t0 > 0.9 / q && c0.out < c0.n && P.tilt >= 1) {   // erst wird geschraubt, dann fallen die Münzen einzeln
        P.outAcc += dt * (P.fast ? 60 : 7);
        while (P.outAcc >= 1 && c0.out < c0.n) {
          P.outAcc -= 1;
          const i = c0.out++, val = Math.floor(c0.eur * (i + 1) / c0.n) - Math.floor(c0.eur * i / c0.n);
          { const o = rnd(-12, 12), ca = Math.cos(WTILT), sa = Math.sin(WTILT);   // aus der gekippten Öffnung heraus
            P.out.push({ x: w.x + o * ca + 18 * sa, y: w.y + o * sa - 18 * ca, vx: rnd(15, 75), vy: rnd(-40, 20), t: 0, spin: rnd(0, 8) }); }
          P.shown -= val; P.bump = 1; P.red = 1; Snd.clink(1 - i / c0.n); vibrate(20);
          if (c0.out >= c0.n) c0.endAt = t;
        }
      }
      if (c0.out >= c0.n && t - c0.endAt > 0.5 / q) {
        if (P.idx < P.costs.length - 1) { P.idx++; P.costs[P.idx].t0 = t; P.outAcc = 0; }
        else if (!P.out.length && !(P.tilt > 0)) { P.phase = 3; P.shown = P.final; }   // alles bezahlt: Posten weg, Portemonnaie kommt groß zurück
      }
    }
    if (P.phase === 3) {
      P.lift = Math.max(0, P.lift - dt * 1.8 * q); P.zoom = Math.min(1, (P.zoom || 0) + dt * 1.8 * q);
      if (!P.done && P.zoom >= 1) { P.done = true; P.doneAt = t; P.pop = 1.6; Snd.kaching(); vibrate([30, 40, 60]);
        for (let k = 0; k < 30; k++) { const a = rnd(0, Math.PI * 2), v = rnd(40, 120); P.sparks.push({ x: w.x, y: w.y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rnd(0.5, 1.1), col: pick(['#fff6b0', PAL.y1, '#ffffff', '#9fe08a']) }); } }
      P.pop = Math.max(0, P.pop - dt * 5);
      for (let i = P.sparks.length - 1; i >= 0; i--) { const k = P.sparks[i]; k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 160 * dt; if ((k.life -= dt) <= 0) P.sparks.splice(i, 1); }
    }
    for (let i = P.out.length - 1; i >= 0; i--) { const c = P.out[i]; c.t += dt; c.x += c.vx * dt; c.vy += 420 * dt; c.y += c.vy * dt; c.spin += dt * 12; if (c.y > LH + 20) P.out.splice(i, 1); }
    P.red = Math.max(0, (P.red || 0) - dt * 4);
    { const lastOut = P.phase === 2 && P.idx === P.costs.length - 1 && P.costs[P.idx].out >= P.costs[P.idx].n; P.tilt = clamp((P.tilt || 0) + dt * (P.phase === 2 && !lastOut ? 3 : -3) * q, 0, 1); }
    return;
  }
  if (!P.done && P.landed >= P.n) {
    if (P.cost > 0) { P.phase = 1; P.t1 = t; } else { P.done = true; P.doneAt = t; }
    P.shown = P.target; P.pop = 1.6;
    Snd.kaching(); vibrate([30, 40, 60]);
    for (let k = 0; k < 36; k++) { const a = rnd(0, Math.PI * 2), v = rnd(40, 120); P.sparks.push({ x: w.x, y: w.y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rnd(0.5, 1.1), col: pick(['#fff6b0', PAL.y1, '#ffffff', '#9fe08a']) }); }
  }
}
let fin = null, gOver = null;
function gameOver() {
  const total = upgradeWorth(), old = getHigh();   // Game-Over-Wert: nur die gekauften Upgrades zusammengerechnet
  if (total > old) localStorage.setItem(HS_KEY, String(total));
  gOver = { t0: t, week: save.week, total, sn: 0 };
  // Übergang: letztes Bild festhalten, Blutspritzer klatschen drauf, dann läuft das Blut nach unten ab
  try { const c = document.createElement('canvas'); c.width = lo.width; c.height = lo.height; c.getContext('2d').drawImage(lo, 0, 0); gOver.snap = c; } catch (e) {}
  gOver.spl = Array.from({ length: 30 }, (_, i) => ({ x: rnd(0, LW), y: rnd(0, LH), r: rnd(26, 58), at: i * 0.017, col: pick(['#8a1010', '#a01818', '#6a0c0c', '#b41c1c']),
    dr: Array.from({ length: 7 }, () => ({ a: rnd(0, 6.283), d: rnd(1.0, 1.9), r: rnd(2, 7) })) }));
  gOver.cols = Array.from({ length: Math.ceil(LW / 4) }, (_, i) => ({ d: 0.18 + 0.16 * Math.sin(i * 0.37) + rnd(0, 0.2), v: rnd(0.75, 1.3) }));
  save = newGame(); storeSave();
  state = 'gameover'; overAt = t; ui = {}; Snd.boom(); Snd.sad(); vibrate([200, 80, 300]); playMusic('gameover');
}
const GO_SPL = 0.6;   // so lange spritzt das Blut, bevor der Game-Over-Schirm darunter auftaucht
function drawGameOverBlood() {
  const G = gOver, age = t - G.t0;
  if (age < GO_SPL) {
    if (G.snap) g.drawImage(G.snap, 0, 0); else R(0, 0, LW, LH, '#140404');
    for (const s of G.spl) {
      const a = age - s.at; if (a < 0) continue;
      const k = Math.min(1, a / 0.07), r = s.r * (0.35 + 0.65 * k);
      disc(s.x, s.y, r, s.col); disc(s.x - r * 0.2, s.y - r * 0.25, r * 0.45, '#b41c1c');
      for (const q of s.dr) disc(s.x + Math.cos(q.a) * s.r * q.d * k, s.y + Math.sin(q.a) * s.r * q.d * k, q.r, s.col);
    }
    if (age > GO_SPL - 0.12) { g.globalAlpha = (age - (GO_SPL - 0.12)) / 0.12; R(0, 0, LW, LH, '#8a1010'); g.globalAlpha = 1; }
    const want = Math.min(5, Math.floor(age / 0.11) + 1); while (G.sn < want) { G.sn++; Snd.splat(); vibrate(40); shake = Math.max(shake, 0.3); }
    return true;
  }
  return false;
}
function drawGameOverDrip() {   // rote Decke läuft in Bahnen nach unten ab
  const G = gOver, age = t - G.t0 - GO_SPL; if (age > 2.2 || !G.cols) return;
  G.cols.forEach((c, i) => {
    const a = age - c.d, top = a <= 0 ? 0 : Math.round(a * a * 520 * c.v + a * 60);
    if (top >= LH) return;
    R(i * 4, top, 4, LH - top, i & 1 ? '#8a1010' : '#7c0e0e');
    if (top > 0) { R(i * 4, top, 4, 3, '#b41c1c'); R(i * 4 + 1, top - 2, 2, 2, '#b41c1c'); }
  });
}
function drawGameOver() {
  if (drawGameOverBlood()) return;
  R(0, 0, LW, LH, '#140404');
  for (let y = 0; y < LH; y += 6) R(0, y, LW, 1, '#200808');
  const k = clamp((t - gOver.t0 - GO_SPL) / 0.8, 0, 1), y0 = Math.round(LH * 0.23 - (1 - k) * 40);
  const sc = Math.max(2, Math.min(6, Math.floor((LW - 24) / titleUnits('OVER'))));   // GAME OVER in Blutschrift
  drawGameTitle(LW / 2, y0, sc, 'GAME');
  drawGameTitle(LW / 2, y0 + 9 * sc + 14, sc, 'OVER');
  const y1 = y0 + 18 * sc + 84 + Math.round(LH * 0.07);   // Kachel bleibt, wo sie war
  { const l1 = 'ENDERGEBNIS:', l2 = gOver.total + ' €', pw = Math.min(LW - 8, Math.max(190, textW(l1, 2) + 20, textW(l2, 3) + 20)); panel(Math.round((LW - pw) / 2), y1, pw, 62, UI_RED);
    drawText(l1, LW / 2, y1 + 10, 2, '#fff', PAL.out, 'center'); drawText(l2, LW / 2, y1 + 32, 3, PAL.y1, PAL.out, 'center'); }   // Wert in roter Tafel wie am Tagesende
  if (t - overAt > 2.4) {   // roter Knopf ganz unten
    const lbl = 'NOCHMAL VERSUCHEN', ls = textW(lbl, 2) + 32 <= LW - 12 ? 2 : 1, bw = textW(lbl, ls) + 32, bh = 40, bx = Math.round((LW - bw) / 2), by = LH - safeB - bh - 6;
    panel(bx, by, bw, bh);
    drawText(lbl, LW / 2, by + Math.round((bh - 7 * ls) / 2), ls, PAL.y1, PAL.out, 'center');
  }
  drawGameOverDrip();
}
function upgradeWorth() { let sum = 0; for (const u of UPG) for (let k = 0; k < save.up[u.id]; k++) sum += COST[k]; return sum; }
function startFinale() {
  const up = upgradeWorth(), money = save.money, total = money + up, n = clamp(Math.round(total / 150), 3, 36);
  const old = getHigh(); if (total > old) localStorage.setItem(HS_KEY, String(total));
  save = newGame(); storeSave();   // Spiel vorbei: nächstes Mal geht es von vorn los
  fin = { t0: t, money, up, total, n, nC: 24, newHS: total > old, coinsHit: 0, barsHit: 0, safeHit: 0, closed: false, done: false, conf: [], sp: [], smoke: [] };
  // Zeitplan
  fin.eC = 0.8 + fin.nC * 0.07 + 0.6;   // Münzen alle im Ofen
  fin.eB = fin.eC + 1.0; fin.dB = Math.min(0.14, 2.6 / n);
  fin.eP = fin.eB + n * fin.dB + 0.45 + 0.6;   // Ofen ist links raus
  fin.dS = Math.min(0.09, 1.6 / n);
  fin.eD = fin.eP + 0.5 + n * fin.dS + 0.35;
  fin.eEnd = fin.eD + 1.1;
  state = 'finale'; ui = {}; Snd.fanfare(); playMusic('finale');
}
const finPos = () => ({ wx: Math.round(LW * 0.25), my: Math.round(LH * 0.40), cx: Math.round(LW * 0.68), px: Math.round(LW * 0.72), sy: Math.round(LH * 0.64) });
const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
// Ablauf: Börse gibt die Münzen in den Ofen und huscht links raus, Ofen rückt nach links, gießt den Stapel rechts, verschwindet links
function finFx(e) {
  const F = fin, a = Math.round(LW * 0.68), b = Math.round(LW * 0.28), out = F.eB + F.n * F.dB + 0.45;
  if (e < F.eC + 0.25) return a;
  if (e < out) return Math.round(a + (b - a) * ease((e - F.eC - 0.25) / 0.6));
  return Math.round(b - (b + 70) * ease((e - out) / 0.55));
}
function finWx(e) { const F = fin, x0 = Math.round(LW * 0.25); return e < F.eC ? x0 : Math.round(x0 - (x0 + 60) * Math.pow(clamp((e - F.eC) / 0.45, 0, 1), 2)); }
// Platz eines Barrens im Haufen (Pyramide)
function pileSlot(i, n) {
  let b = 1; while (b * (b + 1) / 2 < n) b++;
  let row = 0, left = i, cnt = b;
  while (left >= cnt) { left -= cnt; row++; cnt--; }
  const P = finPos();
  const sp = Math.min(13, (LW - P.px - 10) * 2 / Math.max(1, b));   // Stapel bleibt im Bild
  return { x: P.px + (left - (cnt - 1) / 2) * sp, y: P.my + 24 - row * 7 };
}
const arc = (x0, y0, x1, y1, k, h) => ({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * h });
function updateFinale(dt) {
  const F = fin, e = t - F.t0, P = finPos();
  // Münzen landen im Schmelztiegel
  while (F.coinsHit < F.nC && e >= 0.8 + F.coinsHit * 0.07 + 0.6) { F.coinsHit++; Snd.clink(F.coinsHit / F.nC); }
  // Barren landen auf dem Haufen
  while (F.barsHit < F.n && e >= F.eB + F.barsHit * F.dB + 0.45) { F.barsHit++; Snd.clink(0.3 + 0.7 * F.barsHit / F.n); shake = 0.05;
    const sl = pileSlot(F.barsHit - 1, F.n); for (let k = 0; k < 5; k++) F.sp.push({ x: sl.x + rnd(-6, 6), y: sl.y - 3, vx: rnd(-30, 30), vy: rnd(-50, -15), life: rnd(0.25, 0.5), c: pick(['#fff6b0', '#fff']) }); }
  // Barren fliegen in den Safe
  while (F.safeHit < F.n && e >= F.eP + 0.5 + F.safeHit * F.dS + 0.35) { F.safeHit++; Snd.pick(); }
  if (!F.closed && e >= F.eD) { F.closed = true; Snd.baleDrop(); vibrate(60); shake = 0.25;
    for (let k = 0; k < 40; k++) { const a = rnd(0, Math.PI * 2), v = rnd(30, 110); F.sp.push({ x: LW / 2, y: P.sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: rnd(0.4, 1), c: pick(['#fff6b0', PAL.y1, '#fff', '#ffb030']) }); } }
  // Glut aus dem Schmelzofen, Rauch aus dem Schornstein
  if (finFx(e) > -40) {
    const fx = finFx(e); if (Math.random() < dt * 22) F.sp.push({ x: fx + rnd(-9, 9), y: P.my - 4, vx: rnd(-12, 12), vy: rnd(-60, -25), life: rnd(0.4, 0.9), c: pick(['#ffd040', '#ff8a20', '#fff0a0']) });
    if (Math.random() < dt * 5) F.smoke.push({ x: fx + 16, y: P.my - 34, r: rnd(2, 3), life: 0, max: rnd(1.4, 2.2) });
  }
  for (const p of F.sp) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; p.life -= dt; }
  F.sp = F.sp.filter(p => p.life > 0);
  for (const m of F.smoke) { m.life += dt; m.y -= 14 * dt; m.x += Math.sin(m.life * 2 + m.max) * 6 * dt; m.r += dt * 2.5; }
  F.smoke = F.smoke.filter(m => m.life < m.max);
  if (!F.done && e >= F.eEnd) {
    F.done = true; Snd.kaching(); setTimeout(() => Snd.fanfare(), 250); vibrate([40, 40, 80]);
    for (let k = 0; k < 90; k++) F.conf.push({ x: rnd(0, LW), y: rnd(-60, -5), vx: rnd(-20, 20), vy: rnd(30, 90), c: pick(['#f6d55c', '#ee6a45', '#5cc24e', '#6fc8ec', '#dca4ff', '#fff']) });
  }
  for (const c of F.conf) { c.x += c.vx * dt; c.y += c.vy * dt; c.vx += Math.sin(t * 3 + c.y * 0.1) * 10 * dt; if (c.y > LH + 5) { c.y = -5; c.x = rnd(0, LW); } }
}
function finaleTap(lx, ly) {
  const F = fin; if (!F) return;
  if (!F.done) { Snd.clickSoft(); F.t0 = t - F.eEnd + 0.01; F.coinsHit = F.nC; F.barsHit = F.n; F.safeHit = F.n; F.closed = true; return; }
  if (t - F.t0 - F.eEnd > 0.6 && inRect(ui.fin, lx, ly)) { Snd.click(); fin = null; ui = {}; goMenu(); }
}
// Goldbarren: Trapez mit heller Oberseite, Prägung und Glanz; hot = frisch gegossen (glüht orange)
function drawBar(x, y, hot = 0, glint = -1) {
  x = Math.round(x); y = Math.round(y);
  const hw = r => 5 + Math.round(r * 2 / 7);   // oben schmal, unten breit
  for (let r = -1; r <= 8; r++) { const w = hw(clamp(r, 0, 7)) + 1; R(x - w, y - 4 + r, w * 2, 1, PAL.out); }
  const top = hot > 0.5 ? ['#fff8d0', '#ffe08a', '#ffd060'] : ['#fff6c0', '#ffe27a', '#f8cf4a'];
  const fr = hot > 0.5 ? ['#ffb030', '#f09020', '#e07818', '#c86010', '#a84c0c'] : ['#f6c23c', '#e8ad2c', '#d89a22', '#c4851a', '#a86e14'];
  for (let r = 0; r < 8; r++) {
    const w = hw(r), c = r < 3 ? top[r] : fr[r - 3];
    R(x - w, y - 4 + r, w * 2, 1, c);
    if (r >= 3) { R(x - w, y - 4 + r, 1, 1, '#ffe9a0'); R(x + w - 1, y - 4 + r, 1, 1, '#8a5a10'); }   // Kanten
  }
  R(x - 2, y + 1, 4, 1, '#b07a18'); R(x - 1, y + 2, 2, 1, '#b07a18');   // Prägung
  if (hot > 0) { g.globalAlpha = Math.min(0.6, hot * 0.6); R(x - 7, y - 4, 14, 8, '#ff6a10'); g.globalAlpha = 1; }
  if (glint >= 0) {   // Glitzer
    const k = (t * 0.8 + glint) % 3; if (k < 0.25) { const a = Math.round(3 - Math.abs(k - 0.12) * 20); R(x - 3, y - 3 - a, 1, a * 2 + 1, '#fff'); R(x - 3 - a, y - 3, a * 2 + 1, 1, '#fff'); }
  }
}
// Schmelzofen aus Ziegeln: glühender Tiegel oben, Feuer im Ofenloch, Schornstein mit Rauch
function drawCrucible(cx, cy, melt) {
  const x = cx - 22, y = cy - 10, w = 44, h = 36, pulse = 0.5 + 0.5 * Math.sin(t * 6);
  // Hitzeschein
  g.globalAlpha = 0.10 + 0.08 * pulse; disc(cx, cy + 4, 34, '#ff7a20'); g.globalAlpha = 0.12 + 0.06 * pulse; disc(cx, cy - 8, 20, '#ffc040'); g.globalAlpha = 1;
  // Schornstein
  R(cx + 11, y - 26, 11, 27, PAL.out); R(cx + 12, y - 25, 9, 26, '#6a2a1a');
  for (let r = 0; r < 6; r++) R(cx + 12, y - 25 + r * 4 + 3, 9, 1, '#3a160e');
  R(cx + 10, y - 28, 13, 3, PAL.out); R(cx + 11, y - 27, 11, 1, '#8a8e96');
  // Ofenkörper Ziegel
  R(x - 1, y - 1, w + 2, h + 2, PAL.out);
  for (let r = 0; r < h; r += 4) {
    R(x, y + r, w, 4, '#3a1a12');
    const off = (r / 4) % 2 ? 4 : 0;
    for (let b = -off; b < w; b += 8) { const bx = Math.max(x, x + b), bw = Math.min(x + b + 7, x + w) - bx; if (bw > 0) R(bx, y + r, bw, 3, hash(b + 40, r) < 0.5 ? '#8e3a24' : '#7a2e1e'); }
  }
  R(x, y, w, 1, '#b05a3a');
  // Ofenloch mit Feuer
  const mx = cx - 11, my = cy + 6;
  R(mx - 1, my - 1, 22, 15, PAL.out); R(mx, my + 2, 20, 12, '#2a0800'); R(mx + 2, my, 16, 2, '#2a0800');
  g.globalAlpha = 0.5 + 0.3 * pulse; R(mx, my + 2, 20, 12, '#c83a10'); g.globalAlpha = 1;
  const fl = Math.floor(t * 10) % 2;
  drawFlame(mx + 1, my + 3 - fl, 1); drawFlame(mx + 7, my + 2 - (1 - fl), 1, '#e04020', '#ffb030', '#fff0a0'); drawFlame(mx + 13, my + 3 - fl, 1);
  R(mx, my + 12, 20, 2, '#ffd060');   // Glut
  // Tiegel oben
  R(cx - 15, y - 9, 30, 10, PAL.out); R(cx - 14, y - 8, 28, 8, '#4a4e54'); R(cx - 14, y - 8, 28, 1, '#8a8e96'); R(cx - 14, y - 1, 28, 1, '#2a2c30');
  R(cx - 12, y - 7, 24, 4, '#1a1c1e');
  if (melt > 0) {
    const c = melt > 0.6 ? '#ffc030' : '#ff8a20'; R(cx - 12, y - 7, 24, 4, c); R(cx - 11, y - 7, 8, 1, '#fff6c0');
    for (let k = 0; k < 3; k++) { const bt = (t * 1.6 + k * 0.37) % 1; if (bt < 0.5) R(Math.round(cx - 8 + k * 7 + Math.sin(k * 5) * 2), y - 6, 2, 1, '#fff0a0'); }   // Blasen
  }
}
// Tresor: dicker Stahl mit Nieten, innen Licht; Tür schwingt zu, Zahlenschloss und Rad
function drawSafe(cx, cy, open, wheelA, stored, flash = 0) {
  const w = 84, h = 72, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
  R(x + 4, y + 6, w, h, 'rgba(0,0,0,0.4)');
  R(x - 1, y - 1, w + 2, h + 2, PAL.out); R(x, y, w, h, '#4e535c');
  R(x, y, w, 3, '#9ca2ac'); R(x, y, 2, h, '#7c828c'); R(x + w - 3, y, 3, h, '#30343a'); R(x, y + h - 3, w, 3, '#30343a');
  for (const [a, b] of [[4, 5], [w - 6, 5], [4, h - 7], [w - 6, h - 7]]) { R(x + a, y + b, 2, 2, '#c0c6d0'); R(x + a + 1, y + b + 1, 1, 1, '#2a2c30'); }
  R(x + 4, y + h, 10, 4, PAL.out); R(x + w - 14, y + h, 10, 4, PAL.out);
  // Innenraum
  const ix = x + 8, iy = y + 8, iw = w - 16, ih = h - 16;
  R(ix - 1, iy - 1, iw + 2, ih + 2, PAL.out); R(ix, iy, iw, ih, '#16181c');
  g.globalAlpha = 0.25; R(ix, iy, iw, 6, '#ffe8a0'); g.globalAlpha = 1;
  R(ix, iy + ih / 2 | 0, iw, 2, '#3a3e46');
  for (let i = 0; i < Math.min(stored, 30); i++) { const col = i % 5, row = (i / 5) | 0; drawBar(ix + 9 + col * 13, iy + ih - 6 - row * 8 + (row >= 3 ? -4 : 0), 0, i * 0.7); }
  if (stored) { g.globalAlpha = 0.12 + 0.06 * Math.sin(t * 3); R(ix, iy, iw, ih, '#ffd040'); g.globalAlpha = 1; }
  if (open < 1) {   // Tür schwingt von links zu
    const dw = Math.max(4, Math.round((iw + 4) * (1 - open))), dx = ix - 2;
    R(dx - 1, iy - 3, dw + 2, ih + 6, PAL.out); R(dx, iy - 2, dw, ih + 4, '#636872'); R(dx, iy - 2, dw, 2, '#a8aeb8'); R(dx, iy + ih, dw, 2, '#3a3e46');
    if (dw > 10) { R(dx + 3, iy + 2, dw - 6, ih - 4, '#585d66'); R(dx + 3, iy + 2, dw - 6, 1, '#7c828c'); }
    R(dx - 3, iy + 4, 4, 6, PAL.out); R(dx - 3, iy + ih - 10, 4, 6, PAL.out);   // Scharniere
    if (open === 0) {
      const wx = dx + Math.round(dw * 0.42), wy = iy + Math.round(ih / 2);
      disc(wx, wy, 13, PAL.out); disc(wx, wy, 12, '#b8bec8'); disc(wx, wy, 10, '#7c828c');
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8 + wheelA * 0.3; R(Math.round(wx + Math.cos(a) * 11), Math.round(wy + Math.sin(a) * 11), 1, 1, '#2a2c30'); }   // Skala
      for (let k = 0; k < 4; k++) { const a = wheelA + k * Math.PI / 2; line(wx, wy, Math.round(wx + Math.cos(a) * 9), Math.round(wy + Math.sin(a) * 9), PAL.out); R(Math.round(wx + Math.cos(a) * 9) - 1, Math.round(wy + Math.sin(a) * 9) - 1, 3, 3, '#d0d6e0'); }
      disc(wx, wy, 3, PAL.out); disc(wx, wy, 2, PAL.y1);
      const hx = dx + dw - 9; R(hx - 1, wy - 9, 5, 18, PAL.out); R(hx, wy - 8, 3, 16, '#c8ced8'); R(hx, wy - 8, 1, 16, '#fff');   // Griff
      // Glanz läuft über die Tür
      const sw = ((t * 0.6) % 2.2) - 0.2; if (sw < 1) { const sx = dx + Math.round(sw * dw); g.save(); g.beginPath(); g.rect(dx, iy - 2, dw, ih + 4); g.clip(); g.globalAlpha = 0.25; for (let r = 0; r < ih + 4; r++) R(sx + (r >> 1) - 10, iy - 2 + r, 4, 1, '#fff'); g.restore(); }   // nur auf der Tür
    }
  }
  if (flash > 0) { g.globalAlpha = flash * 0.5; disc(cx, cy, 60, '#ffd860'); g.globalAlpha = flash; disc(cx, cy, 30, '#fff6c0'); g.globalAlpha = 1; }   // Lichtblitz beim Zuschlagen
}
function drawFinale() {
  const F = fin, e = t - F.t0, P = finPos();
  R(0, 0, LW, LH, '#1c1408');
  for (let y = 0; y < LH; y += 8) R(0, y, LW, 1, '#2a1e10');
  { const vg = g.createRadialGradient(LW / 2, LH * 0.45, LH * 0.2, LW / 2, LH * 0.45, LH * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = vg; g.fillRect(0, 0, LW, LH); }   // dunkle Ränder
  const ts = Math.max(1, Math.min(3, Math.floor((LW - 24) / titleUnits('AUSWERTUNG'))));
  drawGameTitle(LW / 2, safeT + 14, ts, 'AUSWERTUNG');
  // Zusammenrechnung (zählt hoch)
  const pw = Math.min(LW - 16, 210), px0 = Math.round((LW - pw) / 2), py = safeT + 14 + 9 * ts + 30;
  const cnt = (v, a, d) => Math.round(v * clamp((e - a) / d, 0, 1));
  panel(px0, py, pw, 50, UI_RED);
  if (e > 0.1) { drawText('GELD', px0 + 8, py + 7, 1, '#fff'); drawText(cnt(F.money, 0.1, 0.6) + ' €', px0 + pw - 8, py + 7, 1, '#fff', PAL.out, 'right'); }
  if (e > 0.35) { drawText('UPGRADES', px0 + 8, py + 18, 1, '#fff'); drawText(cnt(F.up, 0.35, 0.8) + ' €', px0 + pw - 8, py + 18, 1, '#fff', PAL.out, 'right'); }
  if (e > 0.6) { R(px0 + 6, py + 28, pw - 12, 1, PAL.y2); drawText('GESAMT', px0 + 8, py + 33, 1, PAL.y1); drawText(cnt(F.total, 0.6, 1.2) + ' €', px0 + pw - 8, py + 33, 1, PAL.y1, PAL.out, 'right'); }
  // Portemonnaie leert sich, Münzen fliegen in den Schmelzofen
  const coinsOut = clamp(Math.floor((e - 0.8) / 0.07) + 1, 0, F.nC);
  const wx = finWx(e), fx = finFx(e);
  if (wx > -40) drawWallet(wx, P.my - (e > F.eC ? Math.round(Math.abs(Math.sin(e * 22)) * 4) : 0), 0, 1 - coinsOut / F.nC);   // huscht hüpfend nach links raus
  const melt = clamp((e - 0.8) / 2.4, 0, 1) * (e < F.eB + F.n * F.dB ? 1 : Math.max(0, 1 - (e - F.eB - F.n * F.dB) / 0.4));
  if (fx > -40) {
    for (const m of F.smoke) { g.globalAlpha = 0.5 * (1 - m.life / m.max); disc(m.x, m.y, Math.round(m.r), '#6a6058'); } g.globalAlpha = 1;
    drawCrucible(fx, P.my + 6, melt);
  }
  for (let i = 0; i < F.nC; i++) {
    const k = (e - 0.8 - i * 0.07) / 0.6; if (k < 0 || k >= 1) continue;
    const q = arc(P.wx, P.my - 14, P.cx, P.my - 6, k, 40); drawCoin(q.x, q.y, e * 14 + i);
  }
  // Barren: aus dem Ofen (glühend) auf den Haufen, dann in den Tresor
  // am Ende wandert Tresor + Text nach oben in die Bildmitte zwischen Abrechnung und Knopf
  const gs = Math.max(1, Math.min(3, Math.floor((LW - 20) / titleUnits('GLÜCKWUNSCH!')))), hs = Math.max(1, Math.min(2, Math.floor((LW - 20) / titleUnits('NEUER HIGHSCORE!'))));
  const below = F.newHS ? 52 + 9 * gs + 22 + 9 * hs + 16 : 54 + 51, gTop = P.sy - 40, gBot = P.sy + below;
  const aTop = py + 50 + 10, aBot = LH - safeB - 52, lift = Math.max(0, Math.round((gTop + gBot) / 2 - (aTop + aBot) / 2));
  const safeY = P.sy - Math.round(lift * (F.done ? ease((e - F.eEnd) / 0.9) : 0)), open = e < F.eD ? 1 : Math.max(0, 1 - (e - F.eD) / 0.35);
  if (e >= F.eP - 0.2) {
    const slide = clamp((e - F.eP + 0.2) / 0.4, 0, 1), sx = Math.round(LW / 2 + (1 - slide) * (LW / 2 + 50));
    const spin = e < F.eD + 0.35 ? 0 : Math.min(1, (e - F.eD - 0.35) / 0.6) * Math.PI * 3;
    drawSafe(sx, safeY, open, spin, F.safeHit, e > F.eD + 0.3 ? Math.max(0, 0.7 - (e - F.eD - 0.3) * 2) : 0);
  }
  for (let i = 0; i < F.n; i++) {
    const sl = pileSlot(i, F.n), e0 = F.eB + i * F.dB, j = F.n - 1 - i, e1 = F.eP + 0.5 + j * F.dS;   // oben zuerst in den Tresor
    if (e < e0) continue;
    const hot = clamp(1 - (e - e0) / 1.2, 0, 1);
    if (e < e0 + 0.45) { const q = arc(fx, P.my + 12, sl.x, sl.y, (e - e0) / 0.45, 30); drawBar(q.x, q.y, hot); }
    else if (e < e1) drawBar(sl.x, sl.y, hot, i * 0.53);
    else if (e < e1 + 0.35) { const q = arc(sl.x, sl.y, LW / 2, safeY, (e - e1) / 0.35, 22); drawBar(q.x, q.y); }
  }
  for (const p of F.sp) R(Math.round(p.x), Math.round(p.y), 1, 1, p.c);
  // Glückwunsch
  if (F.done) {
    for (const c of F.conf) R(Math.round(c.x), Math.round(c.y), 2, 2, c.c);
    if (F.newHS) {   // nur bei echtem neuen Highscore: beides in Blutschrift
      const gy = safeY + 52, bob = Math.round(Math.sin(t * 4) * 2);
      drawGameTitle(LW / 2, gy + bob, gs, 'GLÜCKWUNSCH!');
      drawGameTitle(LW / 2, gy + 9 * gs + 22, hs, 'NEUER HIGHSCORE!');
    } else {   // Rekord nicht geknackt: an derselben Stelle der alte, ungeschlagene Highscore als rote Tafel
      const l0 = 'IMMER NOCH', l1 = 'UNGESCHLAGENER HIGHSCORE:', l2 = getHigh() + ' €', hw = Math.min(LW - 8, Math.max(190, textW(l1, 1) + 16, textW(l2, 2) + 16)), hy = safeY + 54;
      panel(Math.round((LW - hw) / 2), hy, hw, 51, UI_RED);
      drawText(l0, LW / 2, hy + 7, 1, '#fff', PAL.out, 'center'); drawText(l1, LW / 2, hy + 18, 1, '#fff', PAL.out, 'center'); drawText(l2, LW / 2, hy + 31, 2, PAL.y1, PAL.out, 'center');
    }
    if (t - F.t0 - F.eEnd > 0.6) {   // Knopf ganz unten wie überall
      const lbl = 'ZUM MENÜ', bw = textW(lbl, 3) + 44, bh = 40, bx = Math.round((LW - bw) / 2), by = LH - safeB - bh - 6;
      panel(bx, by, bw, bh); drawText(lbl, LW / 2, by + 10, 3, PAL.y1, PAL.out, 'center');
      ui.fin = { x: bx - 8, y: by - 6, w: bw + 16, h: bh + 12 };
    }
  } else if (e > 1.5) drawText('TIPPEN = ÜBERSPRINGEN', LW / 2, LH - safeB - 14, 1, '#887050', PAL.out, 'center');
}
function drawCoin(x, y, spin, red = 0) {   // red 0..1: Münze läuft rot an (Kosten)
  x = Math.round(x); y = Math.round(y);
  const w = [13, 9, 4, 9][Math.floor(spin) % 4], h = 13, l = x - (w >> 1), tp = y - 6;
  const c1 = red ? mixHex(PAL.y1, '#e04848', red) : PAL.y1, c2 = red ? mixHex(PAL.y2, '#8a1010', red) : PAL.y2, hi = red ? mixHex('#fff6b0', '#ff9a8a', red) : '#fff6b0';
  R(l - 1, tp - 1, w + 2, h + 2, PAL.out);
  R(l, tp, w, h, c2); R(l, tp, w, 1, hi); R(l, tp, 1, h, c1);
  if (w >= 9) { R(l + 2, tp + 2, w - 4, h - 4, c1); R(l + 2, tp + 2, w - 4, 1, hi); R(x - 1, tp + 4, 2, 5, c2); R(x - 2, tp + 4, 4, 1, c2); R(x - 2, tp + 8, 4, 1, c2); }
}
// Schraubenschlüssel zieht eine Mutter fest: tt >= 0 dreht ruckweise, -1 = fertig
function drawWrench(cx, cy, tt) {
  cx = Math.round(cx); cy = Math.round(cy);
  const k = tt < 0 ? 1 : (tt * 2.2) % 1, sw = tt < 0 ? 1 : k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65;   // kurzer Ruck im Uhrzeigersinn, langsam zurück
  const a = -1.75 + sw * 1.5, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
  const dot = (d, o, c) => R(Math.round(cx + ca * d + nx * o), Math.round(cy + sa * d + ny * o), 2, 2, c);
  // umgedreht: das Maul sitzt am Drehpunkt, der Schaft zeigt nach außen und endet rund
  disc(cx + ca * 32, cy + sa * 32, 4, PAL.out);
  for (let d = 6; d <= 32; d += 0.5) for (const o of [-3.5, 3]) dot(d, o, PAL.out);
  for (let d = 6; d <= 32; d += 0.5) { dot(d, -2, '#eef2f6'); dot(d, -1, '#c2cad2'); dot(d, 0, '#aab2ba'); dot(d, 1, '#8a929a'); dot(d, 2, '#5e666e'); }
  disc(cx + ca * 32, cy + sa * 32, 3, '#aab2ba');
  for (let d = 12; d <= 26; d += 0.5) dot(d, 0, '#6e767e');   // eingeprägte Rille
  disc(cx, cy, 8, PAL.out); disc(cx, cy, 7, '#aab2ba'); disc(cx - 1, cy - 1, 5, '#c8d0d8');
  for (let d = -1; d <= 10; d += 0.5) for (let o = -2.5; o <= 2; o += 0.5) R(Math.round(cx - ca * d + nx * o), Math.round(cy - sa * d + ny * o), 2, 2, '#2a1c10');   // Maulöffnung
  if (tt >= 0 && sw > 0.85) for (let q = 0; q < 4; q++) { const b = q * 1.57 + tt * 9; R(Math.round(cx + Math.cos(b) * 15), Math.round(cy + Math.sin(b) * 15), 2, 2, '#fff6b0'); }   // Funken beim Festziehen
}
// verlorener Hänger: schräg von oben (isometrisch), das rote Kreuz wird Strich für Strich draufgemalt
function drawLostTrailer(cx, cy, age = 9) {
  cx = Math.round(cx); cy = Math.round(cy);
  const w = 30, h = 14, d = 9, x0 = cx - 20, y0 = cy - 2;
  // Räder hinten, dann Umriss
  disc(x0 + w + 4, y0 + h - 4, 4, PAL.out); disc(x0 + w + 4, y0 + h - 4, 2, '#3a4048');
  for (let k = 0; k <= d; k++) { R(x0 + k - 1, y0 - k - 1, w + 2, 3, PAL.out); R(x0 + w - 1 + k, y0 - k - 1, 2, h + 2, PAL.out); }
  R(x0 - 1, y0 - 1, w + 2, h + 2, PAL.out);
  // Seitenwand rechts (dunkel), Ladung oben (Korn), Vorderwand
  for (let k = 1; k <= d; k++) { R(x0 + w - 1 + k, y0 - k, 1, h, k % 3 ? '#6a4420' : '#4a2e14'); }
  for (let k = 1; k <= d; k++) { R(x0 + k, y0 - k, w, 1, k === d ? '#8a5a2a' : (k & 1 ? PAL.grain : PAL.grainHi)); R(x0 + k, y0 - k, 1, 1, '#c08a4a'); }
  R(x0, y0, w, h, '#8a5a2a'); R(x0, y0, w, 2, '#c08a4a'); R(x0, y0 + h - 2, w, 2, '#5a3a18');
  for (let x = 6; x < w; x += 6) R(x0 + x, y0 + 2, 1, h - 4, '#5a3a18');
  // Deichsel und Vorderräder
  for (let k = 0; k < 8; k++) R(x0 - 2 - k, y0 + h - 3 + (k >> 1), 2, 2, PAL.out);
  for (const x of [6, 22]) { disc(x0 + x, y0 + h + 2, 5, PAL.out); disc(x0 + x, y0 + h + 2, 3, '#3a4048'); disc(x0 + x, y0 + h + 2, 1, '#aab2ba'); }
  // Kreuz: erst der eine, dann der andere Strich
  const p1 = clamp((age - 0.3) / 0.14, 0, 1), p2 = clamp((age - 0.5) / 0.14, 0, 1), X0 = cx - 17, X1 = cx + 19, Y0 = cy - 14, Y1 = cy + 17;
  const stroke = (ax, ay, bx, by, p) => { const n = Math.round(40 * p); for (let k = 0; k < n; k++) { const x = Math.round(ax + (bx - ax) * k / 40), y = Math.round(ay + (by - ay) * k / 40); R(x - 2, y - 2, 5, 5, PAL.out); }
    for (let k = 0; k < n; k++) { const x = Math.round(ax + (bx - ax) * k / 40), y = Math.round(ay + (by - ay) * k / 40); R(x - 1, y - 1, 3, 3, PAL.redHi); R(x - 1, y - 1, 2, 1, '#ff9a8a'); } };
  stroke(X0, Y0, X1, Y1, p1); stroke(X1, Y0, X0, Y1, p2);
}
const WTILT = 2.05;   // so weit kippt das Portemonnaie beim Bezahlen
function drawWallet(cx, cy, bump, fill) {
  const w = 56 + Math.round(bump * 4), h = 34 - Math.round(bump * 3);
  const x = Math.round(cx - w / 2), y = Math.round(cy - 12 + bump * 3);
  // Öffnung mit Münzen darin
  R(x + 3, y - 7, w - 6, 9, PAL.out); R(x + 4, y - 6, w - 8, 7, '#2a140a');
  const fh = Math.round(6 * fill);
  if (fh > 0) { R(x + 5, y + 1 - fh, w - 10, fh, PAL.y2); for (let i = x + 6; i < x + w - 7; i += 5) R(i, y + 1 - fh, 3, 1, '#fff6b0'); }
  // Leder
  R(x, y, w, h, PAL.out); R(x + 1, y + 1, w - 2, h - 2, '#8a4a20');
  R(x + 1, y + 1, w - 2, 2, '#b46c32'); R(x + 1, y + h - 3, w - 2, 2, '#5e3014'); R(x + 1, y + 1, 2, h - 2, '#a05a28');
  for (let i = x + 5; i < x + w - 5; i += 4) { R(i, y + 4, 2, 1, '#d8a060'); R(i, y + h - 6, 2, 1, '#d8a060'); }
  // Verschluss
  const my = y + Math.round(h / 2) - 4;
  R(cx - 7, my - 1, 14, 10, PAL.out); R(cx - 6, my, 12, 8, PAL.y2); R(cx - 6, my, 12, 2, PAL.y1); R(cx - 1, my + 3, 2, 2, '#fff6b0');
}
function drawPay() {
  R(0, 0, LW, LH, '#2a1c10');
  for (let y = 0; y < LH; y += 8) R(0, y, LW, 1, '#3a2818');
  const P = pay, w = walletPos();
  let y = safeT + 12;
  { const zs = Math.max(2, Math.min(4, Math.floor((LW - 24) / titleUnits('ZAHLTAG')))); drawGameTitle(LW / 2, Math.round(Math.max(safeT + 30, LH * 0.13)) - 4, zs, 'ZAHLTAG'); }   // in der blutigen Titel-Schrift
  // Kontostand groß unter dem Portemonnaie
  const zb = 0, big = P.pop > 0.5 ? 5 : 4, col = P.red > 0.2 ? PAL.redHi : P.pop > 0.2 ? '#fff6b0' : PAL.y1, ky = w.y + 40 + zb;
  const txt = Math.floor(P.shown) + ' €', sc = Math.min(big, Math.max(2, Math.floor((LW - 12) / (textW(txt, 1) + 1))));
  drawText(txt, LW / 2, ky - (sc - 4) * 3, sc, col, PAL.y3, 'center');
  // Münzen hinter der Vorderseite, dann Portemonnaie
  for (const c of P.coins) drawCoin(c.x, c.y, c.spin);
  if (P.tilt > 0) { const e = P.tilt * P.tilt * (3 - 2 * P.tilt); g.save(); g.translate(w.x, w.y); g.rotate(e * WTILT); drawWallet(0, 0, P.bump, 1); g.restore(); }   // gekippt: Münzen fallen raus
  else if (P.zoom > 0) { const z = 1; g.save(); g.translate(w.x, w.y); g.scale(z, z); drawWallet(0, 0, P.bump, 1); g.restore(); }   // zum Schluss wieder an alter Stelle, gleiche Größe
  else drawWallet(w.x, w.y, P.bump, P.n ? P.landed / P.n : 0);
  for (const c of P.out || []) drawCoin(c.x, c.y, c.spin, Math.min(1, c.t * 2));   // verlorene Münzen laufen rot an
  if (P.phase === 2) {   // immer nur ein Kosten-Posten: großes Symbol, Blutschrift, Betrag
    const c = P.costs[P.idx], age = t - c.t0, y0 = w.y + 106, sk = Math.max(0, 1 - age / 0.16), sz = 1 + sk * sk * 2.2;   // knallt wie ein Stempel aufs Bild
    g.save(); g.translate(LW / 2, y0 + 50); g.scale(sz, sz); g.translate(-LW / 2, -(y0 + 50)); g.globalAlpha = 1 - sk * 0.6;
    if (c.icon === 'h') drawLostTrailer(LW / 2, y0 + 12, age); else drawWrench(LW / 2, y0 + 12, c.out < c.n ? age : -1);
    const ls = c.label.split('|'), sc = Math.max(1, Math.min(2, ...ls.map(l => Math.floor((LW - 16) / titleUnits(l)))));
    let ly = y0 + 44; for (const l of ls) { drawGameTitle(LW / 2, ly, sc, l, false); ly += 9 * sc + 6; }
    drawText('-' + Math.floor(c.eur * c.out / c.n) + ' €', LW / 2, ly + 6, 3, PAL.redHi, '#6a0c0c', 'center');   // dunkelrot hinterlegt wie der Kontostand
    g.restore();
    if (age > 0.16 && age < 0.34) { const r = Math.round((age - 0.16) * 260); g.fillStyle = 'rgba(255,220,180,' + (0.5 * (1 - (age - 0.16) / 0.18)).toFixed(2) + ')'; g.fillRect(LW / 2 - r * 2, y0 + 50 - 1, r * 4, 2); }   // Staubstoß beim Aufschlag
  }
  for (const k of P.sparks) R(Math.round(k.x), Math.round(k.y), k.life > 0.3 ? 2 : 1, k.life > 0.3 ? 2 : 1, k.col);
}
function drawWeekend() {
  R(0, 0, LW, LH, '#1c1408');
  for (let y = 0; y < LH; y += 8) R(0, y, LW, 1, '#2a1e10');
  const pw = Math.min(LW - 16, 200), ph = 58, x = Math.round((LW - pw) / 2);
  let y = Math.round(Math.max(safeT + 30, LH * 0.22));
  { const wk = 'WOCHE ' + (save.week - 1), fit = (str, mx) => Math.max(1, Math.min(mx, Math.floor((LW - 24) / titleUnits(str))));   // Blutschrift wie im Titel
    const s1 = fit(wk, 2), s2 = fit('GESCHAFFT!', 4);
    drawGameTitle(LW / 2, y - 10, s1, wk);
    drawGameTitle(LW / 2, y - 10 + 9 * s1 + 14, s2, 'GESCHAFFT!');
    y += 9 * s1 + 9 * s2 + 40; }
  panel(x, y, pw, ph);
  const mt = save.money + ' €', ms = clamp(Math.floor((pw - 16) / textW(mt, 1)), 2, 4);
  drawText(mt, LW / 2, y + Math.round((ph - 7 * ms) / 2), ms, PAL.y1, PAL.y3, 'center');
  // großer Weiter-Knopf weiter unten
  const lbl = 'WEITER', bw = textW(lbl, 3) + 44, bh = 40, bx = Math.round((LW - bw) / 2);
  const by = LH - safeB - bh - 6;   // ganz unten wie beim Händler
  panel(bx, by, bw, bh);
  drawText(lbl, LW / 2, by + 10, 3, PAL.y1, PAL.out, 'center');
  ui.cont = { x: bx - 10, y: by - 10, w: bw + 20, h: bh + 20 };
}
// ---------- Händler: Wand mit Upgrade-Tafeln ----------
const TIER = [
  { c: '#8c8478', hi: '#c4bcac', dk: '#5a544c' },   // Stufe 0: altes Eisen
  { c: '#3fae49', hi: '#8ee88a', dk: '#22702a' },   // 1: grün
  { c: '#3c82dc', hi: '#94c6ff', dk: '#22508e' },   // 2: blau
  { c: '#a050d8', hi: '#dca4ff', dk: '#60308a' },   // 3: lila
  { c: '#f0c030', hi: '#fff4a8', dk: '#9a6a10' }    // 4: gold
];
function ob(x, y, w, h, c) { x = Math.round(x); y = Math.round(y); R(x - 1, y - 1, w + 2, h + 2, PAL.out); R(x, y, w, h, c); }
function disc(cx, cy, r, c) { for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy + r * 0.8))); R(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1, c); } }
function line(x0, y0, x1, y1, c) { const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let k = 0; k <= n; k++) R(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), 1, 1, c); }
function drawUpIcon(id, cx, cy, lv, bg) {
  const T = TIER[lv]; cx = Math.round(cx); cy = Math.round(cy);
  if (id === 'feld') {
    const s = 10 + lv * 7, x = cx - (s >> 1), y = cy - (s >> 1);
    ob(x, y, s, s, '#6a4424');
    for (let r = y + 1, row = 0; r < y + s - 1; r += 3, row++) {
      R(x + 1, r, s - 2, 2, PAL.grain); R(x + 1, r, s - 2, 1, PAL.grainHi);
      const bx = Math.round(((t * 14 + row * 2) % (s + 6)) - 4);           // Wind fährt durchs Korn
      const b0 = Math.max(0, bx), b1 = Math.min(s - 2, bx + 4);
      if (b1 > b0) R(x + 1 + b0, r, b1 - b0, 1, '#fff6c0');
    }
    R(x - 3, y - 3, s + 6, 1, T.c); R(x - 3, y + s + 2, s + 6, 1, T.c); R(x - 3, y - 3, 1, s + 6, T.c); R(x + s + 2, y - 3, 1, s + 6, T.c);
    [[x - 4, y - 4], [x + s + 1, y - 4], [x + s + 1, y + s + 1], [x - 4, y + s + 1]].forEach(([qx, qy], k) => { R(qx, qy, 3, 3, PAL.out); R(qx, qy, 2, 2, Math.floor(t * 4) % 4 === k ? '#fff' : T.hi); });
  } else if (id === 'tempo') {
    const r = 13 + lv * 2;
    disc(cx, cy, r + 1, PAL.out); disc(cx, cy, r, T.c); disc(cx, cy, r - 2, '#1e2226');
    for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.75 + k * 1.5 / 8); R(Math.round(cx + Math.cos(a) * (r - 4)), Math.round(cy + Math.sin(a) * (r - 4)), 1, 1, k >= 6 ? PAL.redHi : '#ddd'); }
    const na = Math.PI * (0.75 + 1.5 * (0.12 + lv * 0.2)) + Math.sin(t * 9) * 0.05;
    for (let d = 0; d < r - 3; d++) R(Math.round(cx + Math.cos(na) * d), Math.round(cy + Math.sin(na) * d), 1, 1, PAL.redHi);
    ob(cx - 1, cy - 1, 3, 3, T.hi);
  } else if (id === 'maehwerk') {
    const w = 28 + lv * 7, x = cx - (w >> 1) + (Math.floor(t * 12) % 2), sh = (t * 8 | 0) % 3;
    ob(x + 3, cy - 10, w - 6, 6, T.dk);
    for (let k = sh; k < w - 7; k += 3) R(x + 4 + k, cy - 9, 1, 4, T.hi);
    ob(x, cy - 2, w, 7, T.c); R(x, cy - 2, w, 1, T.hi); R(x + 1, cy + 2, w - 2, 1, T.dk);
    for (let k = 0; k < w; k += 3) { R(x + k, cy + 6, 2, 3, PAL.out); R(x + k, cy + 6, 1, 2, PAL.metal); }
  } else if (id === 'haenger') {
    const n = 1 + lv, tw = n > 3 ? 10 : n > 2 ? 13 : 15, gap = 2, W = n * tw + (n - 1) * gap, x = cx - (W >> 1);
    for (let k = 0; k < n; k++) {
      const tx = x + k * (tw + gap), b = Math.sin(t * 7 - k * 0.9) > 0.55 ? -1 : 0, wf = Math.floor(t * 8) % 2;
      if (k) R(tx - gap, cy, gap, 1, PAL.out);
      ob(tx + 1, cy - 7 + b, tw - 2, 3, PAL.grain); R(tx + 1, cy - 7 + b, tw - 2, 1, PAL.grainHi);
      ob(tx, cy - 4 + b, tw, 8, T.c); R(tx, cy - 4 + b, tw, 1, T.hi); R(tx, cy + 1 + b, tw, 1, T.dk);
      for (const wx of [tx + 1, tx + tw - 4]) { R(wx, cy + 4, 3, 3, PAL.tire); R(wx + (wf ? 0 : 2), cy + 4 + (wf ? 0 : 2), 1, 1, PAL.metal); }
    }
  } else if (id === 'tank') {
    // wie die Tank-Anzeige beim Ernten, aber in der Stufenfarbe; je Stufe größer und voller
    const r = 11 + lv, ext = 3 + lv, y0 = cy + 3, level = 0.2 + 0.8 * lv / MAXLV;
    const fillY = y0 + (r - 2) - level * (2 * (r - 2) + 1);
    for (let k = 0; k < 4; k++) { const ph = (t * 1.6 + k / 4) % 1; R(cx - 1 + (k % 2) * 2, Math.round(y0 - r - 9 + ph * 10), 1, 2, k % 2 ? T.hi : T.c); }   // es rieselt rein
    for (let y = -r; y <= r; y++) for (let x = -r - ext; x <= r + ext; x++) {
      const d = Math.hypot(Math.max(0, Math.abs(x) - ext), y);
      if (d > r + 0.4) continue;
      const py = y0 + y, wave = Math.round(Math.sin(t * 4 + x * 0.5) * 0.6);
      let c;
      if (d > r - 0.6) c = PAL.out;
      else if (d > r - 2) c = PAL.white;
      else if (py > fillY + wave) c = py - fillY - wave < 1.5 ? T.hi : ((x + py) % 5 === 0 ? T.hi : (y > r * 0.5 ? T.dk : T.c));
      else c = '#1e2226';
      R(cx + x, py, 1, 1, c);
    }
    for (let a = 3.5; a < 4.4; a += 0.08) R(Math.round(cx - ext + Math.cos(a) * (r - 4)), Math.round(y0 + Math.sin(a) * (r - 4)), 1, 1, 'rgba(255,255,255,0.55)');   // Glanz
    R(cx - ext, y0 - r + 4, ext * 2, 1, 'rgba(255,255,255,0.35)');
  } else if (id === 'grubber') {
    const n = 2 + lv, w = n * 8 + 4, x = cx - (w >> 1);
    ob(cx - 2, cy - 12, 4, 5, T.dk);
    ob(x, cy - 7, w, 4, T.c); R(x, cy - 7, w, 1, T.hi);
    for (let k = 0; k < n; k++) {
      const sx = x + 3 + k * 8, sp = Math.round(Math.sin(t * 9 + k * 1.3));
      R(sx, cy - 3, 2, 6, PAL.out); R(sx, cy - 3, 1, 6, T.dk);
      for (let j = 0; j < 4; j++) { const jx = sx + j - 1 + (j > 1 ? sp : 0); R(jx, cy + 3 + j, 3, 1, PAL.out); R(jx, cy + 3 + j, 2, 1, j > 2 ? '#fff' : PAL.metal); }
      const ph = (t * 2 + k * 0.37) % 1; if (ph < 0.6) R(sx + 4 + Math.round(ph * 4), cy + 6 - Math.round(Math.sin(ph / 0.6 * Math.PI) * 4), 1, 1, '#8a6a40');
    }
  } else if (id === 'samen') {
    const n = 1 + lv, W = n * 9 - 2, x = cx - (W >> 1);
    for (let k = 0; k < n; k++) drawSprout(x + k * 9 + Math.round(Math.sin(t * 3 + k * 1.1) * 0.8), cy - 6 - (k % 2) - (Math.sin(t * 3 + k * 1.1 + 1.5) > 0.7 ? 1 : 0));
    ob(x - 3, cy + 3, W + 6, 7, T.c); R(x - 3, cy + 3, W + 6, 1, T.hi); R(x - 2, cy + 4, W + 4, 2, '#6a4424'); R(x - 3, cy + 8, W + 6, 1, T.dk);
  } else if (id === 'spur') {
    const r = 13 + lv * 2, rot = Math.sin(t * 2.2) * 0.35 * (1 - lv / 4.5);
    disc(cx, cy, r + 1, PAL.out); disc(cx, cy, r, T.c); disc(cx, cy, r - 3, PAL.out); disc(cx, cy, r - 4, bg);
    for (const a0 of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) {
      const a = a0 + rot;
      for (let d = 2; d < r - 2; d++) { const qx = Math.round(cx + Math.cos(a) * d), qy = Math.round(cy + Math.sin(a) * d); R(qx - 1, qy - 1, 3, 3, PAL.out); }
      for (let d = 2; d < r - 2; d++) R(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 2, 2, T.dk);
    }
    disc(cx, cy, 3, PAL.out); disc(cx, cy, 2, T.hi);
    for (let k = -3; k <= 3; k++) R(Math.round(cx + k * r / 5), Math.round(cy - Math.sqrt(Math.max(0, r * r - (k * r / 5) ** 2)) + 1), 1, 1, T.hi);
  } else if (id === 'ballen') {
    const n = 1 + lv, tw = 12, gap = 3, W = n * tw + (n - 1) * gap, x0 = cx - (W >> 1);
    for (let k = 0; k < n; k++) {
      const tx = x0 + k * (tw + gap), b = Math.sin(t * 6 - k) > 0.6 ? -1 : 0;
      ob(tx, cy - 2 + b, tw, 8, T.c); R(tx, cy - 2 + b, tw, 1, T.hi);
      for (let j = 0; j < 2; j++) { ob(tx + 1 + j * 5, cy - 8 + b, 6, 6, '#e8c860'); R(tx + 2 + j * 5, cy - 7 + b, 4, 1, '#fff0a0'); }
      R(tx + 1, cy + 6, 3, 3, PAL.tire); R(tx + tw - 4, cy + 6, 3, 3, PAL.tire);
    }
  } else if (id === 'brecher' && lv > 0) {   // Sägeblatt wie beim Ernten: 4 gebogene Klingen pro Stufe
    const n = 4 * lv;
    sawPix(cx, cy + 1, 10 + lv, 5 + (lv >> 1), n, n, t * 0.9, [T.hi, '#ffffff', '#e8ecef', PAL.metal, T.dk, T.c]);
  } else if (id === 'brecher') {   // Stufe 0: drei verschieden große Steine
    const sizes = [1, 3, 2], HW = [0, 4, 6, 9], HH = [0, 3, 5, 7], gap = -2;   // versetzt, leicht überlappend
    let x = cx - ((sizes.reduce((m, z) => m + HW[z] * 2, 0) + gap * (sizes.length - 1)) >> 1);
    sizes.forEach((z, k) => {
      const sx = x + HW[z], sy = cy + 5 - HH[z] + (sizes.length > 1 ? (k & 1 ? -4 : 3) : 0), ph = (t * 0.7 + k * 0.29) % 1;
      x += HW[z] * 2 + gap;
      if (lv === 0 || ph < 0.5) {
        stonePix(sx, sy, z);
        if (lv > 0 && ph > 0.32) for (let j = -HH[z] + 1; j < HH[z]; j++) R(sx + ((j & 2) ? 0 : -1), sy + j, 1, 1, PAL.out);   // Riss
      } else if (ph < 0.9) {   // zerbrochen: kleinere Brocken fliegen auseinander, Krümel
        const d = Math.round((ph - 0.5) * 12);
        if (z > 1) { stonePix(sx - d - 2, sy + 1, z - 1); stonePix(sx + d + 2, sy + 1, z - 1); }
        for (let j = 0; j < 5; j++) R(sx + Math.round(Math.cos(j * 1.3) * (d + 2) * 1.3), sy + HH[z] - 1 - Math.round(Math.abs(Math.sin(j * 1.3)) * (6 - d * 0.4)), 1, 1, j & 1 ? PAL.stoneHi : PAL.stone);
      }
    });
  } else if (id === 'wecker') {
    const r = 8 + lv * 2, ring = lv >= 1 && Math.floor(t * 10) % 2, sh = ring ? (Math.floor(t * 20) % 2 ? 1 : -1) : 0, x = cx + sh, y = cy + 2;
    for (const sd of [-1, 1]) { const bx = Math.round(x + sd * r * 0.62), by = Math.round(y - r * 0.82); disc(bx, by, Math.round(r * 0.38) + 1, PAL.out); disc(bx, by, Math.round(r * 0.38), T.hi); }
    R(x - Math.round(r * 0.6), y + r - 1, 3, 4, PAL.out); R(x + Math.round(r * 0.6) - 3, y + r - 1, 3, 4, PAL.out);
    disc(x, y, r + 1, PAL.out); disc(x, y, r, T.c); disc(x, y, r - 2, '#f4ecd8');
    for (let k = 0; k < 12; k += 3) { const a = k / 12 * Math.PI * 2; R(Math.round(x + Math.cos(a) * (r - 4)), Math.round(y + Math.sin(a) * (r - 4)), 1, 1, PAL.out); }
    const hr = [-Math.PI / 2 + 0.5, -Math.PI / 2 - 0.9, -Math.PI / 2 - 1.6, -Math.PI / 2 - 2.0, -Math.PI / 2 - 2.36][lv];   // frühere Uhrzeit je Stufe
    for (let d = 0; d < r - 5; d++) R(Math.round(x + Math.cos(hr) * d), Math.round(y + Math.sin(hr) * d), 1, 1, PAL.out);
    const sa = -Math.PI / 2 + Math.floor(t * 4) / 4 * (Math.PI / 6);
    for (let d = 0; d < r - 3; d++) R(Math.round(x + Math.cos(sa) * d), Math.round(y + Math.sin(sa) * d), 1, 1, '#c03030');
    R(x - 1, y - 1, 2, 2, PAL.out);
    if (ring) for (const sd of [-1, 1]) { R(Math.round(x + sd * (r + 4)), y - r, 1, 3, '#fff'); R(Math.round(x + sd * (r + 6)), y - r + 4, 1, 2, '#fff'); }
  } else if (id === 'panzer') {   // wie im Liefermodus: wütende Flamme mit Gesicht, in der Stufenfarbe
    drawRageFlame(cx - 14, cy - 21, 4, [T.c, T.hi, '#fff']);
    drawRageFace(cx, cy - 21);
  }
  // höchste Stufe funkelt
  if (lv >= 4) for (let k = 0; k < 3; k++) {
    const ph = (t * 1.3 + k / 3) % 1; if (ph > 0.35) continue;
    const a = hash(k, Math.floor(t * 1.3 + k / 3)) * 6.283, d = 16 + k * 3, sx = Math.round(cx + Math.cos(a) * d), sy = Math.round(cy + Math.sin(a) * d * 0.8);
    R(sx - 2, sy, 5, 1, T.c); R(sx, sy - 2, 1, 5, T.c); R(sx - 1, sy, 3, 1, T.hi); R(sx, sy - 1, 1, 3, T.hi);   // Glitzer in der Upgrade-Farbe
  }
}
function drawPlaque(u, i, x, y, w, h) {
  if (u.empty) {   // leere Tafel
    const nx = x + (w >> 1), px0 = x + 3, py0 = y + 9, pw = w - 6, ph = h - 11;
    line(nx, y + 2, px0 + 6, py0, '#c8b890'); line(nx, y + 2, px0 + pw - 7, py0, '#c8b890');
    R(nx - 1, y + 1, 3, 3, PAL.out); R(nx - 1, y + 1, 2, 2, PAL.metal);
    R(px0 + 3, py0 + 3, pw, ph, 'rgba(0,0,0,0.3)');
    ob(px0, py0, pw, ph, TIER[0].c); R(px0, py0, pw, 1, TIER[0].hi); R(px0 + 2, py0 + 2, pw - 4, ph - 4, '#2c1c10');
    // Schild: AUSVERKAUFT (passt es nicht in eine Zeile, zweizeilig)
    const cy = py0 + (ph >> 1), one = textW('AUSVERKAUFT', 1) <= pw - 8;
    if (one) drawText('AUSVERKAUFT', nx, cy - 3, 1, '#e05a40', PAL.out, 'center');
    else { drawText('AUS-', nx, cy - 8, 1, '#e05a40', PAL.out, 'center'); drawText('VERKAUFT', nx, cy + 2, 1, '#e05a40', PAL.out, 'center'); }
    return;
  }
  const lv = save.up[u.id], T = TIER[lv], max = lv >= umax(u), cost = max ? 0 : COST[lv], afford = !max && save.money >= cost;
  const fl = ui.flash && ui.flash.i === i && t - ui.flash.t < 0.45 ? ui.flash : null;   // (undo: rotes Wackeln)
  const sw = fl && fl.ok ? Math.round(Math.sin((t - fl.t) * 30) * 3 * (1 - (t - fl.t) / 0.45)) : fl ? Math.round(Math.sin((t - fl.t) * 60) * 2) : 0;
  const nx = x + (w >> 1), bg = '#2c1c10', px0 = x + 3 + sw, py0 = y + 9, pw = w - 6, ph = h - 11;
  // Nagel und Schnur
  line(nx, y + 2, px0 + 6, py0, '#c8b890'); line(nx, y + 2, px0 + pw - 7, py0, '#c8b890');
  R(nx - 1, y + 1, 3, 3, PAL.out); R(nx - 1, y + 1, 2, 2, PAL.metal);
  // Tafel mit Rahmen in Stufenfarbe
  R(px0 + 3, py0 + 3, pw, ph, 'rgba(0,0,0,0.3)');
  ob(px0, py0, pw, ph, T.c); R(px0, py0, pw, 1, T.hi); R(px0 + 2, py0 + 2, pw - 4, ph - 4, bg);
  if (lv >= 4) { R(px0 + 2, py0 + 2, pw - 4, 1, 'rgba(255,240,160,0.25)'); }
  drawText(u.short, nx + sw, py0 + 4, 1, '#fff', PAL.out, 'center');
  drawUpIcon(u.id, nx + sw, Math.round(py0 + 14 + (ph - 34) / 2), lv, bg);
  // Stufen
  const by = py0 + ph - 19;
  for (let k = 0; k < umax(u); k++) { const bx = nx + sw - 14 + k * 7; R(bx, by, 6, 6, PAL.out); R(bx + 1, by + 1, 4, 4, k < lv ? TIER[k + 1].c : '#4a3a2a'); if (k < lv) R(bx + 1, by + 1, 4, 1, TIER[k + 1].hi); }
  drawText(max ? 'MAX' : cost + ' €', nx + sw, py0 + ph - 11, 1, max ? TIER[4].hi : afford ? PAL.y1 : '#c06050', PAL.out, 'center');
  if (fl) R(px0 + 2, py0 + 2, pw - 4, ph - 4, fl.ok ? 'rgba(255,255,255,0.3)' : 'rgba(255,60,40,0.3)');
}
function drawMerchantBig(mx, my) {
  mx = Math.round(mx); my = Math.round(my);
  const S = (x, y, w, h, c) => R(mx + x * 2, my + y * 2, w * 2, h * 2, c);
  const zk = clamp(((save.week || 1) - 1) / 9, 0, 1);   // Woche 1 ganz normal, dann jede Woche ein Stück mehr Zombie, Woche 10 komplett verfault
  const skin = mixHex(PAL.skin, '#7a9a60', Math.min(1, zk * 1.2)), skinHi = mixHex('#f8d8b0', '#9ab080', Math.min(1, zk * 1.2)), shirt = mixHex('#f0f0e0', '#a8a090', zk), apron = mixHex('#3a8a4a', '#3a4a30', zk);
  const happy = ui.flash && ui.flash.ok && t - ui.flash.t < 0.8;
  const wave = Math.round(Math.sin(t * 3) * 1.5);
  // Arme
  const wv = zk > 0.5 ? Math.round(Math.sin(t * 1.3) * 1) : wave;   // Zombie: schlaffer Arm statt Winken
  S(-12, -1 + (happy ? -4 : 0), 4, 10, PAL.out); S(-11, 0 + (happy ? -4 : 0), 2, 8, shirt); S(-11, -1 + (happy ? -4 : 0), 2, 2, skin);
  if (zk < 0.85) { S(9, -4 + wv, 4, 10, PAL.out); S(10, -3 + wv, 2, 8, shirt); S(10, -5 + wv, 2, 3, skin); S(9, -6 + wv, 4, 2, PAL.out); }
  else { S(9, 0, 4, 6, PAL.out); S(10, 1, 2, 4, shirt); S(10, 5, 2, 1, '#8a1010'); S(10, 6, 1, 2, '#d8d0b8'); }   // Arm ab, Knochen schaut raus
  // Körper
  S(-9, -2, 19, 20, PAL.out); S(-8, -1, 17, 19, shirt); S(-6, 2, 13, 16, apron); S(-5, 3, 11, 1, mixHex('#5cc24e', '#5a6a40', zk));
  if (zk > 0.15) { S(-4, 5, 3, 2, '#8a1010'); S(-3, 7, 1, 3, '#6a0c0c'); }                                       // Blut auf der Schürze
  if (zk > 0.45) { S(2, 9, 4, 3, '#6a0c0c'); S(-7, 0, 2, 2, '#4a4038'); S(6, 12, 2, 2, '#4a4038'); }             // Löcher, mehr Blut
  if (zk > 0.75) { S(0, 3, 4, 5, '#5a1010'); for (let k = 0; k < 3; k++) S(0, 3 + k * 2, 4, 1, '#d8d0b8'); }      // Rippen
  // Kopf
  S(-6, -14, 13, 13, PAL.out); S(-5, -13, 11, 11, skin); S(-5, -13, 11, 1, skinHi);
  S(-6, -16, 13, 4, PAL.out); S(-5, -15, 11, 3, mixHex('#3a6a3a', '#3a3a2a', zk)); S(-8, -13, 17, 2, mixHex('#2a5a2a', '#2a2a20', zk));
  if (zk > 0.3) { S(2, -12, 3, 2, '#6a7a50'); S(-5, -7, 2, 3, '#5a6a40'); }                                     // Flecken
  if (zk > 0.6) { S(3, -12, 2, 2, '#8a1010'); S(-5, -13, 2, 2, '#d8d0b8'); }                                     // Wunde, Schädel
  const blink = t % 3.5 > 0.12 || zk > 0.4;
  if (zk > 0.35) { S(-3, -9, 1, 2, '#ff2020'); if (zk > 0.65) S(3, -9, 2, 2, '#1a0a0a'); else S(3, -9, 1, 2, '#ff2020'); }   // rote Augen, eins fehlt
  else if (blink) { S(-3, -9, 1, 2, PAL.out); S(3, -9, 1, 2, PAL.out); } else { S(-3, -8, 1, 1, PAL.out); S(3, -8, 1, 1, PAL.out); }
  S(-3, -6, 7, 2, mixHex('#6a4020', '#3a3020', zk));
  if (zk > 0.5) { S(-2, -4, 5, 3, '#2a0808'); S(-2, -4, 1, 1, '#e8e0c8'); S(1, -4, 1, 1, '#e8e0c8'); S(2, -2, 1, 2, '#8a1010'); }   // Kiefer hängt
  else if (happy) { S(-2, -4, 5, 2, '#a04030'); S(-1, -4, 3, 1, '#fff'); } else S(-1, -4, 3, 1, '#a04030');
  if (zk > 0.4) for (let k = 0; k < 3 + Math.round(zk * 3); k++) {   // Fliegen
    const a = t * (3 + k) + k * 2.1, fx = Math.round(mx + Math.cos(a) * (18 + k * 3)), fy = Math.round(my - 22 + Math.sin(a * 1.3) * (10 + k * 2));
    R(fx, fy, 1, 1, '#101010'); if (Math.floor(t * 20 + k) % 2) R(fx - 1, fy - 1, 1, 1, 'rgba(255,255,255,0.6)');
  }
}
function drawShop() {
  R(0, 0, LW, LH, '#2a1c10');
  const btnH = 40, btnY = LH - safeB - btnH - 6, ctrY = btnY - 24, wallY = safeT + 22;
  // Bretterwand
  R(0, wallY, LW, ctrY - wallY, '#7a4e2a');
  for (let y = wallY, row = 0; y < ctrY; y += 9, row++) {
    R(0, y, LW, 1, '#5a3618'); R(0, y + 1, LW, 1, '#8a5c34');
    for (let x = (row % 2) * 37 + 12; x < LW; x += 74) R(x, y + 1, 1, 8, '#5a3618');
  }
  R(0, wallY, LW, 4, PAL.woodDk); R(0, wallY + 4, LW, 1, PAL.out);
  // Kopfzeile
  drawText('HÄNDLER', 6, safeT + 4, 2, PAL.y1, PAL.out);
  drawText(save.money + ' €', LW - 6, safeT + 4, 2, PAL.y1, PAL.out, 'right');
  // Upgrade-Tafeln an der Wand (3 x 3)
  const nr = Math.ceil(UPG.length / 3), cw = (LW - 8) / 3, gy0 = wallY + 8, gy1 = ctrY - 44, chh = Math.min(100, Math.floor((gy1 - gy0) / nr));
  ui.rows = [];
  UPG.forEach((u, i) => {
    const row = (i / 3) | 0, inRow = Math.min(3, UPG.length - row * 3), col = i % 3 + (3 - inRow) / 2;
    const x = Math.round(4 + col * cw), y = gy0 + row * chh, w = Math.round(4 + (col + 1) * cw) - x;
    drawPlaque(u, i, x, y, w, chh);
    ui.rows.push({ x, y, w, h: chh, i });
  });
  // Händler hinter der Theke
  drawMerchantBig(LW / 2, ctrY - 8);
  R(0, ctrY, LW, 2, PAL.out); R(0, ctrY + 2, LW, 14, PAL.wood); R(0, ctrY + 2, LW, 2, PAL.woodHi);
  for (let x = 10; x < LW; x += 22) R(x, ctrY + 5, 1, 11, PAL.woodDk);
  R(0, ctrY + 16, LW, 2, PAL.out); R(0, ctrY + 18, LW, LH - ctrY - 18, '#2a1c10');
  // Kasse auf der Theke
  const kx = Math.round(LW / 2 + 36); ob(kx, ctrY - 9, 16, 9, '#4a4e54'); R(kx, ctrY - 9, 16, 2, PAL.metal); R(kx + 3, ctrY - 6, 10, 2, '#9fe08a');
  for (let k = 0; k < 3; k++) { ob(LW / 2 - 50 + k * 2, ctrY - 3 - k * 3, 8, 2, PAL.y1); }
  // Weiter
  const lbl = 'WEITER', bw = textW(lbl, 3) + 44, bx = Math.round((LW - bw) / 2);
  panel(bx, btnY, bw, btnH); drawText(lbl, LW / 2, btnY + 10, 3, PAL.y1, PAL.out, 'center');
  ui.done = { x: bx - 8, y: btnY - 6, w: bw + 16, h: btnH + 12 };
  // kleiner roter Pfeil nach links: letzten Kauf rückgängig (nur Käufe dieser Woche)
  ui.undo = null;
  if ((save.bought || []).length) {
    // runder roter Knopf mit weißem Rückgängig-Pfeil (Bogen nach rechts, Spitze zeigt nach links), pulsiert leicht
    const S = 32, ux = Math.max(6, Math.round((bx - S) / 2)), uy = btnY + Math.round((btnH - S) / 2), glow = 0.5 + 0.5 * Math.sin(t * 4);
    R(ux + 2, uy + 3, S, S, 'rgba(0,0,0,0.35)');
    R(ux + 2, uy, S - 4, S, PAL.out); R(ux, uy + 2, S, S - 4, PAL.out); R(ux + 1, uy + 1, S - 2, S - 2, PAL.out);
    R(ux + 2, uy + 1, S - 4, S - 2, '#b02214'); R(ux + 1, uy + 2, S - 2, S - 4, '#b02214');
    R(ux + 2, uy + 2, S - 4, 12, glow > 0.5 ? '#e0402a' : '#d03420'); R(ux + 3, uy + 2, S - 6, 2, '#ff8a70');
    R(ux + 2, uy + S - 5, S - 4, 3, '#7a1008');
    // dicker weißer Pfeil nach links: Spitze links, Schaft nach rechts
    const cy = uy + 15;
    for (const [c, o] of [[PAL.out, 1], [PAL.y1, 0]]) {   // gelber Pfeil
      for (let k = 0; k < 10; k++) R(ux + 6 + k + o, cy - k + o, 1, 2 * k + 2, c);   // Spitze
      R(ux + 16 + o, cy - 3 + o, 10, 8, c);                                           // Schaft
    }
    ui.undo = { x: 0, y: btnY - 6, w: bx - 4, h: btnH + 12 };   // mittig zwischen Rand und WEITER
  }
  // gerade erst reingekommen: Wand noch abgedunkelt, Tafeln werden nach und nach freigegeben
  const lk = t - overAt;
  if (lk < SHOP_LOCK) R(0, wallY, LW, LH - wallY, 'rgba(20,12,6,' + (0.55 * (1 - lk / SHOP_LOCK)).toFixed(3) + ')');
  drawBuyBanner(wallY, ctrY); drawBuyCoins(ctrY);
}
// beim Kauf fliegen Münzen vom Kontostand oben rechts in hohem Bogen zur Kasse auf der Theke
function drawBuyCoins(ctrY) {
  const f = ui.flash; if (!f || !f.ok || f.undo) return;
  const n = clamp(Math.round(f.cost / 70), 4, 12), x0 = LW - 34, y0 = safeT + 12, x1 = Math.round(LW / 2 + 44), y1 = ctrY - 12;
  for (let k = 0; k < n; k++) {
    const e = t - f.t - k * 0.07, d = 0.7; if (e < 0 || e > d) continue;
    const p = e / d, sx = (hash(f.t * 100 + k, 3) - 0.5) * 40, h = 60 + hash(f.t * 100 + k, 5) * 50;
    const x = x0 + (x1 - x0) * p + sx * Math.sin(p * Math.PI), y = y0 + (y1 - y0) * p - h * Math.sin(p * Math.PI);
    drawCoin(x, y, e * 14 + k);
    if (p > 0.9 && k % 2 === 0) R(x1 + rnd(-6, 6), y1 + rnd(-4, 2), 2, 2, '#fff6b0');   // klimpert in die Kasse
  }
  const tick = Math.floor((t - f.t) / 0.07);
  if (tick !== f.tick && tick >= 10 && tick < 10 + n) { f.tick = tick; Snd.coin(); }
}
const bannerDur = f => f.ok ? 1.9 : 1.1;
const bannerOpen = () => { const f = ui.flash; return !!f && !f.undo && f.close == null && t - f.t < bannerDur(f); };
// deutliche Kaufbestätigung: großes Schild mit Upgrade, neuer Stufe und Preis
function drawBuyBanner(wallY, ctrY) {
  const f = ui.flash; if (!f || f.undo) return;
  const e = t - f.t, dur = bannerDur(f); if (e > dur || (f.close != null && t - f.close > 0.15)) return;
  const u = UPG[f.i], pop = e < 0.12 ? 0.6 + e / 0.12 * 0.5 : e < 0.22 ? 1.1 - (e - 0.12) : 1, out = Math.min(e > dur - 0.25 ? (dur - e) / 0.25 : 1, f.close != null ? 1 - (t - f.close) / 0.15 : 1);
  const cy = Math.round((wallY + ctrY) / 2 + (1 - out) * 10);
  const l1 = f.ok ? 'GEKAUFT!' : f.max ? 'SCHON MAX!' : 'ZU WENIG GELD!';
  const l2 = f.ok ? u.name + ' STUFE ' + f.lv : u.name, l3 = f.ok ? '-' + f.cost + ' €' : '';
  const sc = 2, bw = Math.min(LW - 16, Math.max(textW(l1, 3), textW(l2, 1) + 16) + 30 + 56), bh = f.ok ? 74 : 50;
  const bx = Math.round((LW - bw) / 2), by = cy - (bh >> 1), tx = bx + 54 + ((bw - 54) >> 1);
  g.save(); g.globalAlpha = Math.max(0, Math.min(1, out));
  R(bx + 3, by + 4, bw, bh, 'rgba(0,0,0,0.45)');
  const T = f.ok ? TIER[Math.min(4, f.lv)] : { c: '#b02214', hi: '#ff8a70' };
  ob(bx, by, bw, bh, T.c); R(bx, by, bw, 2, T.hi); R(bx + 3, by + 3, bw - 6, bh - 6, '#2c1c10');
  drawUpIcon(u.id, bx + 33, cy, f.ok ? f.lv : save.up[u.id], '#2c1c10');   // Logo vom Upgrade links im Schild
  drawText(l1, tx, by + 7, sc, f.ok ? '#9fe08a' : '#ff6a50', PAL.out, 'center');
  drawText(l2, tx, by + 7 + sc * 8 + 4, 1, '#fff', PAL.out, 'center');
  if (l3) drawText(l3, tx, by + bh - 24, 2, PAL.y1, PAL.out, 'center');
  if (f.ok && e < 0.6) for (let k = 0; k < 10; k++) {   // Funken rund ums Schild
    const a = k / 10 * 6.283 + f.t, rr = 20 + e * 140;
    R(Math.round(LW / 2 + Math.cos(a) * rr * (bw / 90)), Math.round(cy + Math.sin(a) * rr * 0.6), 2, 2, k % 2 ? PAL.y1 : '#fff');
  }
  g.restore();
}
const SHOP_LOCK = 1.2;   // nach dem Wechsel zum Händler erst kurz schauen, dann kaufen
function shopTap(lx, ly) {
  if (t - overAt < SHOP_LOCK) return;
  if (bannerOpen()) { ui.flash.close = t; Snd.clickSoft(); return; }   // Tippen, solange das Kauf-Schild da ist: nur das Schild schließen
  if (inRect(ui.undo, lx, ly)) {
    const id = (save.bought || []).pop();
    if (!id) { Snd.buzz(); return; }
    save.up[id]--; save.money += COST[save.up[id]]; storeSave();
    Snd.clickSoft(); Snd.coin(); ui.flash = { i: UPG.findIndex(u => u.id === id), t, ok: false, undo: true };
    return;
  }
  if (inRect(ui.done, lx, ly)) { Snd.click(); save.week += 1; save.stones = wk.stones.map(o => ({ x: Math.round(o.x), y: Math.round(o.y), sz: stoneSz(o) })); if (save.week >= 11) { startFinale(); return; }
    storeSave(); state = 'weekend'; overAt = t; ui = {}; Snd.fanfare(); return; }
  for (const r of ui.rows || []) if (inRect(r, lx, ly)) {
    const u = UPG[r.i]; if (u.empty) { Snd.clickSoft(); continue; }
    Snd.clickSoft();
    const lv = save.up[u.id];
    if (lv < umax(u) && save.money >= COST[lv]) {
      save.money -= COST[lv]; save.up[u.id]++; Snd.buy(); vibrate([30, 40, 60]); ui.flash = { i: r.i, t, ok: true, cost: COST[lv], lv: lv + 1 };
      (save.bought = save.bought || []).push(u.id); storeSave();
    } else { Snd.buzz(); ui.flash = { i: r.i, t, ok: false, max: lv >= umax(u) }; }
  }
}
function render() {
  const m = mode();
  if (state === 'menu') { drawMenuBg(); drawMenu(); }
  else if (state === 'intro' && (m === 'pay' || m === 'shop')) {
    R(0, 0, LW, LH, '#1c1408');
    for (let y = 0; y < LH; y += 8) R(0, y, LW, 1, '#2a1e10');
    drawIntro();
  }
  else if (state === 'pay') drawPay();
  else if (state === 'gameover') drawGameOver();
  else if (state === 'weekend') drawWeekend();
  else if (state === 'finale') drawFinale();
  else if (state === 'shop') drawShop();
  else {
    if (m === 'drive') drawDriveWorld(); else drawFieldWorld();
    if (state === 'play' && m === 'drive') { drawTractorBurn(); drawHeli(); }   // ganz vorne, versperrt die Sicht
    if (state === 'play') { drawHUD(); if (paused) drawPauseScreen(); else drawPauseBtn(); }
    else if (state === 'intro') drawIntro();
    else if (state === 'dayend') drawDayEnd();
  }
  ctx.drawImage(lo, 0, 0, LW * px, LH * px);
  if (scanPat) { ctx.fillStyle = scanPat; ctx.fillRect(0, 0, cv.width, cv.height); }
}

// ---------- Hauptschleife ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; dtLast = dt;
  if (paused && state !== 'play') paused = false;
  if (!paused) update(dt); else pauseT += dt;
  render();
  requestAnimationFrame(frame);
}
goMenu();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
