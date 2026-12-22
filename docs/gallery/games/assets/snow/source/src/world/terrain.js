import * as THREE from 'three';
import { ROAD } from './roadPath.js';
import { C } from '../core/palette.js';
import { clamp, hash2, smoothstep, vnoise } from '../core/util.js';

export const CHUNK = ROAD.block;

// ------------------------------------------------------------------ natural hillside
/** Height of the untouched snow surface above the road surface at (s, d), without house pads. */
export function hillside(s, d) {
  const ad = Math.abs(d);
  const t = Math.max(0, ad - 6.2);
  const side = d > 0 ? 1 : -1;
  const slow = vnoise(s * 0.021 + side * 40, 1.5);
  const far = Math.max(0, ad - 18);
  let h = ROAD.snow;
  if (side > 0) h += t * (0.05 + 0.1 * slow) + far * (0.2 + 0.34 * vnoise(s * 0.017 + 9, 4.5));
  else h -= t * (0.03 + 0.07 * slow) + far * (0.14 + 0.24 * vnoise(s * 0.017 + 31, 7.5));
  h += (vnoise(s * 0.085 + 3, d * 0.085 + 50) - 0.5) * Math.min(5, t * 0.2);
  h += (vnoise(s * 0.31 + 11, d * 0.31 + 20) - 0.5) * Math.min(1.1, t * 0.12);
  return h;
}

const T_COLS = [5.6, 7.4, 8.8, 10.6, 12.8, 15, 17.6, 20.6, 24, 28, 33, 40, 49, 62, 80];
const T_STEP = CHUNK / 24;

