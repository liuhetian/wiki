import * as THREE from 'three';
import { mulberry32 } from './rand.js';
import { studioMaterial, GLSL_COMMON, GLSL_STUDIO, GLSL_SAND } from './lib.js';

export const CELL = 0.12, NX = 168, NZ = 108, X0 = -6.9, Z0 = -5.2;
export const TABLE_R = 5.7, FLOOR_Y = -0.22;
const SLOPE = 0.52 * CELL; // angle of repose, about 27 degrees

/**
 * The sand lying on the table: a coloured height field. Landed grains add their volume to it, steep
 * spots slump, the block's footprint is a wall. The instanced grains sit on top as visible lumps.
 */
export class Pile {
  constructor(parent) {
    const n = NX * NZ;
    this.h = new Float32Array(n);
    this.c = new Float32Array(n * 3);
    this.base = new Float32Array(n);
    this.blocked = new Uint8Array(n);
    this.rnd = mulberry32(29);
    this.lid = Infinity; // underside of the press plate
    this.lidRect = null;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const r = Math.hypot(X0 + i * CELL, Z0 + j * CELL);
      this.base[j * NX + i] = r < TABLE_R - 0.06 ? 0 : r > TABLE_R + 0.02 ? FLOOR_Y : FLOOR_Y * 0.5;
    }
    this.awake = 0; this.dirty = true; this.volume = 0;
    this.j0 = 0; this.j1 = NZ - 1;

