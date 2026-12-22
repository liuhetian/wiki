const WAIT = new Set(['enter', 'stub', 'rest', 'sweep', 'leave', 'finale']); // the player can only watch
const FAST = 5;      // game seconds per real second while hurrying
const HOLD = 0.2;    // a finger resting longer than this hurries for as long as it stays
const TAP = 0.45;    // let go before this: hurries all the way to the next turn
const REFLEX = 0.7;  // a press right after the last cut was meant as one more cut: it must rest this long to count
const QUIET = 0.3;   // after hurrying, taps that come just too late do nothing; strokes do

/**
 * Game, part 6: hurrying a change of blocks. While there is nothing to cut, a tap or a resting finger
 * makes time run faster: the game simply takes more of its usual steps, so everything happens, in the
 * usual order. A press that began during a wait never reaches the tools, however long it is held.
 */
export const hurrying = {
  _waiting() { return WAIT.has(this.phase); },
  _calm() { this.rush = { touch: null, latched: false, speed: 1, debt: 0, quiet: 0, used: this.rush?.used ?? false }; },

  /** True when the press belongs to the wait and not to a tool. */
  _rushPress(x, y) {
    const r = this.rush;
    if (!this._waiting() && r.quiet <= 0) return false;
    const reflex = this.phase === 'stub' && this.pt < 0.35;
    r.touch = { x, y, t: 0, hold: reflex ? REFLEX : HOLD, tap: !reflex, dead: false, late: !this._waiting() };
    return true;
  },
  _rushDrag(x, y) {
    const t = this.rush.touch;
    if (t && (t.late || t.t < t.hold) && Math.hypot(x - t.x, y - t.y) > 14) { // a stroke, not a tap
      if (!t.late || t.dead) t.dead = true; else { this._adopt(); return false; }
    }
    return !!t;
  },
  _rushRelease() {
    const r = this.rush, t = r.touch;
    if (!t) return false;
    r.touch = null;
    if (!t.dead && t.tap && t.t < TAP && this._waiting() && !r.latched) { r.latched = true; if (t.t < HOLD) this._rushCue(); }
    return true;
  },
  /** The press came after the turn had started and turns out to be meant: hand it to the tool. */
  _adopt() { const t = this.rush.touch; this.rush.touch = null; this.rush.quiet = 0; if (!t.dead && this.phase === 'play') this.press(t.x, t.y); },
  _rushCue() { this.rush.used = true; this.sfx.tap(); this._buzz(4); },

  /** One step of real time. */
  tick(dt) {
    const r = this.rush, t = r.touch;
    if (t) { const was = t.t; t.t += dt; if (!t.dead && !t.late && was < t.hold && t.t >= t.hold && this._waiting() && !r.latched) this._rushCue(); }
    r.quiet = Math.max(0, r.quiet - dt);
    if (t?.late && !this.isKnife && t.t > 0.25) this._adopt(); // resting on the plate button, not tapping
    this.update(dt);
    if (!this._waiting()) { r.latched = false; r.speed = 1; r.debt = 0; return; }
    const fast = r.latched || (t && !t.dead && !t.late && t.t >= t.hold);
    r.speed += ((fast ? FAST : 1) - r.speed) * (1 - Math.exp(-dt * 12));
    for (r.debt += r.speed - 1; r.debt >= 1; r.debt -= 1) {
      this.update(dt);
      if (!this._waiting()) { r.quiet = QUIET; r.latched = false; r.speed = 1; r.debt = 0; return; } // never run on into the player's turn
    }
  },
};
