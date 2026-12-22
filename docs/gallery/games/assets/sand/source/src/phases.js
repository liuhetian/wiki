import * as THREE from 'three';
import { makeFinal, css } from './config.js';
import { TABLE_R } from './pile.js';
import { clamp } from './hand.js';

const ENTER = 1.1; // seconds the turntable takes to bring a block up
const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/**
 * Game, part 4: the order of things. Every phase is a method called once per step; `pt` is the time
 * spent in it, `flag` marks one-off actions.
 *   enter → play → stub | rest → sweep → leave → enter … → finale → play (striped block) → sweep → end
 */
export const phases = {
  _enter() {
    const k = clamp(this.pt / ENTER, 0, 1), y = this.studio;
    y.table.position.y = -4.7 * (1 - easeOut(k)); y.table.rotation.y = -2.6 * (1 - easeOut(k * 0.96 + 0.04 * k));
    if (!this.flag) { this.flag = 1; this.sfx.turn(); }
    if (k >= 1 && this.flag === 1) { // settles with a small shock, a few crumbs fall off
      this.flag = 2; this.sfx.thud(0.35); y.kick = 0.6; y.table.position.y = 0; y.table.rotation.y = 0;
      const b = this.body, sh = b.shape;
      for (let i = 0; i < 46; i++) {
        const z = sh.z0 + 0.1 + Math.random() * (b.length - 0.2), s = Math.random() < 0.5 ? -1 : 1, yy = Math.random() * sh.ridge(z) * 0.9, w = sh.halfWidth(z, yy), front = Math.random() < 0.3;
        if (front) this.grains.emit((Math.random() * 2 - 1) * w, yy * 0.8, b.front + 0.08, 0, 0.1, 0.3 + Math.random() * 0.5, 0.04 + Math.random() * 0.07, b.colors.outer, 0.0003);
        else this.grains.emit(s * (w + 0.07), yy, z, s * (0.2 + Math.random() * 0.5), 0.1, 0, 0.04 + Math.random() * 0.07, b.colors.outer, 0.0003);
      }
    }
    const q = this.pt - ENTER;
    this.body.group.position.y = q > 0 ? 0.05 * Math.abs(Math.sin(q * 30)) * Math.exp(-q * 14) : 0;
    if (q > 0.22) { this.body.group.position.y = 0; this._phase('play'); }
  },
  _play() {
    this.plateDone = this.breaking ? this.plateDone : false;
    if (this.toastEnd && this.time > this.toastEnd) { this.toastEnd = 0; this.ui.hideToast(); }
  },
  /** What is left after the last cut stands alone for a moment, then caves in. */
  _stub() {
    if (!this.flag && this.pt > 0.55) {
      this.flag = 1; this.hand.end(); this.cutDone = false;
      const s = this.body.detachAll(); s.seed(this.density * 0.9); this.slabs.push(s);
      this.balls.releaseAll(); this._footprint();
      this.sfx.done();
    }
    // long enough to look at the heap; the last few grains may still be rolling when the scraper comes
    if (this.flag && !this.slabs.length && this.pt > (this.grains.active.length > 20 ? 2.4 : 1.8)) this._phase('sweep');
  },
  _rest() {
    this.held = false; // a finger still resting on the plate must not press the next block too
    if (this.pt > 0.9) this._phase('sweep');
  },
  _sweep(dt) {
    const s = this.scraper, g = s.group, T0 = 0.32, T1 = 1.34;
    if (!this.flag) { this.flag = 1; s.build(this.handleColor); g.visible = true; this.pile.setFootprint(null); this.hand.end(); this.sx = -7.4; this.grains.body = null; }
    const k = clamp((this.pt - T0) / T1, 0, 1), e = k * k * (1.7 - 0.7 * k);
    const prev = this.sx;
    this.sx = this.pt < T0 ? -6.6 : -6.6 + e * 19.6;
    g.position.set(this.sx, 5 * (1 - easeOut(this.pt / T0)) + (Math.hypot(this.sx, 1.2) > TABLE_R + 0.3 ? -0.12 : 0.01) + (k >= 1 ? (this.pt - T0 - T1) * 14 : 0), 1.2);
    g.rotation.set(0, 0, -0.12);
    const v = (this.sx - prev) / dt;
    if (v > 0.1 && k < 1) {
      this.pile.sweep(this.sx, -9, 9);
      this.grains.sweep(this.sx, this.sx - prev, -9, 9, 12.6);
      this.balls.sweep(this.sx);
    }
    this.sfx.setScrape(k > 0 && k < 1 ? clamp(v / 14, 0, 1) * (1 - ease((k - 0.75) / 0.25) * 0.7) : 0);
    if (k >= 1) { this.sfx.setScrape(0); this.grains.clear(); this.pile.clear(); this.balls.clear(); }
    if (this.pt > T0 + T1 + 0.12) {
      g.visible = false; this.grains.body = this.body;
      if (this.index < 7) this._phase('leave');
      else if (this.index === 7) this._beginFinale();
      else { this.over = true; this.ui.toast('一盘切完了', `一共 ${this.total} 片 · 再来一盘会换一套颜色`, true); this._phase('end'); }
    }
  },
  _leave() {
    const k = clamp(this.pt / 0.66, 0, 1), t = this.studio.table, e = k * k;
    if (!this.flag) { this.flag = 1; this.sfx.turn(); this.studio.setBackground((this.index + 1 < 8 ? this.blocks[this.index + 1] : this.def).back); }
    t.position.y = -4.7 * e; t.rotation.y = 2.4 * e;
    if (k >= 1) this.load(this.index + 1);
  },
  _beginFinale() {
    const def = makeFinal(this.blocks); this.finalDef = def;
    this.index = 8;
    this.handleColor = new THREE.Color(def.handle);
    this.studio.setBackground(def.back);
    this.ui.accent(css(this.handleColor));
    this.finale.start(def, this.handleColor);
    this.grains.body = { front: def.L / 2, topAt: (x, z) => (Math.abs(x) < def.W / 2 && Math.abs(z) < def.L / 2 ? Math.max(0.03, this.finale.level) : 0) };
    this.front0 = def.L / 2;
    this._phase('finale');
  },
  _finale(dt) {
    this.finale.update(dt, {
      grains: this.grains, sfx: this.sfx, kick: () => { this.studio.kick = 1; },
      onSwap: () => {
        this.grains.clear(); this.grains.body = this.body;
        this.load(8); this._phase('finale'); this.ky = 12;
        this.sfx.chime(); this.ui.toast('切完了', this.total ? `一共 ${this.total} 片` : '八种颜色压成一块新的'); this.toastEnd = this.time + 4.2;
      },
    });
    if (this.finale.done) { this.finale.done = false; this._phase('play'); }
  },
  _end() { },
};
