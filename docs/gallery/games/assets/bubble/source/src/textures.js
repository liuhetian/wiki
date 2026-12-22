import * as THREE from 'three';
import { Rand } from './rand.js';

/** Canvas texture helper. `draw(ctx, w, h)`. */
export function canvasTexture(w, h, draw, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * Tileable creased film: random heights on a jittered, randomly triangulated grid, three octaves.
 * Mostly flat facets with tight, slightly rounded folds. RG = gradient, B = height (-1..1), A = fold strength.
 */
export function crumpleTexture(size = 512, seed = 5) {
  const R = new Rand(seed);
  const H = new Float32Array(size * size);
  const octave = (n, amp) => {
    const px = [], pz = [], ph = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      px.push((i + R.float(0.08, 0.92)) / n); pz.push((j + R.float(0.08, 0.92)) / n); ph.push(R.float(-1, 1) * amp);
    }
    const at = (i, j) => {
      const ii = ((i % n) + n) % n, jj = ((j % n) + n) % n, k = jj * n + ii;
      return [px[k] + (i - ii) / n, pz[k] + (j - jj) / n, ph[k]];
    };
    const raster = (a, b, c) => {
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-9) return;
      const x0 = Math.floor(Math.min(a[0], b[0], c[0]) * size), x1 = Math.ceil(Math.max(a[0], b[0], c[0]) * size);
      const y0 = Math.floor(Math.min(a[1], b[1], c[1]) * size), y1 = Math.ceil(Math.max(a[1], b[1], c[1]) * size);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = x / size, v = y / size;
        const l1 = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / d;
        const l2 = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const X = ((x % size) + size) % size, Y = ((y % size) + size) % size;
        tmp[Y * size + X] = l1 * a[2] + l2 * b[2] + l3 * c[2];
      }
    };
    const tmp = new Float32Array(size * size);
    for (let j = -1; j < n; j++) for (let i = -1; i < n; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (R.chance(0.5)) { raster(a, b, c); raster(a, c, d); } else { raster(a, b, d); raster(b, c, d); }
    }
    for (let k = 0; k < H.length; k++) H[k] += tmp[k];
  };
  octave(5, 1); octave(11, 0.5); octave(23, 0.2);
  for (let pass = 0; pass < 3; pass++) { // round the folds off a little so highlights run along them
    const t = H.slice();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const at = (X, Y) => t[((Y + size) % size) * size + ((X + size) % size)];
      H[y * size + x] = (4 * at(x, y) + 2 * (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) + at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1)) / 16;
    }
  }
  const data = new Uint16Array(size * size * 4);
  const hf = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const g = (X, Y) => H[((Y + size) % size) * size + ((X + size) % size)];
    const k = y * size + x;
    data[k * 4] = hf((g(x + 1, y) - g(x - 1, y)) * size / 2 / 16);
    data[k * 4 + 1] = hf((g(x, y + 1) - g(x, y - 1)) * size / 2 / 16);
    data[k * 4 + 2] = hf(H[k] / 1.7);
    data[k * 4 + 3] = hf(Math.min(1, Math.abs(g(x + 2, y) + g(x - 2, y) + g(x, y + 2) + g(x, y - 2) - 4 * g(x, y)) * size / 55));
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

let shared = null;
/** The one creased-film texture everybody uses: plastic, paper ball, tape, cardboard dents. */
export const crumple = () => (shared ??= crumpleTexture());

/** Kraft liner: fibres, flecks and faint corrugation shadow. */
export function kraftTexture(seed = 1, { flute = true } = {}) {
  const R = new Rand(seed);
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#b98d5e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { // cloudy pulp
      const x = R.float(0, w), y = R.float(0, h), r = R.float(30, 130);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const c = R.chance(0.5) ? '255,226,180' : '92,58,26';
      gr.addColorStop(0, `rgba(${c},${R.float(0.015, 0.05)})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (flute) for (let y = 0; y < h; y += 16) {
      g.fillStyle = `rgba(70,42,16,${R.float(0.025, 0.06)})`; g.fillRect(0, y, w, 6);
      g.fillStyle = `rgba(255,232,190,${R.float(0.015, 0.04)})`; g.fillRect(0, y + 8, w, 4);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const x = R.float(0, w), y = R.float(0, h), a = R.float(-0.5, 0.5) + (R.chance(0.3) ? 1.5 : 0), l = R.float(3, 22);
      const dark = R.chance(0.62);
      g.strokeStyle = dark ? `rgba(84,50,20,${R.float(0.05, 0.2)})` : `rgba(255,236,200,${R.float(0.05, 0.2)})`;
      g.lineWidth = R.float(0.5, 1.3);
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + R.float(-3, 3), y + Math.sin(a) * l * 0.5 + R.float(-3, 3), x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,34,12,${R.float(0.15, 0.5)})`; g.fillRect(R.float(0, w), R.float(0, h), R.float(0.6, 2), R.float(0.6, 1.6)); }
  }, { repeat: true });
}

