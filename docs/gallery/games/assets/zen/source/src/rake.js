import { HEADS } from './config.js';
import { BOUND, EDGE } from './sdf.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Feel. Slow on purpose: this is wood dragged through gravel, do not speed it up.
export const FEEL = {
  vmax: 5.6,        // units/s at full stretch
  pull: 2.3,        // 1/s: speed per unit of distance still to go
  rest: 0.22,       // stops this far behind the pointer
  gain: 6.5,        // 1/s: how fast it gets going
  brake: 11,        // 1/s: how fast it slows
  swing: 0.34,      // units of travel over which the head swings into a turn
  memory: 6.5,      // units of drawn path it remembers; scribbling faster than that cuts corners
  spread: 0.5,      // teeth: inner side closes up, outer side opens in a turn
  bar: 0.2,         // air between the end of the head and a stone
};

const SLACK = 0.02; // a way once chosen may come this much nearer to a stone than a new one

/**
 * The rake as a body: where it is, which way it faces, whether it is on the sand. It follows the
 * *path* the pointer drew, not the pointer itself, so fast gestures keep their shape while the rake
 * takes its time. It can only roll forward along arcs of limited curvature — there is no way to draw
 * a corner with it — and curvature changes over travelled distance, not time, so the same gesture
 * gives the same line however fast it was made and whatever the frame rate.
 *
 * Fixed-step: call step(dt) with a constant dt. `on(event, data)` reports touch, lift, start.
 */
export class Rake {
  constructor(field, on = () => {}) {
    this.field = field; this.on = on;
    this.rooms = null; // free space per head, set with every garden
    this.fence = null;
    this.head = HEADS.normal; this.headKey = 'normal';
    this.x = 6.4; this.z = 5.2; this.th = -2.5;
    this.v = 0; this.k = 0; this.bend = 0;
    this.lift = 1; this.state = 'idle';
    this.trail = []; this.held = false;
    this.tail = false; this.alone = 0; // finishing a flick after the hand has gone, and for how long
    this.hoverAt = null;
    this.via = { x: 0, z: 0, on: false }; // see _around
    this.mouth = { x: 0, z: 0, px: 1e9, pz: 1e9, head: '' }; // see _mouth
    this.run = 0; this.total = 0; this.wave = 0;
    this.side = 0; this.spin = 0; this.pivot = { x: 0, z: 0, on: false };
    this.plan = { on: false, c1: 0, a: 0, c2: 0 }; // arcs known to be free from here on, see _safe
    this.boxed = false; this.hops = 0; this.hop = null;
    this.close = 0; // 0..1: working along a stone
    this.slide = 0; // how fast the teeth are spreading, per unit of travel
    this.fresh = 0; // travelled since the plan was looked over
    this.wish = { x: 1e9, z: 1e9, run: 0, far: 0 }; // where the hand rests, and how long the rake has been on its way
    const pose = () => ({ x: 0, z: 0, tx: 1, tz: 0, bend: 0, round: 0, press: 1, fill: [0, 0], to: [1, 1], w: [-1, -1] });
    this.A = pose(); this.B = pose(); // head line of the last step and of this one
    this.reach = 1;
    this.locked = false;
  }

  /**
   * Tightest radius of the middle tooth: the innermost tooth still runs half a spacing from the pivot.
   * So the two arms of a U-turn lie exactly one spacing apart and its grooves nest like hairpins.
   */
  get turn() { return this.half + this.head.sp * 0.5; }
  /** Looks this far along the drawn path; never less than `turn`, or it could orbit a point. */
  get look() { return this.turn * 1.03; }

  get half() { return ((this.head.n - 1) / 2) * this.head.sp; }

  setHead(key) { this.headKey = key; this.head = HEADS[key]; if (this.state !== 'idle') this._lift(); }

  get room() { return this.rooms[this.headKey]; }

  /** Keep a wish point where the rake can get to: inside the rounded garden, not behind the pine. */
  _allow(x, z) {
    const r = 1.4, hx = EDGE.x - r, hz = EDGE.z - r;
    const cx = clamp(x, -hx, hx), cz = clamp(z, -hz, hz), d = Math.hypot(x - cx, z - cz);
    if (d > r) { x = cx + ((x - cx) * r) / d; z = cz + ((z - cz) * r) / d; }
    const f = this.fence;
    if (f && Math.hypot(x - f.x, z - f.z) < f.r) return this._free(x, z);
    return { x, z };
  }

