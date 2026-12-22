import { damp } from './studio.js';
import { clamp } from './hand.js';

export const PRESS_MIN = 0.36; // how flat the plate gets

/** Game, part 3: the press plate. Squeeze, crack, give way, pack flat. */
export const pressing = {
  _plate(dt) {
    const { body, pile } = this, on = this.tool === 'press' && this.phase === 'play' ? 1 : 0, near = on || (this.tool === 'press' && this.coming);
    this.show.press = damp(this.show.press, near && this._roomFor('press') ? 1 : 0, 6.5, dt);
    this.pz = damp(this.pz ?? 0, body.gone ? this.pz ?? 0 : (body.shape.z0 + body.front) / 2, 8, dt);
    const hover = this.def.H + 1.05;
    let force = 0;
    const down = on && this.held && !this.plateDone;
    if (on) {
      if (down) {
        const top = this.breaking ? this.sinkY : this._top();
        if (this.py > top + 0.02) this.py = Math.max(top, this.py - dt * Math.min(7, 2 + (this.py - top) * 9));
        else {
          // squeeze: steady, a jolt when the block gives way, slower again as it packs down
          const k = clamp((this.py - PRESS_MIN) / (this.def.H - PRESS_MIN), 0, 1);
          const v = (this.breaking ? 0.55 + 1.5 * k : 0.42 + 0.30 * Math.sin(this.time * 9) ** 2) * (this.def.H / 3);
          this.py = Math.max(PRESS_MIN, this.py - dt * v); force = 0.45 + 0.5 * (1 - k);
          if (!this.breaking) {
            this.chunks.plan(this._fullTop()); this.chunks.work(2.5);
            body.setPress(Math.max(this.py, this.chunks.Y)); this._squeeze(dt);
            if (this.py <= this.chunks.Y) this._break();
          }
        }
        if (this.breaking && !this.chunks.active) { this.doneHold += dt; if (this.doneHold > 0.5) this.plateDone = true; }
      } else {
        this.pidle = this.breaking || this.held ? 0 : (this.pidle ?? 0) + dt;
        const u = this.pidle > 1.8 ? ((this.pidle - 1.8) % 2.6) / 1.2 : 2; // beckons like the knife does
        this.py += (hover - (u < 1 ? Math.sin(u * Math.PI) ** 2 * 0.75 : 0) - this.py) * (1 - Math.exp(-dt * (u < 1 ? 9 : 4.5)));
        if (this.breaking === 'plate') this.breaking = 'sink'; // let go: it caves in on its own
      }
      if (this.breaking) {
        pile.lid = this.py; pile.lidRect = this.py < 1.2 && down ? { x: 0, z: this.pz, hx: this.tools.press.hx, hz: this.tools.press.hz } : null;
        if (pile.lidRect) { pile.awake = Math.max(pile.awake, 3); if (down) {
            this.grains.pack(this.py, pile.lidRect);
            // what the plate leaves behind is a flat cake that shows the inside of the block
            if (this.py < 0.62) pile.imprint((x, z) => body.colors.at(x * 0.74, body.shape.H * (0.5 + 0.22 * Math.sin(x * 1.1 + z * 0.7)), this.pz + (z - this.pz) * 0.74), 0.10);
          }
        }
        if (!this.chunks.active && (this.plateDone || !this.held) && this.grains.active.length < 20) { pile.lidRect = null; this.sfx.done(); this._phase('rest'); }
      }
    } else this.py = damp(this.py, near ? hover : this.def.H + 5, 5, dt);
    this.sfx.setPress(force);
    const e = this.show.press, g = this.tools.press.group;
    g.visible = e > 0.02;
    const shake = force ? Math.sin(this.time * 61) * (0.006 + 0.016 * force) : 0; // shudders harder the more it is asked
    g.position.set((1 - e) * 2 + shake, this.py + (1 - e) * 5 + (force ? 0 : Math.sin(this.time * 1.6) * 0.03), this.pz);
    g.rotation.set(shake * 0.3, 0, force ? shake * 0.2 : Math.sin(this.time * 1.2) * 0.008);
  },
  /** Highest point of what is left. */
  _top() { let h = 0; const b = this.body, s = b.shape; for (let i = 0; i <= 24; i++) h = Math.max(h, b.ridge(s.z0 + 1e-3 + (b.front - s.z0 - 2e-3) * i / 24)); return h; },

  /** The same, before any pressing. */
  _fullTop() { let h = 0; const b = this.body, s = b.shape; for (let i = 0; i <= 24; i++) h = Math.max(h, s.ridge(s.z0 + 1e-3 + (b.front - s.z0 - 2e-3) * i / 24)); return h; },

  _squeeze(dt) {
    this.pressing += dt;
    const b = this.body, q = 1 - b.squash;
    if (Math.random() < dt * (6 + q * 70)) { // crumbs jump out of the swelling sides
      const sh = b.shape, z = sh.z0 + Math.random() * b.length, y = Math.random() * b.pressY * 0.9, side = Math.random() < 0.5 ? -1 : 1, w = sh.halfWidth(z, y) * (1 + q * 0.5);
      for (let i = 0; i < 3; i++) this.grains.emit(side * (w + 0.1), y + 0.1, z, side * (0.5 + Math.random()), 0.4 + Math.random(), (Math.random() - 0.5), 0.06 + Math.random() * 0.1, b.colors.at(side * sh.hw * 0.99, y, z), 0.0004);
      if (q > 0.1) this.sfx.crack(0.2 + q);
    }
  },
  _break() {
    const b = this.body;
    this.chunks.build();
    b.hide(); this.breaking = 'plate'; this.sinkY = this.py;
    this._footprint(); this.balls.releaseAll();
    this.sfx.crack(0.9); this.sfx.thud(0.5); this.studio.kick = 1; this._buzz(16);
  },
};