/** Cut edge of corrugated board: two liners and the wave between them. Tiles along u. */
export function fluteTexture() {
  return canvasTexture(512, 64, (g, w, h) => {
    g.fillStyle = '#4b3116'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#a07848'; g.lineWidth = 9; g.beginPath();
    for (let x = -4; x <= w + 4; x++) { const y = h / 2 + Math.sin((x / w) * Math.PI * 2 * 8) * (h * 0.31); x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    g.strokeStyle = 'rgba(214,176,120,.55)'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#b08753'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9);
    g.fillStyle = 'rgba(240,206,150,.5)'; g.fillRect(0, 0, w, 2.5); g.fillRect(0, h - 3, w, 3);
  }, { repeat: true });
}

/** Courier form with an invented bar code and everything personal scribbled out. */
export function labelTexture(seed = 3) {
  const R = new Rand(seed);
  return canvasTexture(720, 1040, (g, w, h) => {
    g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2c2a28'; g.lineWidth = 4; g.strokeRect(22, 22, w - 44, h - 44);
    g.lineWidth = 2.5;
    for (const y of [150, 300, 560, 760]) { g.beginPath(); g.moveTo(22, y); g.lineTo(w - 22, y); g.stroke(); }
    g.beginPath(); g.moveTo(100, 300); g.lineTo(100, 760); g.moveTo(470, 760); g.lineTo(470, h - 22); g.stroke();
    g.fillStyle = '#2c2a28';
    g.font = '700 66px "Noto Sans SC","Noto Sans CJK SC","PingFang SC",sans-serif';
    g.textBaseline = 'middle';
    g.fillText('轻拿轻放', 46, 90);
    g.font = '500 24px "Noto Sans SC","Noto Sans CJK SC","PingFang SC",sans-serif';
    g.fillText('内装易碎品', w - 190, 70); g.fillText('请当面拆开', w - 190, 108);
    const bars = (x0, y0, bw, bh) => { let x = x0; while (x < x0 + bw) { const k = R.pick([3, 3, 5, 8, 11]); if (x + k > x0 + bw) break; g.fillRect(x, y0, k, bh); x += k + R.pick([3, 4, 6, 9]); } };
    bars(60, 172, w - 120, 106);
    g.font = '700 44px "Noto Sans SC","Noto Sans CJK SC","PingFang SC",sans-serif';
    g.fillText('收', 40, 430); g.fillText('寄', 40, 660);
    // marker over the private lines
    const scribble = (x, y, l, t) => {
      g.fillStyle = 'rgba(44,42,40,.55)'; for (let i = 0; i < l; i += 17) g.fillRect(x + i, y - 8 + R.float(-2, 2), R.float(6, 14), R.float(8, 17));
      g.strokeStyle = 'rgba(22,22,26,.93)'; g.lineWidth = t; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 6, y);
      for (let i = 0; i <= l; i += 12) g.lineTo(x + i, y + Math.sin(i * 0.21) * 7 + R.float(-3, 3));
      g.stroke();
    };
    scribble(128, 350, 190, 25); scribble(360, 350, 250, 25); scribble(128, 420, 500, 27); scribble(128, 486, 380, 27);
    scribble(128, 610, 170, 23); scribble(128, 680, 450, 25);
    g.fillStyle = '#2c2a28'; bars(60, 800, 370, 120);
    g.font = '500 22px "Noto Sans SC","Noto Sans CJK SC","PingFang SC",sans-serif';
    g.fillText('· · · · · · · · · · · · · · ·', 64, 950);
    // wine-glass pictogram, hand drawn
    g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = '#2c2a28'; g.beginPath();
    g.moveTo(530, 800); g.lineTo(540, 866); g.quadraticCurveTo(582, 912, 624, 866); g.lineTo(634, 800); g.closePath();
    g.moveTo(582, 892); g.lineTo(582, 956); g.moveTo(540, 960); g.lineTo(624, 960); g.stroke();
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,108,92,${R.float(0.02, 0.1)})`; g.fillRect(R.float(0, w), R.float(0, h), R.float(1, 3), R.float(1, 2)); }
  });
}
