import * as THREE from 'three';
import { SAND } from './config.js';

/**
 * Distance to the nearest obstacle over the garden, on a coarse grid. One field serves everything
 * that has to respect the stones: where the rake may go, the shape of the rings around them, which
 * sand counts, and the ink pooling at their feet.
 */
export class ObstacleField {
  constructor() {
    this.ppu = 9;
    this.pad = 2.2;
    this.minX = -SAND.w / 2 - this.pad; this.minZ = -SAND.d / 2 - this.pad;
    this.w = Math.round((SAND.w + this.pad * 2) * this.ppu);
    this.h = Math.round((SAND.d + this.pad * 2) * this.ppu);
    this.d = new Float32Array(this.w * this.h).fill(50);
    this.texture = new THREE.DataTexture(this.d, this.w, this.h, THREE.RedFormat, THREE.FloatType);
    this.texture.internalFormat = 'R16F';
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 4;
    this.uniforms = {
      uSdf: { value: this.texture },
      uSdfRect: { value: new THREE.Vector4(this.minX, this.minZ, this.ppu / this.w, this.ppu / this.h) },
    };
    this.g = { x: 0, z: 0 };
  }

  /** blobs: [{ x, z, contour: Float32Array of radii by angle }] */
  build(blobs) {
    const { w, h, ppu } = this;
    const shapes = blobs.map((b) => {
      const N = b.contour.length, pts = new Float32Array(N * 2);
      let max = 0;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, r = b.contour[i];
        pts[i * 2] = Math.cos(a) * r; pts[i * 2 + 1] = Math.sin(a) * r; max = Math.max(max, r);
      }
      return { ...b, N, pts, max };
    });
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = this.minX + (i + 0.5) / ppu, z = this.minZ + (j + 0.5) / ppu;
      let d = 50;
      for (const s of shapes) d = smin(d, distTo(s, x - s.x, z - s.z), 0.5);
      this.d[j * w + i] = d;
    }
    this.texture.needsUpdate = true;
  }

  /** Bilinear distance at a world point. */
  at(x, z, d = this.d) {
    let fx = (x - this.minX) * this.ppu - 0.5, fz = (z - this.minZ) * this.ppu - 0.5;
    fx = fx < 0 ? 0 : fx > this.w - 1.001 ? this.w - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > this.h - 1.001 ? this.h - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * this.w + i;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + this.w] * (1 - u) + d[k + this.w + 1] * u) * v;
  }

  /** B-spline version: no facets, for the rings. */
  smooth(x, z) {
    const fx = (x - this.minX) * this.ppu - 0.5, fz = (z - this.minZ) * this.ppu - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    if (i < 1 || j < 1 || i > this.w - 3 || j > this.h - 3) return this.at(x, z);
    const u2 = u * u, u3 = u2 * u, v2 = v * v, v3 = v2 * v;
    const a0 = (1 - 3 * u + 3 * u2 - u3) / 6, a1 = (4 - 6 * u2 + 3 * u3) / 6, a2 = (1 + 3 * u + 3 * u2 - 3 * u3) / 6, a3 = u3 / 6;
    const b0 = (1 - 3 * v + 3 * v2 - v3) / 6, b1 = (4 - 6 * v2 + 3 * v3) / 6, b2 = (1 + 3 * v + 3 * v2 - 3 * v3) / 6, b3 = v3 / 6;
    const d = this.d, W = this.w;
    let k = (j - 1) * W + i - 1, s = 0;
    s += b0 * (a0 * d[k] + a1 * d[k + 1] + a2 * d[k + 2] + a3 * d[k + 3]); k += W;
    s += b1 * (a0 * d[k] + a1 * d[k + 1] + a2 * d[k + 2] + a3 * d[k + 3]); k += W;
    s += b2 * (a0 * d[k] + a1 * d[k + 1] + a2 * d[k + 2] + a3 * d[k + 3]); k += W;
    s += b3 * (a0 * d[k] + a1 * d[k + 1] + a2 * d[k + 2] + a3 * d[k + 3]);
    return s;
  }

  /** Unit vector pointing away from the nearest obstacle. */
  normal(x, z, out = this.g) {
    const e = 0.14;
    out.x = this.at(x + e, z) - this.at(x - e, z);
    out.z = this.at(x, z + e) - this.at(x, z - e);
    const l = Math.hypot(out.x, out.z) || 1;
    out.x /= l; out.z /= l;
    return out;
  }

  /**
   * Room for the middle of a rake: > 0 free, 0 on the line it may follow, < 0 too close.
   *
   * Not just distance minus clearance: the free space is first opened with a small disc, so gaps
   * the rake would only just squeeze through are closed and inner corners are rounded, then the
   * field is blurred a little, because every wobble of its zero line ends up as a wobble in the sand.
   */
  room(clearance, turn) {
    const { w, h, ppu } = this, g = new Float32Array(w * h), f = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = this.minX + (i + 0.5) / ppu, z = this.minZ + (j + 0.5) / ppu, k = j * w + i;
      g[k] = Math.min(this.d[k] - clearance, BOUND.x - Math.abs(x), BOUND.z - Math.abs(z));
      f[k] = g[k] >= turn ? 0 : 1e8;
    }
    edt(f, w, h);
    for (let k = 0; k < f.length; k++) if (f[k] > 0) g[k] = turn - Math.sqrt(f[k]) / ppu;
    for (let i = 0; i < 4; i++) blur(g, f, w, h);
    return new Room(this, g);
  }

  /** Distance of every point to the nearest place where the middle of the rake may stand. */
  reach(room) {
    const f = Float32Array.from(room.d, (v) => (v >= -0.03 ? 0 : 1e8));
    edt(f, this.w, this.h);
    return (x, z) => Math.sqrt(f[this._cell(x, z)]) / this.ppu;
  }

  _cell(x, z) {
    const i = Math.max(0, Math.min(this.w - 1, Math.floor((x - this.minX) * this.ppu)));
    return Math.max(0, Math.min(this.h - 1, Math.floor((z - this.minZ) * this.ppu))) * this.w + i;
  }
}

