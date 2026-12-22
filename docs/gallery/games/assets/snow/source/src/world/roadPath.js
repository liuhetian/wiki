import * as THREE from 'three';

/**
 * Endless mountain road. Everything is placed in (s, d): s = arc length, d = signed distance to the
 * left (+, uphill) or right (-, downhill) of the centre line. Same idea as the roller toy's path:
 * integrate a smooth curvature signal forward in blocks, pull the heading back toward +Z so the
 * road never loops, drop old blocks. Added here: a height that climbs and dips with s.
 */
export const ROAD = {
  half: 3, // the blade is exactly this wide on each side
  snow: 0.9, // depth of the fresh snow
  step: 0.5,
  block: 64,
};
const PER = ROAD.block / ROAD.step;
const TAU = Math.PI * 2;

export class RoadPath {
  constructor(seed = 1) {
    const r = (k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    this.waves = [
      [0.0125, TAU / 232, r(1) * TAU],
      [0.0048, TAU / 121, r(2) * TAU],
      [0.0022, TAU / 61, r(3) * TAU],
    ];
    this.hills = [
      [4.6, TAU / 318, r(4) * TAU],
      [1.1, TAU / 117, r(5) * TAU],
    ];
    this.blocks = new Map();
    this.first = 0;
    this.next = 0;
    this.state = { x: 0, z: 0, theta: 0 };
  }

  curvature(s, theta) {
    let k = 0;
    for (const [a, w, p] of this.waves) k += a * Math.sin(s * w + p);
    return k - 0.005 * theta;
  }

  height(s) {
    let y = 0;
    for (const [a, w, p] of this.hills) y += a * Math.sin(s * w + p);
    return y;
  }

  slope(s) {
    let y = 0;
    for (const [a, w, p] of this.hills) y += a * w * Math.cos(s * w + p);
    return y;
  }

  ensure(s) { while (this.next * ROAD.block <= s + ROAD.block) this.generate(); }

  generate() {
    const b = this.next++;
    const px = new Float64Array(PER + 1), pz = new Float64Array(PER + 1);
    const tx = new Float64Array(PER + 1), tz = new Float64Array(PER + 1), kk = new Float64Array(PER + 1);
    let { x, z, theta } = this.state;
    const h = ROAD.step;
    for (let i = 0; i <= PER; i++) {
      const s = b * ROAD.block + i * h;
      px[i] = x; pz[i] = z;
      tx[i] = Math.sin(theta); tz[i] = Math.cos(theta);
      kk[i] = this.curvature(s, theta);
      if (i === PER) break;
      const th2 = theta + 0.5 * h * kk[i];
      x += Math.sin(th2) * h;
      z += Math.cos(th2) * h;
      theta += h * this.curvature(s + 0.5 * h, th2);
    }
    this.state = { x, z, theta };
    this.blocks.set(b, { px, pz, tx, tz, kk });
  }

  discardBefore(s) {
    while (this.first < this.next - 1 && (this.first + 1) * ROAD.block < s) {
      this.blocks.delete(this.first);
      this.first++;
    }
  }

  get minS() { return this.first * ROAD.block; }
  get maxS() { return this.next * ROAD.block; }

  /** Centre point, unit tangent (tx,tz), left normal (nx,nz) and signed curvature at s. */
  frame(s, out = {}) {
    s = Math.min(Math.max(s, this.minS), this.maxS - 1e-6);
    const bi = Math.floor(s / ROAD.block);
    const blk = this.blocks.get(bi);
    const f = (s - bi * ROAD.block) / ROAD.step;
    const i = Math.min(Math.floor(f), PER - 1);
    const k = f - i;
    out.x = blk.px[i] + (blk.px[i + 1] - blk.px[i]) * k;
    out.z = blk.pz[i] + (blk.pz[i + 1] - blk.pz[i]) * k;
    let tx = blk.tx[i] + (blk.tx[i + 1] - blk.tx[i]) * k;
    let tz = blk.tz[i] + (blk.tz[i + 1] - blk.tz[i]) * k;
    const l = Math.hypot(tx, tz);
    tx /= l; tz /= l;
    out.tx = tx; out.tz = tz;
    out.nx = tz; out.nz = -tx;
    out.k = blk.kk[i];
    out.y = this.height(s);
    return out;
  }

  /**
   * On the inside of a bend the lines of constant s meet at the centre of curvature; past it (s, d)
   * would fold over. This is the furthest d that is still safe to use at s.
   */
  clampD(s, d) { return limitD(this.frame(s, _f).k, d); }

  /** World point at road coordinates (s, d), h above the road surface. */
  toWorld(s, d, h = 0, out = new THREE.Vector3()) {
    const f = this.frame(s, _f);
    d = limitD(f.k, d);
    return out.set(f.x + f.nx * d, f.y + h, f.z + f.nz * d);
  }

  /** Yaw that turns local +Z onto the tangent at s. */
  heading(s) { const f = this.frame(s, _f); return Math.atan2(f.tx, f.tz); }

  /** Yaw for something beside the road whose local +Z looks at the road. side = +1 left, -1 right. */
  facing(s, side) { const f = this.frame(s, _f); return Math.atan2(-side * f.nx, -side * f.nz); }

  /** Arc length in [from, to] nearest to world (x, z). */
  project(x, z, from, to) {
    from = Math.max(from, this.minS);
    to = Math.min(to, this.maxS - ROAD.step);
    let best = from, bd = Infinity;
    for (let s = from; s <= to; s += ROAD.step) {
      const f = this.frame(s, _f);
      const d = (f.x - x) ** 2 + (f.z - z) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
}
const _f = {};
// the heading grows toward +X = left, so positive curvature squeezes the left side
function limitD(k, d) {
  const lim = 0.88 / Math.max(1e-4, Math.abs(k));
  return k * d > 0 && Math.abs(d) > lim ? Math.sign(d) * lim : d;
}
