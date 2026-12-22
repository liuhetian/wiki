/** Runs generator scripts on game time: `yield seconds` waits, `yield* tween(s, fn)` animates. */
export class Sequencer {
  constructor() { this.list = []; }
  run(gen) { const s = { gen, wait: 0, dead: false }; this.list.push(s); this._step(s, 0); return s; }
  clear() { for (const s of this.list) s.dead = true; this.list = []; }
  get busy() { return this.list.length > 0; }
  _step(s, dt) {
    s.wait -= dt;
    while (s.wait <= 1e-9 && !s.dead) {
      const r = s.gen.next();
      if (r.done) { s.dead = true; return; }
      s.wait += r.value ?? 0;
      if (!r.value) return; // `yield` alone: next tick
    }
  }
  update(dt) {
    this.dt = dt;
    for (const s of this.list.slice()) if (!s.dead) { if (s.wait <= 0) s.wait = 0; this._step(s, dt); }
    this.list = this.list.filter((s) => !s.dead);
  }
  /** fn(k) with k going 0..1 over `sec`, one call per tick. */
  *tween(sec, fn) {
    let t = 0;
    while (t < sec) { fn(Math.min(1, t / sec)); yield; t += this.dt; }
    fn(1);
  }
}

export const ease = {
  io: (k) => k * k * (3 - 2 * k),
  io5: (k) => k * k * k * (k * (6 * k - 15) + 10),
  in: (k) => k * k,
  in3: (k) => k * k * k,
  out: (k) => 1 - (1 - k) ** 3,
  back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2,
  elastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-9 * k) * Math.sin((k * 9 - 0.75) * (2 * Math.PI) / 3) + 1),
};
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
