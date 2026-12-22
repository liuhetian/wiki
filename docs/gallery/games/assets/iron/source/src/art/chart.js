// Turns a chart (Grid) into the two textures the cloth shader reads: stitch colours and outlines.
import * as THREE from 'three';
import { CELL_D, CELL_W, STITCH } from '../config.js';
import { GH, GW } from './grid.js';

const DIGITS = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
};
const LEAF = ['.#.', '###', '.#.'];

export class Chart {
  /** @param res pixels per stitch in the outline texture */
  constructor(res = 20) {
    this.data = new Uint8Array(GW * GH * 4);
    this.pat = new THREE.DataTexture(this.data, GW, GH, THREE.RGBAFormat);
    this.pat.colorSpace = THREE.SRGBColorSpace;
    this.pat.magFilter = this.pat.minFilter = THREE.NearestFilter;
    this.canvas = document.createElement('canvas');
    this.k = res / STITCH; // pixels per world unit
    this.canvas.width = Math.round(CELL_W * this.k);
    this.canvas.height = Math.round(CELL_D * this.k);
    this.ctx = this.canvas.getContext('2d');
    this.lin = new THREE.CanvasTexture(this.canvas);
    this.lin.colorSpace = THREE.NoColorSpace;
    this.lin.premultiplyAlpha = true;
    this.lin.flipY = false;
    this.lin.anisotropy = 4;
  }

  draw(grid, { number, thread }) {
    const d = this.data;
    for (let i = 0; i < GW * GH; i++) {
      const c = grid.px[i];
      d[i * 4] = (c >> 16) & 255; d[i * 4 + 1] = (c >> 8) & 255; d[i * 4 + 2] = c & 255; d[i * 4 + 3] = c < 0 ? 0 : 255;
    }
    this.pat.needsUpdate = true;

    // per row: where its stitches begin and end, and its liveliest colour, for the needle
    this.rows = Array.from({ length: GH }, (_, y) => {
      let x0 = -1, x1 = -1, best = 0xfaf3e4, sat = -1;
      for (let x = 0; x < GW; x++) {
        const v = grid.px[y * GW + x];
        if (v < 0) continue;
        if (x0 < 0) x0 = x;
        x1 = x;
        const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255, q = Math.max(r, g, b) - Math.min(r, g, b);
        if (q > sat) { sat = q; best = v; }
      }
      return { x0: x0 < 0 ? GW / 2 - 4 : x0, x1: x1 < 0 ? GW / 2 + 4 : x1 + 1, color: best };
    });

    const c = this.ctx, k = this.k, u = STITCH * k;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // picture space: one unit per stitch
    c.translate(this.canvas.width / 2 - (GW / 2) * u, this.canvas.height / 2 - (GH / 2) * u);
    c.scale(u, u);
    const hex = (v) => `#${v.toString(16).padStart(6, '0')}`;
    c.save();
    c.beginPath(); c.rect(-0.1, -0.1, GW + 0.2, GH + 0.2); c.clip();
    c.lineWidth = 0.17;
    for (const [x0, y0, x1, y1, col] of grid.segments()) {
      const gx = (x1 - x0) * 0.07, gy = (y1 - y0) * 0.07;
      c.strokeStyle = hex(col);
      c.beginPath(); c.moveTo(x0 + gx, y0 + gy); c.lineTo(x1 - gx, y1 - gy); c.stroke();
    }
    for (const l of grid.lines) {
      c.strokeStyle = hex(l.color);
      c.lineWidth = l.w;
      this._stitched(l.pts, l.dash, l.w);
    }
    c.restore();
    // number and corner motifs, in small crosses straight on the cloth
    c.setTransform(k, 0, 0, k, this.canvas.width / 2, this.canvas.height / 2);
    const s = 0.155;
    const glyph = (map, x, y, col) => {
      c.strokeStyle = hex(col);
      c.lineWidth = 0.052;
      map.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== '#') return;
        const a = x + i * s, b = y + j * s, e = 0.03;
        c.beginPath(); c.moveTo(a + e, b + e); c.lineTo(a + s - e, b + s - e); c.moveTo(a + s - e, b + e); c.lineTo(a + e, b + s - e); c.stroke();
      }));
    };
    if (number < 1) { this.lin.needsUpdate = true; return; }
    const str = String(number);
    const w = str.length * 4 * s - s;
    const cx = 6.35, cy = 5.36 - 2.5 * s;
    [...str].forEach((ch, i) => glyph(DIGITS[ch], cx - w / 2 + i * 4 * s, cy, thread));
    for (const side of [-1, 1]) glyph(LEAF, cx + side * (w / 2 + 0.36) - 1.5 * s, 5.36 - 1.5 * s, 0x6a8f4e);
    this.lin.needsUpdate = true;
  }

  /** A polyline as a chain of backstitches about one square long. */
  _stitched(pts, dash, w) {
    const c = this.ctx;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const [x0, y0, x1, y1] = pts.slice(i, i + 4);
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.round(len / dash));
      for (let j = 0; j < n; j++) {
        const a = (j + 0.07) / n, b = (j + 0.93) / n;
        const ax = x0 + (x1 - x0) * a, ay = y0 + (y1 - y0) * a, bx = x0 + (x1 - x0) * b, by = y0 + (y1 - y0) * b;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
        if (w < 0.3) continue;
        // twisted strands: slanted light and dark ticks across a thick thread
        const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, h = w * 0.36, m = Math.max(2, Math.round(L / (w * 0.5)));
        c.save();
        c.lineWidth = w * 0.13;
        for (let q = 0; q < m; q++) {
          const t = ((q + 0.5) / m) * L, px = ax + ux * t, py = ay + uy * t;
          c.strokeStyle = q % 2 ? 'rgba(255,250,235,.34)' : 'rgba(40,25,15,.30)';
          c.beginPath(); c.moveTo(px - ux * h * 0.8 - uy * h, py - uy * h * 0.8 + ux * h); c.lineTo(px + ux * h * 0.8 + uy * h, py + uy * h * 0.8 - ux * h); c.stroke();
        }
        c.restore();
      }
    }
  }

  dispose() { this.pat.dispose(); this.lin.dispose(); this.canvas.width = this.canvas.height = 0; }
}