/** Terrain on both sides of one chunk. `pads` flatten the ground under buildings. */
export function createTerrain(path, s0, origin, surface) {
  const rows = Math.round(CHUNK / T_STEP);
  const nc = T_COLS.length;
  const pos = new Float32Array((rows + 1) * nc * 2 * 3);
  const col = new Float32Array(pos.length);
  const nor = new Float32Array(pos.length);
  const idx = [];
  const c = new THREE.Color(C.snow), cs = new THREE.Color(C.snowShade);
  const p = new THREE.Vector3();
  let o = 0;
  for (const side of [1, -1]) {
    const base = o / 3;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < nc; j++) {
        const edge = i === 0 || i === rows;
        // jitter inner vertices so the facets are irregular
        const js = edge ? 0 : (hash2(i + s0 * 7, j * 31 + side) - 0.5) * T_STEP * 0.62;
        const w = j > 0 && j < nc - 1 ? Math.min(T_COLS[j] - T_COLS[j - 1], T_COLS[j + 1] - T_COLS[j]) : 0;
        const jd = (hash2(Math.round((s0 + i * T_STEP) * 8), j * 17 + side * 5) - 0.5) * w * 0.6;
        const s = s0 + i * T_STEP + js;
        const d = path.clampD(s, side * (T_COLS[j] + jd));
        let h = surface(s, d);
        if (j === 0) h -= 0.3; // starts under the snow strip and comes up through it, so no lip shows // just under the rim of the snow strip
        path.toWorld(s, d, h, p).sub(origin);
        pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z;
        const k = vnoise(s * 0.2, d * 0.2 + 9);
        col[o] = c.r + (cs.r - c.r) * k; col[o + 1] = c.g + (cs.g - c.g) * k; col[o + 2] = c.b + (cs.b - c.b) * k;
        nor[o + 1] = 1;
        o += 3;
        if (i < rows && j < nc - 1) {
          const a = base + i * nc + j, b = a + 1, e = a + nc, f = e + 1;
          const flip = hash2(i * 3 + s0, j * 7 + side) > 0.5;
          const q = flip ? [a, b, f, a, f, e] : [a, b, e, b, f, e];
          if (side > 0) { for (let k2 = 0; k2 < 6; k2 += 3) idx.push(q[k2], q[k2 + 2], q[k2 + 1]); } else idx.push(...q);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The asphalt itself; it lies under the fresh snow and shows once the blade has been over it. */
export function createRoadGeometry(path, s0, origin) {
  const rows = CHUNK / 2, cols = [-3.5, -1.2, 1.2, 3.5];
  const pos = [], nor = [], road = [], idx = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    for (const d of cols) {
      path.toWorld(s0 + i * 2, d, 0, p).sub(origin);
      pos.push(p.x, p.y, p.z); nor.push(0, 1, 0); road.push(s0 + i * 2, d);
    }
    if (i < rows) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 1, e = a + 4, f = e + 1; idx.push(a, e, b, b, e, f); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aRoad', new THREE.Float32BufferAttribute(road, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// ------------------------------------------------------------------ snow strip and walls
export const S_STEP = 0.8;
export const S_ROWS = CHUNK / S_STEP; // 80
const HALF_COLS = [1.0, 2.0, 2.7, 3.02, 3.4, 3.95, 4.6, 5.5, 6.9, 7.7];
const COLS = [...HALF_COLS.map((d) => -d).reverse(), 0, ...HALF_COLS];
const NC = COLS.length;
// how strongly each half column follows the wall height
const RISE = [0, 0, 0, 0.2, 0.72, 1.0, 0.82, 0.42, 0.07, 0];
/** How far the V blade's edge trails behind its tip at distance |d| from the middle. */
export const bladeSweep = (ad) => ad * 0.42;

/**
 * Snow on and beside the road for one chunk: |d| <= 7.7. Fresh snow covers the road; behind the
 * blade it sinks under the asphalt; on the shoulders it carries the two walls. Wall heights live
 * here (per row, per side), so they are freed together with the chunk.
 */
export class SnowStrip {
  constructor(path, s0, origin, surface) {
    this.s0 = s0;
    const n = (S_ROWS + 1) * NC;
    this.baseY = new Float32Array(n); // road surface height, relative to origin
    this.fresh = new Float32Array(n); // untouched snow height above the road
    this.lump = new Float32Array(n);
    this.jitS = new Float32Array(n);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const idx = [];
    const c = new THREE.Color(C.snow), cs = new THREE.Color(C.snowShade);
    const p = new THREE.Vector3();
    for (let i = 0; i <= S_ROWS; i++) {
      const gr = Math.round(s0 / S_STEP) + i; // global row, shared by neighbouring chunks
      for (let j = 0; j < NC; j++) {
        const v = i * NC + j;
        const ad = Math.abs(COLS[j]);
        const inner = j > 0 && j < NC - 1;
        const js = inner && i > 0 && i < S_ROWS ? (hash2(gr, j * 13 + 1) - 0.5) * 0.5 : 0;
        const jd = inner && j !== NC >> 1 ? (hash2(gr, j * 13 + 5) - 0.5) * (ad < 3.6 ? 0.18 : ad < 5 ? 0.42 : 1.15) : 0; // ragged outer foot
        const s = s0 + i * S_STEP + js, d = COLS[j] + jd;
        path.toWorld(s, d, 0, p).sub(origin);
        pos[v * 3] = p.x; pos[v * 3 + 2] = p.z;
        this.baseY[v] = p.y;
        this.jitS[v] = s;
        this.lump[v] = hash2(gr, j * 13 + 9) - 0.5;
        const soft = (vnoise(s * 0.42, d * 0.5 + 70) - 0.5) * 0.3 + this.lump[v] * 0.12;
        this.fresh[v] = j === 0 || j === NC - 1 ? surface(s, d) - 0.3 : ad > 6 ? surface(s, d) - 0.06 : ROAD.snow + soft;
        nor[v * 3 + 1] = 1;
        const k = vnoise(s * 0.5, d * 0.5 + 33);
        col[v * 3] = c.r + (cs.r - c.r) * k; col[v * 3 + 1] = c.g + (cs.g - c.g) * k; col[v * 3 + 2] = c.b + (cs.b - c.b) * k;
        if (i < S_ROWS && j < NC - 1) {
          const a = v, b = v + 1, e = v + NC, f = e + 1;
          if (hash2(gr, j * 7 + 3) > 0.5) idx.push(a, e, f, a, f, b); else idx.push(a, e, b, b, e, f);
        }
      }
    }
    // wall height above the fresh snow: target, current, velocity for [left, right]
    this.wall = [0, 1].map(() => ({ goal: new Float32Array(S_ROWS + 1), h: new Float32Array(S_ROWS + 1), v: new Float32Array(S_ROWS + 1) }));
    this.active = null; // [minRow, maxRow] still springing
    this.dirty = null;

    const g = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr);
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    this.geometry = g;
    this.setRows(0, S_ROWS, -1e9, 0);
    g.computeBoundingSphere();
    g.boundingSphere.radius += 3;
    this.flush();
  }

  /** Recompute vertex heights of rows [a, b]; the road is scraped between `from` and the blade tip plowS. */
  setRows(a, b, plowS, from) {
    a = Math.max(0, a); b = Math.min(S_ROWS, b);
    if (a > b) return;
    const P = this.attr.array;
    for (let i = a; i <= b; i++) {
      const wl = this.wall[0].h[i], wr = this.wall[1].h[i];
      for (let j = 0; j < NC; j++) {
        const v = i * NC + j;
        const ad = Math.abs(COLS[j]);
        const hi = Math.abs(j - (NC >> 1)) - 1;
        const rise = hi < 0 ? 0 : RISE[hi];
        let h = this.fresh[v];
        const s = this.jitS[v];
        const cut = clamp((plowS - bladeSweep(Math.min(ad, 3)) - s) / 0.9 + 0.5) * clamp((s - from) / 1.4 + 0.5);
        if (cut > 0) {
          if (ad < 2.9) h += (-0.28 - h) * cut; // gone: sinks under the asphalt
          else if (ad < 3.2) h += (0.12 + this.lump[v] * 0.12 - h) * cut; // foot of the cut
          const w = COLS[j] > 0 ? wl : wr;
          if (rise > 0) h += (w * rise + this.lump[v] * Math.min(0.55, w * 0.5) * rise) * cut;
        }
        P[v * 3 + 1] = this.baseY[v] + h;
      }
    }
    if (!this.dirty) this.dirty = [a, b];
    else { this.dirty[0] = Math.min(this.dirty[0], a); this.dirty[1] = Math.max(this.dirty[1], b); }
  }

  /** Surface height above the road at (s, d) as currently shown. */
  heightAt(s, d) {
    const fi = clamp((s - this.s0) / S_STEP, 0, S_ROWS - 1e-3);
    const i = Math.floor(fi), k = fi - i;
    let j = 0;
    while (j < NC - 2 && COLS[j + 1] < d) j++;
    const m = clamp((d - COLS[j]) / (COLS[j + 1] - COLS[j]));
    const P = this.attr.array;
    const at = (r, c) => { const v = r * NC + c; return P[v * 3 + 1] - this.baseY[v]; };
    const h0 = at(i, j) + (at(i, j + 1) - at(i, j)) * m;
    const h1 = at(i + 1, j) + (at(i + 1, j + 1) - at(i + 1, j)) * m;
    return h0 + (h1 - h0) * k;
  }

  /** Raise the wall goal at one row. side: 0 left, 1 right. */
  raise(side, row, amount, cap) {
    const w = this.wall[side];
    w.goal[row] = Math.min(cap, w.goal[row] + amount);
    if (!this.active) this.active = [row, row];
    else { this.active[0] = Math.min(this.active[0], row); this.active[1] = Math.max(this.active[1], row); }
  }

  /** Springs the wall toward its goal (snow landing, heaping up, settling). */
  update(dt, plowS, from) {
    if (!this.active) return;
    const [a, b] = this.active;
    let moving = false;
    for (const w of this.wall) {
      for (let i = a; i <= b; i++) {
        const e = w.goal[i] - w.h[i];
        if (Math.abs(e) < 0.002 && Math.abs(w.v[i]) < 0.01) { w.h[i] = w.goal[i]; w.v[i] = 0; continue; }
        w.v[i] += (e * 170 - w.v[i] * 11.5) * dt; // overshoots and settles: it lands with weight
        w.h[i] += w.v[i] * dt;
        moving = true;
      }
    }
    this.setRows(a, b, plowS, from);
    if (!moving) this.active = null;
  }

  /** Upload changed rows; called right before rendering, not during fast-forward. */
  flush() {
    if (!this.dirty) return;
    const [a, b] = this.dirty;
    this.attr.clearUpdateRanges();
    this.attr.addUpdateRange(a * NC * 3, (b - a + 1) * NC * 3);
    this.attr.needsUpdate = true;
    this.dirty = null;
  }
}

/** Flattening weight of a building pad at distance r from its centre. */
export const padWeight = (r, R) => 1 - smoothstep(R * 0.72, R * 1.25, r);
