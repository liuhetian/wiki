import { ease as E } from './util.js';

/**
 * Delayed calls and tweens on game time. Nothing in the game uses wall-clock timers, so
 * `__game.advance()` can fast-forward everything with fixed steps and get the same result.
 */
export class Tasks {
  constructor() { this.list = []; }

  after(delay, fn, owner) { this.list.push({ delay, fn, owner, dur: 0, t: 0 }); }

  /** fn(k) with eased k in 0..1 over `dur` seconds. */
  tween(dur, fn, { delay = 0, ease = E.inOut, done, owner } = {}) {
    this.list.push({ delay, fn, owner, dur, t: 0, ease, done });
  }

  update(dt) {
    const n = this.list.length;
    if (!n) return;
    const now = this.list;
    this.list = [];
    for (let i = 0; i < n; i++) {
      const o = now[i];
      if (o.dead) continue;
      if (o.delay > 0) { o.delay -= dt; if (o.delay > 0) { this.list.push(o); continue; } }
      if (!o.dur) { o.fn(); continue; }
      o.t += dt / o.dur;
      const end = o.t >= 1;
      o.fn(end ? 1 : o.ease(o.t));
      if (end) o.done?.(); else this.list.push(o);
    }
  }

  kill(owner) {
    for (const o of this.list) if (o.owner === owner) o.dead = true;
    this.list = this.list.filter((o) => !o.dead);
  }

  clear() { for (const o of this.list) o.dead = true; this.list = []; }
}
