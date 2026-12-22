import * as THREE from 'three';
import { Rand } from '../core/rand.js';
import { CELL_D, CELL_W, MASK_H, MASK_W } from '../config.js';

export const WR_W = 360;
export const WR_H = 240;

/** Lattice value noise with a seeded table: smooth, cheap, and repeatable. */
function makeNoise(r) {
  const n = 64;
  const t = new Float32Array(n * n);
  for (let i = 0; i < t.length; i++) t[i] = r.next();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const x0 = xi & 63, x1 = (xi + 1) & 63, y0 = (yi & 63) * n, y1 = ((yi + 1) & 63) * n;
    const a = t[y0 + x0] + (t[y0 + x1] - t[y0 + x0]) * fx;
    const b = t[y1 + x0] + (t[y1 + x1] - t[y1 + x0]) * fx;
    return a + (b - a) * fy;
  };
}

/**
 * Wrinkle heights of one cell of cloth, seeded. Three kinds of shape are mixed:
 *   broad   soft puffs, gone after one pass
 *   crumple a net of small sharp ridges, like linen pulled out of the basket
 *   folds   a few long deep creases; these resist the iron and need a second pass
 * Built a few rows at a time (`step`) so a new cell never costs a frame.
 */
export class WrinkleField {
  constructor(seed, { folds = 5, gentle = 0 } = {}) {
    const r = new Rand(seed);
    this.n1 = makeNoise(r);
    this.n2 = makeNoise(r);
    this.gentle = gentle;
    this.data = new Uint16Array(WR_W * WR_H * 2);
    this.deep = new Float32Array(MASK_W * MASK_H); // 0..1 how much a spot resists
    this.high = new Float32Array(MASK_W * MASK_H); // height for things lying on the cloth
    this.owner = new Int8Array(MASK_W * MASK_H).fill(-1); // which fold a spot belongs to
    this._deepHi = new Float32Array(WR_W * WR_H);
    this._ownHi = new Int8Array(WR_W * WR_H);
    this._highHi = new Float32Array(WR_W * WR_H);
    this.row = 0;
    this.off = [r.float(0, 40), r.float(0, 40), r.float(0, 40), r.float(0, 40)];
    this.dirs = Array.from({ length: 5 }, () => { const a = r.float(0, Math.PI); return [Math.cos(a), Math.sin(a), r.float(0, 10)]; });
    // long folds: gently bent lines right across the cell, spread out so that none is missed
    this.folds = Array.from({ length: folds }, (_, i) => {
      const cx = -CELL_W / 2 + ((i + r.float(0.25, 0.75)) / folds) * CELL_W;
      const a = Math.PI / 2 + r.float(-0.85, 0.85);
      return {
        x: cx, z: r.float(-2.5, 2.5), dx: Math.cos(a), dz: Math.sin(a), len: r.float(3.2, 6.4),
        h: r.float(0.5, 0.74), w: r.float(0.3, 0.42), bend: r.float(-0.07, 0.07), wob: r.float(0, 20), side: r.chance(0.5) ? 1 : -1,
      };
    });
  }

  get ready() { return this.row >= WR_H; }

  step(rows = 12) {
    const end = Math.min(WR_H, this.row + rows);
    for (; this.row < end; this.row++) this._row(this.row);
    if (this.row === WR_H && this._deepHi) this._finish();
    return this.ready;
  }

  _row(j) {
    const { n1, n2, off, dirs, folds } = this;
    const z = (j / (WR_H - 1) - 0.5) * CELL_D;
    const toHalf = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < WR_W; i++) {
      const x = (i / (WR_W - 1) - 0.5) * CELL_W;
      // shared warp so ridges wander instead of running straight
      const wx = (n1(x * 0.42 + off[0], z * 0.42 + off[1]) - 0.5) * 2.6;
      const wz = (n2(x * 0.42 + off[2], z * 0.42 + off[3]) - 0.5) * 2.6;
      const X = x + wx, Z = z + wz;
      // soft puffs
      let broad = n2(X * 0.33 + off[1], Z * 0.33 + off[2]) * 0.62 + n1(X * 0.8 + off[3], Z * 0.8 + off[0]) * 0.3;
      broad = Math.max(0, broad - 0.2) * 0.72;
      // crumple: folded triangle waves in several directions make flat facets with sharp edges
      let cr = 0, amp = 0.5, fr = 0.5;
      for (let k = 0; k < 5; k++) {
        const d = dirs[k];
        const t = (X * d[0] + Z * d[1]) * fr + d[2] + cr * 0.9;
        const tri = Math.abs(t - Math.floor(t) - 0.5) * 2; // 0..1
        cr += amp * tri;
        amp *= 0.62; fr *= 1.42;
      }
      const patch = 0.45 + 0.75 * n1(x * 0.28 + off[2], z * 0.28 + off[3]);
      cr = (cr - 0.35) * 0.5 * patch;
      // long deep folds
      let fold = 0, deep = 0, own = -1;
      for (let k = 0; k < folds.length; k++) {
        const f = folds[k];
        const rx = x - f.x, rz = z - f.z;
        const s = rx * f.dx + rz * f.dz; // along
        let d = -rx * f.dz + rz * f.dx; // across
        d += f.bend * s * s * 0.5 + (n1(s * 0.5 + f.wob, f.wob) - 0.5) * 1.1;
        if (d > 2.2 || d < -2.2) continue;
        const e = 1 - Math.min(1, Math.max(0, (Math.abs(s) - f.len + 1.6) / 1.6));
        if (e <= 0) continue;
        const es = e * e * (3 - 2 * e);
        // steep on one side, sloping on the other: cloth laid over itself
        const t = d * f.side;
        const prof = t > 0 ? Math.exp(-((t / (f.w * 0.62)) ** 2)) : Math.exp(-((t / (f.w * 1.9)) ** 2));
        const v = prof * f.h * es;
        if (v > fold) fold = v;
        const dd = es * Math.exp(-((d / (f.w * 1.75)) ** 4));
        if (dd > deep) { deep = dd; own = k; }
      }
      const g = 1.06 - 0.3 * this.gentle;
      const o = (j * WR_W + i) * 2;
      const soft = (broad + cr * 0.55) * g * (1 - deep * 0.5), hard = (cr * 0.45 * (1 - deep * 0.6) + fold) * g;
      this.data[o] = toHalf(soft);
      this.data[o + 1] = toHalf(hard);
      this._highHi[j * WR_W + i] = soft + hard;
      this._deepHi[j * WR_W + i] = deep;
      this._ownHi[j * WR_W + i] = own;
    }
  }

  _finish() {
    const kx = WR_W / MASK_W, ky = WR_H / MASK_H;
    for (let j = 0; j < MASK_H; j++) for (let i = 0; i < MASK_W; i++) {
      const o = Math.floor((j + 0.5) * ky) * WR_W + Math.floor((i + 0.5) * kx);
      this.deep[j * MASK_W + i] = this._deepHi[o];
      this.high[j * MASK_W + i] = this._highHi[o];
      if (this._deepHi[o] > 0.5) this.owner[j * MASK_W + i] = this._ownHi[o];
    }
    this._deepHi = this._highHi = this._ownHi = null;
  }

  texture() {
    while (!this.ready) this.step(WR_H);
    const t = new THREE.DataTexture(this.data, WR_W, WR_H, THREE.RGFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
}
