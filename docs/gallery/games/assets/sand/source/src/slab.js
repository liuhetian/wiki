import * as THREE from 'three';
import { cellRand, chipRand, waveZ } from './lib.js';
import { BREAK_SPAN } from './segment.js';
import { mulberry32 } from './rand.js';

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const rnd = mulberry32(23);

/**
 * A slice that has come off: it stands for a moment, tips towards the camera, starts to break up
 * from the top when it is about half way down, and is gone by the time it would lie flat. Every
 * grain waits at a fixed spot inside the slice and leaves when the break-up reaches it; the shader
 * opens the hole at the same spot (both use chipRand).
 */
export const TIMING = {
  knife: { stand: 0.14, tip: 0.63, from: 0.48, to: 0.86, max: 1.46 },
  chip: { stand: 0.15, tip: 0.54, from: 0.72, to: 1.02, max: 1.46 }, // wavy: lands whole, rattles, then snaps
  stub: { stand: 0.22, tip: 0.9, from: 0.26, to: 0.86, max: 0.55 }, // last piece: sinks into itself
};

export class Slab {
  constructor(body, segs, o) {
    this.body = body; this.segs = segs; this.o = o;
    this.time = 0; this.angle = 0; this.done = false; this.landed = false;
    this.T = o.stub ? TIMING.stub : o.chip ? TIMING.chip : TIMING.knife;
    this.group = new THREE.Group();
    body.group.add(this.group);
    this.hz = o.front;
    this.group.position.set(0, 0, this.hz);
    let H = 0;
    const sh = body.shape;
    for (let i = 0; i <= 12; i++) H = Math.max(H, sh.ridge(THREE.MathUtils.lerp(o.back + 1e-3, o.front - 1e-3, i / 12)));
    this.H0 = H;                                   // undeformed height: what the break-up pattern uses
    this.H = Math.min(H, o.pressY);
    for (const s of segs) {
      s.mesh.material = s.slab;
      s.u.uSlabH.value = H; s.u.uChip.value = o.chip ? 1 : 0; s.u.uThick.value = s.b - s.a;
      this.group.add(s.mesh); s.mesh.position.set(0, 0, -this.hz);
    }
    this.mat = new THREE.Matrix4();
  }

  /** Choose the grains: evenly through the volume, coloured by the field at their spot. */
  seed(density, sizeK = 1) {
    const { body, o, H0 } = this, sh = body.shape, t = o.front - o.back;
    const area = Math.max(0.2, sectionArea(sh, (o.back + o.front) / 2));
    this.volume = area * t;
    const n = Math.round(Math.min(1000, Math.max(24, this.volume * density)));
    const cs = o.chip ? [0.22, 0.50] : [0.15, 0.12];
    const list = [];
    let guard = n * 14;
    while (list.length < n && guard-- > 0) {
      const x = (rnd() * 2 - 1) * sh.hw, y = rnd() * H0, z = o.back + rnd() * t;
      if (y > sh.top(x, z) || (sh.under && y < sh.bottom(x, z))) continue;
      const u = rnd();
      // a few fist-size clods, many crumbs, some dust
      const size = (u < 0.03 ? 0.18 + rnd() * 0.09 : u < 0.20 ? 0.10 + rnd() * 0.06 : 0.042 + rnd() * 0.045) * sizeK * (o.chip ? 1.22 : 1);
      // neighbours leave as a clump and land as a clump: that is what makes a heap instead of a rug
      const k1 = cellRand(x, y, 0.42, 0.36) - 0.5, k2 = cellRand(x + 9, y + 4, 0.42, 0.36) - 0.5;
      list.push({ x, y, z, size, k1, k2, thr: BREAK_SPAN * (1 - y / H0) + (1 - BREAK_SPAN) * chipRand(x, y, z, cs[0], cs[1]), c: body.colors.at(x, y, z) });
    }
    list.sort((a, b) => a.thr - b.thr);
    let sv = 0; for (const g of list) sv += g.size ** 3;
    this.grains = list; this.next = 0; this.volK = sv ? this.volume / sv : 0;
    return list.length;
  }

  /** Where a spot of the undamaged block is right now, and how fast it moves there (for the beads). */
  locate(x, y, z, out) {
    const c = Math.cos(this.angle), s = Math.sin(this.angle), zl = z - this.hz, p = this.group.position, w = this.spin ?? 0;
    out.x = x; out.y = c * y - s * zl; out.z = s * y + c * zl + p.z;
    out.vy = -w * (s * y + c * zl); out.vz = w * (c * y - s * zl);
    return out;
  }
  /** Has the break-up reached height y? */
  loose(y) { return this.done || (this.cr ?? 0) > BREAK_SPAN * (1 - y / this.H0) + 0.06; }

