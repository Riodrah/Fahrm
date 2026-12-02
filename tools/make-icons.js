// Erzeugt die App-Icons (Pixel-Mähdrescher) als PNG – ohne Abhängigkeiten.
// Aufruf: node tools/make-icons.js
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const N = 64; // Icon-Raster 64x64 Pixel
const img = new Uint8Array(N * N * 4);
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
function put(x, y, c, a = 255) {
  if (x < 0 || y < 0 || x >= N || y >= N) return;
  const i = (y * N + x) * 4, [r, g, b] = hex(c), k = a / 255;
  img[i] = Math.round(img[i] * (1 - k) + r * k);
  img[i + 1] = Math.round(img[i + 1] * (1 - k) + g * k);
  img[i + 2] = Math.round(img[i + 2] * (1 - k) + b * k);
  img[i + 3] = 255;
}
const R = (x, y, w, h, c, a) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, c, a); };
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263 + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const P = {
  out: '#1a1c10', g1: '#2f8a3a', g2: '#5cc24e', g3: '#1e5a27', y1: '#f6d55c', y2: '#c9962a',
  glass: '#6fc8ec', glassHi: '#c8f2ff', white: '#ecece0', metal: '#b8bcc0', tire: '#232323', tireHi: '#4a4a4a',
  grain: '#e9b93f', grainHi: '#ffe48a'
};

// Hintergrund: Weizenfeld mit Ähren
const wheat = ['#d9a93e', '#e6bb4e', '#f4d777', '#b8872c'];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const n = hash(x, y);
  let c = n < 0.5 ? wheat[0] : wheat[1];
  if (x % 3 === 0 && ((y + ((x / 3) | 0) * 2) & 3) < 2 && n < 0.7) c = wheat[2];
  else if (n < 0.1) c = wheat[3];
  put(x, y, c);
}
// Stoppelspur hinter dem Mähdrescher
for (let y = 40; y < N; y++) for (let x = 14; x < 50; x++) {
  const n = hash(x + 99, y);
  put(x, y, (y % 3 === 0) ? (n < 0.5 ? '#d6bd78' : '#c2a463') : (n < 0.22 ? '#8c6e3e' : n < 0.7 ? '#ad8f55' : '#b89a5c'));
}

// Mähdrescher (Blick von oben, fährt nach oben)
function combine(c) {
  const col = k => c || k;
  // Schneidwerk
  R(13, 10, 38, 11, col(P.out));
  R(12, 8, 2, 2, col(P.metal)); R(50, 8, 2, 2, col(P.metal));
  // Vorderräder / Hinterräder
  R(17, 21, 6, 13, col(P.out)); R(41, 21, 6, 13, col(P.out));
  R(18, 44, 5, 9, col(P.out)); R(41, 44, 5, 9, col(P.out));
  // Rumpf
  R(22, 20, 20, 34, col(P.out));
  if (c) return;
  R(14, 11, 36, 9, P.g3); R(14, 19, 36, 1, P.g1);
  for (let x = 14; x < 50; x += 2) put(x, 10, P.metal);
  for (const yy of [12, 16]) { R(15, yy, 34, 1, P.y1); R(15, yy + 1, 34, 1, P.y2); }
  R(14, 12, 1, 6, P.g1); R(49, 12, 1, 6, P.g1);
  for (let y = 22; y < 33; y++) { const t = (y & 1) ? P.tireHi : P.tire; R(18, y, 4, 1, t); R(42, y, 4, 1, t); }
  R(19, 45, 3, 7, P.tire); R(42, 45, 3, 7, P.tire);
  R(23, 21, 18, 32, P.g1); R(23, 21, 1, 32, P.g2); R(23, 21, 18, 1, P.g2); R(40, 21, 1, 32, P.g3); R(23, 52, 18, 1, P.g3);
  // Kabine
  R(25, 21, 14, 10, P.out); R(26, 22, 12, 8, P.white); R(27, 22, 10, 4, P.glass); R(27, 22, 4, 1, P.glassHi);
  // Korntank
  R(25, 32, 14, 12, P.out); R(26, 33, 12, 10, P.g3); R(27, 34, 10, 8, P.grain);
  R(28, 35, 3, 2, P.grainHi); R(33, 38, 2, 1, P.grainHi); R(30, 40, 2, 1, P.grainHi);
  // Motorgitter + Auspuff
  for (let y = 46; y < 51; y++) R(26, y, 12, 1, (y & 1) ? P.out : P.g3);
  R(37, 44, 2, 2, P.out);
}
// Schatten, dann Mähdrescher
const shadow = new Uint8Array(img); // Kopie zum Zurückmischen
combine('#000000');
const mask = [];
for (let i = 0; i < N * N; i++) mask.push(img[i * 4] === 0 && img[i * 4 + 1] === 0 && img[i * 4 + 2] === 0);
img.set(shadow);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (mask[y * N + x]) put(x + 2, y + 2, '#3a2a10', 110);
combine();

// ---------- PNG schreiben (nearest neighbour hochskaliert) ----------
const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = buf => { let c = -1; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    const sy = Math.floor(y * N / size);
    for (let x = 0; x < size; x++) {
      const sx = Math.floor(x * N / size), si = (sy * N + sx) * 4, di = y * (size * 4 + 1) + 1 + x * 4;
      raw[di] = img[si]; raw[di + 1] = img[si + 1]; raw[di + 2] = img[si + 2]; raw[di + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 192], ['favicon-64.png', 64]]) {
  fs.writeFileSync(path.join(outDir, name), png(size));
  console.log('icons/' + name, size + 'x' + size);
}
