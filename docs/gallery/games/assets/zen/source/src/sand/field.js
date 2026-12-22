import * as THREE from 'three';
import { SAND } from '../config.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// One groove and the two half ridges beside it, over phase -0.5..0.5. A narrow rounded V with a
// sharper crest than a cosine: that is what a wooden tooth leaves in gravel.
const LUT_N = 512;
const LUT = new Float32Array(LUT_N + 2);
for (let i = 0; i < LUT_N + 2; i++) {
  const x = Math.abs(i / LUT_N - 0.5) * 2; // 0 at the tooth, 1 on the crest
  const v = 1 - Math.exp(-((x / 0.5) ** 2) * 1.15);
  const crest = Math.exp(-(((1 - x) / 0.3) ** 2)) * 0.16;
  LUT[i] = (v / (1 - Math.exp(-4.6))) * 1.0 - 0.66 + crest;
}
const groove = (ph) => { const f = (ph - Math.floor(ph)) * LUT_N; const i = f | 0; return LUT[i] + (LUT[i + 1] - LUT[i]) * (f - i); };

/**
 * The sand: a height map on the CPU and its copy on the GPU.
 *
 * Two floats per texel: height (1 = DEPTH world units, 0 = flat) and how much the player has raked
 * it. Every tool writes the CPU array and grows a dirty rectangle; flush() sends just that rectangle
 * with one texSubImage2D.
 *
 * Partial upload in three r187: `texture.updateRanges` only understands RGBA and issues one GL call
 * per row. `renderer.copyTextureToTexture(src, dst, region, position)` with a *never rendered*
 * DataTexture as source takes the CPU path — texSubImage2D of the region with UNPACK_ROW_LENGTH and
 * SKIP_* pointing into the full array — which is one call per rectangle and works for any format.
 */
export class SandField {
  constructor(res = 2048) {
    const W = SAND.w + SAND.margin * 2, D = SAND.d + SAND.margin * 2;
    this.minX = -W / 2; this.minZ = -D / 2;
    this.w = res; this.h = Math.round((res * D) / W);
    this.ppu = res / W; // texels per world unit (square texels)
    this.width = W; this.depth = this.h / this.ppu;
    const n = this.w * this.h;
    this.data = new Float32Array(n * 2);
    /** 1 = counts towards progress, 0 = stone, moss, out of reach, outside. */
    this.active = new Uint8Array(n);
    this.total = 1;
    this.raked = 0;

    const make = () => {
      const t = new THREE.DataTexture(this.data, this.w, this.h, THREE.RGFormat, THREE.FloatType);
      t.internalFormat = 'RG16F'; // filterable without an extension; GL converts on upload
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.unpackAlignment = 4;
      return t;
    };
    this.texture = make();
    this.texture.needsUpdate = true;
    this.source = make(); // CPU side only, must never be bound to a material
    this.dirty = []; // rectangles [x0, y0, x1, y1], inclusive
    this.region = new THREE.Box2();
    this.at = new THREE.Vector2();
    this.uniforms = {
      uSand: { value: this.texture },
      uSandRect: { value: new THREE.Vector4(this.minX, this.minZ, 1 / this.width, 1 / this.depth) },
      uSandSize: { value: new THREE.Vector2(this.w, this.h) },
    };
    /** Upload bookkeeping for the debug hook. */
    this.log = { frames: 0, calls: 0, texels: 0, last: 0, max: 0 };
  }

  /** Remember a changed rectangle; merged with an earlier one when that wastes little. */
  _touch(x0, y0, x1, y1) {
    const area = (x1 - x0 + 1) * (y1 - y0 + 1), D = this.dirty;
    for (const r of D) {
      const a0 = Math.min(r[0], x0), b0 = Math.min(r[1], y0), a1 = Math.max(r[2], x1), b1 = Math.max(r[3], y1);
      const own = (r[2] - r[0] + 1) * (r[3] - r[1] + 1);
      if ((a1 - a0 + 1) * (b1 - b0 + 1) <= (area + own) * 1.12 || D.length > 80) { r[0] = a0; r[1] = b0; r[2] = a1; r[3] = b1; return; }
    }
    D.push([x0, y0, x1, y1]);
  }

