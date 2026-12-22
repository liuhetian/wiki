import * as THREE from 'three';
import { noiseLayers, sampleLayer } from '../core/noise.js';
import { angle64 } from './spray.js';

const PAD = 2;
const SNAP = 0.12;

/**
 * Dirt on flat surfaces. Every washable plane is a "chart": a world-space rectangle (origin, U, V) with its own
 * patch of one RGBA texture. R moss, G mud, B wetness, A muddy run-off. The simulation lives in float arrays, so
 * coverage is exact and nothing is ever read back from the GPU.
 */
export class DirtField {
  constructor({ width = 512 } = {}) {
    this.width = width;
    this.charts = [];
    this._x = 0; this._y = 0; this._row = 0;
    this.slice = 0;
    this.last = [];
  }

  /**
   * o: name, region (0..2), origin, u, v (unit vectors), w, h, dens (texels per unit), weight (0 = bonus, not counted),
   *    active(x, y, z, s, t), load(x, y, z, s, t) → [moss, mud] multipliers, flow: 'drain' | 'pool' | 'down' | 'front'
   */
  add(o) {
    const c = {
      weight: 1, dens: 24, flow: 'down', active: null, load: null, ...o,
      O: new THREE.Vector3(...o.origin), U: new THREE.Vector3(...o.u), V: new THREE.Vector3(...o.v),
    };
    c.N = o.n ? new THREE.Vector3(...o.n) : new THREE.Vector3().crossVectors(c.U, c.V);
    c.nx = Math.ceil(c.w * c.dens) + PAD * 2;
    c.ny = Math.ceil(c.h * c.dens) + PAD * 2;
    if (this._x + c.nx > this.width) { this._x = 0; this._y += this._row; this._row = 0; }
    c.ax = this._x; c.ay = this._y;
    this._x += c.nx; this._row = Math.max(this._row, c.ny);
    c.sum = 0; c.base = 0; c.max = 0;
    this.charts.push(c);
    return c;
  }