/** Half extents of where the hand may send the rake, and of where it may swing on its own: a turn at
 *  the edge runs out over the paper and comes back. */
export const EDGE = { x: SAND.w / 2 + 0.35, z: SAND.d / 2 + 0.35 };
export const BOUND = { x: SAND.w / 2 + 1.5, z: SAND.d / 2 + 1.5 };

class Room {
  constructor(grid, d) { this.grid = grid; this.d = d; this.g = { x: 0, z: 0 }; }
  at(x, z) { return this.grid.at(x, z, this.d); }
  /** Unit vector towards more room. */
  normal(x, z, out = this.g) {
    const e = 0.2;
    out.x = this.at(x + e, z) - this.at(x - e, z); out.z = this.at(x, z + e) - this.at(x, z - e);
    const l = Math.hypot(out.x, out.z) || 1;
    out.x /= l; out.z /= l;
    return out;
  }

  /**
   * Walking distance from everywhere to (x, z), round the stones, on cells of 2×2 (a bucket-queue
   * Dijkstra, well under a millisecond). Kept until the goal has moved on.
   */
  aim(x, z) {
    const G = this.grid, w = this.gw = G.w >> 1, h = this.gh = G.h >> 1;
    if (!this.go) {
      this.go = new Int32Array(w * h); this.open = new Uint8Array(w * h); this.tx = 1e9; this.tz = 1e9;
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * 2 * G.w + i * 2; this.open[j * w + i] = Math.max(this.d[k], this.d[k + 1], this.d[k + G.w], this.d[k + G.w + 1]) >= -0.02 ? 1 : 0; }
    }
    if (Math.hypot(x - this.tx, z - this.tz) < 0.3) return;
    this.tx = x; this.tz = z;
    const D = this.go.fill(1e9), ring = [[], [], [], [], [], [], [], []], start = this._near(x, z);
    if (start < 0) return;
    D[start] = 0; ring[0].push(start);
    for (let c = 0, idle = 0; idle < 8; c++) {
      const q = ring[c & 7];
      if (!q.length) { idle++; continue; }
      idle = 0;
      for (let n = 0; n < q.length; n++) {
        const k = q[n];
        if (D[k] !== c) continue;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const m = k + b * w + a, v = c + (a && b ? 7 : 5);
          if (this.open[m] && v < D[m]) { D[m] = v; ring[v & 7].push(m); }
        }
      }
      q.length = 0;
    }
  }

  /** The open cell at or beside a point, -1 if there is none. */
  _near(x, z) {
    const G = this.grid, w = this.gw, i = Math.floor(((x - G.minX) * G.ppu) / 2), j = Math.floor(((z - G.minZ) * G.ppu) / 2);
    let best = -1, far = 1e9;
    for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
      const u = i + a, v = j + b, d = a * a + b * b;
      if (u > 0 && v > 0 && u < w - 1 && v < this.gh - 1 && this.open[v * w + u] && d < far) { far = d; best = v * w + u; }
    }
    return best;
  }

  /** Walking distance to the goal of aim(), in world units; Infinity if there is no way. */
  left(x, z) {
    const G = this.grid, i = Math.floor(((x - G.minX) * G.ppu) / 2), j = Math.floor(((z - G.minZ) * G.ppu) / 2);
    let k = i > 0 && j > 0 && i < this.gw - 1 && j < this.gh - 1 ? j * this.gw + i : -1;
    if (k < 0 || !this.open[k]) k = this._near(x, z); 
    return k < 0 || this.go[k] >= 1e9 ? Infinity : (this.go[k] * 2) / 5 / this.grid.ppu;
  }

  /** Furthest point in plain view on the shortest way from (x, z) to the goal. `sees(x, z)` decides. */
  waypoint(x, z, sees, out) {
    const G = this.grid, w = this.gw, D = this.go;
    let k = this._near(x, z);
    out.d = 0;
    if (k < 0 || D[k] >= 1e9) return out;
    for (let n = 1; n < 90 && D[k] > 0; n++) {
      let m = k;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = k + b * w + a; if (D[q] < D[m]) m = q; }
      if (m === k) break;
      k = m;
      if (n % 3) continue;
      const px = G.minX + ((k % w) * 2 + 1) / G.ppu, pz = G.minZ + (Math.floor(k / w) * 2 + 1) / G.ppu;
      if (!sees(px, pz)) break;
      out.x = px; out.z = pz; out.d = Math.hypot(px - x, pz - z);
    }
    return out;
  }
}

