import { SAND } from './config.js';

// A patient visitor: the path someone would rake, as a list of points. Used by demo() and tests.
// It goes through the same press / drag / release calls as a real pointer.

/** Long strokes to and fro, a little wavy, lane beside lane. */
function rows(step, wave = 0.3) {
  const pts = [], x1 = SAND.w / 2 - 0.8, n = Math.ceil((SAND.d - 2.6) / step);
  for (let i = 0; i <= n; i++) {
    const z = (n / 2 - i) * Math.min(step, (SAND.d - 2.4) / n), m = 60;
    for (let k = 0; k <= m; k++) {
      const x = -x1 + (2 * x1 * (i % 2 ? m - k : k)) / m;
      pts.push({ x, z: z + wave * Math.sin(x * 0.36 + 0.6) });
    }
  }
  return pts;
}

/** Closed laps around each group of stones, following the outline at a given distance. */
function laps(garden, off) {
  const strokes = [], ob = garden.obstacles;
  const seen = [];
  for (const b of garden.stoneBlobs) {
    if (seen.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < 5.2)) continue;
    seen.push(b);
    const group = garden.stoneBlobs.filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 5.2);
    const cx = group.reduce((a, o) => a + o.x, 0) / group.length, cz = group.reduce((a, o) => a + o.z, 0) / group.length;
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const a = -0.6 + (i / 76) * Math.PI * 2;
      let r = 0.2;
      while (r < 9 && ob.at(cx + Math.cos(a) * r, cz + Math.sin(a) * r) < off) r += 0.06;
      pts.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r });
    }
    strokes.push(pts);
  }
  return strokes;
}

/** A spiral from the outside in, one head per turn: the big still circle in an empty field. */
function spiral({ x, z, r, start = 0, dir = 1 }, step, tight) {
  const pts = [], to = tight + 0.1, turns = (r - to) / step;
  // first a full lap at the outer radius, so the rim is closed
  for (let i = 0; i <= 60; i++) { const a = start + dir * (i / 60) * Math.PI * 2; pts.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }); }
  for (let i = 1; i <= 60 * turns; i++) { const t = i / 60, a = start + dir * t * Math.PI * 2, q = r - t * step; pts.push({ x: x + Math.cos(a) * q, z: z + Math.sin(a) * q }); }
  // and one lap as tight as the rake turns, so the middle is closed as well
  const end = start + dir * turns * Math.PI * 2;
  for (let i = 1; i <= 66; i++) { const a = end + dir * (i / 60) * Math.PI * 2, q = to - Math.min(1, i / 20) * 0.1; pts.push({ x: x + Math.cos(a) * q, z: z + Math.sin(a) * q }); }
  return pts;
}

/** Everything in order: rows, a lap round every group of stones, then what the layout asks for. */
export function visit(garden, half, sp) {
  const lane = half * 2 + sp;
  return [rows(lane), ...laps(garden, half + 0.28), ...(garden.layout.circles ?? []).map((c) => spiral(c, lane, half + sp * 0.5))];
}

/** Feeds strokes to the rake, keeping the pointer a few units ahead of it. */
export class Player {
  constructor(rake, strokes) { this.rake = rake; this.strokes = strokes; this.s = 0; this.i = 0; this.wait = 0; }
  get over() { return this.s >= this.strokes.length; }
  step() {
    if (this.over) return;
    const r = this.rake, p = this.strokes[this.s];
    if (this.i === 0) { if (r.state !== 'idle') return; r.press(p[0].x, p[0].z); this.i = 1; return; }
    if (r.state === 'landing') return;
    while (this.i < p.length) {
      const q = p[this.i];
      let len = 0; const t = r.trail;
      for (let k = 1; k < t.length; k++) len += Math.hypot(t[k].x - t[k - 1].x, t[k].z - t[k - 1].z);
      if (len > 4) return;
      r.drag(q.x, q.z); this.i++;
    }
    const e = p[p.length - 1];
    this.wait++;
    if (Math.hypot(e.x - r.x, e.z - r.z) < 0.5 || this.wait > 1200 || r.v < 0.02 && this.wait > 120) { r.release(); this.s++; this.i = 0; this.wait = 0; }
  }
}
