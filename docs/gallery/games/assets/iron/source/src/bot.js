// Plays by itself through the same inputs as a person: sweeps the cell in rows, then goes after
// whatever is left. Used by the debug hooks and the long-run leak test.
export class Bot {
  constructor(game) { this.game = game; this.on = false; this.speed = 13; this.reset(); }

  reset() { this.row = 0; this.dir = 1; this.x = -8.4; this.z = -4.8; this.phase = 'sweep'; this.wig = 0; }

  step(dt) {
    const g = this.game;
    if (!this.on) return;
    if (g.state !== 'iron') { if (g.holding) g.release(); this.reset(); return; }
    if (!g.holding) { g.press(this.x, this.z); return; }
    if (this.phase === 'sweep') {
      this.x += this.dir * this.speed * dt;
      if (this.x * this.dir > 8.4) {
        this.row++;
        this.dir *= -1;
        this.z = -4.8 + this.row * 2.1;
        if (this.z > 5.1) this.phase = 'seek';
      }
    } else {
      const t = g.strip.cell.nearestLeft(g.body.x, g.body.z);
      if (t) {
        // run through the spot and a bit beyond, then back
        const dx = t.x - this.x, dz = t.z - this.z, d = Math.hypot(dx, dz);
        const s = Math.min(d, this.speed * dt);
        if (d > 1e-3) { this.x += (dx / d) * s; this.z += (dz / d) * s; }
        this.wig += dt * 6;
      }
    }
    const w = this.phase === 'seek' ? Math.sin(this.wig) * 2.4 : 0;
    g.drag(this.x + w, this.z);
  }
}
