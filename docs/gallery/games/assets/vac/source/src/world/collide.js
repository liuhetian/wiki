// 2D collision on the floor plane. An obstacle is a circle { x, z, r } or a rotated box
// { x, z, hx, hz, c, s }. Flags: leg (thin, ignored by the gap check), light (blocks headlights).

export const circle = (x, z, r, o = {}) => ({ x, z, r, light: true, ...o });
export const box = (x, z, hx, hz, ry = 0, o = {}) => ({ x, z, hx, hz, c: Math.cos(ry), s: Math.sin(ry), light: true, ...o });

/** Signed distance from a point to an obstacle and the outward normal. */
export function sdf(o, x, z, out) {
  const dx = x - o.x, dz = z - o.z;
  if (o.r !== undefined) {
    const d = Math.hypot(dx, dz) || 1e-5;
    if (out) { out.nx = dx / d; out.nz = dz / d; }
    return d - o.r;
  }
  // into box space: local x axis = (c, -s), local z axis = (s, c) as three.js rotates about +Y
  const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
  const qx = Math.abs(lx) - o.hx, qz = Math.abs(lz) - o.hz;
  let nx, nz, d;
  if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz); nx = Math.sign(lx) * qx / d; nz = Math.sign(lz) * qz / d; }
  else if (qx > qz) { d = qx; nx = Math.sign(lx) || 1; nz = 0; }
  else { d = qz; nx = 0; nz = Math.sign(lz) || 1; }
  if (out) { out.nx = nx * o.c + nz * o.s; out.nz = -nx * o.s + nz * o.c; }
  return d;
}

export function distance(list, x, z) {
  let m = Infinity;
  for (const o of list) { const d = sdf(o, x, z); if (d < m) m = d; }
  return m;
}

/** First hit of a ray with one obstacle, or max. */
export function rayHit(o, x, z, dx, dz, max) {
  const ox = x - o.x, oz = z - o.z;
  if (o.r !== undefined) {
    const b = ox * dx + oz * dz, c = ox * ox + oz * oz - o.r * o.r;
    if (c < 0) return max;
    const h = b * b - c;
    if (h < 0) return max;
    const t = -b - Math.sqrt(h);
    return t > 0 && t < max ? t : max;
  }
  const lx = ox * o.c - oz * o.s, lz = ox * o.s + oz * o.c;
  const vx = dx * o.c - dz * o.s, vz = dx * o.s + dz * o.c;
  if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) return max;
  const ix = 1 / (Math.abs(vx) < 1e-9 ? 1e-9 : vx), iz = 1 / (Math.abs(vz) < 1e-9 ? 1e-9 : vz);
  const ax = -lx * ix, az = -lz * iz, kx = Math.abs(ix) * o.hx, kz = Math.abs(iz) * o.hz;
  const t0 = Math.max(ax - kx, az - kz), t1 = Math.min(ax + kx, az + kz);
  if (t0 > t1 || t1 < 0) return max;
  return t0 > 0 && t0 < max ? t0 : max;
}

/** Closest approach of two obstacles, sampled along the outline of the first. */
export function gap(a, b) {
  let m = Infinity;
  const put = (x, z) => { const d = sdf(b, x, z); if (d < m) m = d; };
  if (a.r !== undefined) {
    for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2; put(a.x + Math.cos(t) * a.r, a.z + Math.sin(t) * a.r); }
    return m;
  }
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    for (const [lx, lz] of [[u * a.hx, a.hz], [u * a.hx, -a.hz], [a.hx, u * a.hz], [-a.hx, u * a.hz]]) {
      put(a.x + lx * a.c + lz * a.s, a.z - lx * a.s + lz * a.c);
    }
  }
  return m;
}

/**
 * Where the centre of a disc of radius R can go, on a regular grid, flood-filled from a start
 * point. Also used as a route map (breadth-first) for everything that drives or walks by itself.
 */