    this.data = new Float32Array(n * 4);
    this.tex = new THREE.DataTexture(this.data, NX, NZ, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    const g = new THREE.InstancedBufferGeometry();
    const p = new Float32Array(n * 3), idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
    let k = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { p[k++] = i; p[k++] = 0; p[k++] = j; }
    k = 0;
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + NX;
      idx[k++] = a; idx[k++] = b; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.instanceCount = 2;
    this.mat = studioMaterial({
      uniforms: { uPile: { value: this.tex }, uEdge: this.edge = { value: -99 } },
      vertex: /* glsl */ `
        uniform highp sampler2D uPile;
        varying vec3 vP, vN, vC; varying vec2 vIJ; varying float vH, vShell;
        float H(ivec2 c) { c = clamp(c, ivec2(0), ivec2(${NX - 1}, ${NZ - 1})); return texelFetch(uPile, c, 0).r; }
        void main() {
          ivec2 c = ivec2(position.xz + 0.5);
          vec4 t = texelFetch(uPile, c, 0);
          // a touch of smoothing hides the grid
          t.r = t.r * 0.36 + (H(c + ivec2(1, 0)) + H(c - ivec2(1, 0)) + H(c + ivec2(0, 1)) + H(c - ivec2(0, 1))) * 0.11 + (H(c + ivec2(1, 1)) + H(c - ivec2(1, 1)) + H(c + ivec2(1, -1)) + H(c - ivec2(1, -1))) * 0.05;
          vH = t.r; vC = t.gba; vIJ = position.xz; vShell = float(gl_InstanceID);
          vec2 xz = vec2(${X0.toFixed(2)}, ${Z0.toFixed(2)}) + position.xz * ${CELL.toFixed(2)};
          float r = length(xz);
          float b = mix(0.0, ${FLOOR_Y.toFixed(2)}, smoothstep(${(TABLE_R - 0.06).toFixed(2)}, ${(TABLE_R + 0.06).toFixed(2)}, r));
          vec3 n = vec3(H(c - ivec2(1, 0)) - H(c + ivec2(1, 0)), ${(2 * CELL).toFixed(2)}, H(c - ivec2(0, 1)) - H(c + ivec2(0, 1)));
          vN = normalize(n);
          vec3 p = vec3(xz.x, b + t.r, xz.y) + vN * vShell * 0.02;
          vP = (modelMatrix * vec4(p, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragment: /* glsl */ `
        ${GLSL_COMMON}${GLSL_STUDIO}${GLSL_SAND}
        uniform highp sampler2D uPile; uniform float uEdge;
        varying vec3 vP, vN, vC; varying vec2 vIJ; varying float vH, vShell;
        void main() {
          if (vP.x < uEdge) discard; // nothing stays behind the scraper
          vec3 gq = grainUV(vP, vec3(0.0, 1.0, 0.0), 0.68);
          vec4 g = texture(uGrain, gq * 0.95), g2 = texture(uGrain, vP * 0.19 + 0.2), g3 = texture(uGrain, gq * 0.42 + 0.6);
          if (vH < 0.012 + 0.07 * g.a * g2.a * 2.0) discard;
          if (vShell > 0.5 && g.a < 0.60) discard;
          #ifdef HEIGHT
          gl_FragColor = vec4(vP.y, 0.0, 0.0, 1.0);
          #else
          float tone, gl; vec3 n = normalize(vN);
          vec3 m = sandNormal(n, gq, 0.85, tone, gl);
          m = normalize(m + vec3(g3.r - 0.5, 0.0, g3.g - 0.5) * 0.9);
          // every grain takes its colour whole from one nearby cell: specks, not a blend
          vec4 g4 = texture(uGrain, gq * 1.9 + 0.3);
          vec2 hop = (vec2(g4.r, g4.b) - 0.5) * 3.4 + (vec2(g.r, g.b) - 0.5) * 2.4;
          vec4 cell = texelFetch(uPile, ivec2(clamp(vIJ + hop + 0.5, vec2(0.0), vec2(${NX - 1}.0, ${NZ - 1}.0))), 0);
          vec3 col = cell.r > 0.01 ? mix(vC, cell.gba, 0.85) : vC;
          vec3 q = vP + n * 0.05;
          float sh = softShadow(q), hv = hoverShade(vP);
          vec3 c = studio(col * tone * (1.0 + 0.04 * vShell), m, vP, mix(0.35, 1.0, skyAO(q, n)) * mix(1.0, hv, 0.6), mix(0.30, 1.0, sh) * hv); // a heap scatters light into its own shade
          gl_FragColor = vec4(c + gl * 0.15 * sh, 1.0);
          #endif
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Cells covered by the block cannot hold or pass sand. fn(x, z) → covered? */
  setFootprint(fn) {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, b = fn && fn(X0 + i * CELL, Z0 + j * CELL) ? 1 : 0;
      if (b && !this.blocked[k]) this.h[k] = 0;
      this.blocked[k] = b;
    }
    this.awake = Math.max(this.awake, 20); this.dirty = true;
  }

  /** Total height (table + sand), bilinear. */
  heightAt(x, z) {
    let u = (x - X0) / CELL, v = (z - Z0) / CELL;
    if (u < 0 || v < 0 || u > NX - 1.001 || v > NZ - 1.001) return x * x + z * z < TABLE_R * TABLE_R ? 0 : FLOOR_Y;
    const i = u | 0, j = v | 0, k = j * NX + i; u -= i; v -= j;
    const { h, base } = this;
    return (h[k] + base[k]) * (1 - u) * (1 - v) + (h[k + 1] + base[k + 1]) * u * (1 - v)
      + (h[k + NX] + base[k + NX]) * (1 - u) * v + (h[k + NX + 1] + base[k + NX + 1]) * u * v;
  }

  /** Add `vol` units³ of sand of a linear colour at (x, z). */
  deposit(x, z, vol, r, g, b_) {
    const u = (x - X0) / CELL, v = (z - Z0) / CELL, i = Math.round(u), j = Math.round(v);
    if (i < 1 || j < 1 || i > NX - 2 || j > NZ - 2) return;
    // a crumb lands on one spot, a clod bursts over several cells
    const R = Math.min(4, Math.max(1, Math.round(Math.cbrt(vol) * 11))), q = (R + 0.6) ** 2;
    let sum = 0;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const w = 1 - (a * a + b * b) / q; if (w > 0) sum += w; }
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      const w = 1 - (a * a + b * b) / q; if (w <= 0) continue;
      const ii = i + a, jj = j + b; if (ii < 1 || jj < 1 || ii > NX - 2 || jj > NZ - 2) continue;
      this._add(jj * NX + ii, vol * w / sum, r, g, b_);
    }
    this.volume += vol;
    this.awake = 50; this.dirty = true;
  }
  _add(k, vol, r, g, b) {
    if (this.blocked[k]) return;
    const d = vol / (CELL * CELL), c = this.c, o = k * 3;
    const t = this.h[k] < 0.004 ? 1 : Math.min(0.8, d / (d + 0.012)); // the newest sand shows on top
    this.h[k] += d;
    c[o] += (r - c[o]) * t; c[o + 1] += (g - c[o + 1]) * t; c[o + 2] += (b - c[o + 2]) * t;
  }

  _flow(a, b, q) {
    const c = this.c, oa = a * 3, ob = b * 3;
    const t = this.h[b] < 0.004 ? 1 : Math.min(0.7, q / (q + 0.02)) * (this._still ?? 1); // packed sand keeps its colours apart
    this.h[a] -= q; this.h[b] += q;
    // take the colour over whole or not at all: mixing would turn a rainbow into mud
    if (this.rnd() < t) { c[ob] = c[oa]; c[ob + 1] = c[oa + 1]; c[ob + 2] = c[oa + 2]; }
  }

  update() {
    if (this.awake <= 0) return;
    this.awake--;
    const { h, base, blocked } = this;
    const flip = this.awake & 1; // alternate sweep direction so slumping stays symmetric
    let moved = 0;
    const pack = this.lidRect && this.lid < 0.9; // under the plate sand flows almost level and packs flat
    for (let jj = 1; jj < NZ - 2; jj++) {
      const j = flip ? NZ - 2 - jj : jj;
      for (let ii = 1; ii < NX - 2; ii++) {
        const i = flip ? NX - 2 - ii : ii, a = j * NX + i;
        if (blocked[a]) continue;
        const ha = h[a] + base[a], flat = pack && this._inLid(i, j), lim = flat ? SLOPE * 0.06 : SLOPE, rate = flat ? 0.22 : 0.30;
        this._still = flat ? 0.3 : 1;
        for (let s = 0; s < 2; s++) {
          const b = s ? a + NX : a + 1;
          if (blocked[b] || (h[a] === 0 && h[b] === 0)) continue;
          const d = h[a] + base[a] - h[b] - base[b];
          if (d > lim && h[a] > 0) { const q = Math.min(h[a], (d - lim) * rate); this._flow(a, b, q); moved += q; }
          else if (d < -lim && h[b] > 0) { const q = Math.min(h[b], (-d - lim) * rate); this._flow(b, a, q); moved += q; }
        }
        if (this.lidRect && ha > this.lid) this._underLid(i, j, a);
      }
    }
    if (moved < 0.002 && !this.lidRect) this.awake = Math.min(this.awake, 2);
    this.dirty = true;
  }
  _inLid(i, j) { const r = this.lidRect; return Math.abs(X0 + i * CELL - r.x) < r.hx && Math.abs(Z0 + j * CELL - r.z) < r.hz; }
  // sand under the plate cannot rise above it: the excess is pushed away from the centre
  _underLid(i, j, a) {
    const r = this.lidRect, x = X0 + i * CELL, z = Z0 + j * CELL;
    if (Math.abs(x - r.x) > r.hx || Math.abs(z - r.z) > r.hz) return;
    const over = Math.min(this.h[a], this.h[a] + this.base[a] - this.lid);
    if (over <= 0) return;
    const dx = x - r.x, dz = z - r.z, ux = Math.abs(dx) / r.hx > Math.abs(dz) / r.hz ? Math.sign(dx) || 1 : 0, uz = ux ? 0 : Math.sign(dz) || 1;
    const b = a + ux + uz * NX;
    if (!this.blocked[b]) this._flow(a, b, over);
  }

  /** Pattern pressed into the packed sand under the plate: at(x, z) gives the colour a spot ends up with. */
  imprint(at, k) {
    const r = this.lidRect, c = this.c;
    if (!r) return;
    if (!this.print) {
      this.print = [];
      for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) if (this._inLid(i, j)) { const q = at(X0 + i * CELL, Z0 + j * CELL); this.print.push(j * NX + i, q.r, q.g, q.b); }
    }
    const p = this.print;
    for (let n = 0; n < p.length; n += 4) {
      const o = p[n] * 3; if (this.h[p[n]] < 0.03) continue;
      c[o] += (p[n + 1] - c[o]) * k; c[o + 1] += (p[n + 2] - c[o + 1]) * k; c[o + 2] += (p[n + 3] - c[o + 2]) * k;
    }
    this.dirty = true;
  }

