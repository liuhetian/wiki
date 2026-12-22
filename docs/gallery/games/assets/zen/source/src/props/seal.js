import * as THREE from 'three';

// The two characters are cut stroke by stroke, like a seal, so they do not depend on any font.
// Coordinates: 16 wide, 12 high, y down.
const JING = [ // 静
  [[1, 1.0], [6.6, 1.0]], [[1.5, 2.7], [6.1, 2.7]], [[0.4, 4.4], [7.2, 4.4]], [[3.8, -0.3], [3.8, 4.4]],
  [[1.7, 6.0], [1.7, 9.6], [0.9, 12]], [[1.7, 6.0], [6.0, 6.0], [6.0, 12], [5.0, 11.8]], [[1.7, 7.8], [6.0, 7.8]], [[1.7, 9.6], [6.0, 9.6]],
  [[10.6, -0.4], [9.9, 1.1], [8.5, 2.7]], [[10.2, 0.9], [13.6, 0.9], [12.3, 2.9]],
  [[9.2, 3.2], [14.2, 3.2], [14.2, 8.4]], [[8.0, 5.8], [15.8, 5.8]], [[9.2, 8.4], [14.2, 8.4]], [[11.7, 3.2], [11.7, 12], [10.0, 11.5]],
];
const TING = [ // 庭
  [[8.3, -0.5], [8.7, 0.9]], [[1.8, 1.4], [15.5, 1.4]], [[1.8, 1.4], [1.8, 7.4], [0.5, 12]],
  [[3.3, 3.8], [6.3, 3.8], [4.3, 6.3]], [[4.0, 6.5], [6.6, 6.5], [5.6, 9.2], [2.8, 12.0]], [[3.5, 8.9], [5.6, 10.6], [8.6, 11.8], [15.9, 11.9]],
  [[14.6, 2.9], [12, 3.5], [8.4, 3.8]], [[11.6, 3.5], [11.6, 9.3]], [[7.9, 6.3], [15.4, 6.3]], [[8.6, 9.3], [14.8, 9.3]],
];

export const SEAL_RATIO = 1.1; // height / width

/** White characters on a red ground, edges nicked, ink uneven. Returns a canvas: r = pigment. */
export function paintSeal(size = 512) {
  const c = document.createElement('canvas'); c.width = size; c.height = Math.round(size * SEAL_RATIO);
  const g = c.getContext('2d'), W = c.width, H = c.height;
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // ground: a hand-cut square, never quite straight
  g.fillStyle = '#fff';
  g.beginPath();
  const m = W * 0.035, pts = [];
  const side = (x0, y0, x1, y1) => { for (let i = 0; i < 14; i++) pts.push([x0 + ((x1 - x0) * i) / 14 + (rnd() - 0.5) * W * 0.014, y0 + ((y1 - y0) * i) / 14 + (rnd() - 0.5) * W * 0.014]); };
  const r = W * 0.05;
  side(m + r, m, W - m - r, m); side(W - m, m + r, W - m, H - m - r); side(W - m - r, H - m, m + r, H - m); side(m, H - m - r, m, m + r);
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
  // characters cut out
  g.globalCompositeOperation = 'destination-out';
  g.lineJoin = 'miter'; g.lineCap = 'square'; g.strokeStyle = '#000';
  const pad = W * 0.125, bw = W - pad * 2, gap = H * 0.062, bh = (H - pad * 2 - gap) / 2;
  [JING, TING].forEach((glyph, k) => {
    const x0 = pad, y0 = pad + k * (bh + gap);
    for (const line of glyph) {
      g.lineWidth = W * 0.0345 * (0.94 + rnd() * 0.14);
      g.beginPath();
      line.forEach(([x, y], i) => { const px = x0 + (x / 16) * bw, py = y0 + (y / 12) * bh; i ? g.lineTo(px, py) : g.moveTo(px, py); });
      g.stroke();
    }
  });
  // nicks along the rim
  for (let i = 0; i < 16; i++) {
    const a = Math.floor(rnd() * 4), t = rnd(), q = W * (0.006 + rnd() * 0.018);
    const x = a === 0 ? m : a === 1 ? W - m : t * W, y = a === 2 ? m : a === 3 ? H - m : t * H;
    g.beginPath(); g.arc(x, y, q, 0, 7); g.fill();
  }
  return c;
}

/** Today, top to bottom, in Chinese numerals. */
export function dateText(d = new Date()) {
  const N = '〇一二三四五六七八九';
  const two = (n) => (n < 10 ? N[n] : n === 10 ? '十' : n < 20 ? `十${N[n - 10]}` : `${N[Math.floor(n / 10)]}十${n % 10 ? N[n % 10] : ''}`);
  return `${[...String(d.getFullYear())].map((c) => N[+c]).join('')}年${two(d.getMonth() + 1)}月${two(d.getDate())}日`;
}

/** The date as one column of brush-weight characters; alpha = ink. */
export function paintDate(text) {
  const cell = 96, c = document.createElement('canvas');
  c.width = 128; c.height = cell * text.length + 32;
  const g = c.getContext('2d');
  g.font = '76px "Kaiti SC", "STKaiti", "KaiTi", "TW-Kai", "LXGW WenKai", "Noto Serif SC", "Noto Serif CJK SC", "Songti SC", "SimSun", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  [...text].forEach((ch, i) => { g.save(); g.translate(64 + Math.sin(i * 2.3) * 2, 16 + cell * (i + 0.5)); g.rotate(Math.sin(i * 1.7) * 0.02); g.fillText(ch, 0, 0); g.restore(); });
  return c;
}

export const canvasTexture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t; };
