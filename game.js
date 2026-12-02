'use strict';
/* =========================================================
   FAHRM – Der kleine Mähdrescher
   Retro-16-Bit-Handyspiel: Pixelgrafik + Chiptune-Sounds
   ========================================================= */

// ---------- Spielwerte ----------
const CELL = 8, COLS = 60, ROWS = 80, MARGIN = 96;
const FW = COLS * CELL, FH = ROWS * CELL, W = FW + MARGIN * 2, H = FH + MARGIN * 2;
const GAME_TIME = 90;        // Sekunden pro Runde = ein Arbeitstag
const DAY_START = 5, DAY_END = 21;                   // 05:00 Morgengrauen bis 21:00 Nacht
const HOUR = GAME_TIME / (DAY_END - DAY_START);      // Spielsekunden pro Stunde
const TANK_MAX = 500;        // Korntank-Kapazität
const SPEED = 60;            // Pixel pro Sekunde
const TURN = 2.4;            // Lenkgeschwindigkeit (rad/s)
const UNLOAD_RATE = 420;     // Korn pro Sekunde beim Abladen
const UNLOAD_DIST = 58;      // Abstand zum Anhänger fürs Abladen
const STONE_COUNT = 14;
const LIVES = 3;             // nach 3 Steinen ist der Mähdrescher kaputt
const BARN = { x: MARGIN + FW / 2, top: MARGIN + FH + 16, w: 56, h: 70 };
const ROT_STEPS = 32, SPR = 64, RSPR = 90;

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
  blue1: '#28407e', blue2: '#22366c', blue3: '#1c2c5a', blue4: '#16234a'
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

// ---------- Canvas: Low-Res-Puffer, pixelgenau hochskaliert ----------
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const lo = document.createElement('canvas'), g = lo.getContext('2d');
let px = 4, LW = 240, LH = 400, dpr = 1, safeT = 0, safeB = 0, scanPat = null;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pw = Math.round(innerWidth * dpr), ph = Math.round(innerHeight * dpr);
  cv.width = pw; cv.height = ph;
  px = Math.max(2, Math.floor(Math.min(pw, ph) / 240));
  LW = Math.ceil(pw / px); LH = Math.ceil(ph / px);
  lo.width = LW; lo.height = LH;
  g.imageSmoothingEnabled = false; ctx.imageSmoothingEnabled = false;
  const s = document.getElementById('safe');
  safeT = Math.ceil(s.offsetTop * dpr / px);
  safeB = Math.ceil((innerHeight - s.offsetTop - s.offsetHeight) * dpr / px);
  // dezente Scanlines im Röhren-Look
  scanPat = null;
  if (px >= 3) {
    const sc = document.createElement('canvas'); sc.width = 1; sc.height = px;
    const c2 = sc.getContext('2d'); c2.fillStyle = 'rgba(0,0,0,0.16)';
    c2.fillRect(0, px - Math.max(1, Math.round(px / 4)), 1, Math.max(1, Math.round(px / 4)));
    scanPat = ctx.createPattern(sc, 'repeat');
  }
}
addEventListener('resize', resize);
resize();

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
  '=':[0,0,31,0,31,0,0], '%':[24,25,2,4,8,19,3], ' ':[0,0,0,0,0,0,0]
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
function drawTitle(str, cx, y, sc) {
  const x = Math.round(cx - textW(str, sc) / 2);
  glyphs(str, x, y + sc * 2, sc, PAL.y3);                     // Schlagschatten
  for (const [ox, oy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]])
    glyphs(str, x + ox * Math.max(1, sc >> 1), y + oy * Math.max(1, sc >> 1), sc, PAL.out);
  glyphs(str, x, y, sc, ['#fff6b0','#ffe46a','#f6c84a','#f0b030','#e49a22','#d4801a','#b8661a']);
}
// Dialogbox im Stil alter Rollenspiele
function panel(x, y, w, h) {
  x = Math.round(x); y = Math.round(y);
  g.fillStyle = PAL.out; g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle = PAL.white; g.fillRect(x, y, w, h);
  const bands = [PAL.blue1, PAL.blue2, PAL.blue3, PAL.blue4];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = bands[i];
    const y0 = y + 2 + Math.floor((h - 4) * i / 4), y1 = y + 2 + Math.floor((h - 4) * (i + 1) / 4);
    g.fillRect(x + 2, y0, w - 4, y1 - y0);
  }
  g.fillStyle = PAL.out; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2);
}

