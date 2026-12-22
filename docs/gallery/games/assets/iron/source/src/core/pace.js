// Keeps the toy smooth on slow machines by drawing fewer pixels, and gives them back when it can.
// It judges by the average frame of a short spell without its longest ones, so a hiccup never counts.
// (Not the median: at 41 frames a second most gaps still read 16.7 ms, with every third one doubled.)
//   slow spells, two in a row        → one step down
//   easy spells for a while on end   → one try a step up; every try that fails makes the next wait four
//                                      times longer (15 s, 1 min, 4 min …), so it cannot flicker
//   lowest step and still no faster  → pixels are not what is slow (a phone saving power runs at 30
//                                      whatever is drawn): back to full sharpness. If that turns out slower
//                                      after all, down again for good; if not, sleep until frames get
//                                      clearly slower than they were, and sounder after every waking
const SPELL = 1.5; // seconds judged together
const LATE = 1 / 46, EASY = 1 / 54;
const STEP = 0.8;

export class Pace {
  /** @param apply called with the new pixel ratio */
  constructor({ full, floor, apply }) {
    Object.assign(this, { full, floor: Math.min(full, floor), apply, ratio: full });
    this.off = false;
    this.asleep = false; // pixels turned out not to be the trouble
    this.wake = 1.35; // how many times slower it must get to wake up
    this.low = 0; // usual frame at the lowest step, while checking it against full sharpness
    this.sure = false; // checked: fewer pixels do help here
    this.patience = 15; // seconds of easy running before a try upwards
    this.raised = -1e9; // when the last try was made
    this.first = 0; // usual frame at full sharpness when it had to step down
    this.clock = 0;
    this.quiet = 4; // seconds to ignore: shaders compile at the start, buffers are rebuilt after a step
    this.log = []; // [second, ratio, usual ms]
    this._spell();
    this.late = this.easy = 0;
  }

  _spell() { this.frames = []; this.sum = 0; }

  /** Feed every frame's real time difference, in seconds. */
  tick(dt) {
    if (this.off || !(dt > 0)) return;
    if (dt > 3) { this._spell(); return; } // the page was away
    this.clock += dt;
    if (this.quiet > 0) { this.quiet -= dt; return; }
    this.frames.push(dt);
    this.sum += dt;
    if (this.sum < SPELL || this.frames.length < 5) return;
    const span = this.sum, keep = this.frames.sort((a, b) => a - b).slice(0, -Math.ceil(this.frames.length * 0.03));
    const typical = keep.reduce((a, b) => a + b, 0) / keep.length;
    this._spell();
    if (this.low) { this._check(typical); return; }
    this.late = typical > (this.asleep ? this.first * this.wake : LATE) ? this.late + 1 : 0;
    this.easy = typical < EASY ? this.easy + span : 0;
    if (this.late >= 2) this._down(typical);
    else if (this.easy >= this.patience && this.ratio < this.full) { this.raised = this.clock; this._set(this.ratio / STEP, typical); }
  }

  _down(typical) {
    this.asleep = false;
    if (this.clock - this.raised < 12) this.patience *= 4; // the last try did not hold
    this.raised = -1e9;
    if (this.ratio > this.floor) {
      if (this.ratio === this.full) this.first = typical;
      this._set(this.ratio * STEP, typical);
    } else if (!this.sure && typical > this.first * 0.9) {
      this._set(this.full, typical);
      this.low = typical;
      this.seen = [];
    } else this.late = 0; // as low as it goes, and it did help: stay
  }

  /** Back at full sharpness after the lowest step seemed useless: was it really? */
  _check(typical) {
    this.seen.push(typical);
    if (this.seen.length < 2) return;
    const now = (this.seen[0] + this.seen[1]) / 2;
    this.sure = now > this.low * 1.15;
    this.low = 0;
    if (this.sure) { this._set(this.floor, now); return; }
    this.first = Math.max(this.first, now);
    if (now > LATE) { this.asleep = true; this.wake *= 1.3; }
  }

  _set(r, typical) {
    r = Math.min(this.full, Math.max(this.floor, r));
    if (Math.abs(r - this.floor) < 0.05) r = this.floor;
    if (Math.abs(r - this.full) < 0.05) r = this.full;
    this.ratio = r;
    this.late = this.easy = 0;
    this.quiet = 0.6;
    this._spell();
    this.log.push([+this.clock.toFixed(1), +r.toFixed(3), +(typical * 1000).toFixed(1)]);
    this.apply(r);
  }
}
