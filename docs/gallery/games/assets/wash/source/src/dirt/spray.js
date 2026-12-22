import { Vector3 } from 'three';

const _a = new Vector3();
const _b = new Vector3();

/** The two spray heads. Radii are world units on the surface that was hit. */
export const NOZZLES = {
  fan: {
    key: 'fan', label: '扇形',
    ra: 1.85, rb: 0.95, rn: 1.0,      // wide axis, narrow axis, reach along the surface normal
    core: 0.46, moss: 7.4, mud: 6.4,   // layers per second at the centre
    lock: 0.3, leak: 0.0,             // seconds mud must soak after it is bared, and how much comes off before that
    flecks: 64,
  },
  jet: {
    key: 'jet', label: '点射',
    ra: 0.56, rb: 0.56, rn: 0.7,
    core: 0.5, moss: 30, mud: 18,
    lock: 0.3, leak: 0.2,
    flecks: 60,
  },
};

/**
 * One water stamp: an ellipsoid around the hit point, aligned with the surface that was hit. Charts and prop
 * volumes measure their texels against it, so an inside corner is cleaned on both faces at once.
 */
export class Spray {
  constructor() {
    this.p = new Vector3();
    this.n = new Vector3(0, 1, 0);
    this.m = new Float64Array(9);   // rows: wide / ra, narrow / rb, normal / rn
    this.wide = new Vector3(1, 0, 0);
    this.narrow = new Vector3(0, 0, 1);
    this.spikes = new Float32Array(64).fill(1);
    this.spikeNext = new Float32Array(64).fill(1);
    this.dt = 0; this.now = 0; this.gain = 1; this.only = -1;   // only: restrict a stamp to one area
    this.region = 2;                                                  // the area being washed now
    this.setNozzle(NOZZLES.fan);
    this.reshape(1, Math.random);
  }

  setNozzle(nz) { this.nz = nz; this.R = Math.max(nz.ra, nz.rb, nz.rn) * 1.42; }

  /** Ragged outline: a star of random reach per direction that keeps changing while spraying. */
  reshape(k, rnd) {
    const s = this.spikes;
    for (let i = 0; i < 64; i++) {
      if (rnd() < k) this.spikeNext[i] = 0.74 + 0.36 * rnd() + (rnd() < 0.2 ? 0.28 * rnd() : 0);
      s[i] += (this.spikeNext[i] - s[i]) * 0.5;
    }
  }

  /** Aim the stamp. `along` is the direction the spot is travelling (world); the fan lies across it. */
  place(p, n, along, scale = 1) {
    this.p.copy(p); this.n.copy(n);
    _a.copy(along).addScaledVector(n, -along.dot(n));
    if (_a.lengthSq() < 1e-4) { _a.set(0, 0, 1).addScaledVector(n, -n.z); if (_a.lengthSq() < 1e-3) _a.set(0, 1, 0); }
    this.narrow.copy(_a).normalize();
    this.wide.copy(_b.crossVectors(n, this.narrow)).normalize();
    const { ra, rb, rn } = this.nz, m = this.m;
    this.R = Math.max(ra, rb, rn) * 1.42 * scale;
    m[0] = this.wide.x / (ra * scale); m[1] = this.wide.y / (ra * scale); m[2] = this.wide.z / (ra * scale);
    m[3] = this.narrow.x / (rb * scale); m[4] = this.narrow.y / (rb * scale); m[5] = this.narrow.z / (rb * scale);
    m[6] = n.x / (rn * scale); m[7] = n.y / (rn * scale); m[8] = n.z / (rn * scale);
  }
}

/** Cheap atan2 mapped to 0..64, good enough to index the spike table. */
export function angle64(y, x) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  const mx = ax > ay ? ax : ay;
  if (mx < 1e-9) return 0;
  const r = (ax > ay ? ay : ax) / mx;
  let a = r * (1.0584 - 0.273 * (r > 1 ? 1 : r)) ; // ~atan(r) on 0..1, error < 0.005
  if (ay > ax) a = 1.5707963 - a;
  if (x < 0) a = 3.1415927 - a;
  if (y < 0) a = 6.2831853 - a;
  return a * 10.18591636;
}