// ---------- Sound: Chiptune-Synthesizer (Web Audio) ----------
const Snd = (() => {
  let A = null, master, musicGain, sfxGain, noiseBuf, eng = null, timer = null;
  let muted = localStorage.getItem('fahrm_mute') === '1';
  let musicOn = false, step = 0, nextT = 0;
  const STEP = 60 / 140 / 2; // Achtelnoten bei 140 BPM

  function init() {
    if (A) { if (A.state === 'suspended') A.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    A = new AC();
    master = A.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(A.destination);
    musicGain = A.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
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
    const gn = A.createGain(); gn.gain.setValueAtTime(o.vol || 0.2, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(gn); gn.connect(o.dest || sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const nm = s => (parseInt(s.slice(-1)) + 1) * 12 + NOTE[s[0]] + (s[1] === '#' ? 1 : 0);

  // Fröhliche Feldmelodie (64 Achtel), '.' = Pause
  const MEL = ('C5 E5 G5 E5 F5 A5 G5 . E5 G5 C6 G5 A5 G5 E5 . F5 E5 D5 E5 F5 G5 A5 F5 E5 D5 C5 D5 E5 . C5 . ' +
               'C5 E5 G5 E5 F5 A5 G5 . A5 B5 C6 A5 G5 E5 C5 . D5 F5 A5 F5 E5 G5 C6 G5 F5 D5 B4 D5 C5 . . .')
    .split(' ').map(s => s === '.' ? 0 : nm(s));
  // Bass-Grundtöne pro halbem Takt
  const BASS = 'C3 F3 C3 C3 F3 F3 G3 C3 C3 F3 F3 C3 D3 C3 G3 C3'.split(' ').map(nm);

  function playStep(s, t) {
    const m = MEL[s];
    if (m) tone(mf(m), STEP * 0.92, { at: t, type: 'square', vol: 0.16, hold: true, dest: musicGain });
    const root = BASS[s >> 2], k = s & 3;
    const bn = [root, root + 12, root + 7, root + 12][k];
    tone(mf(bn), STEP * 0.9, { at: t, type: 'triangle', vol: 0.5, hold: true, dest: musicGain });
    if (k === 0) tone(150, 0.12, { at: t, type: 'triangle', vol: 0.6, slide: 40, dest: musicGain });
    if (s & 1) noise(0.03, { at: t, vol: 0.08, freq: 8000, type: 'highpass', dest: musicGain });
  }
  function sched() {
    if (!A || !musicOn) return;
    while (nextT < A.currentTime + 0.15) { playStep(step, nextT); nextT += STEP; step = (step + 1) % 64; }
  }

  return {
    init, get muted() { return muted; },
    toggleMute() {
      muted = !muted; localStorage.setItem('fahrm_mute', muted ? '1' : '0');
      if (master) master.gain.value = muted ? 0 : 0.6;
    },
    startMusic() {
      if (!A || musicOn) return;
      musicOn = true; step = 0; nextT = A.currentTime + 0.08;
      clearInterval(timer); timer = setInterval(sched, 25); sched();
    },
    stopMusic() { musicOn = false; clearInterval(timer); },
    engineStart() {
      if (!A || eng) return;
      const o = A.createOscillator(), lfo = A.createOscillator(), lg = A.createGain(), f = A.createBiquadFilter(), gn = A.createGain();
      o.type = 'sawtooth'; o.frequency.value = 46;
      lfo.frequency.value = 11; lg.gain.value = 5; lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 280;
      gn.gain.value = 0.0001; gn.gain.exponentialRampToValueAtTime(0.16, A.currentTime + 0.4);
      o.connect(f); f.connect(gn); gn.connect(sfxGain); o.start(); lfo.start();
      eng = { o, lfo, gn };
    },
    engineStop() {
      if (!A || !eng) return;
      const e = eng; eng = null;
      e.gn.gain.cancelScheduledValues(A.currentTime);
      e.gn.gain.setValueAtTime(e.gn.gain.value, A.currentTime);
      e.gn.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + 0.5);
      e.o.stop(A.currentTime + 0.55); e.lfo.stop(A.currentTime + 0.55);
    },
    suspend() { if (A && A.state === 'running') A.suspend(); },
    resume() { if (A && A.state === 'suspended') A.resume(); },
    // Effekte
    start() { ['C5','E5','G5','C6'].forEach((n, i) => tone(mf(nm(n)), 0.12, { when: i * 0.07, vol: 0.18 })); },
    rooster() { // 8-Bit-Kikeriki zum Sonnenaufgang
      [[520, 760, 0.12], [700, 880, 0.14], [880, 1180, 0.18], [1180, 640, 0.42]].reduce((w, [a, b, d]) => {
        tone(a, d, { when: w, vol: 0.12, slide: b, hold: true }); return w + d + 0.02;
      }, 0.35);
    },
    horn() { [0, 0.3].forEach(w => { tone(392, 0.22, { when: w, vol: 0.1, hold: true }); tone(494, 0.22, { when: w, vol: 0.1, hold: true }); }); },
    boom() { noise(0.9, { vol: 0.9, freq: 500, type: 'lowpass' }); tone(160, 0.8, { vol: 0.3, slide: 30 }); },
    night() { ['E5','C5','G4','C4'].forEach((n, i) => tone(mf(nm(n)), 0.5, { when: 0.9 + i * 0.12, type: 'triangle', vol: 0.15, hold: true })); },
    click() { tone(660, 0.05, { vol: 0.12 }); },
    harvest() { noise(0.035, { vol: 0.07, freq: rnd(2200, 3800), q: 1.5 }); },
    unloadBlip(p) { tone(300 + p * 900, 0.05, { vol: 0.08 }); },
    unloadDone() { tone(988, 0.07, { vol: 0.16 }); tone(1319, 0.28, { when: 0.07, vol: 0.16 }); },
    full() { [880, 660, 880].forEach((f, i) => tone(f, 0.12, { when: i * 0.15, vol: 0.15 })); },
    stone() { noise(0.35, { vol: 0.6, freq: 700, type: 'lowpass' }); tone(220, 0.3, { vol: 0.25, slide: 40 }); },
    tick(last) { tone(last ? 1600 : 1100, 0.07, { vol: 0.13 }); },
    over() {
      ['G5','E5','C5'].forEach((n, i) => tone(mf(nm(n)), 0.16, { when: i * 0.16, vol: 0.18 }));
      ['C5','E5','G5','C6'].forEach(n => tone(mf(nm(n)), 0.8, { when: 0.5, vol: 0.1, hold: true }));
    },
    record() { ['C6','E6','G6','C7'].forEach((n, i) => tone(mf(nm(n)), 0.1, { when: 1.4 + i * 0.08, vol: 0.12 })); }
  };
})();

// ---------- Feld (Weizen / Stoppeln / Wiese) ----------
const field = document.createElement('canvas'); field.width = W; field.height = H;
const fg = field.getContext('2d');
const cells = new Uint8Array(COLS * ROWS);
const stubTiles = [];
for (let k = 0; k < 4; k++) {
  const c = document.createElement('canvas'); c.width = c.height = CELL;
  const s = c.getContext('2d');
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const n = Math.random();
    s.fillStyle = (y % 3 === 0) ? (n < 0.5 ? '#d6bd78' : '#c2a463') : (n < 0.22 ? '#8c6e3e' : n < 0.7 ? '#ad8f55' : '#b89a5c');
    s.fillRect(x, y, 1, 1);
  }
  stubTiles.push(c);
}

function buildField() {
  const img = fg.createImageData(W, H), d = img.data;
  const grass = ['#4a8a2e', '#57993a', '#3f7a28', '#66a845'].map(hex);
  const wheat = ['#d9a93e', '#e6bb4e', '#f4d777', '#b8872c', '#c99a36'].map(hex);
  const dirt = ['#8a6a3a', '#9c7b46', '#74582f'].map(hex);
  const flowerW = hex('#f4f4e8'), flowerY = hex('#f2d34a'), flowerR = hex('#e0603a');
  const seed = (Math.random() * 10000) | 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = hash(x + seed, y);
    let c;
    const inF = x >= MARGIN && x < MARGIN + FW && y >= MARGIN && y < MARGIN + FH;
    const nearF = x >= MARGIN - 5 && x < MARGIN + FW + 5 && y >= MARGIN - 5 && y < MARGIN + FH + 5;
    if (inF) {
      const band = Math.sin(x * 0.021 + y * 0.008) + Math.sin(y * 0.017 - x * 0.006);
      if (x % 3 === 0 && ((y + ((x / 3) | 0) * 2) & 3) < 2 && n < 0.7) c = wheat[2];   // Ähren
      else if (n < 0.12) c = wheat[3];
      else if (band > 0.7) c = n < 0.5 ? wheat[1] : wheat[2];
      else if (band < -0.9) c = n < 0.5 ? wheat[4] : wheat[0];
      else c = n < 0.5 ? wheat[0] : wheat[1];
    } else if (nearF) {
      c = dirt[n < 0.6 ? 0 : n < 0.85 ? 1 : 2];
    } else {
      if (n < 0.003) c = flowerW; else if (n < 0.006) c = flowerY; else if (n < 0.008) c = flowerR;
      else c = grass[n < 0.5 ? 0 : n < 0.78 ? 1 : n < 0.95 ? 2 : 3];
    }
    const i = (y * W + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  fg.putImageData(img, 0, 0);
  cells.fill(1); remaining = COLS * ROWS;
}
function harvestAt(wx, wy) {
  const c = Math.floor((wx - MARGIN) / CELL), r = Math.floor((wy - MARGIN) / CELL);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 0;
  const i = r * COLS + c;
  if (!cells[i]) return 0;
  cells[i] = 0; remaining--;
  fg.drawImage(stubTiles[(c * 7 + r * 3) & 3], MARGIN + c * CELL, MARGIN + r * CELL);
  return 1;
}

// ---------- Mähdrescher-Sprite (vorgerendert in 32 Richtungen) ----------
function buildCombineBase(reelFrame, augerOut) {
  const c = document.createElement('canvas'); c.width = c.height = SPR;
  const s = c.getContext('2d');
  const R = (x, y, w, h, col) => { s.fillStyle = col; s.fillRect(x + 32, y + 32, w, h); };
  // Abtankrohr
  if (augerOut) { R(-31, -4, 22, 4, PAL.out); R(-30, -3, 20, 2, PAL.metal); R(-30, -3, 20, 1, PAL.white); R(-31, -5, 3, 6, PAL.out); R(-30, -4, 1, 4, PAL.metalDk); }
  else { R(-13, -3, 3, 18, PAL.out); R(-12, -2, 1, 16, PAL.metal); }
  // Hinterräder
  R(-13, 7, 4, 8, PAL.out); R(9, 7, 4, 8, PAL.out); R(-12, 8, 2, 6, PAL.tire); R(10, 8, 2, 6, PAL.tire);
  // Vorderräder mit Profil
  R(-15, -17, 6, 12, PAL.out); R(9, -17, 6, 12, PAL.out);
  for (let y = -16; y < -6; y++) { const col = (y & 1) ? PAL.tireHi : PAL.tire; R(-14, y, 4, 1, col); R(10, y, 4, 1, col); }
  // Rumpf
  R(-10, -17, 20, 33, PAL.out); R(-9, -16, 18, 31, PAL.g1);
  R(-9, -16, 1, 31, PAL.g2); R(-9, -16, 18, 1, PAL.g2); R(8, -16, 1, 31, PAL.g3); R(-9, 14, 18, 1, PAL.g3);
  // Korntank
  R(-7, -6, 14, 13, PAL.out); R(-6, -5, 12, 11, PAL.g3); R(-5, -4, 10, 9, PAL.grain);
  R(-4, -3, 3, 2, PAL.grainHi); R(1, 0, 2, 1, PAL.grainHi); R(-2, 2, 2, 1, PAL.grainHi);
  // Motorgitter + Auspuff
  for (let y = 9; y < 14; y++) R(-6, y, 12, 1, (y & 1) ? PAL.out : PAL.g3);
  R(4, 7, 2, 2, PAL.out);
  // Kabine
  R(-7, -17, 14, 10, PAL.out); R(-6, -16, 12, 8, PAL.white); R(-5, -16, 10, 4, PAL.glass); R(-5, -16, 4, 1, PAL.glassHi);
  // Einzugskanal
  R(-5, -20, 10, 4, PAL.out); R(-4, -19, 8, 2, PAL.g3);
  // Schneidwerk
  R(-23, -29, 46, 11, PAL.out); R(-22, -28, 44, 9, PAL.g3); R(-22, -20, 44, 1, PAL.g1);
  R(-23, -31, 2, 2, PAL.metal); R(21, -31, 2, 2, PAL.metal);
  for (let x = -22; x < 22; x += 2) R(x, -29, 1, 1, PAL.metal);
  // Haspel (animiert)
  const o = reelFrame ? 2 : 0;
  for (const yy of [-27 + o, -23 + o]) { R(-20, yy, 40, 1, PAL.y1); R(-20, yy + 1, 40, 1, PAL.y2); }
  R(-22, -27, 1, 6, PAL.g1); R(21, -27, 1, 6, PAL.g1);
  return c;
}
function rotateSprite(src, theta) {
  const sd = src.getContext('2d').getImageData(0, 0, SPR, SPR).data;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = RSPR; return c; };
  const out = mk(), sh = mk();
  const oc = out.getContext('2d'), shc = sh.getContext('2d');
  const img = oc.createImageData(RSPR, RSPR), d = img.data;
  const simg = shc.createImageData(RSPR, RSPR), sdd = simg.data;
  const cs = Math.cos(theta), sn = Math.sin(theta), h = RSPR / 2;
  for (let y = 0; y < RSPR; y++) for (let x = 0; x < RSPR; x++) {
    const dx = x + 0.5 - h, dy = y + 0.5 - h;
    const sx = Math.floor(cs * dx + sn * dy + 32), sy = Math.floor(-sn * dx + cs * dy + 32);
    if (sx < 0 || sy < 0 || sx >= SPR || sy >= SPR) continue;
    const si = (sy * SPR + sx) * 4;
    if (sd[si + 3] === 0) continue;
    const di = (y * RSPR + x) * 4;
    d[di] = sd[si]; d[di + 1] = sd[si + 1]; d[di + 2] = sd[si + 2]; d[di + 3] = 255;
    sdd[di + 3] = 80;
  }
  oc.putImageData(img, 0, 0); shc.putImageData(simg, 0, 0);
  return { spr: out, sh };
}
const SPRITES = [[[], []], [[], []]];
for (let r = 0; r < 2; r++) for (let a = 0; a < 2; a++) {
  const base = buildCombineBase(r, a);
  for (let i = 0; i < ROT_STEPS; i++) SPRITES[r][a].push(rotateSprite(base, i * Math.PI * 2 / ROT_STEPS));
}

// ---------- Spielzustand ----------
let state = 'menu', t = 0, dtLast = 0.016;
let score = 0, time = GAME_TIME, best = +(localStorage.getItem('fahrm_best') || 0);
let stones = [], trailers = [], parts = [], floats = [];
let shake = 0, overAt = 0, newBest = false, finalScore = 0, stonesHit = 0, lastSec = 99;
let remaining = COLS * ROWS, fieldDone = false, bonus = 0;
const cb = { x: 0, y: 0, a: 0, tank: 0, harv: 0, reelT: 0, reel: 0, unloading: null, batch: 0, fullWarned: false, moving: true, started: true };
let lives = LIVES, broken = false, door = 1;
const cam = { x: 0, y: 0 };
const ap = { tx: 0, ty: 0, t: 0 };
const sndT = { harv: 0, unload: 0 };
let soundBtn = null, menuBtn = null, installBtn = null;

function newWorld(inBarn) {
  buildField();
  Object.assign(cb, { x: BARN.x, y: inBarn ? BARN.top + 36 : MARGIN + FH - 12, a: -Math.PI / 2, tank: 0, harv: 0, batch: 0,
                      unloading: null, fullWarned: false, moving: !inBarn, started: !inBarn });
  door = inBarn ? 0 : 1;
  stones = [];
  let tries = 0;
  while (stones.length < STONE_COUNT && tries++ < 800) {
    const s = { x: rnd(MARGIN + 30, MARGIN + FW - 30), y: rnd(MARGIN + 30, MARGIN + FH - 30), big: Math.random() < 0.4 };
    if (Math.abs(s.x - BARN.x) < 34 && s.y > MARGIN + FH - 170) continue;   // freie Ausfahrt aus der Scheune
    if (stones.some(o => Math.hypot(o.x - s.x, o.y - s.y) < 55)) continue;
    stones.push(s);
  }
  trailers = [{ x: MARGIN / 2, y: MARGIN + FH * 0.45, fill: 0 }];   // ein Trecker links am Feld
  parts = []; floats = [];
  cam.x = cb.x; cam.y = cb.y; ap.t = 0;
}

function startGame() {
  newWorld(true);
  state = 'play'; score = 0; time = GAME_TIME; stonesHit = 0; lastSec = 99; fieldDone = false; bonus = 0;
  lives = LIVES; broken = false;
  App.wakeOn();
  Snd.start(); Snd.engineStart(); Snd.startMusic();
}
function goMenu() { newWorld(false); state = 'menu'; Snd.click(); Snd.startMusic(); }
function gameOver() {
  state = 'over'; overAt = t;
  App.wakeOff();
  if (fieldDone) { bonus = Math.round(time * 10); score += bonus; }
  finalScore = Math.floor(score);
  newBest = finalScore > best;
  if (newBest) { best = finalScore; localStorage.setItem('fahrm_best', String(best)); }
  Snd.engineStop(); Snd.stopMusic(); Snd.over(); if (broken) Snd.boom(); else if (!fieldDone) Snd.night(); if (newBest) Snd.record();
}

function addFloat(x, y, txt, col) { floats.push({ x, y, txt, col, life: 1.3 }); }
function burst(x, y, n, cols, spd = 40) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), v = rnd(spd * 0.3, spd);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.8), col: pick(cols) });
  }
}