  /** Send the changed rectangles to the GPU. Call once per rendered frame. */
  flush(renderer) {
    const D = this.dirty;
    if (!D.length) return;
    let sum = 0;
    for (const [x0, y0, x1, y1] of D) {
      this.region.min.set(x0, y0);
      this.region.max.set(x1 + 1, y1 + 1);
      this.at.set(x0, y0);
      renderer.copyTextureToTexture(this.source, this.texture, this.region, this.at);
      sum += (x1 - x0 + 1) * (y1 - y0 + 1);
    }
    const L = this.log;
    L.frames++; L.calls += D.length; L.texels += sum; L.last = sum; L.max = Math.max(L.max, sum);
    D.length = 0;
  }

  /** Texel bounds of a world rectangle, clipped to the map. Returns false when outside. */
  _bounds(x0, z0, x1, z1) {
    const b = this._b ??= { x0: 0, y0: 0, x1: 0, y1: 0 };
    b.x0 = Math.max(0, Math.floor((x0 - this.minX) * this.ppu - 0.5));
    b.y0 = Math.max(0, Math.floor((z0 - this.minZ) * this.ppu - 0.5));
    b.x1 = Math.min(this.w - 1, Math.ceil((x1 - this.minX) * this.ppu - 0.5));
    b.y1 = Math.min(this.h - 1, Math.ceil((z1 - this.minZ) * this.ppu - 0.5));
    return b.x1 >= b.x0 && b.y1 >= b.y0;
  }

  /**
   * What lies beside the head line at pose P, on the side `sg` (+1 / -1)? Walks outwards from the edge
   * ridge of the new lane to the next old crest; the width between them, in tooth spacings, is what
   * is left of the old groove there: 1 = whole, 0 = nothing. Returns -1 if there is no such crest;
   * `_low` is the depth in between.
   */
  _rest(P, head, sg, ahead) {
    const n1 = head.n - 1, half = (n1 / 2) * head.sp, O = this._o ??= new Float32Array(40), D = 0.05;
    const x0 = P.x + P.tx * ahead, z0 = P.z + P.tz * ahead;
    let n = 0;
    for (let o = 0.5; o < 2; o += D) {
      const u = sg * (1 + (2 * o) / n1), l = half * (u + (P.bend * (u * u - 1)) / 2);
      O[n++] = this.sample(x0 - P.tz * l, z0 + P.tx * l);
    }
    let low = O[0];
    for (let i = 1; i < n - 1; i++) {
      low = Math.min(low, O[i]);
      if (O[i] > 0.1 && O[i] >= O[i - 1] && O[i] >= O[i + 1] && low < O[i] - 0.05) { this._low = low; return i * D; }
    }
    return -1;
  }