  _squash(y, z) { const r = this.body.shape.ridge(z); return this.o.pressY < r ? y * this.o.pressY / r : y; }

  update(dt, grains, keep = 0.17) {
    if (this.done) return;
    const T = this.T, o = this.o;
    if (this.max == null) { // it comes to rest on the heap that is already there, not inside it
      let m = 0; const pile = grains.pile;
      for (const f of [0.35, 0.6, 0.85]) for (const x of [-0.6, 0, 0.6]) m = Math.max(m, Math.atan2(pile.heightAt(x * this.body.shape.hw, this.hz + 0.1 + f * this.H), f * this.H));
      this.max = o.stub ? T.max : Math.min(T.max, Math.PI / 2 - m * 0.92);
    }
    this.time += dt;
    const t = this.time, prev = this.angle;
    // 1 stand: parts from the block with a tiny shiver
    const part = ease(clamp01(t / T.stand));
    let z = this.hz + part * (o.stub ? 0.02 : 0.11);
    let shiver = Math.sin(t * 46) * 0.006 * (1 - clamp01(t / (T.stand * 1.6)));
    // 2 tip over: slow start, gravity takes over
    const k = clamp01((t - T.stand) / T.tip);
    let a = this.max * (0.20 * k + 0.80 * k * k);
    if (o.chip && k >= 1) { // a wafer rattles on its ridges once before it snaps
      const b = t - T.stand - T.tip;
      a -= 0.11 * Math.abs(Math.sin(b * 17)) * Math.exp(-b * 8);
      if (!this.landed) { this.landed = true; this.onLand?.(); }
    }
    this.angle = a;
    const w = (a - prev) / Math.max(dt, 1e-4);
    this.spin = w;
    this.group.position.set(0, 0, z);
    this.group.rotation.x = a + shiver;
    // a soft slice trails a little as it goes over; a wavy one stays stiff like a crisp
    const bend = o.chip ? 0.02 : o.stub ? 0 : -0.30 * Math.sin(clamp01(k * 1.15) * Math.PI) * this.H / 2.8;
    // 3 crumble, top first
    const c = clamp01((t - T.from) / (T.to - T.from)), cr = this.cr = c <= 0 ? 0 : 0.02 + c * 1.0;
    for (const s of this.segs) { s.u.uBend.value = bend; s.u.uCrumble.value = cr; s.u.uFall.value = Math.min(1, t * 6); }
    this.progress = c;
    if (c > 0 && !this.filled) { this.filled = true; for (const s of this.segs) s.geo.instanceCount = 3; } // the inner sheets, at every quality
    if (c > 0 && this.grains) {
      this.group.updateMatrix();
      const m = this.group.matrix.elements, L = this.grains, hy = this.H0;
      while (this.next < L.length && L[this.next].thr < cr) {
        const g = L[this.next++];
        const y0 = this._squash(g.y, g.z) - 0.05 * hy * (g.y / hy), yn = y0 / hy;
        const zl = g.z - this.hz + bend * yn * yn + 0.06 + (o.backWave ? waveZ(g.x) * 0.5 : 0);
        const x = g.x, y = m[5] * y0 + m[9] * zl + m[13], zz = m[6] * y0 + m[10] * zl + m[14];
        // velocity of that point of the falling slice, plus a little scatter
        const r = Math.hypot(y, zz - z), sp = Math.min(w, 5) * r * 0.84;
        const vy = -Math.sin(a) * sp, vz = Math.cos(a) * sp;
        const j = o.stub ? 1.1 : 0.75;
        const low = o.stub ? 0 : clamp01(1 - g.y / (0.42 * hy)); // the foot of the slice slumps back against the new face
        grains.emit(x, Math.max(0.05, y), zz, (rnd() - 0.5) * 1.5 * j + g.k1 * 1.8 + g.x * (o.stub ? 0.75 : 0.20), vy * 0.92 + (rnd() - 0.35) * 0.7, vz * (0.75 + rnd() * 0.45) * (1 - low) + g.k2 * 2.2 * (1 - low) + (rnd() - 0.42) * 1.3 * j - low * rnd() * 2.6,
          g.size, g.c, g.size ** 3 * this.volK * keep);
      }
    }
    if (c >= 1) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    for (const s of this.segs) { s.mesh.rotation.set(0, 0, 0); this.body.release(s); s.reset(); s.mesh.visible = false; }
    this.segs = [];
    this.body.group.remove(this.group);
  }
}

/** Area of the cross-section at z, by columns. */
export function sectionArea(sh, z) {
  let s = 0; const n = 40;
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n * 2 - 1) * sh.hw; s += Math.max(0, sh.top(x, z) - sh.bottom(x, z)); }
  return s * (sh.hw * 2 / n);
}