// ---------- App: Installieren, Vollbild, Bildschirm an ----------
const App = (() => {
  let deferred = null, wake = null, wantInstall = false, wantFull = false;
  const isApp = () => matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const touch = matchMedia('(pointer: coarse)').matches;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  addEventListener('appinstalled', () => { deferred = null; });
  return {
    // Was der Startbildschirm anbieten soll: 'button' (Android/Chrome), 'ios' (Anleitung) oder nichts
    get offer() { return isApp() ? null : deferred ? 'button' : isIOS ? 'ios' : null; },
    requestInstall() { wantInstall = true; },
    requestFullscreen() { if (touch && !isApp()) wantFull = true; },
    // Muss in einem Ereignis mit Nutzer-Aktivierung laufen (pointerup / keydown)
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

// ---------- Eingabe ----------
const keys = { L: false, R: false };
const ptrs = new Map();
const sideOf = e => (e.clientX < innerWidth / 2 ? 'L' : 'R');
function steerInput() {
  let L = keys.L, R = keys.R;
  for (const s of ptrs.values()) { if (s === 'L') L = true; else R = true; }
  return (R ? 1 : 0) - (L ? 1 : 0);
}
const inRect = (r, x, y) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
function onTap(lx, ly) {
  if (state === 'menu') {
    if (inRect(soundBtn, lx, ly)) { Snd.toggleMute(); Snd.click(); return; }
    if (inRect(installBtn, lx, ly)) { if (App.offer === 'button') { App.requestInstall(); Snd.click(); } return; }
    App.requestFullscreen();
    startGame();
  } else if (state === 'play' && !cb.moving) {
    cb.moving = true; Snd.horn();
  } else if (state === 'over' && t - overAt > 1.0) {
    if (inRect(menuBtn, lx, ly)) goMenu(); else { App.requestFullscreen(); startGame(); }
  }
}
addEventListener('pointerdown', e => {
  e.preventDefault();
  Snd.init(); if (state === 'menu') Snd.startMusic();
  ptrs.set(e.pointerId, sideOf(e));
  onTap(e.clientX * dpr / px, e.clientY * dpr / px);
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
  else if (k === ' ' || k === 'enter') { Snd.init(); onTap(-1, -1); App.flush(); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.L = false;
  else if (k === 'arrowright' || k === 'd') keys.R = false;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Snd.suspend();
  else { Snd.resume(); if (state === 'play') App.wakeOn(); }
});

// ---------- Update ----------
function autopilot(dt) {
  ap.t -= dt;
  if (ap.t <= 0 || Math.hypot(ap.tx - cb.x, ap.ty - cb.y) < 40) {
    ap.tx = rnd(MARGIN + 80, MARGIN + FW - 80); ap.ty = rnd(MARGIN + 80, MARGIN + FH - 80); ap.t = 7;
  }
  let d = Math.atan2(ap.ty - cb.y, ap.tx - cb.x) - cb.a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return clamp(d * 2, -1, 1);
}

function finishBatch() {
  addFloat(cb.x, cb.y - 30, '+' + Math.round(cb.batch), PAL.y1);
  Snd.unloadDone(); cb.batch = 0;
}

function update(dt) {
  t += dt;
  shake = Math.max(0, shake - dt);
  updateParts(dt);
  if (state === 'over') { if (broken) smoke(1, dt); return; }
  const playing = state === 'play';

  // Start in der Scheune: Tor öffnet sich, dann geht's raus aufs Feld
  if (cb.moving && door < 1) door = Math.min(1, door + dt * 2.5);
  const canDrive = cb.moving && door >= 1;
  const steer = !playing ? autopilot(dt) : cb.started ? steerInput() : 0;
  if (canDrive) {
    cb.a += steer * TURN * dt;
    cb.x = clamp(cb.x + Math.cos(cb.a) * SPEED * dt, 18, W - 18);
    cb.y = clamp(cb.y + Math.sin(cb.a) * SPEED * dt, 18, H - 18);
    cb.reelT += dt; if (cb.reelT > 0.12) { cb.reelT = 0; cb.reel ^= 1; }
  }
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx;
  if (playing && !cb.started && cb.y < BARN.top - 20) {
    cb.started = true; Snd.rooster();
    addFloat(cb.x, cb.y - 36, 'GUTEN MORGEN!', PAL.y1);
  }

  // Ernten mit dem Schneidwerk
  const full = playing && cb.tank >= TANK_MAX;
  let got = 0;
  if (!full) for (let lx = -21; lx <= 21; lx += 3) for (const d of [20, 24, 27]) got += harvestAt(cb.x + rx * lx + fx * d, cb.y + ry * lx + fy * d);
  if (got) { cb.harv = 0.15; if (playing) cb.tank = Math.min(TANK_MAX, cb.tank + got); }
  else cb.harv -= dt;
  if (cb.harv > 0) {
    for (let i = 0; i < 2; i++) parts.push({
      x: cb.x - fx * 16 + rx * rnd(-6, 6), y: cb.y - fy * 16 + ry * rnd(-6, 6),
      vx: -fx * rnd(15, 35) + rnd(-8, 8), vy: -fy * rnd(15, 35) + rnd(-8, 8),
      life: rnd(0.4, 0.9), col: pick(['#f6dc7a', '#e3c26a', '#c9a24a', '#fff3c0'])
    });
    if (playing && (sndT.harv -= dt) <= 0) { Snd.harvest(); sndT.harv = 0.08; }
  }

  // Steine
  for (let i = stones.length - 1; i >= 0; i--) {
    const s = stones[i], rad = s.big ? 6 : 4;
    let hit = Math.hypot(s.x - cb.x, s.y - cb.y) < rad + 10;
    for (let lx = -20; lx <= 20 && !hit; lx += 5) hit = Math.hypot(s.x - (cb.x + rx * lx + fx * 23), s.y - (cb.y + ry * lx + fy * 23)) < rad + 4;
    if (!hit) continue;
    stones.splice(i, 1);
    burst(s.x, s.y, 16, [PAL.stone, PAL.stoneHi, PAL.stoneDk, '#fff']);
    if (playing) {
      lives--; stonesHit++; shake = 0.45; Snd.stone();
      if (navigator.vibrate) navigator.vibrate(lives > 0 ? 120 : [200, 80, 300]);
      if (lives <= 0) {
        broken = true; shake = 0.8;
        for (let k = 0; k < 30; k++) smoke(1, 1);
        addFloat(cb.x, cb.y - 36, 'KAPUTT!', PAL.redHi);
        gameOver(); return;
      }
      addFloat(s.x, s.y - 12, lives === 1 ? 'LETZTES LEBEN!' : 'NOCH ' + lives + ' LEBEN', PAL.redHi);
    }
  }
  if (playing && lives === 1) smoke(0.55, dt);   // beim letzten Leben qualmt er

  if (!playing) return;

  if (full && !cb.fullWarned) { cb.fullWarned = true; Snd.full(); addFloat(cb.x, cb.y - 34, 'TANK VOLL!', PAL.y1); }
  if (cb.tank < TANK_MAX * 0.9) cb.fullWarned = false;

  // Abladen am Anhänger
  cb.unloading = null;
  if (cb.tank > 0) for (const tr of trailers) if (Math.hypot(tr.x - cb.x, tr.y - cb.y) < UNLOAD_DIST) { cb.unloading = tr; break; }
  if (cb.unloading) {
    const tr = cb.unloading, amt = Math.min(cb.tank, UNLOAD_RATE * dt);
    cb.tank -= amt; score += amt; cb.batch += amt;
    tr.fill = Math.min(1, tr.fill + amt / 4000);
    const tx = cb.x - rx * 30 + fx * 2, ty = cb.y - ry * 30 + fy * 2;
    const dx = tr.x - tx, dy = tr.y - ty, dl = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < 3; i++) parts.push({ x: tx + rnd(-1, 1), y: ty + rnd(-1, 1), vx: dx / dl * 90 + rnd(-6, 6), vy: dy / dl * 90 + rnd(-6, 6), life: Math.min(0.6, dl / 90), col: pick([PAL.grain, PAL.grainHi, PAL.y2]) });
    if ((sndT.unload -= dt) <= 0) { Snd.unloadBlip(1 - cb.tank / TANK_MAX); sndT.unload = 0.07; }
    if (cb.tank <= 0) { cb.tank = 0; finishBatch(); if (remaining === 0) { fieldDone = true; gameOver(); return; } }
  } else if (cb.batch > 0) finishBatch();

  // Zeit läuft erst, wenn man aus der Scheune raus ist
  if (!cb.started) return;
  time -= dt;
  const sec = Math.ceil(time);
  if (sec <= 5 && sec > 0 && sec !== lastSec) Snd.tick(sec === 1);
  lastSec = sec;
  if (time <= 0) { time = 0; gameOver(); }
}
// Qualm aus dem Auspuff
function smoke(rate, dt) {
  if (Math.random() > rate * dt * 30) return;
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx;
  const life = rnd(0.8, 1.7);
  parts.push({
    x: cb.x + rx * 5 - fx * 8, y: cb.y + ry * 5 - fy * 8,
    vx: rnd(-6, 6) - fx * 8 + 4, vy: rnd(-6, 6) - fy * 8 - 8,
    life, max: life, smoke: true,
    col: pick(['rgba(70,70,70,0.85)', 'rgba(150,150,150,0.8)', 'rgba(205,205,205,0.75)', 'rgba(110,110,110,0.8)'])
  });
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; p.life -= dt;
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.y -= 18 * dt; f.life -= dt;
    if (f.life <= 0) floats.splice(i, 1);
  }
}

// ---------- Zeichnen ----------
function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

function drawTrailer(tr) {
  const x = Math.round(tr.x), y = Math.round(tr.y);
  const r = (a, b, w, h, c) => R(x + a, y + b, w, h, c);
  r(-12, -40, 28, 66, 'rgba(0,0,0,0.25)');           // Schatten
  // Traktor (Blick nach oben)
  r(-6, -45, 4, 5, PAL.out); r(3, -45, 4, 5, PAL.out); // Vorderräder
  r(-5, -46, 11, 15, PAL.out); r(-4, -45, 9, 13, PAL.red); r(-4, -45, 9, 1, PAL.redHi); r(-4, -45, 1, 13, PAL.redHi);
  r(-2, -44, 5, 1, PAL.redDk); r(-2, -42, 5, 1, PAL.redDk);
  r(-12, -33, 6, 11, PAL.out); r(7, -33, 6, 11, PAL.out);  // Hinterräder
  for (let k = -32; k < -23; k++) { const c = (k & 1) ? PAL.tireHi : PAL.tire; r(-11, k, 4, 1, c); r(8, k, 4, 1, c); }
  r(-6, -33, 13, 11, PAL.out); r(-5, -32, 11, 9, PAL.white); r(-4, -31, 9, 4, PAL.glass); r(-4, -31, 3, 1, PAL.glassHi);
  r(0, -22, 2, 3, PAL.out);                           // Deichsel
  // Anhänger
  r(-15, 0, 4, 9, PAL.out); r(12, 0, 4, 9, PAL.out); r(-14, 1, 2, 7, PAL.tire); r(13, 1, 2, 7, PAL.tire);
  r(-12, -20, 25, 43, PAL.out); r(-11, -19, 23, 41, PAL.wood); r(-11, -19, 23, 1, PAL.woodHi); r(-11, -19, 1, 41, PAL.woodHi);
  r(-9, -17, 19, 37, PAL.woodDk);
  const fh = Math.round(37 * tr.fill);
  if (fh > 0) {
    r(-9, 20 - fh, 19, fh, PAL.grain);
    for (let k = 0; k < fh; k += 3) r(-8 + ((k * 7) % 15), 20 - fh + k, 2, 1, PAL.grainHi);
  }
}
function drawZone(tr) {
  const n = 28;
  for (let k = 0; k < n; k++) {
    if ((k + Math.floor(t * 8)) % 4 > 1) continue;
    const a = k / n * Math.PI * 2;
    R(Math.round(tr.x + Math.cos(a) * UNLOAD_DIST) - 1, Math.round(tr.y + Math.sin(a) * UNLOAD_DIST) - 1, 2, 2, PAL.y1);
  }
}
function drawStone(s) {
  const x = Math.round(s.x), y = Math.round(s.y);
  if (s.big) {
    R(x - 6, y + 2, 13, 3, 'rgba(0,0,0,0.3)');
    R(x - 6, y - 4, 12, 8, PAL.out); R(x - 5, y - 5, 10, 10, PAL.out);
    R(x - 5, y - 4, 10, 7, PAL.stone); R(x - 4, y - 4, 5, 2, PAL.stoneHi); R(x, y + 1, 5, 2, PAL.stoneDk);
  } else {
    R(x - 4, y + 1, 9, 2, 'rgba(0,0,0,0.3)');
    R(x - 4, y - 3, 8, 6, PAL.out); R(x - 3, y - 2, 6, 4, PAL.stone); R(x - 3, y - 2, 3, 1, PAL.stoneHi); R(x, y + 1, 3, 1, PAL.stoneDk);
  }
}
function drawBarn() {
  const x = BARN.x, y = BARN.top, w = BARN.w, h = BARN.h, l = x - w / 2;
  R(l + 4, y + 4, w, h, 'rgba(0,0,0,0.3)');
  R(l - 1, y - 1, w + 2, h + 2, PAL.out);
  R(l, y, w / 2, h, '#b8452e'); R(x, y, w / 2, h, '#8e3020');
  for (let k = y + 4; k < y + h; k += 4) { R(l, k, w / 2, 1, '#9c3824'); R(x, k, w / 2, 1, '#6e2418'); }
  R(x - 1, y, 2, h, '#e0d6c0');
  R(l, y, w, 2, PAL.white); R(l, y + h - 2, w, 2, '#d8cfb8');
  // Scheunentor: zwei Flügel, die nach außen aufschwingen
  const ang = door * Math.PI / 2, len = (w - 12) / 2;
  for (const [hx, dir] of [[l + 6, 1], [l + w - 6, -1]]) {
    for (let k = 0; k <= len; k++) {
      const qx = Math.round(hx + dir * Math.cos(ang) * k), qy = Math.round(y - Math.sin(ang) * k);
      R(qx - 1, qy - 1, 3, 3, PAL.out);
    }
    for (let k = 0; k <= len; k++) {
      const qx = Math.round(hx + dir * Math.cos(ang) * k), qy = Math.round(y - Math.sin(ang) * k);
      R(qx, qy, 1, 1, k % 4 === 0 ? PAL.woodDk : PAL.woodHi);
    }
  }
}
function drawCombine() {
  let idx = Math.round((cb.a + Math.PI / 2) / (Math.PI * 2) * ROT_STEPS) % ROT_STEPS;
  if (idx < 0) idx += ROT_STEPS;
  const s = SPRITES[cb.reel][cb.unloading ? 1 : 0][idx];
  const x = Math.round(cb.x) - RSPR / 2, y = Math.round(cb.y) - RSPR / 2;
  g.drawImage(s.sh, x + 2, y + 3);
  g.drawImage(s.spr, x, y);
}
function drawArrowTo(tr) {
  if (Math.floor(t * 4) % 2) return;
  const dx = tr.x - cb.x, dy = tr.y - cb.y, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d, tx = cb.x + ux * 44, ty = cb.y + uy * 44;
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
    const qx = tx - ux * k - uy * k * 0.7 * s, qy = ty - uy * k + ux * k * 0.7 * s;
    R(Math.round(qx) - 1, Math.round(qy) - 1, 2, 2, PAL.out);
    R(Math.round(qx), Math.round(qy), 1, 1, PAL.y1);
  }
}

// ---------- Tageszeit ----------
const SKY = [[0, 70, 72, 150], [0.07, 225, 140, 130], [0.16, 255, 222, 185], [0.28, 255, 255, 255],
             [0.72, 255, 255, 255], [0.84, 255, 205, 150], [0.93, 215, 125, 120], [1, 55, 58, 118]];
function dayProgress() { return state === 'menu' ? 0.2 : clamp(1 - time / GAME_TIME, 0, 1); }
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
// Scheinwerfer bei Dämmerung (gepixelter Lichtkegel)
function drawLights(k) {
  const fx = Math.cos(cb.a), fy = Math.sin(cb.a), rx = -fy, ry = fx;
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let d = 30; d < 96; d += 2) {
    const half = 10 + (d - 30) * 0.55, a = k * 0.3 * (1 - (d - 30) / 70);
    g.fillStyle = 'rgba(255,230,150,' + a.toFixed(3) + ')';
    for (let l = -half; l <= half; l += 2) {
      g.fillRect(Math.round(cb.x + fx * d + rx * l), Math.round(cb.y + fy * d + ry * l), 2, 2);
    }
  }
  for (const tr of trailers) { g.fillStyle = 'rgba(255,200,80,' + (k * 0.8).toFixed(2) + ')'; g.fillRect(Math.round(tr.x) - 4, Math.round(tr.y) - 47, 2, 2); g.fillRect(Math.round(tr.x) + 3, Math.round(tr.y) - 47, 2, 2); }
  g.restore();
}