  /**
   * A lane drawn beside an old one usually cuts into its last groove, and at a shallow angle leaves a
   * needle of it. Sand pushed aside by the rake fills what is left, the more the narrower it is, so a
   * squeezed groove runs out softly instead of ending in a splinter. `fill` 0..1 and `to` (spacings
   * from the last tooth) per side, followed along the way. Updates pose B from pose A.
   */
  _edges(A, B, head, ds) {
    const k = 1 - Math.exp(-ds / 0.16);
    for (let i = 0; i < 2; i++) {
      const sg = i ? 1 : -1, w = this._rest(B, head, sg, 0.05), low = this._low, w2 = w < 0 ? -1 : this._rest(B, head, sg, 0.25);
      B.w[i] = w;
      // inside of a U-turn: everything up to the pivot becomes one plain knoll. A mere bend keeps the
      // soft outer ridge, or the knoll would end in a step
      const tight = smooth(0.22, 0.4, -B.bend * sg) * B.round;
      if (tight > 0.01) { if (A.fill[i] < 0.03) A.to[i] = 1; B.fill[i] = Math.max(tight, A.fill[i] * (1 - k)); B.to[i] = 1; B.w[i] = -2; continue; }
      if (w < 0) { B.w[i] = A.w[i] === -2 ? -2 : -1; B.fill[i] = A.fill[i] * (1 - k); B.to[i] = A.to[i]; continue; }
      // only for lanes that run along each other; grooves that are crossed keep their ends
      let along = w2 < 0 ? 0 : 1 - smooth(0.15, 0.4, Math.abs(w - w2));
      const crack = 1 - smooth(0.15, 0.3, w);
      along = Math.max(along, crack); // a mere crack is filled in any case
      // level sand between two ridges is no groove: it may be wider and still go
      const flat = 0.3 * smooth(-0.35, -0.1, low), want = along * (1 - smooth(0.5 + flat, 0.88 + flat, w));
      const to = 0.5 + w;
      if (A.w[i] === -2) { if (A.fill[i] < 0.03) A.to[i] = to; } // out of a turn: the knoll runs on into the strip beside the lane
      // another groove than the one a step ago: let go of that one first, never slide across to the next
      else if (A.w[i] < 0 || Math.abs(w - A.w[i]) > 0.16) {
        if (A.fill[i] > 0.04) { B.w[i] = -1; B.fill[i] = A.fill[i] * (1 - k) ** 2; B.to[i] = A.to[i]; continue; }
        A.fill[i] = 0; A.to[i] = to;
      }
      B.fill[i] = A.fill[i] + (want - A.fill[i]) * k;
      B.to[i] = to;
    }
  }

  /**
   * The strip of sand the head swept while going from pose A to pose B (a few hundredths of a unit).
   * pose = { x, z, tx, tz (unit travel direction), bend (tooth spread -0.6..0.6), round (0..1: well into a U-turn),
   *          press 0..1, fill[2], to[2], w[2] (see _edges) }
   *
   * A texel belongs to the step if it is in front of the head line of A and behind that of B. The
   * next step tests the very same line of B, so strokes have no gaps and no texel is written twice,
   * whatever the speed; heights are interpolated between the two head lines, so there are no steps
   * either. Texels beyond the pivot of a tight turn fail the test by themselves: no knots.
   */
  sweep(A, B, head, reach = 1) {
    const n1 = head.n - 1, sp = head.sp, half = (n1 / 2) * sp;
    const outer = half + sp * 1.9; // room for the spread head and the filled remainders
    const cover = half + sp * 0.62 * reach;
    this._edges(A, B, head, Math.hypot(B.x - A.x, B.z - A.z));
    // corners of the swept quad
    const ax = -A.tz * outer, az = A.tx * outer, bx = -B.tz * outer, bz = B.tx * outer;
    const x0 = Math.min(A.x + ax, A.x - ax, B.x + bx, B.x - bx), x1 = Math.max(A.x + ax, A.x - ax, B.x + bx, B.x - bx);
    const z0 = Math.min(A.z + az, A.z - az, B.z + bz, B.z - bz), z1 = Math.max(A.z + az, A.z - az, B.z + bz, B.z - bz);
    if (!this._bounds(x0, z0, x1, z1)) return;
    const { x0: i0, y0: j0, x1: i1, y1: j1 } = this._b;
    const inv = 1 / this.ppu, data = this.data;
    let hit = false;
    for (let j = j0; j <= j1; j++) {
      const z = this.minZ + (j + 0.5) * inv;
      const aRow = (z - A.z) * A.tz, bRow = (z - B.z) * B.tz;
      // conservative x interval where sA >= 0 and sB < 0
      let lo = i0, hi = i1;
      if (Math.abs(A.tx) > 1e-4) {
        const i = (A.x - aRow / A.tx - this.minX) * this.ppu - 0.5;
        if (A.tx > 0) lo = Math.max(lo, Math.floor(i) - 1); else hi = Math.min(hi, Math.ceil(i) + 1);
      }
      if (Math.abs(B.tx) > 1e-4) {
        const i = (B.x - bRow / B.tx - this.minX) * this.ppu - 0.5;
        if (B.tx > 0) hi = Math.min(hi, Math.ceil(i) + 1); else lo = Math.max(lo, Math.floor(i) - 1);
      }
      for (let i = lo; i <= hi; i++) {
        const x = this.minX + (i + 0.5) * inv;
        const sA = (x - A.x) * A.tx + aRow;
        if (sA < 0) continue;
        const sB = (x - B.x) * B.tx + bRow;
        if (sB >= 0) continue;
        const t = sA / (sA - sB);
        const lA = -(x - A.x) * A.tz + (z - A.z) * A.tx;
        const lB = -(x - B.x) * B.tz + (z - B.z) * B.tx;
        const lat = lA + (lB - lA) * t;
        const al = Math.abs(lat);
        if (al > outer) continue;
        hit = true;
        const k = (j * this.w + i) * 2;
        // where this texel sits between the teeth, after the head has spread
        const b = A.bend + (B.bend - A.bend) * t;
        const c = b * 0.5 + lat / half;
        const d = 1 + 2 * b * c;
        const u = (2 * c) / (1 + Math.sqrt(d > 0.01 ? d : 0.01));
        const ph = (u + 1) * 0.5 * n1;
        const press = A.press + (B.press - A.press) * t;
        let h = groove(ph + 0.5);
        // outside the last tooth: one sand ridge, then the old surface
        const over = al > half ? Math.max((Math.abs(u) - 1) * 0.5 * n1, 0) : 0;
        if (over > 0.5) h = 0.5 + 0.1 * Math.cos((over < 1 ? over - 0.5 : 0.5) * TAU);
        else if (over > 0.2) h += 0.1 * smooth(0.2, 0.5, over);
        const old = data[k];
        let v = old + (h * press - old) * (1 - smooth(0.5, 1.02, over));
        if (over > 0.5) {
          const sd = lat > 0 ? 1 : 0, f = A.fill[sd] + (B.fill[sd] - A.fill[sd]) * t;
          if (f > 0.01) {
            const to = A.to[sd] + (B.to[sd] - A.to[sd]) * t;
            // a plain back of sand from the new ridge to the old crest
            if (over < to + 0.1) v += (Math.max(v, 0.54 * press) - v) * f * (1 - smooth(to - 0.02, to + 0.1, over));
          }
        }
        data[k] = v;
        if (al <= cover) this._mark(k >> 1);
      }
    }
    if (hit) this._touch(i0, j0, i1, j1);
  }