  /** Scraper moving right: everything left of x is carried to a ridge in front of it. */
  sweep(x, z0, z1) {
    const { h, blocked } = this;
    const i1 = Math.min(NX - 1, Math.floor((x - X0) / CELL));
    let carried = 0;
    for (let j = 1; j < NZ - 1; j++) {
      const z = Z0 + j * CELL;
      if (z < z0 || z > z1) continue;
      let mass = 0, top = 0, r = 0, g = 0, b = 0;
      for (let i = 0; i <= i1; i++) {
        const k = j * NX + i, q = h[k];
        if (q > 0 && !blocked[k]) { mass += q; if (q > top) { top = q; r = this.c[k * 3]; g = this.c[k * 3 + 1]; b = this.c[k * 3 + 2]; } h[k] = 0; }
      }
      if (!mass) continue;
      // a ridge in front of the blade, highest next to it and only so high; what does not
      // fit has been left behind on the way (nobody weighs it). It thins out before the field ends, for very
      // wide windows where that end is still in the picture
      const n = Math.min(24, 3 + Math.ceil(Math.sqrt(mass * 2 / SLOPE)));
      let sum = 0; for (let s = 1; s <= n; s++) sum += n + 1 - s;
      for (let s = 1; s <= n; s++) {
        const i = i1 + 1 + s; if (i > NX - 2) break; // past the edge of the field: out of the picture
        const k = j * NX + i, lim = 1.02 * (1 - (s - 1) / (n + 2)) * Math.min(1, Math.max(0, (13 - x) / 2.4)), q = Math.min(Math.max(0, lim - h[k]), mass * (n + 1 - s) / sum), o = k * 3;
        if (q <= 0) continue;
        if (h[k] < 0.004 || this.rnd() < 0.5 * q / (q + h[k] * 0.3)) { this.c[o] = r; this.c[o + 1] = g; this.c[o + 2] = b; }
        h[k] += q; carried += q;
      }
    }
    this.edge.value = x + 0.07;
    this.awake = 30; this.dirty = true;
    return carried * CELL * CELL;
  }

