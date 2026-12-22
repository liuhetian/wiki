/**
 * Drives a robot by itself: picks the richest patch of beans, follows a route over the room's nav
 * grid, moves on when the patch is empty. Used by the second robot and by the demo hooks.
 */
export class Pilot {
  constructor(robot, { speed = 1, seed = 1 } = {}) {
    Object.assign(this, { robot, speed });
    this.route = []; this.t = 0; this.ban = new Map(); this.seed = seed;
    this.still = 0;
  }

  /** Beans per nav-sized patch, with distance discounted. */
  choose(room, others) {
    const b = room.beans, { robot: r } = this;
    const n = b.nx * b.nz;
    this.cnt = this.cnt?.length >= n ? this.cnt : new Int16Array(n);
    for (let c = 0; c < n; c++) { let k = 0, id = b.head[c]; while (id >= 0) { k++; id = b.next[id]; } this.cnt[c] = k; }
    let best = -1, bs = 0;
    for (let j = 0; j < b.nz; j++) for (let i = 0; i < b.nx; i++) {
      const c = j * b.nx + i;
      if (!this.cnt[c] || (this.ban.get(c) ?? 0) > this.t) continue;
      let sum = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const a = i + p, d = j + q; if (a >= 0 && d >= 0 && a < b.nx && d < b.nz) sum += this.cnt[d * b.nx + a]; }
      const x = b.x0 + i + 0.5, z = b.z0 + j + 0.5;
      let s = (sum + 4) / (7 + Math.hypot(x - r.x, z - r.z) + (Math.abs(x * 7.3 + z * 3.1 + this.seed) % 2));
      for (const o of others) if (o !== r && Math.hypot(x - o.x, z - o.z) < 5) s *= 0.3;
      if (s > bs) { bs = s; best = c; }
    }
    if (best < 0) return false;
    this.cell = best;
    const x = b.x0 + (best % b.nx) + 0.5, z = b.z0 + Math.floor(best / b.nx) + 0.5;
    this.route = room.nav.route(r.x, r.z, x, z);
    this.goal = [x, z];
    this.until = this.t + 3.5;
    return true;
  }

  go(room, x, z) { this.route = [...room.nav.route(this.robot.x, this.robot.z, x, z), [x, z]]; this.goal = null; this.until = this.t + 12; }

  update(dt, room, others) {
    const r = this.robot;
    this.t += dt;
    if (!this.route.length || this.t > this.until) {
      if (this.cell !== undefined && this.goal) this.ban.set(this.cell, this.t + 2.5);
      if (!this.choose(room, others) || !this.route.length) { r.wish = null; return false; }
    }
    const [x, z] = this.route[0];
    const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
    if (d < (this.route.length > 1 ? 1.0 : 0.7)) { this.route.shift(); return true; }
    // standing against something: drop this plan
    this.still = r.speed < 0.6 ? this.still + dt : 0;
    if (this.still > 0.9) {
      this.still = 0; this.ban.set(this.cell, this.t + 6);
      // back off a little before trying something else
      const a = r.heading + Math.PI + Math.sin(this.t * 7.1) * 1.2;
      this.route = [[r.x + Math.sin(a) * 2.4, r.z + Math.cos(a) * 2.4]]; this.goal = null; this.until = this.t + 1.2;
      return true;
    }
    r.wish = { x: dx / d, z: dz / d, k: this.speed * Math.min(1, 0.35 + d / 3) };
    return true;
  }
}