  _mark(p) {
    const k = p * 2 + 1;
    if (this.data[k] >= 1) return;
    this.data[k] = 1;
    if (this.active[p]) this.raked++;
  }

  /** Row of tooth pits left where the rake comes down. */
  pits(P, head) {
    const half = ((head.n - 1) / 2) * head.sp;
    for (let i = 0; i < head.n; i++) {
      const l = -half + i * head.sp;
      // just behind the head line, so the stroke that follows leaves them alone
      this._pit(P.x - P.tz * l - P.tx * 0.13, P.z + P.tx * l - P.tz * 0.13, P.tx, P.tz, head.sp);
    }
  }

  _pit(x, z, tx, tz, sp) {
    const r = sp * 0.78, rim = sp * 0.42;
    if (!this._bounds(x - r, z - r, x + r, z + r)) return;
    const { x0, y0, x1, y1 } = this._b;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = this.minX + (i + 0.5) / this.ppu - x, dz = this.minZ + (j + 0.5) / this.ppu - z;
      const a = dx * tx + dz * tz, l = -dx * tz + dz * tx;
      const d = Math.hypot(a * 0.86, l * 1.08);
      if (d > r) continue;
      const k = (j * this.w + i) * 2;
      const hole = 1 - smooth(0.02, rim, d);
      const lip = Math.exp(-(((d - rim * 1.02) / (sp * 0.15)) ** 2)) * (a < 0 ? 1 : Math.max(0, 1 - a / (rim * 0.8)));
      const m = 1 - smooth(rim * 0.9, r, d);
      const h = -1.5 * hole + 0.62 * lip;
      this.data[k] += (h - this.data[k]) * Math.max(m * 0.85, hole);
    }
    this._touch(x0, y0, x1, y1);
  }

  /**
   * Cross-section of the little wave of sand in front of the teeth, at distance a ahead of the head
   * and l along it. `flow` shifts its wobble as the rake moves. Right behind it, where the teeth stand,
   * runs a furrow, and a fainter one along its foot: they are in shade from any side, so the ridge shows
   * as one line even when it lies along the light. The shader draws the same one.
   */
  static wave(a, l, half, sp, flow) {
    const w = 1 - smooth(half + sp * 0.35, half + sp * 1.0, Math.abs(l));
    const c = 0.17 + 0.016 * Math.sin(l * 2.9 + flow) + 0.004 * Math.sin(l * 9.3 - flow * 1.7);
    return w * ((1.08 + 0.05 * Math.sin(l * 4.3 + flow * 1.3)) * Math.exp(-(((a - c) / 0.12) ** 2)) - 0.56 * Math.exp(-(((a - c + 0.2) / 0.07) ** 2)) - 0.4 * Math.exp(-(((a - c - 0.21) / 0.06) ** 2)));
  }
  static flow(x, z) { return (x + z) * 2.3; }

  /** The wave stays behind as a ridge where the rake is lifted. */
  ridge(P, head, amount = 1) {
    const half = ((head.n - 1) / 2) * head.sp, sp = head.sp, R = half + sp * 1.4 + 0.5;
    if (!this._bounds(P.x - R, P.z - R, P.x + R, P.z + R)) return;
    const { x0, y0, x1, y1 } = this._b;
    let a0 = 1e9, b0 = 1e9, a1 = -1, b1 = -1;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = this.minX + (i + 0.5) / this.ppu - P.x, dz = this.minZ + (j + 0.5) / this.ppu - P.z;
      const a = dx * P.tx + dz * P.tz;
      if (a < -0.22 || a > 0.6) continue;
      const l = -dx * P.tz + dz * P.tx;
      const w = 1 - smooth(half + sp * 0.95, half + sp * 1.4, Math.abs(l));
      if (w <= 0.002) continue;
      const v = SandField.wave(a, l, half, sp, SandField.flow(P.x, P.z)) * amount;
      const k = (j * this.w + i) * 2;
      // the ends of the grooves fill up, then the pile, then the old surface
      const m = w * smooth(-0.2, -0.04, a) * (1 - smooth(0.4, 0.58, a));
      this.data[k] += (v * 1.15 - this.data[k]) * m;
      if (i < a0) a0 = i; if (i > a1) a1 = i; if (j < b0) b0 = j; if (j > b1) b1 = j;
    }
    if (a1 >= a0) this._touch(a0, b0, a1, b1);
  }

  /**
   * Work list for concentric grooves: every texel of the boxes closer than `max` to an obstacle,
   * ordered by distance, so that drawing the rings from the inside out costs only the front.
   */
  planRings(boxes, dist, max) {
    const STEP = 1 / this.ppu, nb = Math.ceil(max / STEP) + 1;
    const ids = [], ds = [], count = new Uint32Array(nb + 1);
    for (const box of boxes) {
      if (!this._bounds(box.x0, box.z0, box.x1, box.z1)) continue;
      const { x0, y0, x1, y1 } = this._b;
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const d = dist(this.minX + (i + 0.5) / this.ppu, this.minZ + (j + 0.5) / this.ppu);
        if (d < 0.02 || d >= max) continue;
        ids.push(j * this.w + i); ds.push(d); count[Math.floor(d / STEP) + 1]++;
      }
    }
    for (let i = 1; i <= nb; i++) count[i] += count[i - 1];
    const at = count.slice(), order = new Uint32Array(ids.length), dd = new Float32Array(ids.length);
    for (let i = 0; i < ids.length; i++) { const k = at[Math.floor(ds[i] / STEP)]++; order[k] = ids[i]; dd[k] = ds[i]; }
    return { STEP, order, d: dd, start: count, nb };
  }

  /** Draw the rings of a plan between distances d0 and d1 (d1 - d0 may be a sliver: animation). */
  rings(plan, d0, d1, { gap = 0.2, sp = 0.34, count = 5, press = 1 } = {}) {
    const b0 = Math.max(0, Math.floor(d0 / plan.STEP)), b1 = Math.min(plan.nb, Math.ceil(d1 / plan.STEP));
    const tiles = new Map();
    for (let n = plan.start[b0]; n < plan.start[b1]; n++) {
      const d = plan.d[n];
      if (d < d0 || d >= d1) continue;
      const ph = (d - gap) / sp; // crest at integers, groove between
      let h, alpha;
      if (ph < 0) { h = 0.5 * Math.exp(-((ph / 0.5) ** 2)); alpha = smooth(-0.6, -0.1, ph); }
      else if (ph > count) { h = 0.5; alpha = 1 - smooth(count, count + 0.55, ph); }
      else { h = groove(ph); alpha = 1; }
      const p = plan.order[n];
      this.data[p * 2] += (h * press - this.data[p * 2]) * alpha;
      const x = p % this.w, y = (p / this.w) | 0, key = ((y >> 6) << 8) | (x >> 6), t = tiles.get(key);
      if (!t) tiles.set(key, [x, y, x, y]);
      else { if (x < t[0]) t[0] = x; else if (x > t[2]) t[2] = x; if (y < t[1]) t[1] = y; else if (y > t[3]) t[3] = y; }
    }
    for (const t of tiles.values()) this._touch(...t);
  }

  /** Straight grooves along X over the whole garden, already weathered (layout two). */
  lines({ sp = 0.36, press = 0.5 } = {}) {
    const STEP = 12, w = this.w;
    // old lines sag a little and fade here and there; both change slowly, so every 12th texel will do
    const sag = (x, z) => 0.05 * Math.sin(x * 0.31 + z * 0.4) + 0.03 * Math.sin(x * 0.83 - z * 0.7);
    const worn = (x, z) => 0.72 + 0.28 * Math.sin(x * 0.47 + Math.sin(z * 0.6) * 2) * Math.sin(z * 0.33 + 1);
    for (let j = 0; j < this.h; j++) {
      const z = this.minZ + (j + 0.5) / this.ppu;
      let s0 = sag(this.minX, z), w0 = worn(this.minX, z);
      for (let i = 0; i < w; i += STEP) {
        const x1 = this.minX + (i + STEP) / this.ppu, s1 = sag(x1, z), w1 = worn(x1, z);
        for (let n = 0, p = (j * w + i) * 2; n < STEP && i + n < w; n++, p += 2) {
          const t = n / STEP;
          this.data[p] = groove((z + s0 + (s1 - s0) * t) / sp) * press * (w0 + (w1 - w0) * t);
        }
        s0 = s1; w0 = w1;
      }
    }
    this._touch(0, 0, w - 1, this.h - 1);
  }

  /** Level everything between world x0 and x1. The board leaves faint drag marks along its way. */
  level(x0, x1) {
    if (!this._bounds(Math.min(x0, x1), this.minZ, Math.max(x0, x1), this.minZ + this.depth)) return;
    const b = this._b;
    for (let j = b.y0; j <= b.y1; j++) {
      const z = this.minZ + (j + 0.5) / this.ppu;
      const streak = 0.05 * Math.sin(z * 23.1 + Math.sin(z * 7.3) * 3) * Math.sin(z * 3.7);
      for (let i = b.x0; i <= b.x1; i++) {
        const p = j * this.w + i;
        this.data[p * 2] = streak;
        if (this.active[p] && this.data[p * 2 + 1] > 0) { this.data[p * 2 + 1] = 0; this.raked--; }
      }
    }
    this._touch(b.x0, b.y0, b.x1, b.y1);
  }

  /** Fill up to a small round back of sand: the spot a tight turn pivots about, which no tooth reaches. */
  knoll(x, z, r, press) {
    if (r < 0.02 || !this._bounds(x - r, z - r, x + r, z + r)) return;
    const { x0, y0, x1, y1 } = this._b;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const d = Math.hypot(this.minX + (i + 0.5) / this.ppu - x, this.minZ + (j + 0.5) / this.ppu - z) / r;
      if (d >= 1) continue;
      const k = (j * this.w + i) * 2, v = this.data[k];
      this.data[k] = v + Math.max(0, 0.54 * press - v) * (1 - smooth(0.45, 1, d));
    }
    this._touch(x0, y0, x1, y1);
  }

  /** Loose sand slumps: small dips in the raised part of a spot fill up, so no crumbs stay; grooves and crests keep. */
  settle(x, z, r, passes = 6) {
    if (!this._bounds(x - r, z - r, x + r, z + r)) return;
    const { x0, y0, x1, y1 } = this._b, w = x1 - x0 + 1, h = y1 - y0 + 1, D = this.data, R = 2;
    const T = this._t && this._t.length >= w * h ? this._t : (this._t = new Float32Array(w * h));
    for (let n = 0; n < passes; n++) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) T[j * w + i] = D[((y0 + j) * this.w + x0 + i) * 2];
      for (let j = R; j < h - R; j++) for (let i = R; i < w - R; i++) {
        const v = T[j * w + i];
        if (v < 0.05) continue;
        const d = Math.hypot(this.minX + (x0 + i + 0.5) / this.ppu - x, this.minZ + (y0 + j + 0.5) / this.ppu - z) / r;
        if (d >= 1) continue;
        let sum = 0;
        for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) sum += T[(j + b) * w + i + a];
        const up = sum / ((R * 2 + 1) ** 2) - v;
        if (up > 0) D[((y0 + j) * this.w + x0 + i) * 2] = v + up * (1 - smooth(0.6, 1, d)) * smooth(0.05, 0.3, v);
      }
    }
    this._touch(x0, y0, x1, y1);
  }

  /** The seal presses a level square into the sand with a low rim around it. (ax, az) = its width axis. */
  stamp(x, z, ax, az, hw, hh) {
    const R = Math.hypot(hw, hh) + 0.4;
    if (!this._bounds(x - R, z - R, x + R, z + R)) return;
    const { x0, y0, x1, y1 } = this._b;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = this.minX + (i + 0.5) / this.ppu - x, dz = this.minZ + (j + 0.5) / this.ppu - z;
      const u = Math.abs(dx * ax + dz * az) - hw, v = Math.abs(-dx * az + dz * ax) - hh;
      const d = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
      if (d > 0.34) continue;
      const k = (j * this.w + i) * 2;
      const m = 1 - smooth(0.04, 0.34, d);
      const h = d < 0 ? -0.16 : -0.16 + 0.8 * smooth(0, 0.12, d) - 0.64 * smooth(0.14, 0.34, d);
      this.data[k] += (h - this.data[k]) * m;
    }
    this._touch(x0, y0, x1, y1);
  }

  clear() {
    // sand that does not count is born "raked": no grit on it, nothing asks for it
    for (let p = 0; p < this.active.length; p++) { this.data[p * 2] = 0; this.data[p * 2 + 1] = 1 - this.active[p]; }
    this.raked = 0;
    this._touch(0, 0, this.w - 1, this.h - 1);
  }

  /** Decide which texels count. `fn(x, z)` → boolean, asked once per 2×2 block. */
  setActive(fn) {
    let total = 0;
    const A = this.active, w = this.w;
    for (let j = 0; j < this.h; j += 2) {
      const z = this.minZ + (j + 1) / this.ppu, two = j + 1 < this.h;
      for (let i = 0; i < w; i += 2) {
        const on = fn(this.minX + (i + 1) / this.ppu, z) ? 1 : 0, p = j * w + i;
        A[p] = A[p + 1] = on;
        if (two) A[p + w] = A[p + w + 1] = on;
        total += on * (two ? 4 : 2);
      }
    }
    this.total = Math.max(1, total);
  }

  recount() {
    let n = 0;
    for (let p = 0; p < this.active.length; p++) if (this.active[p] && this.data[p * 2 + 1] >= 1) n++;
    this.raked = n;
  }

  get progress() { return this.raked / this.total; }

  /** Height at a world point, nearest texel (leaves, tests). */
  sample(x, z) {
    const i = clamp(Math.floor((x - this.minX) * this.ppu), 0, this.w - 1);
    const j = clamp(Math.floor((z - this.minZ) * this.ppu), 0, this.h - 1);
    return this.data[(j * this.w + i) * 2];
  }
}
