import { LAYER } from './config.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Turns finger movement into a wanted blade height and slice thickness.
 *
 * Down: the blade follows the distance the finger travels, one to one in the air and a little less
 * inside the sand, so it always feels slower than the hand. Sideways (blade in the air): move the
 * cut along the block in steps of one layer. The first few pixels decide which of the two it is.
 */
export const SAND_GAIN = 0.80;

export class Hand {
  constructor() { this.down = false; this.mode = null; this.depth = 0; this.slide = 0; }

  start(x, y, env) {
    this.down = true; this.mode = null; this.x0 = this.rx = x; this.y0 = this.ry = y;
    this.depth = 0; this.slide = 0; this.moved = 0; this.lx = x; this.ly = y;
    this._boost(y, env);
  }
  // a full cut never asks for more than about half the screen height, nor for more than what is left
  // below the finger; on a normal block and a normal start this stays at 1
  _boost(y, env) {
    const need = (env.air + env.sand / SAND_GAIN) / env.upp;
    this.boost = clamp(need / Math.max(60, Math.min(env.height - y - 10, env.height * 0.47)), 1, 2.2);
  }
  /** env: { upp: world units per pixel, air: free travel, sand: sand height, inSand, height: px } */
  move(x, y, env) {
    if (!this.down) return;
    this.lx = x; this.ly = y;
    const dx = x - this.x0, dy = y - this.y0;
    this.moved = Math.max(this.moved, Math.hypot(dx, dy));
    if (!this.mode) {
      if (Math.hypot(dx, dy) < 7) return;
      this.mode = Math.abs(dx) > Math.abs(dy) * 1.25 && !env.inSand ? 'slide' : 'cut';
      this.rx = x; this.ry = y;
      if (this.mode === 'slide') this.sx = x;
    }
    if (this.mode === 'slide') {
      if (Math.abs(x - this.rx) > 9) { this.rx = x; this.ry = Math.min(this.ry, y); if (y < this.ry) this.ry = y; }
      this.slide = (x - this.sx) * Math.min(env.upp, LAYER / 24); // at least 24 px per layer, also on a phone
      if (y - this.ry > 26) { this.mode = 'cut'; this.y0 = this.ry + 8; this.slide = 0; this.rx = x; this._boost(this.y0, env); this.committed = true; }
    }
    if (this.mode === 'cut') {
      this.depth = (y - this.y0) * env.upp * this.boost; // signed: pulling up lifts the blade
      if (!env.inSand && this.depth < 0.15 && Math.abs(x - this.rx) > 30) { this.mode = 'slide'; this.sx = this.rx = x; this.ry = y; this.depth = 0; this.slide = 0; }
      if (env.inSand || this.depth > 0.4) this.rx = x;
    }
  }
  /** Same finger, next cut: measure from where it is now. */
  again(env) { this.start(this.lx, this.ly, env); }
  end() { this.down = false; this.mode = null; this.depth = 0; this.slide = 0; }

  /** Blade height for the current drag: from `hover` through `air` of free travel into the sand. */
  height(hover, sandTop) {
    const d = this.depth, air = hover - sandTop;
    if (d <= 0) return hover + clamp(-d * 0.35, 0, 0.5);
    return d < air ? hover - d : Math.max(0, sandTop - (d - air) * SAND_GAIN);
  }
}
export const snap = (v) => Math.round(v / LAYER) * LAYER;
export { clamp };