/** One 1-2-1 pass in both directions. */
function blur(a, t, w, h) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; t[k] = (a[i ? k - 1 : k] + 2 * a[k] + a[i < w - 1 ? k + 1 : k]) / 4; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; a[k] = (t[j ? k - w : k] + 2 * t[k] + t[j < h - 1 ? k + w : k]) / 4; }
}

function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

function distTo(s, x, z) {
  const r = Math.hypot(x, z);
  const f = (((Math.atan2(z, x) / (Math.PI * 2)) * s.N) + s.N) % s.N, i0 = Math.floor(f), t = f - i0;
  const edge = s.contour[i0 % s.N] * (1 - t) + s.contour[(i0 + 1) % s.N] * t;
  if (r > s.max + 4.5) return r - edge;
  let best = 1e9;
  for (let i = 0; i < s.N; i++) {
    const j = (i + 1) % s.N, ax = s.pts[i * 2], az = s.pts[i * 2 + 1], bx = s.pts[j * 2] - ax, bz = s.pts[j * 2 + 1] - az;
    let u = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const dx = x - ax - bx * u, dz = z - az - bz * u, q = dx * dx + dz * dz;
    if (q < best) best = q;
  }
  best = Math.sqrt(best);
  return r < edge ? -best : best;
}

/** Squared Euclidean distance transform in place (Felzenszwalb), cells. */
function edt(f, w, h) {
  const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), line = new Float64Array(n), out = new Float64Array(n);
  const pass = (len) => {
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < len; q++) {
      let s;
      do { const p = v[k]; s = (line[q] + q * q - (line[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; out[q] = (q - v[k]) ** 2 + line[v[k]]; }
  };
  for (let i = 0; i < w; i++) { for (let j = 0; j < h; j++) line[j] = f[j * w + i]; pass(h); for (let j = 0; j < h; j++) f[j * w + i] = out[j]; }
  for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) line[i] = f[j * w + i]; pass(w); for (let i = 0; i < w; i++) f[j * w + i] = out[i]; }
}