  /** Nearest free spot, walking uphill in the room field. */
  _free(x, z) {
    for (let i = 0; i < 16; i++) {
      const d = this.room.at(x, z);
      if (d >= 0) break;
      const n = this.room.normal(x, z);
      x += n.x * (0.02 - d); z += n.z * (0.02 - d);
    }
    x = clamp(x, -EDGE.x, EDGE.x); z = clamp(z, -EDGE.z, EDGE.z);
    // up a hollow between two stones, or squeezed against the edge behind the pine: the nearest open spot instead
    if (this.room.at(x, z) < -0.01) for (let r = 0.2; r < 5; r += 0.2) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r;
      if (Math.abs(u) <= EDGE.x && Math.abs(v) <= EDGE.z && this.room.at(u, v) >= 0.01) return { x: u, z: v };
    }
    return { x, z };
  }

  // ------------------------------------------------------------------ input
  hover(x, z) { this.hoverAt = { x: clamp(x, -BOUND.x, BOUND.x), z: clamp(z, -BOUND.z, BOUND.z) }; }

  press(x, z) {
    if (this.locked) return;
    if (this.state !== 'idle') this._lift();
    ({ x, z } = this._allow(x, z));
    this.trail = [{ x, z }];
    this.held = true; this.tail = false;
    this.hoverAt = null;
    // pressed on a stone: come down beside it
    this.land = this._free(x, z);
    this.state = 'landing';
  }

  drag(x, z) {
    if (!this.held) return;
    ({ x, z } = this._allow(x, z));
    const t = this.trail, l = t[t.length - 1];
    if (!l) { t.push({ x, z }); return; }
    const d = Math.hypot(x - l.x, z - l.z);
    if (d < 0.015) return;
    // long jumps (slow machines) become points a rake can look along
    const n = Math.ceil(d / 0.5);
    for (let i = 1; i <= n; i++) t.push({ x: l.x + ((x - l.x) * i) / n, z: l.z + ((z - l.z) * i) / n });
  }

  release() {
    if (!this.held) return;
    this.held = false;
    const t = this.trail, young = this.state === 'drag' && this.run < 2.4;
    if (this.state === 'drag' && !young) { this.state = 'coast'; this.coast = 0; return; }
    if (this.state === 'idle' || this.state === 'coast') return;
    // a flick, over before the slow rake got going: it still draws the beginning of it
    let len = young ? this.run + Math.hypot(t[0].x - this.x, t[0].z - this.z) : 0, i = 1;
    for (; i < t.length && len < 3.4; i++) len += Math.hypot(t[i].x - t[i - 1].x, t[i].z - t[i - 1].z);
    t.length = Math.min(t.length, i);
    if (len > 0.4 && !(young && len - this.run < 0.8)) { this.tail = true; this.alone = 0; }
    else if (young) { this.state = 'coast'; this.coast = 0; }
    else if (this.state === 'touch') { this._pits(); this._lift(false); }
  }

  /** Drop everything, e.g. on reset. */
  cancel() { this.held = this.tail = false; this.trail.length = 0; this.state = 'idle'; this.v = 0; this.wave = 0; }

  _pose(o, press) { o.x = this.x; o.z = this.z; o.tx = Math.cos(this.th); o.tz = Math.sin(this.th); o.bend = this.bend; o.press = press; o.round = smooth(0.6, 1.5, Math.abs(this.spin)); return o; }

  _pits() { this.field.pits(this._pose(this.A, 1), this.head); }

  _lift(ridge = true) {
    if (this.pivot.on) { this.pivot.on = false; if (ridge) this.field.settle(this.pivot.x, this.pivot.z, this.head.sp * 0.9); }
    if (ridge && (this.state === 'drag' || this.state === 'coast')) this.field.ridge(this._pose(this.A, 1), this.head, Math.max(0.8, this.wave));
    if (this.state !== 'landing' && this.state !== 'idle') this.on('lift');
    this.state = 'idle'; this.v = 0; this.wave = 0; this.k = 0; this.trail.length = 0; this.side = 0; this.tail = false;
  }

  get speed() { return this.state === 'drag' || this.state === 'coast' ? this.v : 0; }

  // ------------------------------------------------------------------ simulation
  step(dt) {
    switch (this.state) {
      case 'idle': return this._idle(dt);
      case 'landing': return this._landing(dt);
      case 'touch': return this._touch(dt);
      case 'hop': return this._hopping(dt);
      default: return this._dragging(dt);
    }
  }

  _idle(dt) {
    this.lift += (1 - this.lift) * (1 - Math.exp(-dt * 7));
    this.bend *= Math.exp(-dt * 8);
    if (this.hoverAt && !this.locked) {
      const k = 1 - Math.exp(-dt * 9);
      this.x += (this.hoverAt.x - this.x) * k; this.z += (this.hoverAt.z - this.z) * k;
    }
  }

  _landing(dt) {
    const k = 1 - Math.exp(-dt * 20);
    this.x += (this.land.x - this.x) * k; this.z += (this.land.z - this.z) * k;
    const d = Math.hypot(this.land.x - this.x, this.land.z - this.z);
    const want = clamp(d * 0.5, 0, 1);
    this.lift += (want - this.lift) * (1 - Math.exp(-dt * 26));
    if (d < 0.06 && this.lift < 0.12) {
      this.x = this.land.x; this.z = this.land.z; this.lift = 0;
      this.state = 'touch';
      this.on('touch');
      if (!this.held && !this.tail) { this._pits(); this._lift(false); }
    }
  }

  /**
   * Driven into a corner it cannot turn round in: pick the rake up, turn it in the air and set it down
   * again, as a person would. Rare; the arcs are chosen so as not to get there.
   */
  _hop(want) {
    if (this.pivot.on) { this.pivot.on = false; this.field.settle(this.pivot.x, this.pivot.z, this.head.sp * 0.9); }
    this.field.ridge(this._pose(this.A, 1), this.head, Math.max(0.8, this.wave));
    this.on('lift');
    const from = { x: this.x, z: this.z, th: this.th }, to = { x: this.x, z: this.z, th: want };
    look: for (const r of [0, 0.35, 0.7, 1.1, 1.6, 2.2]) for (let i = 0; i < (r ? 12 : 1); i++) {
      this.x = from.x + Math.cos((i / 12) * TAU) * r; this.z = from.z + Math.sin((i / 12) * TAU) * r;
      if (this.room.at(this.x, this.z) < 0) continue;
      const th = this._heading(want, NaN);
      if (th === th) { to.x = this.x; to.z = this.z; to.th = th; break look; }
    }
    this.x = from.x; this.z = from.z;
    this.hop = { from, to, t: 0 }; this.land = { x: to.x, z: to.z };
    this.state = 'hop'; this.v = 0; this.k = 0; this.wave = 0; this.side = 0; this.boxed = false; this.hops++;
  }

  _hopping(dt) {
    const h = this.hop; h.t = Math.min(1, h.t + dt / 0.5);
    const s = h.t * h.t * (3 - 2 * h.t);
    this.x = h.from.x + (h.to.x - h.from.x) * s; this.z = h.from.z + (h.to.z - h.from.z) * s;
    this.th = wrap(h.from.th + wrap(h.to.th - h.from.th) * s);
    this.lift = Math.sin(Math.PI * h.t) * 0.6; this.bend *= Math.exp(-dt * 8);
    if (h.t < 1) return;
    this.lift = 0;
    if (!this.held && !this.tail) { this._lift(false); return; }
    this.state = 'touch'; this.on('touch');
  }

  /** Teeth down, waiting to learn which way the hand goes; the head turns to it on the spot. */
  _touch(dt) {
    const S = this._target();
    const dx = S.x - this.x, dz = S.z - this.z, d = Math.hypot(dx, dz);
    if ((d < 0.2 && this.trail.length < 2) || d < 0.05) { if (this.tail) { this._pits(); this._lift(false); } return; }
    const want = this._around(dx / d, dz / d, d, 0.2);
    this.side = 0;
    const a = wrap(this._heading(Math.atan2(want.z, want.x)) - this.th);
    const step = dt * 26;
    if (Math.abs(a) > step) { this.th += Math.sign(a) * Math.min(Math.abs(a), Math.max(step, Math.abs(a) * 0.22)); this.lift = 0.1; return; }
    this.th += a; this.lift = 0;
    this._pits();
    this.state = 'drag'; this.v = 0; this.k = 0; this.bend = 0; this.slide = 0; this.run = 0; this.spin = 0; this.pivot.on = this.via.on = false; this.wave = 0; this.plan.on = false; this.wish.x = 1e9;
    this._pose(this.A, 0.3); this.A.w[0] = this.A.w[1] = -1;
    this.on('start');
  }

  /** Next point of the drawn path worth steering at; forgets what is behind. */
  _target() {
    const t = this.trail;
    let arc = 0;
    // forget the oldest part when the hand ran far ahead
    let len = 0;
    for (let i = 1; i < t.length; i++) len += Math.hypot(t[i].x - t[i - 1].x, t[i].z - t[i - 1].z);
    while (t.length > 1 && len > FEEL.memory) { len -= Math.hypot(t[1].x - t[0].x, t[1].z - t[0].z); t.shift(); }
    // furthest point already within reach, looking only a short way along
    let cut = 0;
    for (let i = 0; i < t.length && arc < 2.6; i++) {
      if (i) arc += Math.hypot(t[i].x - t[i - 1].x, t[i].z - t[i - 1].z);
      if (Math.hypot(t[i].x - this.x, t[i].z - this.z) < this.look) cut = i + 1;
      // points on a stone cannot be reached: skip to where the path comes out
      else if (cut === i && i < t.length - 1 && this.room.at(t[i].x, t[i].z) < -0.05) cut = i + 1;
    }
    if (cut > 0) t.splice(0, Math.min(cut, t.length - 1));
    return t.length > 1 ? t[0] : this._mouth(t[0]);
  }

  /**
   * The hand rests on open sand this head is too wide for (a gap between stones): go and wait at the
   * mouth of the gap, on this side of it, instead of circling the stones. On a stone itself it circles.
   */
  _mouth(p) {
    if (this.room.at(p.x, p.z) >= -0.05 || this.room.grid.at(p.x, p.z) < 0.12) return p;
    const m = this.mouth;
    if (m.head !== this.headKey || Math.hypot(p.x - m.px, p.z - m.pz) > 0.05) {
      let best = 1e9;
      for (let i = 0; i < 24; i++) for (let r = 0.3; r < 4.5; r += 0.15) {
        const x = p.x + Math.cos((i / 24) * TAU) * r, z = p.z + Math.sin((i / 24) * TAU) * r;
        if (this.room.at(x, z) < 0.02) continue;
        const c = r + 0.2 * Math.hypot(x - this.x, z - this.z); // near the hand, rather on the side the rake is on
        if (c < best) { best = c; m.x = x; m.z = z; }
        break;
      }
      if (best === 1e9) { m.x = p.x; m.z = p.z; }
      m.px = p.x; m.pz = p.z; m.head = this.headKey;
    }
    return m;
  }

  /** Is the straight line from the rake to a point free? */
  _sees(x, z) {
    const room = this.room, dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz) || 1e-6, low = Math.min(-0.05, room.at(this.x, this.z));
    if (room.at(x, z) < -0.05) return false;
    for (let s = 0.3; s < d; s += 0.2) if (room.at(this.x + (dx / d) * s, this.z + (dz / d) * s) < low) return false;
    return true;
  }

  /** A point a little way along the outline from (px, pz), on the side the rake goes round. */
  _walk(px, pz) {
    const room = this.room, o = this._o ??= { x: 0, z: 0 }, g = room.at(px, pz), N = 7;
    const KEEP = 0.04, reach = Math.max(0.8, this.turn * 0.7) + 0.45 * Math.max(0, g);
    let n = room.normal(px, pz), x = px + n.x * (KEEP - g), z = pz + n.z * (KEEP - g);
    for (let i = 0; i < N; i++) {
      n = room.normal(x, z);
      x += (-n.z * this.side * reach) / N; z += (n.x * this.side * reach) / N;
      const h = KEEP - room.at(x, z);
      n = room.normal(x, z);
      x += n.x * h; z += n.z * h;
    }
    o.x = x; o.z = z;
    return o;
  }

  /**
   * Way round the stones. If the straight line to the wish point is free, take it. If not, head for
   * the furthest point in view on the shortest way there; and close to the stones steer at
   * a point a little way along the outline the rake may follow (the zero line of the room field).
   * Aiming at a point on the line, not along its tangent, swings the rake into the lap early and
   * carries it through inner corners without a kink.
   */
  _around(ex, ez, dist, trust = 1) {
    const out = this._e ??= { x: 0, z: 0, near: 0, far: 1, lap: 0 };
    out.x = ex; out.z = ez; out.near = 0; out.far = dist; out.lap = 0;
    const room = this.room, g = room.at(this.x, this.z), tx = this.x + ex * dist, tz = this.z + ez * dist;
    const there = room.at(tx, tz) >= -0.05; // a place the rake can stand, not a point on a stone
    out.lap = there ? 0 : 1;
    if (there && g < this.turn * 2 + 0.6) room.aim(tx, tz);
    if (this._sees(tx, tz)) { this.side = 0; this.via.on = false; return out; }
    if (there) {
      room.aim(tx, tz);
      const w = room.waypoint(this.x, this.z, (x, z) => this._sees(x, z), this._w ??= { x: 0, z: 0, d: 0 }), v = this.via;
      if (v.on) { // two ways about equally long: stay with the one chosen
        const d = Math.hypot(v.x - this.x, v.z - this.z);
        if (d > 1.8 && this._sees(v.x, v.z) && d + room.left(v.x, v.z) < w.d + room.left(w.x, w.z) + 2.5) { w.x = v.x; w.z = v.z; w.d = d; }
      }
      v.on = w.d > 1.8; v.x = w.x; v.z = w.z;
      if (v.on) { this.side = 0; out.x = (w.x - this.x) / w.d; out.z = (w.z - this.z) / w.d; out.far = w.d; return out; }
    } else if (g > 1.6) { this.side = 0; return out; }
    let n = room.normal(this.x, this.z);
    const nx = n.x, nz = n.z;
    if (there) {
      // the shorter way round; once under way only a clearly shorter one turns it back
      const at = (s) => room.left(this.x - nx * g - nz * s * 0.9, this.z - nz * g + nx * s * 0.9), a = at(1), b = at(-1);
      const lean = -Math.cos(this.th) * nz + Math.sin(this.th) * nx; // > 0: already facing that way
      if (a < Infinity || b < Infinity) { const d = b - a + (this.side ? this.side * 2.5 : lean * trust * 1.2); if (d) this.side = d > 0 ? 1 : -1; }
    }
    if (!this.side) {
      // go round the way it already leans
      const s = (-Math.cos(this.th) * nz + Math.sin(this.th) * nx) * trust + (-ex * nz + ez * nx) * 0.9;
      this.side = s >= 0 ? 1 : -1;
    }
    const { x, z } = this._walk(this.x, this.z);
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz) || 1;
    // the hand asks for less of the stone than the outline would: let it pass by
    if (g > 0 && -(ex * nx + ez * nz) <= -(dx * nx + dz * nz) / d && (-ex * nz + ez * nx) * this.side > 0) return out;
    out.x = dx / d; out.z = dz / d; out.near = 1; out.far = d;
    return out;
  }

  // ------------------------------------------------------------------ only arcs it can drive
  /**
   * Roll ahead: command c1 for a units, then c2, with the same easing as the real thing. Returns how
   * far that stays free; `_at` holds the points passed, every STEP units.
   */
  _roll(x, z, th, k, c1, a, c2, len, low, keep) {
    const STEP = 0.12, E = 1 - Math.exp(-STEP / (FEEL.swing * 0.8)), P = this._at ??= { x: new Float32Array(80), z: new Float32Array(80), th: new Float32Array(80), n: 0 };
    let s = 0; P.n = 0;
    while (s < len) {
      k += ((s < a ? c1 : c2) - k) * E;
      const m = th + k * STEP * 0.5; th += k * STEP;
      x += Math.cos(m) * STEP; z += Math.sin(m) * STEP; s += STEP;
      if (this.room.at(x, z) < low) return s - STEP;
      if (keep) { P.x[P.n] = x; P.z[P.n] = z; P.th[P.n++] = th; }
    }
    return len;
  }

  /** How far ahead a way out has to be known: enough for a U-turn. */
  get ahead() { return 1.2 + 2.7 * this.turn; }

  /** Any free way on from a pose? Leaves it in `plan`. */
  _escape(x, z, th, k, low, H = this.ahead) {
    const K = 1 / this.turn, p = this.plan;
    if (p.on && this._roll(x, z, th, k, p.c1, p.a, p.c2, H, low - SLACK) >= H) return true;
    for (const a of [0, 0.5, 1.1, 1.8, 2.7, 3.8]) for (const c1 of a ? [0, K, -K] : [0]) for (const c2 of [K, -K, 0]) {
      if (a && c1 === c2) continue;
      if (this._roll(x, z, th, k, c1, a, c2, H, low) >= H) { p.on = true; p.c1 = c1; p.a = a; p.c2 = c2; return true; }
    }
    return false;
  }

  /**
   * The curvature asked for, if the rake can follow it and still find a way on; otherwise the best of
   * a fan of arcs that can be driven. So it starts to turn in time and never has to be pushed off a
   * stone or turn on the spot, which would run the inner teeth backwards and fold the grooves.
   */
  _safe(kt, near, ds, e) {
    const g = this.room.at(this.x, this.z), p = this.plan, K = 1 / this.turn, H = this.ahead;
    if (g > this.turn * 2 + 0.6) { p.on = false; return kt; }
    const low = Math.min(-0.005, g - 0.003);
    if (p.on) { p.a -= ds; if (p.a <= 0) { p.a = 0; p.c1 = p.c2; } }
    // Steer on by the same law for a piece: does that stay clear, and is there a way on from there? Looking
    // a good step ahead it can begin to turn early and needs no sharp elbow at the last moment.
    // (back from a detour only when the wish stays good for a while, or it would flicker between the two)
    const n = this.forced ? 11 : 7, h = 0.12, E = 1 - Math.exp(-h / near), cap = K * (1 - 0.2 * this.close), gx = this.x + e.x * e.far, gz = this.z + e.z * e.far;
    let k = this.k, th = this.th, x = this.x, z = this.z, ok = true, c = kt;
    const law = (i) => { // one piece of the same steering
      if (i) {
        const q = e.near ? this._walk(x, z) : null, dx = (q ? q.x : gx) - x, dz = (q ? q.z : gz) - z, d = Math.hypot(dx, dz), al = wrap(Math.atan2(dz, dx) - th);
        if (q || d > this.look) c = clamp( // once there: straight on in the same bend, the hand will have moved on
          Math.abs(al) < Math.PI / 2 ? (2 * Math.sin(al)) / Math.max(d, q ? 0.6 : this.look) : Math.sign(al) * K, -cap, cap);
      }
      k += (c - k) * E; const m = th + k * h * 0.5; th += k * h; x += Math.cos(m) * h; z += Math.sin(m) * h;
      ok = this.room.at(x, z) >= low - SLACK;
      return ok;
    };
    let i = 0; while (i < n && law(i)) i++;
    const c1 = p.c1, a = p.a, c2 = p.c2, on = p.on;
    let way = ok && this._escape(x, z, th, k, low, H - n * h);
    if (ok && !way && e.near) { while (i * h < H && law(i)) i++; way = ok; } // the outline itself may be the way on
    if (way) { this.forced = 0; return kt; }
    p.c1 = c1; p.a = a; p.c2 = c2; p.on = on;
    // no: choose among the arcs that go on
    this.fresh += ds;
    if (this.forced && p.on && this.fresh < 0.12) return p.a > 0 ? p.c1 : p.c2;
    this.fresh = 0;
    let best = 1e9, long = 0, b1 = 0, ba = 0, b2 = 0, l1 = 0, lo = low;
    const weigh = (c1, a, c2, bonus, slack = 0) => {
      const s = this._roll(this.x, this.z, this.th, this.k, c1, a, c2, H, lo - slack, true);
      if (s > long) { long = s; l1 = a > 0 ? c1 : c2; }
      if (s < H) return;
      const first = a > 0 ? c1 : c2; // round arcs rather than tight ones, and no swinging to and fro
      const c = this._cost(e) + (Math.abs(first - kt) * 0.15 + Math.abs(first - this.k) * 0.25 + (c1 * c1 * Math.min(a, 2.4) + c2 * c2 * Math.max(0, 2.4 - a)) * this.turn * 0.6) * this.turn - bonus;
      if (c < best) { best = c; b1 = c1; ba = a; b2 = c2; }
    };
    for (const more of [0, 0.03, 0.06]) { // a tight spot: rather a finger's breadth nearer than no way at all
    if (best < 1e9) break;
    lo = Math.min(low, -more);
    if (p.on) weigh(p.c1, p.a, p.c2, 0.5, SLACK);
    for (const c2 of [0, K, -K]) weigh(c2, 0, c2, 0);
    for (const a of [0.4, 0.9, 1.6, 2.5, 3.6]) for (const c1 of [0, K * 0.35, -K * 0.35, K * 0.7, -K * 0.7, K, -K]) for (const c2 of [0, K, -K]) if (c1 !== c2) weigh(c1, a, c2, 0);
    }
    this.forced = 1;
    if (best < 1e9) { p.on = true; p.c1 = b1; p.a = ba; p.c2 = b2; return ba > 0 ? b1 : b2; }
    p.on = false;
    this.boxed = long < 0.3 || g < -0.09;
    return l1;
  }

  /** Estimated way to go for the arc just rolled: along it, then round the stones to the goal. */
  _cost(e) {
    const P = this._at, room = this.room;
    if (e.lap) { // the hand is on a stone: on round it, close by
      let c = 0;
      for (let i = 0; i < P.n && i < 28; i++) { const n = room.normal(P.x[i], P.z[i]), t = (-n.z * Math.cos(P.th[i]) + n.x * Math.sin(P.th[i])) * (this.side || 1); c += 0.12 * (1 - t + 0.5 * Math.max(0, room.at(P.x[i], P.z[i]) - 0.1)); }
      return c;
    }
    let best = 1e9;
    for (let i = 3; i < P.n; i += 3) {
      const x = P.x[i], z = P.z[i], l = room.left(x, z), m = room.left(x + Math.cos(P.th[i]) * 0.7, z + Math.sin(P.th[i]) * 0.7);
      const c = (i + 1) * 0.12 + l + this.turn * 1.2 * (l < 0.5 ? 0 : 1 + clamp((m - l) / 0.7, -1, 1));
      if (c < best) best = c;
    }
    return best;
  }

  /** Nearest heading to the one wished for in which it can drive off from where it stands. */
  _heading(want, none = want) {
    if (this.room.at(this.x, this.z) > this.turn * 2 + 0.6) return want;
    const low = Math.min(-0.005, this.room.at(this.x, this.z) - 0.003), on = this.plan.on;
    this.plan.on = false;
    let out = none;
    for (let i = 0; i <= 24; i++) { const th = want + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12); if (this._escape(this.x, this.z, th, 0, low)) { out = th; break; } }
    this.plan.on = on;
    return out;
  }

  _dragging(dt) {
    const S = this._target(), t = this.trail;
    let left = Math.hypot(S.x - this.x, S.z - this.z);
    for (let i = 1; i < t.length; i++) left += Math.hypot(t[i].x - t[i - 1].x, t[i].z - t[i - 1].z);
    const dx = S.x - this.x, dz = S.z - this.z, dist = Math.hypot(dx, dz) || 1e-6;

    const e = this._around(dx / dist, dz / dist, dist);
    const al = wrap(Math.atan2(e.z, e.x) - this.th);

    // --- speed
    const kmax = 1 / this.turn;
    let want = clamp(FEEL.pull * (left - FEEL.rest), 0, FEEL.vmax);
    want *= 1 - 0.22 * Math.min(1, Math.abs(this.k) / kmax); // heavier in a turn
    if (t.length === 1 && !e.near && Math.abs(al) > 0.5) {
      // the last point lies inside the tightest turn: wait for the hand instead of circling it
      const s = Math.sign(al), cx = this.x - Math.sin(this.th) * s * this.turn, cz = this.z + Math.cos(this.th) * s * this.turn;
      const r = Math.hypot(S.x - cx, S.z - cz) / this.turn;
      want *= 1 - smooth(0.5, 1.0, Math.abs(al)) * (1 - smooth(1.02, 1.2, r));
    }
    const W = this.wish;
    if (Math.hypot(S.x - W.x, S.z - W.z) > 0.6) { W.x = S.x; W.z = S.z; W.run = this.run; W.far = Math.max(dist, e.lap || !this.room.go ? 0 : Math.min(60, this.room.left(this.x, this.z))); }
    else if (!e.lap && this.run - W.run > 20 + 3 * W.far) want = 0; // cannot get any nearer: wait for the hand
    if (this.tail && this.state === 'drag' && ((this.alone += dt) > 1.4 || left < FEEL.rest + 0.15 || this.run > 5)) { this.state = 'coast'; this.coast = 0; }
    if (this.state === 'coast') {
      this.coast += dt;
      want = Math.min(want, this.v) * Math.max(0, 1 - this.coast / 0.28);
    }
    const rate = want > this.v ? FEEL.gain : FEEL.brake;
    this.v += (want - this.v) * (1 - Math.exp(-dt * rate));

    // --- steer: pure pursuit, eased in over distance
    const ds = this.v * dt;
    let kt;
    if (e.near) kt = Math.abs(al) < Math.PI / 2 ? (2 * Math.sin(al)) / Math.max(e.far, 0.6) : Math.sign(al) * kmax;
    else kt = Math.abs(al) < Math.PI / 2 ? (2 * Math.sin(al)) / Math.max(e.far, this.look) : Math.sign(al) * kmax;
    const cap = kmax * (1 - 0.2 * this.close); // by the stones rounder still: the inner tooth needs room to show an arc
    kt = clamp(kt, -cap, cap);
    const near = e.near ? FEEL.swing * 0.8 : FEEL.swing, free = this._safe(kt, near, ds, e);
    if (this.boxed) { this.boxed = false; if (left > 0.8 && this.state === 'drag') { this._hop(Math.atan2(e.z, e.x)); return; } this.v = 0; return; }
    const ease = 1 - Math.exp(-ds / (free === kt ? near : FEEL.swing * 0.8));
    this.k += (free - this.k) * ease;
    this.close += ((this.forced || e.near || this.room.at(this.x, this.z) < 1 + this.turn * 0.6 ? 1 : 0) - this.close) * (1 - Math.exp(-ds / 0.5));
    // the teeth spread by sliding along the bar: slowly enough that no groove leaves the way the head is
    // going by more than a few degrees, or all of them would nick at the same place
    const slide = -FEEL.spread * clamp(this.k / kmax, -1, 1) - this.bend, most = (0.65 * Math.max(1, this.half) ** -0.55 - 0.27 * this.close) / this.half;
    const go = clamp((slide * (1 - Math.exp(-ds / (FEEL.swing * Math.max(1, this.half))))) / Math.max(ds, 1e-6), -most, most);
    this.slide += (go - this.slide) * (1 - Math.exp(-ds / (0.22 * this.close + 1e-4)));
    this.bend = clamp(this.bend + this.slide * ds, -FEEL.spread, FEEL.spread);

    const x0 = this.x, z0 = this.z;
    const mid = this.th + this.k * ds * 0.5;
    this.th = wrap(this.th + this.k * ds);
    this.x += Math.cos(mid) * ds; this.z += Math.sin(mid) * ds;
    // a hair too close: drift off sideways while driving on. Never a shove: the teeth only ever run forward
    const g = this.room.at(this.x, this.z);
    if (g < 0) {
      const n = this.room.normal(this.x, this.z), side = -n.x * Math.sin(this.th) + n.z * Math.cos(this.th), push = side * ds * Math.min(-g * 3, 0.15) * (1 - Math.min(1, Math.abs(this.k) * this.half)); // gently even for the inner tooth
      this.x -= Math.sin(this.th) * push; this.z += Math.cos(this.th) * push;
    }
    const moved = Math.hypot(this.x - x0, this.z - z0);
    this.run += moved; this.total += moved;
    const press = 0.42 + 0.58 * smooth(0, 0.5, this.run);
    const arm = 1 / Math.max(Math.abs(this.k), 1e-3);
    this.spin = arm < this.turn * 1.07 ? this.spin + this.k * ds : 0; // how far round a tightest turn it is
    const B = this._pose(this.B, press);
    if (moved > 1e-5) this.field.sweep(this.A, B, this.head, this.reach);
    if (moved > 1e-5 && B.round > 0.02) { // a U-turn: round off what it turns about, more as it goes on
      const s = Math.sign(this.k);
      this.field.knoll(this.x - Math.sin(this.th) * s * arm, this.z + Math.cos(this.th) * s * arm, this.head.sp * 0.34 * B.round, press);
      if (B.round > 0.5) { const P = this.pivot; P.x = this.x - Math.sin(this.th) * s * arm; P.z = this.z + Math.cos(this.th) * s * arm; P.on = true; }
    } else if (this.pivot.on) { // out of it again: once the head is well clear, what lies there comes to rest
      const P = this.pivot, r = this.head.sp * 1.25;
      if ((this.x - P.x) * B.tx + (this.z - P.z) * B.tz > r + 0.2) { P.on = false; this.field.settle(P.x + B.tx * 0.14, P.z + B.tz * 0.14, r); }
    }
    this.B = this.A; this.A = B;

    const pile = smooth(0.05, 0.9, this.run) * (0.82 + 0.18 * smooth(0.2, 3, this.v)); // a slow pull gathers hardly less sand
    this.wave += (pile - this.wave) * (1 - Math.exp(-dt * 10));

    if (this.state === 'coast' && (this.coast > 0.26 || this.v < 0.25)) this._lift();
  }
}
