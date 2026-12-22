// Tiny tween list driven by game time, so `advance()` can fast-forward every animation.
export const ease = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inOut: (k) => k * k * (3 - 2 * k),
  outBack: (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2,
  outBounce: (k) => {
    const n = 7.5625, d = 2.75;
    if (k < 1 / d) return n * k * k;
    if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
    if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
    return n * (k -= 2.625 / d) * k + 0.984375;
  },
};

export class Tweens {
  constructor() { this.list = []; }
  /** Run fn(eased 0..1) over `dur` seconds after `delay`. `owner` groups tweens for kill(). */
  to(owner, dur, fn, { delay = 0, ease: e = ease.inOut, done } = {}) {
    this.list.push({ owner, t: -delay, dur: Math.max(dur, 1e-4), fn, e, done });
  }
  after(owner, delay, fn) { this.to(owner, 0, () => {}, { delay, done: fn }); }
  kill(owner) { this.list = this.list.filter((t) => t.owner !== owner); }
  clear() { this.list.length = 0; }
  update(dt) {
    const now = this.list;
    for (let i = 0; i < now.length; i++) {
      const t = now[i];
      if (t.over) continue;
      t.t += dt;
      if (t.t < 0) continue;
      const k = Math.min(1, t.t / t.dur);
      t.fn(t.e(k));
      if (k >= 1) { t.over = true; t.done?.(); }
    }
    this.list = this.list.filter((t) => !t.over);
  }
}
