/**
 * Life of every bubble on one sheet. Nothing here draws; it writes squash / burst values into the Wrap.
 *
 *   idle -> press (PRESS s: squashed to half, ring around it sinks) -> burst -> flat
 *                                                                  \-> stubborn: springs back, needs a second push
 */
export const PRESS = 0.06;
const BURST = 0.075;
const REBOUND = 0.42;

export class Popper {
  /**
   * @param wrap  Wrap
   * @param rand  seeded Rand (which bubbles are stubborn) ; live randomness uses Math.random
   * @param on    { pop(b, info), puff(b), press(b) }
   */
  constructor(wrap, rand, on) {
    this.wrap = wrap;
    this.on = on;
    this.busy = new Set();
    this.waves = [];
    this.queue = []; // [{ t, b }] delayed presses: sweeps and chain reactions
    this.left = wrap.bubbles.length;
    this.popped = 0; this.stubbornHits = 0; this.chains = 0;
    this.time = 0;
    this.log = null; // set to [] to record events for verification
    for (const b of wrap.bubbles) { b.mode = 'idle'; b.t = 0; b.squash = 0; b.pop = 0; b.sink = 0; b.sinkV = 0; b.stubborn = false; b.tries = 0; }
    // one in ten will not go at the first push
    const pool = wrap.bubbles.slice();
    for (let n = Math.round(pool.length * 0.1); n > 0; n--) pool.splice(rand.int(0, pool.length - 1), 1)[0].stubborn = true;
  }

  get total() { return this.wrap.bubbles.length; }
  /** Down to the last tenth. */
  get few() { return this.left > 0 && this.left <= Math.max(4, this.total * 0.1); }
  /** One bubble in front swells and settles, k 0..1 (outside that range it rests). */
  invite(k) {
    const b = this.host ??= this.wrap.bubbles.slice().sort((p, q) => Math.hypot(p.x - 4, p.z - this.wrap.d * 0.2) - Math.hypot(q.x - 4, q.z - this.wrap.d * 0.2))[0];
    if (b.mode !== 'idle') return;
    b.breath = k > 0 && k < 1 ? Math.sin(k * Math.PI) ** 2 * (0.75 + 0.25 * Math.cos(k * 25)) : 0;
    this.wrap.setState(b, -0.34 * b.breath, 0);
  }

  /** Push a bubble. Returns true if it reacted. */
  press(b, { delay = 0, chained = false } = {}) {
    if (b.mode !== 'idle' && b.mode !== 'rebound') return false;
    if (b.mode === 'rebound' && b.t < 0.16) return false; // same stroke, let it come back up first
    if (delay > 0) { if (b.queued) return false; b.queued = true; this.queue.push({ t: this.time + delay, b, chained }); return true; }
    b.queued = false;
    b.mode = 'press'; b.t = 0; b.dur = PRESS * (0.86 + 0.30 * Math.random()); // no two give way after quite the same time
    b.from = b.squash - 0.34 * (b.breath ?? 0); b.breath = 0; b.tries++; b.chained = chained;
    this.busy.add(b);
    this.on.press?.(b);
    this.log?.push({ t: this.time, i: b.i, e: 'press', chained });
    return true;
  }

  /** A ring runs out from b over the whole sheet. */
  ripple(b, a = 0.17) { if (this.waves.length < 3) this.waves.push({ x: b.x, z: b.z, r: 0, a0: a, a, t: 0 }); }

  _burst(b, silent = false) {
    b.mode = 'burst'; b.t = 0;
    this.left--; this.popped++;
    this.log?.push({ t: this.time, i: b.i, e: 'burst', chained: b.chained });
    if (silent) return;
    this.on.pop?.(b);
    // now and then the burst takes a neighbour with it
    if (!b.chained && Math.random() < 0.065) {
      const c = b.near.filter((o) => o.mode === 'idle' && !o.stubborn && !o.queued);
      if (c.length) { this.chains++; this.press(c[Math.floor(Math.random() * c.length)], { delay: 0.03 + Math.random() * 0.05, chained: true }); }
    }
  }

