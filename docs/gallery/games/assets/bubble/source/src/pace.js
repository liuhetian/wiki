/**
 * Keeps the toy smooth by drawing fewer pixels when frames come late, and knows when that is pointless.
 *
 *   - time is judged by the clock, not by counting frames: a slow machine is helped as soon as a fast one
 *   - the step fits the trouble: pixels cost what their number costs, so the ratio goes with the square root
 *   - quiet for a while at a reduced ratio -> one step back up; if that fails, down again and never tried twice,
 *     so the picture cannot pump
 *   - fewer pixels did not buy any time (a phone in power saving runs at 30 whatever we draw):
 *     back to the sharp picture and leave it alone
 */
const WINDOW = 1.2;      // seconds judged at once
const SLOW = 0.0215;     // typical frame longer than this is late (60 Hz leaves 16.7 ms)
const FAST = 0.0182;     // shorter than this is comfortable
const CALM = 12;         // comfortable seconds before trying to sharpen again
const AWAY = 1.0;        // a single gap this long means the tab was hidden

export class Pace {
  /** start: full ratio; floor: lowest one; apply(ratio) resizes the canvas. settle: seconds ignored at first. */
  constructor({ start, floor, apply, settle = 2.5 }) {
    this.apply = apply; this.settle = settle;
    this.log = []; // [seconds, ratio, typical ms, why], for the debug hook
    this.t = 0;
    this.restart(start, floor);
  }

  /** New window size or a different screen: the old verdicts no longer hold. */
  restart(start, floor) {
    this.start = start; this.floor = Math.min(floor, start); this.now = start;
    this.frames = []; this.sum = 0; this.late = 0; this.calm = 0;
    this.sharpMs = 0;                          // frame time that first made us leave the full ratio
    this.raised = this.locked = this.off = this.gap = false;
  }

  /** Once per frame with the real time since the last one, in seconds. Returns true if the ratio changed. */
  tick(dt) {
    if (this.off || !(dt > 0)) return false;
    if (dt > AWAY) { // hidden tab, or a machine that really needs more than a second? Only the second gap in a row counts
      const first = !this.gap; this.gap = true;
      if (first) { this.frames.length = 0; this.sum = 0; return false; }
    } else this.gap = false;
    this.t += dt;
    if (this.t < this.settle) return false;
    this.frames.push(dt); this.sum += dt;
    if (this.sum < WINDOW || this.frames.length < 3) return false;
    // mean without the worst few: a single hitch does not count, but frames that alternate 17 / 33 ms do
    // (their median would look perfectly healthy)
    const list = this.frames.sort((a, b) => a - b), keep = list.length < 8 ? list.length : Math.floor(list.length * 0.92), span = this.sum;
    let typ = 0; for (let i = 0; i < keep; i++) typ += list[i] / keep;
    this.frames = []; this.sum = 0;
    if (typ <= SLOW) {
      this.late = 0;
      this.calm = typ < FAST ? this.calm + span : 0;
      if (this.calm < CALM || this.locked || this.now >= this.start) return false;
      this.calm = 0; this.raised = true; this.held = this.now; // known to be fine
      return this._set(this.now * 1.18, typ, 'calm');
    }
    this.calm = 0;
    // a little late: wait for a second window. Badly late: act now
    if (++this.late < (typ > 0.028 ? 1 : 2)) return false;
    this.late = 0;
    if (this.raised && !this.locked) { this.locked = true; return this._set(this.held, typ, 'too much'); }
    if (this.now > this.floor) {
      this.sharpMs ||= typ;
      return this._set(this.now * Math.min(0.85, Math.max(0.6, Math.sqrt(0.0155 / typ))), typ, 'late');
    }
    if (typ > this.sharpMs * 0.9 && this.start > this.floor) { this.off = true; return this._set(this.start, typ, 'no gain'); }
    return false;
  }

  _set(r, typ, why) {
    r = Math.min(this.start, Math.max(this.floor, r));
    if (r < this.floor * 1.06) r = this.floor;
    if (r > this.start * 0.95) r = this.start;
    if (r === this.now) return false;
    this.now = r;
    this.log.push([+this.t.toFixed(1), +r.toFixed(3), +(typ * 1000).toFixed(1), why]);
    this.apply(r);
    return true;
  }
}