function drawWorld() {
  R(0, 0, LW, LH, '#2f5a1e');
  const tx = cb.x + Math.cos(cb.a) * 24, ty = cb.y + Math.sin(cb.a) * 24;
  const k = Math.min(1, dtLast * 4);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  const cx = LW >= W ? W / 2 : clamp(cam.x, LW / 2, W - LW / 2);
  const cy = LH >= H ? H / 2 : clamp(cam.y, LH / 2, H - LH / 2);
  let ox = Math.round(LW / 2 - cx), oy = Math.round(LH / 2 - cy);
  if (shake > 0) { ox += Math.round(rnd(-3, 3) * shake * 2.5); oy += Math.round(rnd(-3, 3) * shake * 2.5); }
  g.setTransform(1, 0, 0, 1, ox, oy);
  const x0 = Math.max(0, -ox), y0 = Math.max(0, -oy), x1 = Math.min(W, LW - ox), y1 = Math.min(H, LH - oy);
  if (x1 > x0 && y1 > y0) g.drawImage(field, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);

  const playing = state === 'play';
  for (const tr of trailers) { if (playing && cb.tank > 0) drawZone(tr); drawTrailer(tr); }
  for (const s of stones) drawStone(s);
  drawCombine();
  drawBarn();
  for (const p of parts) {
    const sz = p.smoke ? 2 + Math.floor((1 - p.life / p.max) * 4) : 1;
    R(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz, p.col);
  }
  if (playing && cb.tank >= TANK_MAX && !cb.unloading) {
    let nt = trailers[0], nd = Infinity;
    for (const tr of trailers) { const d = Math.hypot(tr.x - cb.x, tr.y - cb.y); if (d < nd) { nd = d; nt = tr; } }
    drawArrowTo(nt);
  }
  // Tageslicht: Morgengrauen -> Mittag -> Abendrot -> Nacht
  const sky = skyColor(dayProgress());
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgb(' + sky.join(',') + ')'; g.fillRect(0, 0, LW, LH);
  g.restore();
  const dark = 1 - (sky[0] * 0.3 + sky[1] * 0.5 + sky[2] * 0.2) / 255;
  if (dark > 0.2) drawLights(Math.min(1, (dark - 0.2) * 2.2));
  for (const f of floats) drawText(f.txt, f.x, f.y, 1, f.col, PAL.out, 'center');
  g.setTransform(1, 0, 0, 1, 0, 0);
}

