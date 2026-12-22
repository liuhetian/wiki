import { D } from './palette.js';

/**
 * Suggested route of one stretch: straight runs joined by arcs. Each template is a list of corner
 * points in local coordinates (x 0…L, z −HALF…HALF); `r` is the arc radius at the corners.
 * Straight runs are kept because obstacles only ever stand on straight runs.
 */
const PAD_X = 4.2;
export const START_X = 6.6; // first domino
const END_X = 37.2; // where the route meets the trigger paddle

function corners(kind, R, zEnd) {
  const m = zEnd != null && kind !== 'wave' ? (zEnd > 0 ? 1 : -1) * (kind === 'fold' ? 1 : -1) : R.chance(0.5) ? 1 : -1;
  const j = (a) => R.float(-a, a);
  switch (kind) {
    case 'wave': { // one lazy S, for the very first stretch
      const a = R.float(6.0, 6.4) * m;
      return { r: 3.2, pts: [[START_X, 0], [11.5, 0], [17.5 + j(0.4), a], [26.5 + j(0.4), -a], [32, 0.2], [END_X, 0.2]] };
    }
    case 'fold': { // three long lanes
      const a = 6.4, x1 = 33.6 + j(0.8), x0 = 11.2 + j(0.8);
      return { r: 3.15, pts: [[START_X, -a * m], [x1, -a * m], [x1, 0], [x0, 0], [x0, a * m], [END_X, a * m]] };
    }
    case 'snake': { // five lanes across the floor
      const w = 5.5, x = 10.6, a = 7.1, e = zEnd ?? -a * m;
      const pts = [[START_X, a * m * 0.2], [x, a * m * 0.2]];
      for (let i = 0; i < 5; i++) { const s = i % 2 ? m : -m; if (i) pts.push([x + w * i, -a * s]); pts.push([x + w * i, i === 4 ? e * 0.94 : a * s]); }
      pts.push([END_X, e * 0.94]);
      return { r: 2.7, pts };
    }
    case 'hook': { // a wide turn, then back through the middle
      const a = 6.5, x1 = 32 + j(0.6), x0 = 13.2 + j(0.6);
      return { r: 3.15, pts: [[START_X, a * m * 0.1], [9.6, a * m * 0.1], [13.6, a * m], [x1, a * m], [x1, -a * m * 0.05], [x0, -a * m * 0.05], [x0, -a * m], [END_X, -a * m]] };
    }
    default: { // 'zig': three slanted runs
      const a = 6.8, e = zEnd ?? -a * m * 0.75;
      return { r: 2.9, pts: [[START_X, a * m * 0.8], [9.3, a * m * 0.8], [15.2, -a * m], [18.9, -a * m], [24.9, a * m], [28.6, a * m], [33.2, e], [END_X, e]] };
    }
  }
}

/** Round the corners of a polyline; returns dense samples and the straight runs between arcs. */
function fillet(pts, r) {
  const P = pts.map(([x, z]) => ({ x, z }));
  const samples = [];
  const runs = [];
  let s = 0;
  const step = 0.15;
  const push = (x, z, yaw) => {
    const p = samples[samples.length - 1];
    if (p) s += Math.hypot(x - p.x, z - p.z);
    if (p && s - p.s < 1e-4) return;
    samples.push({ x, z, yaw, s });
  };
  let cur = P[0];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l1, dz = (b.z - a.z) / l1;
    const yaw = Math.atan2(dx, dz);
    let end = b, arc = null;
    if (c) {
      const l2 = Math.hypot(c.x - b.x, c.z - b.z), ex = (c.x - b.x) / l2, ez = (c.z - b.z) / l2;
      const turn = Math.atan2(ex, ez) - yaw, t = Math.atan2(Math.sin(turn), Math.cos(turn));
      let rr = r, tan = rr * Math.tan(Math.abs(t) / 2);
      const room = Math.min(i === 1 ? l1 : l1 / 2, i === P.length - 2 ? l2 : l2 / 2) - 0.02;
      if (tan > room) { rr *= room / tan; tan = room; }
      end = { x: b.x - dx * tan, z: b.z - dz * tan };
      const side = Math.sign(t); // + turns toward +yaw
      arc = { cx: end.x + dz * side * rr, cz: end.z - dx * side * rr, rr, t, yaw };
      arc.side = side;
    }
    const len = Math.hypot(end.x - cur.x, end.z - cur.z);
    const s0 = s;
    for (let k = 0; k <= Math.ceil(len / step); k++) { const u = Math.min(1, (k * step) / len); push(cur.x + (end.x - cur.x) * u, cur.z + (end.z - cur.z) * u, yaw); }
    push(end.x, end.z, yaw);
    if (len > 1) runs.push({ s0, s1: s, len, yaw, x: (cur.x + end.x) / 2, z: (cur.z + end.z) / 2, dx, dz });
    cur = end;
    if (arc) {
      const n = Math.max(2, Math.ceil((Math.abs(arc.t) * arc.rr) / step));
      const ox = end.x - arc.cx, oz = end.z - arc.cz;
      for (let k = 1; k <= n; k++) {
        const q = (arc.t * k) / n, cs = Math.cos(q), sn = Math.sin(q);
        // rotate by yaw angle q about +y: (x, z) → (x c + z s, −x s + z c)
        cur = { x: arc.cx + ox * cs + oz * sn, z: arc.cz - ox * sn + oz * cs };
        push(cur.x, cur.z, yaw + q);
      }
    }
  }
  return { samples, runs, length: s };
}

export class Route {
  constructor(kind, R, x0, zEnd) {
    const { pts, r } = corners(kind, R, zEnd);
    Object.assign(this, fillet(pts.map(([x, z]) => [x + x0, z]), r));
    this.kind = kind;
    const a = this.samples[0], b = this.samples[this.samples.length - 1];
    this.pad = { x: x0 + PAD_X, z: a.z };
    this.start = { x: a.x, z: a.z, yaw: a.yaw };
    this.end = { x: b.x, z: b.z, yaw: b.yaw };
  }
  /** Interpolated sample at arc length s. */
  at(s) {
    const l = this.samples;
    let lo = 0, hi = l.length - 1;
    s = Math.min(Math.max(s, 0), this.length);
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (l[m].s <= s) lo = m; else hi = m; }
    const a = l[lo], b = l[hi], u = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    const dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: a.yaw + dy * u, s };
  }
  nearest(x, z, from = 0) {
    let best = null, bd = Infinity;
    for (const p of this.samples) { if (p.s < from) continue; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
    return { ...best, dist: Math.sqrt(bd) };
  }
}

export const KINDS = ['fold', 'snake', 'hook', 'zig'];
export const END = { x: END_X, pad: PAD_X, HALF: D.HALF };