  update(dt) {
    this.time += dt;
    if (this.queue.length) {
      const due = this.queue.filter((q) => q.t <= this.time);
      if (due.length) { this.queue = this.queue.filter((q) => q.t > this.time); for (const q of due) { q.b.queued = false; this.press(q.b, { chained: q.chained }); } }
    }
    for (const b of this.busy) {
      b.t += dt;
      let want = 0;
      if (b.mode === 'press') {
        const k = Math.min(1, b.t / b.dur);
        b.squash = b.from + (0.56 - b.from) * (1 - (1 - k) * (1 - k));
        want = 0.38 * b.r;
        if (b.t >= b.dur - 1e-6) {
          if (b.stubborn && b.tries === 1) {
            b.mode = 'rebound'; b.t = 0; this.stubbornHits++;
            this.log?.push({ t: this.time, i: b.i, e: 'puff' });
            this.on.puff?.(b);
          } else this._burst(b);
        }
      } else if (b.mode === 'rebound') {
        // keeps going down a touch, then springs back past its rest height and settles
        const t = b.t;
        b.squash = 0.78 * Math.exp(-t * 7.5) * Math.cos(t * 17) + (t < 0.05 ? (0.56 - 0.78) * (1 - t / 0.05) : 0);
        want = Math.max(0, b.squash) * 0.22 * b.r;
        if (t > REBOUND) { b.mode = 'idle'; b.squash = 0; }
      } else if (b.mode === 'burst') {
        const k = Math.min(1, b.t / BURST), e = 1 - (1 - k) ** 3;
        this.wrap.addClear(b, e - b.pop);
        b.pop = e; b.squash = 0.56 + 0.44 * e;
        want = k < 0.5 ? 0.16 * b.r : 0;
        if (k >= 1) b.mode = 'done';
      }
      // the ring around follows on a stiff, slightly under-damped spring
      const acc = (want - b.sink) * 2600 - b.sinkV * 62;
      b.sinkV += acc * dt; b.sink += b.sinkV * dt;
      this.wrap.setState(b, b.squash, b.pop);
      if ((b.mode === 'done' || b.mode === 'idle') && Math.abs(b.sink) < 0.002 && Math.abs(b.sinkV) < 0.05) { b.sink = 0; b.sinkV = 0; this.busy.delete(b); }
    }
    if (this.waves.length) {
      for (const w of this.waves) { w.t += dt; w.r = w.t * 34; w.a = w.a0 * Math.max(0, 1 - w.t / 0.75) * Math.min(1, w.t / 0.06); }
      this.waves = this.waves.filter((w) => w.t < 0.75);
    }
    // last few: take turns to puff up a little so they can be found
    if (this.few) {
      const rest = this.wrap.bubbles.filter((b) => b.mode === 'idle');
      rest.forEach((b, i) => {
        const phase = (this.time + 40 - i * 0.27) % Math.max(1.5, Math.min(2.4, rest.length * 0.27)); // a slow wave through what is left
        const k = phase < 0.85 ? Math.sin(phase / 0.85 * Math.PI) ** 2 : 0;
        b.breath = k;
        this.wrap.setState(b, -0.34 * k, 0);
      });
    }
  }

  /** Once per drawn frame: hand the dents and waves to the shader's field texture. */
  commit() {
    const active = [];
    for (const b of this.busy) if (Math.abs(b.sink) > 0.001) active.push(b);
    this.wrap.setPress(active, this.waves);
    this.wrap.flush();
  }

  /** Burst without sound or animation: for demo() and tests. */
  burstNow(b) {
    if (b.mode === 'done') return;
    if (b.mode !== 'burst') { this.left--; this.popped++; }
    this.wrap.addClear(b, 1 - b.pop);
    b.mode = 'done'; b.pop = 1; b.squash = 1; b.sink = 0; b.queued = false;
    this.busy.delete(b);
    this.wrap.setState(b, 1, 1);
  }
}