const HEART = [0b0110110, 0b1111111, 0b1111111, 0b0111110, 0b0011100, 0b0001000];
function drawHeart(x, y, col) {
  for (let r = 0; r < 6; r++) for (let b = 0; b < 7; b++) if ((HEART[r] >> (6 - b)) & 1) R(x + b + 1, y + r + 1, 1, 1, PAL.out);
  for (let r = 0; r < 6; r++) for (let b = 0; b < 7; b++) if ((HEART[r] >> (6 - b)) & 1) R(x + b, y + r, 1, 1, r === 1 && b === 1 ? '#ffd0c0' : col);
}
// Tagesbalken über die ganze obere Kante: Himmel von Morgen bis Nacht, Sonne wandert mit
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
const BAR_H = 16;
function drawSunBar() {
  const y0 = 0, h = safeT + BAR_H;
  for (let x = 0; x < LW; x++) {
    const c = barSky(x / (LW - 1));
    R(x, y0, 1, h, 'rgb(' + c.join(',') + ')');
  }
  // vergangene Zeit leicht abgedunkelt
  const p = dayProgress(), sx = Math.round(p * (LW - 11)) + 5;
  R(0, y0, sx, h, 'rgba(0,0,0,0.25)');
  // Horizont + Kante
  R(0, h - 3, LW, 2, '#3f7a28'); R(0, h - 1, LW, 1, PAL.out);
  // Sonne auf einem flachen Bogen (bleibt ganz im Balken)
  const sy = Math.round(safeT + 6 - Math.sin(p * Math.PI) * 3);
  const low = p < 0.12 || p > 0.86, col = low ? '#ff8a3a' : '#ffe46a', glow = low ? '#ffb070' : '#fff6b0';
  if (Math.floor(t * 3) % 2 === 0) for (const [dx, dy] of [[-2, 3], [8, 3], [3, -2], [3, 8]]) R(sx - 3 + dx, sy + dy, 1, 1, glow);
  for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if ((SUN[r] >> (6 - b)) & 1) {
    R(sx - 3 + b + 1, sy + r + 1, 1, 1, PAL.out);
  }
  for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if ((SUN[r] >> (6 - b)) & 1) {
    R(sx - 3 + b, sy + r, 1, 1, r < 2 && b < 4 ? glow : col);
  }
}