  /** Allocate the arrays once every chart is known. */
  seal() {
    const W = this.width, H = (this.height = this._y + this._row), n = W * H;
    this.moss = new Float32Array(n);
    this.mud = new Float32Array(n);
    this.tough = new Float32Array(n).fill(1);
    this.bared = new Float32Array(n);      // game time when the moss above a texel came off (0 = not yet)
    this.count = new Uint8Array(n);        // 1 = counts toward coverage
    this.data = new Uint8Array(n * 4);
    const t = (this.texture = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    this.slices = Math.max(4, Math.ceil(n / 36000));
    this.last = new Float32Array(this.slices);
    this.dirty = true;
  }

  /** New dirt everywhere. `rnd` decides where the moss grows. */
  fill(rnd) {
    const { low, mid, fine } = noiseLayers(), W = this.width;
    this.data.fill(0); this.bared.fill(0); this.count.fill(0);
    this.last.fill(0);
    for (const c of this.charts) {
      const ox = rnd() * 7, oy = rnd() * 7, px = rnd() * 7, py = rnd() * 7;
      c.sum = c.base = c.max = 0;
      c.full = false;
      for (let j = 0; j < c.ny; j++) {
        const t = (j - PAD + 0.5) / c.dens;
        for (let i = 0; i < c.nx; i++) {
          const s = (i - PAD + 0.5) / c.dens, k = (c.ay + j) * W + c.ax + i;
          const x = c.O.x + s * c.U.x + t * c.V.x, y = c.O.y + s * c.U.y + t * c.V.y, z = c.O.z + s * c.U.z + t * c.V.z;
          const inside = i >= PAD && j >= PAD && i < c.nx - PAD && j < c.ny - PAD && (!c.active || c.active(x, y, z, s, t));
          const a = sampleLayer(low, s * 0.055 + ox, t * 0.055 + oy), b = sampleLayer(mid, s * 0.06 + py, t * 0.06 + px);
          const f = sampleLayer(fine, s * 0.045 + px, t * 0.045 + py), e = sampleLayer(low, s * 0.07 + px, t * 0.07 + py);
          let m = THREE.MathUtils.smoothstep(a * 0.72 + b * 0.38, 0.3, 0.62);   // a few bare mud patches, mostly moss
          let d = 0.9 + 0.1 * b;
          const ld = c.load?.(x, y, z, s, t);
          if (ld) { m = Math.min(1, m * ld[0]); d = Math.min(1, d * ld[1]); }
          this.moss[k] = m < 0.06 ? 0 : m;
          this.mud[k] = d < SNAP ? 0 : Math.min(1, d);
          this.tough[k] = (0.58 + 0.95 * (e * 0.35 + b * 0.3 + f * 0.35)) * (c.hard ?? 1);
          if (inside && c.weight > 0) {
            this.count[k] = 1;
            c.sum += this._score(k); c.max++;
          }
          this._write(k);
        }
      }
      c.base = c.sum;
    }
    this.dirty = true;
  }

  _score(k) { return 1 - 0.3 * this.moss[k] - 0.7 * this.mud[k]; }
  _write(k) { const q = k * 4; this.data[q] = this.moss[k] * 255; this.data[q + 1] = this.mud[k] * 255; }

  /** Atlas uv of a world point projected on chart c. */
  uv(c, x, y, z, out) {
    const rx = x - c.O.x, ry = y - c.O.y, rz = z - c.O.z;
    const s = rx * c.U.x + ry * c.U.y + rz * c.U.z, t = rx * c.V.x + ry * c.V.y + rz * c.V.z;
    out.x = (c.ax + PAD + Math.min(c.w, Math.max(0, s)) * c.dens) / this.width;
    out.y = (c.ay + PAD + Math.min(c.h, Math.max(0, t)) * c.dens) / this.height;
    return out;
  }

  /** Is the spot on chart c (world x, z; flat charts only) down to the clean surface? */
  bareAt(c, x, z) {
    const i = Math.floor((x - c.O.x) * c.dens) + PAD, j = Math.floor((z - c.O.z) * c.dens) + PAD;
    if (i < PAD || j < PAD || i >= c.nx - PAD || j >= c.ny - PAD) return false;
    return this.mud[(c.ay + j) * this.width + c.ax + i] < 0.3;
  }

  /** The chart a surface point lies on, or null. */
  chartAt(p, n, tol = 0.2) {
    for (const c of this.charts) {
      if (c.N.dot(n) < 0.7) continue;
      const rx = p.x - c.O.x, ry = p.y - c.O.y, rz = p.z - c.O.z;
      if (Math.abs(rx * c.N.x + ry * c.N.y + rz * c.N.z) > tol) continue;
      const s = rx * c.U.x + ry * c.U.y + rz * c.U.z, t = rx * c.V.x + ry * c.V.y + rz * c.V.z;
      if (s < 0 || t < 0 || s > c.w || t > c.h) continue;
      if (c.active && !c.active(p.x, p.y, p.z, s, t)) continue;
      return c;
    }
    return null;
  }

  /** Apply one water stamp. Adds what came off (in square units) to out.moss and out.mud. */
  stamp(sp, out) {
    const { p, m, R, only } = sp;
    for (const c of this.charts) {
      if (only >= 0 && c.region !== only) continue;
      const rx = p.x - c.O.x, ry = p.y - c.O.y, rz = p.z - c.O.z;
      const pn = rx * c.N.x + ry * c.N.y + rz * c.N.z;
      if (pn > R || pn < -R) continue;
      const pu = rx * c.U.x + ry * c.U.y + rz * c.U.z, pv = rx * c.V.x + ry * c.V.y + rz * c.V.z;
      const rr = Math.sqrt(R * R - pn * pn);
      if (pu < -rr || pv < -rr || pu > c.w + rr || pv > c.h + rr) continue;
      const d = c.dens;
      const i0 = Math.max(0, Math.floor((pu - rr) * d) + PAD), i1 = Math.min(c.nx - 1, Math.ceil((pu + rr) * d) + PAD);
      const j0 = Math.max(0, Math.floor((pv - rr) * d) + PAD), j1 = Math.min(c.ny - 1, Math.ceil((pv + rr) * d) + PAD);
      if (i1 < i0 || j1 < j0) continue;
      // q(texel) = M (O - p) + s M U + t M V
      const A0 = -(m[0] * rx + m[1] * ry + m[2] * rz), B0 = -(m[3] * rx + m[4] * ry + m[5] * rz), N0 = -(m[6] * rx + m[7] * ry + m[8] * rz);
      const Au = m[0] * c.U.x + m[1] * c.U.y + m[2] * c.U.z, Bu = m[3] * c.U.x + m[4] * c.U.y + m[5] * c.U.z, Nu = m[6] * c.U.x + m[7] * c.U.y + m[8] * c.U.z;
      const Av = m[0] * c.V.x + m[1] * c.V.y + m[2] * c.V.z, Bv = m[3] * c.V.x + m[4] * c.V.y + m[5] * c.V.z, Nv = m[6] * c.V.x + m[7] * c.V.y + m[8] * c.V.z;
      this._stampRect(c, sp, i0, i1, j0, j1, A0, B0, N0, Au, Bu, Nu, Av, Bv, Nv, out);
    }
  }

  _stampRect(c, sp, i0, i1, j0, j1, A0, B0, N0, Au, Bu, Nu, Av, Bv, Nv, out) {
    const { nz, dt, now, gain, spikes } = sp;
    const { core, lock, leak } = nz;
    const later = c.region > sp.region ? 0.3 : 1;      // areas whose turn has not come only get a light rinse
    const rateMoss = nz.moss * dt * gain * later, rateMud = nz.mud * dt * gain * later;
    const { moss, mud, tough, bared, count, data, width: W } = this;
    const inv = 1 / c.dens, area = inv * inv;
    let sum = 0, gotMoss = 0, gotMud = 0;
    for (let j = j0; j <= j1; j++) {
      const t = (j - PAD + 0.5) * inv;
      let k = (c.ay + j) * W + c.ax + i0;
      for (let i = i0; i <= i1; i++, k++) {
        const s = (i - PAD + 0.5) * inv;
        const a = A0 + s * Au + t * Av, b = B0 + s * Bu + t * Bv, n = N0 + s * Nu + t * Nv;
        const q2 = a * a + b * b + n * n;
        if (q2 > 2) continue;
        const q = Math.sqrt(q2) / spikes[angle64(b, a) & 63];
        if (q >= 1.12) continue;
        data[k * 4 + 2] = 255;
        if (q >= 1) continue;
        const f = (q < core ? 1 : 1 - (q - core) / (1 - core)) / tough[k];
        let m = moss[k], d = mud[k];
        if (m <= 0 && d <= 0) continue;
        const before = 0.3 * m + 0.7 * d;
        if (m > 0) {
          const g = Math.min(m, rateMoss * f);
          m -= g; gotMoss += g;
          if (m < 0.05) { gotMoss += m; m = 0; }
          moss[k] = m;
        }
        if (d > 0 && m < 0.3) {
          if (bared[k] === 0) bared[k] = now;
          const open = now - bared[k] > lock ? 1 : leak;
          if (open > 0) {
            const g = Math.min(d, rateMud * f * open * (1 - m * 2.5));
            d -= g; gotMud += g;
            if (d < SNAP) { gotMud += d; d = 0; }
            mud[k] = d;
          }
        }
        if (count[k]) sum += before - (0.3 * m + 0.7 * d);
        data[k * 4] = m * 255; data[k * 4 + 1] = d * 255;
      }
    }
    c.sum += sum;
    out.moss += gotMoss * area; out.mud += gotMud * area;
    this.dirty = true;
  }

  /** A thin streak from (s0,t0) to (s1,t1) in chart units: the marks flung water leaves around the spot. */
  streak(c, s0, t0, s1, t1, wid, takeMoss, takeMud, now) {
    const d = c.dens, W = this.width, pad = wid;
    const i0 = Math.max(PAD, Math.floor((Math.min(s0, s1) - pad) * d) + PAD), i1 = Math.min(c.nx - 1 - PAD, Math.ceil((Math.max(s0, s1) + pad) * d) + PAD);
    const j0 = Math.max(PAD, Math.floor((Math.min(t0, t1) - pad) * d) + PAD), j1 = Math.min(c.ny - 1 - PAD, Math.ceil((Math.max(t0, t1) + pad) * d) + PAD);
    const dx = s1 - s0, dy = t1 - t0, L2 = dx * dx + dy * dy + 1e-9;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const s = (i - PAD + 0.5) / d, t = (j - PAD + 0.5) / d;
      const h = Math.min(1, Math.max(0, ((s - s0) * dx + (t - t0) * dy) / L2));
      const w = wid * (1 - 0.65 * h);
      const r = Math.hypot(s - s0 - dx * h, t - t0 - dy * h);
      if (r > w) continue;
      const k = (c.ay + j) * W + c.ax + i, f = 1 - 0.5 * h;
      this._take(c, k, takeMoss * f, takeMud * f, now);
      this.data[k * 4 + 2] = 255;
    }
    this.dirty = true;
  }

