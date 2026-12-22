/**
 * Draws fewer pixels when frames keep coming late: 60 frames matter more than a sharp display.
 *   - two slow windows in a row (about 3 s) take one step down
 *   - after a good while at full speed it tries one step back up; if that does not hold, it goes down
 *     again and stays there, so it can never swing back and forth
 *   - if even the lowest step did not make frames any faster, pixels were not the problem (a phone in
 *     power saving runs at 30 whatever we do): back to full sharpness, and leave it at that
 */
const WINDOW = 1.5, SLOW = 0.0215, FAST = 0.0185, STEP = 0.8, CALM = 15;

export class Pace {
  /** @param {{ start: number, floor: number, apply: (ratio: number) => void }} o */
  constructor({ start, floor, apply }) {
    Object.assign(this, { start, floor: Math.min(floor, start), apply, now: start });
    this.wait = 4; // the first seconds are busy with compiling shaders
    this.sum = this.n = this.bad = this.good = 0;
    this.slowest = 0; // frame time that made us leave full sharpness
    this.raised = this.locked = this.off = this.long = false;
    this.log = []; // [seconds, ratio], for the debug hook
    this.t = 0;
  }

  tick(dt) {
    if (this.off || !(dt > 0)) return;
    if (dt > 0.5) { // one long gap: the tab was away. Several in a row: it really is that slow
      const again = this.long && dt < 3;
      this.long = true;
      if (!again) { this.sum = this.n = 0; return; }
    } else this.long = false;
    this.t += dt;
    if (this.t < this.wait) return;
    this.sum += dt; this.n++;
    if (this.sum < WINDOW || this.n < 6) return;
    const avg = this.sum / this.n, span = this.sum;
    this.sum = this.n = 0;
    if (avg > SLOW) {
      this.good = 0;
      if (++this.bad >= 2) { this.bad = 0; this.down(avg); }
    } else {
      this.bad = 0;
      this.good = avg < FAST ? this.good + span : 0;
      if (this.good >= CALM && this.now < this.start && !this.locked) { this.good = 0; this.raised = true; this.set(this.now / STEP); }
    }
  }

  down(avg) {
    if (this.raised) this.locked = true;
    if (this.now > this.floor) {
      if (this.now === this.start && !this.slowest) this.slowest = avg;
      this.set(this.now * STEP);
    } else if (!this.locked && avg > this.slowest * 0.9 && this.start > this.floor) {
      this.off = true;
      this.set(this.start);
    }
  }

  set(r) {
    r = Math.min(this.start, Math.max(this.floor, r));
    if (r - this.floor < 0.06) r = this.floor; // no point in a step nobody can see
    this.now = r;
    this.log.push([+this.t.toFixed(1), +r.toFixed(3)]);
    this.apply(r);
  }
}