// Kleine Weizenähre als Symbol für die Punkte
const EAR = ['..#..', '.#.#.', '.###.', '#.#.#', '.###.', '#.#.#', '.###.', '..#..', '..#..', '..#..'];
function drawEar(x, y) {
  EAR.forEach((row, r) => [...row].forEach((ch, b) => { if (ch === '#') R(x + b + 1, y + r + 1, 1, 1, PAL.out); }));
  EAR.forEach((row, r) => [...row].forEach((ch, b) => { if (ch === '#') R(x + b, y + r, 1, 1, r < 7 ? (b < 2 ? PAL.grainHi : PAL.y1) : PAL.y2); }));
}
// Runde Tankanzeige, die sich von unten füllt
function drawTankGauge(cx, cy, r, level, full) {
  const fillY = cy + (r - 2) - level * (2 * (r - 2) + 1);
  const blink = full && Math.floor(t * 6) % 2;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.4) continue;
    const px = cx + x, py = cy + y;
    let c;
    if (d > r - 0.6) c = PAL.out;
    else if (d > r - 1.6) c = PAL.white;
    else if (py > fillY) {
      if (py - fillY < 1.5) c = blink ? '#fff' : PAL.grainHi;            // Kornoberfläche
      else c = blink ? PAL.redHi : ((x + py) % 5 === 0 ? PAL.grainHi : (y > r * 0.5 ? PAL.y2 : PAL.grain));
    } else c = (x < -r * 0.3 && y < -r * 0.3) ? PAL.blue2 : PAL.blue4;
    R(px, py, 1, 1, c);
  }
  R(cx - Math.round(r * 0.45), cy - Math.round(r * 0.55), 2, 1, 'rgba(255,255,255,0.7)'); // Glanzpunkt
}