export class NavGrid {
  constructor(x0, z0, w, d, cell = 0.5) {
    this.x0 = x0; this.z0 = z0; this.cell = cell;
    this.nx = Math.ceil(w / cell); this.nz = Math.ceil(d / cell);
    this.free = new Uint8Array(this.nx * this.nz);
    this.reach = new Uint8Array(this.nx * this.nz);
    this.dist = new Int16Array(this.nx * this.nz);
    this.queue = new Int32Array(this.nx * this.nz);
  }

  idx(x, z) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
  }

  cx(k) { return this.x0 + ((k % this.nx) + 0.5) * this.cell; }
  cz(k) { return this.z0 + (Math.floor(k / this.nx) + 0.5) * this.cell; }

  /** Mark free cells and flood from (sx, sz). Returns [reachable, free] cell counts. */
  fill(obstacles, R, sx, sz) {
    let nFree = 0;
    for (let k = 0; k < this.free.length; k++) { this.free[k] = distance(obstacles, this.cx(k), this.cz(k)) >= R ? 1 : 0; nFree += this.free[k]; }
    this.reach.fill(0);
    const start = this.nearest(sx, sz, this.free);
    const n = start < 0 ? 0 : this.bfs(start, this.free);
    for (let k = 0; k < this.reach.length; k++) this.reach[k] = this.dist[k] >= 0 ? 1 : 0;
    return [n, nFree];
  }

  nearest(x, z, set = this.reach) {
    let best = -1, bd = Infinity;
    for (let k = 0; k < set.length; k++) {
      if (!set[k]) continue;
      const d = (this.cx(k) - x) ** 2 + (this.cz(k) - z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  bfs(start, set = this.reach) {
    const { nx, nz, dist, queue } = this;
    dist.fill(-1);
    let h = 0, t = 0;
    queue[t++] = start; dist[start] = 0;
    while (h < t) {
      const k = queue[h++], i = k % nx, j = (k / nx) | 0, d = dist[k] + 1;
      if (i > 0 && set[k - 1] && dist[k - 1] < 0) { dist[k - 1] = d; queue[t++] = k - 1; }
      if (i < nx - 1 && set[k + 1] && dist[k + 1] < 0) { dist[k + 1] = d; queue[t++] = k + 1; }
      if (j > 0 && set[k - nx] && dist[k - nx] < 0) { dist[k - nx] = d; queue[t++] = k - nx; }
      if (j < nz - 1 && set[k + nx] && dist[k + nx] < 0) { dist[k + nx] = d; queue[t++] = k + nx; }
    }
    return t;
  }

  /** Cell-by-cell route from a to b as [x, z] points with straight stretches merged; [] if none. */
  route(ax, az, bx, bz) {
    const goal = this.nearest(bx, bz), from = this.nearest(ax, az);
    if (goal < 0 || from < 0) return [];
    this.bfs(goal);
    const pts = [];
    let k = from, guard = 0;
    while (k !== goal && guard++ < 4000) {
      let best = k, bd = this.dist[k];
      const i = k % this.nx, j = (k / this.nx) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= this.nx || b >= this.nz) continue;
        const q = b * this.nx + a;
        if (this.dist[q] < 0 || this.dist[q] >= bd) continue;
        if (di && dj && (!this.reach[j * this.nx + a] || !this.reach[b * this.nx + i])) continue;
        bd = this.dist[q]; best = q;
      }
      if (best === k) break;
      k = best;
      pts.push([this.cx(k), this.cz(k)]);
    }
    // string-pull: drop points that can be skipped in a straight line over reachable cells
    const out = [];
    let cur = [ax, az], n = 0;
    while (n < pts.length) {
      let m = pts.length - 1;
      while (m > n && !this.clear(cur, pts[m])) m--;
      out.push(pts[m]); cur = pts[m]; n = m + 1;
    }
    return out;
  }

  clear(a, b) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / (this.cell * 0.5));
    for (let i = 1; i <= n; i++) {
      const k = this.idx(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
      if (k < 0 || !this.reach[k]) return false;
    }
    return true;
  }
}