  clear() {
    this.h.fill(0); this.volume = 0; this.awake = 0; this.dirty = true;
    this.lid = Infinity; this.lidRect = null; this.print = null; this.edge.value = -99;
  }

  /** Push the field to the GPU; blocked cells borrow a neighbour's height so sand meets the block. */
  sync() {
    if (!this.dirty) return;
    this.dirty = false;
    const { h, c, data, blocked } = this;
    let any = false;
    for (let k = 0, o = 0; k < h.length; k++, o += 4) {
      let s = k;
      if (blocked[k]) {
        let m = 0;
        for (const d of [1, -1, NX, -NX]) if (k + d >= 0 && k + d < h.length && !blocked[k + d] && h[k + d] > m) { m = h[k + d]; s = k + d; }
        data[o] = m * 0.96;
      } else {
        data[o] = h[k];
        // an empty cell next to sand takes its colour, or the rim of the heap would fade to black
        if (h[k] < 0.004) { let m = 0.004; for (const d of [1, -1, NX, -NX, NX + 1, NX - 1, 1 - NX, -1 - NX]) if (k + d >= 0 && k + d < h.length && h[k + d] > m) { m = h[k + d]; s = k + d; } }
      }
      const sq = s * 3;
      data[o + 1] = c[sq]; data[o + 2] = c[sq + 1]; data[o + 3] = c[sq + 2];
      if (data[o] > 0) any = true;
    }
    this.mesh.visible = any;
    this.tex.needsUpdate = true;
  }
}