function drawHUD() {
  drawSunBar();
  const top = safeT + BAR_H + 4;
  // Punkte: Ähre + Zahl
  const sTxt = String(Math.floor(score));
  const pw = textW(sTxt, 2) + 22;
  panel(4, top, pw, 20);
  drawEar(8, top + 5);
  drawText(sTxt, 17, top + 4, 2, '#fff');
  // Uhrzeit
  const tt = clockText();
  const late = time <= HOUR * 2;
  const tw = textW(tt, 2) + 10;
  panel(LW - 4 - tw, top, tw, 20);
  drawText(tt, LW - 4 - tw + 5, top + 4, 2, late && Math.floor(t * 3) % 2 ? '#ffb347' : '#fff');
  // Leben
  for (let i = 0; i < LIVES; i++) {
    const on = !(lives === 1 && Math.floor(t * 3) % 2);
    drawHeart(LW - 4 - (LIVES - i) * 10, top + 25, i < lives ? (on ? PAL.redHi : '#ff9a7a') : '#4a4a4a');
  }
  if (!cb.moving && Math.floor(t * 2) % 2 === 0) drawText('TIPPEN ZUM LOSFAHREN', LW / 2, LH * 0.38, LW >= 260 ? 2 : 1, '#fff', PAL.out, 'center');
  // Tank als Kreis
  const full = cb.tank >= TANK_MAX, gr = 11;
  drawTankGauge(4 + gr + 1, top + 25 + gr, gr, cb.tank / TANK_MAX, full);
  if (full && Math.floor(t * 3) % 2 === 0) drawText('TANK VOLL! AB ZUM ANHÄNGER', LW / 2, top + 30, 1, PAL.y1, PAL.out, 'center');
}