  _take(c, k, dm, dd, now) {
    const before = 0.3 * this.moss[k] + 0.7 * this.mud[k];
    if (before <= 0) return;
    let m = this.moss[k] - dm, d = this.mud[k];
    if (m < 0.05) m = 0;
    if (m < 0.3) { if (this.bared[k] === 0) this.bared[k] = now; d -= dd; if (d < SNAP) d = 0; }
    this.moss[k] = m; this.mud[k] = d;
    if (this.count[k]) c.sum += before - (0.3 * m + 0.7 * d);
    this._write(k);
  }

  /** Run-off: a soft dab of muddy water (and wetness) in chart units. Takes no dirt with it. */
  trickle(c, s, t, r, silt) {
    const d = c.dens, W = this.width;
    const i0 = Math.max(0, Math.floor((s - r) * d) + PAD), i1 = Math.min(c.nx - 1, Math.ceil((s + r) * d) + PAD);
    const j0 = Math.max(0, Math.floor((t - r) * d) + PAD), j1 = Math.min(c.ny - 1, Math.ceil((t + r) * d) + PAD);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = Math.hypot((i - PAD + 0.5) / d - s, (j - PAD + 0.5) / d - t) / r;
      if (q > 1) continue;
      const k = ((c.ay + j) * W + c.ax + i) * 4, f = Math.min(1, (1 - q) * 2.2);
      const v = silt * 255 * f;
      if (v > this.data[k + 3]) this.data[k + 3] = v;
      const w = 165 * f;
      if (w > this.data[k + 2]) this.data[k + 2] = w;
    }
    this.dirty = true;
  }

  /**
   * Drying and clearing run-off, a slice of the texture per step. Thin dirt left standing in water goes on
   * dissolving by itself, so nobody has to hunt for the last specks.
   */
  dry(now, steps = 1) {
    const { data, width: W, height: H, slices } = this;
    const soft = this._soft ??= [];
    for (let n = 0; n < steps; n++) {
      const s = (this.slice = (this.slice + 1) % slices);
      const el = Math.min(1.5, now - this.last[s]);
      this.last[s] = now;
      const r = Math.random();
      const dw = Math.floor(el * 18.5 + r), ds = Math.floor(el * 46 + r);
      if (dw <= 0 && ds <= 0) continue;
      const k0 = Math.floor((H * s) / slices) * W * 4, k1 = Math.floor((H * (s + 1)) / slices) * W * 4;
      let any = false;
      for (let k = k0; k < k1; k += 4) {
        const w = data[k + 2], a = data[k + 3];
        if (w) {
          data[k + 2] = w > dw ? w - dw : 0; any = true;
          if (w > 90 && (data[k] || data[k + 1]) && data[k] < 90 && data[k + 1] < 140) soft.push(k >> 2);
        }
        if (a) { data[k + 3] = a > ds ? a - ds : 0; any = true; }
      }
      if (any) this.dirty = true;
      if (soft.length) {
        const row = (k) => { const x = k % W, y = (k / W) | 0; return this.charts.find((c) => x >= c.ax && x < c.ax + c.nx && y >= c.ay && y < c.ay + c.ny); };
        let c = null;
        for (const k of soft) {
          const x = k % W, y = (k / W) | 0;
          if (!c || x < c.ax || x >= c.ax + c.nx || y < c.ay || y >= c.ay + c.ny) c = row(k);
          if (c) this._take(c, k, el * 0.45, el * 0.3, now);
        }
        soft.length = 0;
      }
    }
  }

  /**
   * Melt whatever is left in a region, behind a front sweeping along `dir` (world vector): only texels with
   * dir . position < limit are touched. Returns how many are still dirty.
   */
  melt(region, amount, dir = null, limit = 0) {
    const { moss, mud, tough, count, data, width: W } = this;
    let left = 0;
    for (const c of this.charts) {
      if (c.region !== region || c.full) continue;
      let rest = 0;
      const inv = 1 / c.dens, du = dir ? dir.dot(c.U) * inv : 0, dv = dir ? dir.dot(c.V) * inv : 0, d0 = dir ? dir.dot(c.O) + (0.5 - PAD) * (du + dv) : -1;
      for (let j = 0; j < c.ny; j++) {
        let k = (c.ay + j) * W + c.ax, at = d0 + j * dv;
        for (let i = 0; i < c.nx; i++, k++, at += du) {
          const m = moss[k], d = mud[k];
          if (m <= 0 && d <= 0) continue;
          if (at >= limit) { rest++; continue; }
          const g = amount / tough[k], m2 = m > g * 1.6 ? m - g * 1.6 : 0, d2 = m2 < 0.4 ? (d > g ? d - g : 0) : d;
          moss[k] = m2; mud[k] = d2; data[k * 4] = m2 * 255; data[k * 4 + 1] = d2 * 255;
          if (count[k]) c.sum += 0.3 * (m - m2) + 0.7 * (d - d2);
          if (m2 > 0 || d2 > 0) rest++;
        }
      }
      if (!rest) c.full = true;
      left += rest;
    }
    this.dirty = true;
    return left;
  }

  /** { got, all }: cleaned and total weighted area of a region. */
  tally(region, out) {
    for (const c of this.charts) {
      if (c.region !== region || !c.weight) continue;
      const k = c.weight / (c.dens * c.dens);
      out.got += (c.sum - c.base) * k; out.all += (c.max - c.base) * k;
    }
    return out;
  }

  coverageOf(c) { return c.max === c.base ? 1 : (c.sum - c.base) / (c.max - c.base); }

  /** World positions of counted texels that are still dirty (for tests and the "nearly there" hint). */
  leftovers(region, max = 400) {
    const list = [];
    for (const c of this.charts) {
      if (c.region !== region || !c.weight) continue;
      for (let j = PAD; j < c.ny - PAD; j++) for (let i = PAD; i < c.nx - PAD; i++) {
        const k = (c.ay + j) * this.width + c.ax + i;
        if (!this.count[k] || this.moss[k] + this.mud[k] <= 0) continue;
        const s = (i - PAD + 0.5) / c.dens, t = (j - PAD + 0.5) / c.dens;
        list.push([c.name, c.O.x + s * c.U.x + t * c.V.x, c.O.y + s * c.U.y + t * c.V.y, c.O.z + s * c.U.z + t * c.V.z]);
      }
    }
    if (list.length <= max) return list;
    const step = list.length / max;
    return Array.from({ length: max }, (_, i) => list[Math.floor(i * step)]);
  }

  upload() { if (this.dirty) { this.texture.needsUpdate = true; this.dirty = false; } }
}