function drawMenu() {
  R(0, 0, LW, LH, 'rgba(8,16,4,0.45)');
  const compact = LH < 320;
  const sc = Math.max(2, Math.min(compact ? 6 : 7, Math.floor((LW - 24) / 29)));
  let y = compact ? safeT + 8 : Math.max(safeT + 10, Math.round(LH * 0.1));
  const bob = Math.round(Math.sin(t * 2.5) * 2);
  drawTitle('FAHRM', LW / 2, y + bob, sc);
  y += 7 * sc + 14;
  const lines = [
    ['KORN ZUM TRECKER LINKS', PAL.y1],
    ['3 STEINE = KAPUTT!', PAL.redHi]
  ];
  const pw = Math.min(LW - 12, 176), ph = lines.length * 11 + 9;
  panel((LW - pw) / 2, y, pw, ph);
  lines.forEach((l, i) => drawText(l[0], LW / 2, y + 6 + i * 11, 1, l[1], PAL.out, 'center'));
  y += ph + 12;
  drawText('REKORD: ' + best, LW / 2, y, 1, PAL.y1, PAL.out, 'center');
  y += 16;
  if (Math.floor(t * 2) % 2 === 0) drawText('TIPPEN ZUM STARTEN', LW / 2, y, LW >= 230 ? 2 : 1, '#fff', PAL.out, 'center');
  // Ton-Schalter
  const label = 'TON: ' + (Snd.muted ? 'AUS' : 'AN');
  const bw = textW(label) + 12, bh = 15, bx = Math.round((LW - bw) / 2), byy = LH - safeB - bh - 8;
  panel(bx, byy, bw, bh);
  drawText(label, LW / 2, byy + 4, 1, Snd.muted ? '#aaa' : '#fff', PAL.out, 'center');
  soundBtn = { x: bx - 6, y: byy - 6, w: bw + 12, h: bh + 12 };
  installBtn = null;
  const offer = App.offer;
  if (offer === 'button') {
    const il = 'APP INSTALLIEREN', iw = textW(il) + 14, ix = Math.round((LW - iw) / 2), iy = byy - bh - 10;
    panel(ix, iy, iw, bh);
    drawText(il, LW / 2, iy + 4, 1, PAL.y1, PAL.out, 'center');
    installBtn = { x: ix - 6, y: iy - 5, w: iw + 12, h: bh + 9 };
  } else if (offer === 'ios') {
    drawText('ALS APP: TEILEN > ZUM HOME-BILDSCHIRM', LW / 2, byy - 14, 1, '#fff', PAL.out, 'center');
  }
}

function drawOver() {
  R(0, 0, LW, LH, 'rgba(8,16,4,0.55)');
  const pw = Math.min(LW - 16, 190), ph = 140;
  const x = Math.round((LW - pw) / 2), y = Math.round(Math.max(safeT + 8, (LH - ph) / 2 - 20));
  panel(x, y, pw, ph);
  drawText(fieldDone ? 'FELD FERTIG!' : broken ? 'KAPUTT!' : 'FEIERABEND!', LW / 2, y + 8, 2, '#ffb347', PAL.out, 'center');
  drawText('ABGELADENES KORN', LW / 2, y + 30, 1, '#fff', PAL.out, 'center');
  const shown = Math.floor(finalScore * Math.min(1, (t - overAt) / 1.2));
  drawText(String(shown), LW / 2, y + 42, 4, PAL.y1, PAL.y3, 'center');
  if (newBest && Math.floor(t * 4) % 2 === 0) drawText('NEUER REKORD!', LW / 2, y + 74, 1, PAL.redHi, PAL.out, 'center');
  if (fieldDone) drawText('BONUS ' + clockText() + ' UHR: +' + bonus, LW / 2, y + 88, 1, PAL.y1, PAL.out, 'center');
  drawText('FELD GEERNTET: ' + Math.floor(100 * (1 - remaining / (COLS * ROWS))) + '%', LW / 2, y + 100, 1, '#bbb', PAL.out, 'center');
  drawText('STEINE: ' + stonesHit + '   REKORD: ' + best, LW / 2, y + 112, 1, '#bbb', PAL.out, 'center');
  if (t - overAt > 1.0 && Math.floor(t * 2) % 2 === 0) drawText('TIPPEN = NOCHMAL', LW / 2, y + 126, 1, '#fff', PAL.out, 'center');
  const label = 'MENÜ', bw = textW(label) + 16, bh = 15, bx = Math.round((LW - bw) / 2), byy = y + ph + 10;
  panel(bx, byy, bw, bh);
  drawText(label, LW / 2, byy + 4, 1, '#fff', PAL.out, 'center');
  menuBtn = { x: bx - 8, y: byy - 6, w: bw + 16, h: bh + 12 };
}

function render() {
  drawWorld();
  if (state === 'play') drawHUD();
  else if (state === 'menu') drawMenu();
  else drawOver();
  ctx.drawImage(lo, 0, 0, LW * px, LH * px);
  if (scanPat) { ctx.fillStyle = scanPat; ctx.fillRect(0, 0, cv.width, cv.height); }
}

// ---------- Hauptschleife ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; dtLast = dt;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
newWorld(false);
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
