// The story machine: iron a cell → it settles → the picture is stitched row by row → the fox moves,
// the frame lights up → the strip rolls on. Everything advances in update(dt); nothing here renders.
import * as THREE from 'three';
import { IronBody } from './actors/ironBody.js';
import { GH, GW } from './art/grid.js';
import { REST } from './world/props.js';
import { CELL_W, CLOTHS, COLORS, STITCH } from './config.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const DONE_AT = 0.95;
const START = { x: -6.9, z: 1.4, heading: -0.1 };
const TALL_IN = 1.4; // on a tall screen it waits this much further in, so all of it is in view
const INTRO = 2.5; // seconds of the opening stroke
const SETTLE = 0.75, ROWS_PER_S = 9.5, ACT = 2.3, ROLL_T = 1.9;
// pentatonic, two rows per step: the main note, then a soft one below it
const SCALE = [0, 2, 4, 7, 9];
const note = (i) => 196 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);

export class Game {
  constructor({ strip, table, iron, cord, steam, needle, confetti, shared, sfx, rig, view, coarse, onRound }) {
    Object.assign(this, { strip, table, iron, cord, steam, needle, confetti, shared, sfx, rig, view, coarse, onRound });
    this.body = new IronBody();
    this.slide = sfx.loop({ kind: 'noise', freq: 240, q: 0.6, type: 'lowpass', vol: 1.6 });
    this.rustle = sfx.loop({ kind: 'noise', freq: 1500, q: 0.7, vol: 0.12 });
    this.plug = new THREE.Vector3();
    this.back = new THREE.Vector3();
    this.focus = new THREE.Vector3();
    this.focusWide = 0;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.slide.set(0); this.rustle.set(0);
    this.done = 0; // cells finished since the start
    this.strip.start(0);
    this.moved = this.movedBase = 0; // how far the strip has travelled, turns the rollers
    this.table.arrange(0);
    this.homeX = START.x + (this.view.portrait() ? TALL_IN : 0);
    this.body.reset(this.homeX, START.z, START.heading);
    this.holding = this.touched = false;
    this.hopped = this.lastCrunch = -9;
    this.out = 0; // deep folds freed so far, picks the next note
    this.wisp = this.trail = 0;
    this.steam.clear();
    this.confetti.clear();
    this.needle.hide();
    this.cord.ready = false;
    this.dialA = 0;
    this._enter('iron');
    this.rig.zoom = 1; this.rig.x = this.view.portrait() ? this.view.follow(this.body.x) : 0; this.rig.z = 0;
    this._pose();
  }

  _enter(state) {
    Object.assign(this, { state, t: 0, late: 0, idle: 0, rest: null, hold: false, cheered: false });
    if (state !== 'iron') this.holding = false;
  }

  // ---------------------------------------------------------------- input (world coordinates)
  press(x, z) {
    this.pressAt = { x, z }; // stays set for as long as the pointer is down
    if (this.state !== 'iron') { this.hurry = true; return; }
    this.holding = this.touched = true;
    this.rest = null;
    this.body.held = true;
    this.body.aim(x, z);
    if (this.body.lift > 0.3) this.body.thump = -0.05; // it lands a moment later
    this.sfx.steam(true);
    this.sfx.tone(95, { dur: 0.12, type: 'sine', vol: 0.3, slide: 0.6 });
    this._steamBurst(1);
  }

  drag(x, z) { this.pressAt = { x, z }; if (this.holding) this.body.aim(x, z); }

  release() { this.holding = false; this.hurry = false; this.pressAt = null; this.body.held = false; }

  // ---------------------------------------------------------------- effects
  _steamBurst(k) {
    const b = this.body, c = Math.cos(b.heading), s = Math.sin(b.heading);
    const big = k === 1;
    for (let i = 0; i < (big ? 9 : 1); i++) {
      for (const side of big ? [-1, 1] : [Math.random() < 0.5 ? -1 : 1]) {
        // out of the vents in the flanks, fast at first, behind the nose so the cloth ahead stays in view
        const lx = big ? -1.75 + (i / 8) * 1.9 + (Math.random() - 0.5) * 0.2 : -1.4 + Math.random() * 1.2;
        const lz = side * (1.2 - Math.max(0, lx) * 0.35);
        const out = (big ? 6.2 : 2.6) * (0.65 + Math.random() * 0.7), bk = -(0.4 + Math.random() * 1.2) * (big ? 2 : 1);
        this.steam.puff(
          b.x + lx * c - lz * s, 0.4, b.z + lx * s + lz * c,
          b.vx * 0.3 + bk * c - side * out * s, 0.9 + Math.random(), b.vz * 0.3 + bk * s + side * out * c,
          big ? 1.8 + Math.random() * 1.4 : 1.4 + Math.random() * 0.6, big ? 0.75 + Math.random() * 0.65 : 1.2 + Math.random() * 0.5, big ? 0.62 : 0.55);
      }
    }
  }

  /** Little thread crosses raining on the finished round. */
  _confetti(n) {
    const cols = [COLORS.fox, COLORS.rose, COLORS.mustard, COLORS.moss, COLORS.indigo, COLORS.enamel];
    for (let i = 0; i < n; i++) {
      this.confetti.emit({
        pos: [(Math.random() - 0.5) * 22, 6 + Math.random() * 9, (Math.random() - 0.5) * 13], vel: [(Math.random() - 0.5) * 3, -1, (Math.random() - 0.5) * 3],
        color: cols[i % cols.length], size: 0.24 + Math.random() * 0.16, life: 3.4 + Math.random() * 1.6, gravity: 5, drag: 0.8, bounce: 0.12, spin: 5,
      });
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.time += dt;
    this.t += dt;
    const f = this[`_${this.state}`];
    f.call(this, dt);
    this.strip.update(dt);
    this.steam.step(dt);
    this.confetti.update(dt);
    this.table.update(dt, (i) => this.sfx.tone(300 + i * 24, { dur: 0.07, type: 'triangle', vol: 0.07, slide: 0.7 }));
    this._pose();
    this.cord.step(dt, this.plug, this.back);
  }

  _iron(dt) {
    const b = this.body, cell = this.strip.cell;
    const c0 = b.wx, s0 = b.wz;
    let ahead = 0;
    const reach = b.reverse ? 3.2 : 2.7;
    for (const q of [-0.5, 0, 0.5]) ahead += cell.sample(b.x + c0 * reach - s0 * q * 1.6, b.z + s0 * reach + c0 * q * 1.6) / 3;
    const under = cell.sample(b.x, b.z);
    this.idle = this.holding ? 0 : this.idle + dt;
    if (!this.touched || this.idle > 8) this._beckon();
    b.step(dt, ahead, under, cell.snag(b.x + c0 * (b.reverse ? 2.2 : 1.5), b.z + s0 * (b.reverse ? 2.2 : 1.5)));
    let crunch = 0;
    if (b.lift < 0.3) {
      const c = Math.cos(b.heading), s = Math.sin(b.heading);
      const how = { stroke: b.stroke, still: clamp01(b.still - 0.35), grow: 0.1 + Math.min(0.5, Math.max(0, this.late - 5) * 0.05) };
      crunch = cell.press(b.x, b.z, c, s, this.time, dt, how);
      // reaching over the seam presses the edge of the next cell too
      if (b.x > 5.5) this.strip.cells.get(this.strip.cur + 1).press(b.x - CELL_W, b.z, c, s, this.time, dt, how);
    }
    // continuous sound follows the speed
    const sp = clamp01(b.speed / 14), down = 1 - clamp01(b.lift * 2);
    // low and dull; over smooth cloth it turns a little clearer and quieter
    this.slide.set(down * sp ** 0.8 * (0.62 + 0.2 * ahead), 180 + sp * 250 + (1 - ahead) * 90);
    this.sfx.place(b.x * 0.05);
    this.rustle.set(down * sp * (0.15 + ahead * 0.85), 1100 + sp * 900);
    if (crunch > 14 && Math.abs(this.time - this.lastCrunch) > 0.16) { // a soft thud as a thick fold gives way
      this.lastCrunch = this.time;
      this.sfx.noise({ dur: 0.1, freq: 420, q: 0.8, vol: Math.min(0.16, crunch * 0.004), slide: 0.6 });
    }
    // a deep fold has come out for good: the last air leaves it, with a small rising note
    for (const f of cell.freed.splice(0)) {
      this.out++;
      this.sfx.pluck(note(5 + (this.out % 6)), 0.34);
      this.sfx.steam(false);
      for (const [x, z] of cell.foldSpots(f, 6)) this.steam.puff(x, 0.3, z, (Math.random() - 0.5) * 2, 1.1, (Math.random() - 0.5) * 2, 1.0 + Math.random() * 0.5, 0.9 + Math.random() * 0.4, 0.5);
    }
    // steam while standing still
    if (b.still > 1) {
      this.wisp -= dt;
      if (this.wisp <= 0) { this.wisp = 0.3; this._steamBurst(0); this.sfx.steam(false); }
    }
    // moving over creased cloth it leaves a faint trail of steam behind
    if (down > 0.5 && b.speed > 4 && Math.max(ahead, under) > 0.3) {
      this.trail -= dt * b.speed;
      if (this.trail <= 0) {
        this.trail = 1.1;
        const r = 2.1 + Math.random() * 0.5, q = (Math.random() - 0.5) * 1.8;
        this.steam.puff(b.x - b.wx * r - b.wz * q, 0.25, b.z - b.wz * r + b.wx * q, b.vx * 0.12, 0.7, b.vz * 0.12, 1.5 + Math.random() * 0.7, 0.7 + Math.random() * 0.5, 0.3);
      }
    }
    this.dialA += ((b.held ? 0.5 : 0) - this.dialA) * (1 - Math.exp(-dt * 5));

    const p = cell.progress;
    const u = cell.uniforms.uFlash;
    if (p >= 0.9) {
      this.late += dt;
      const ph = (this.late % 1.25) / 1.25;
      u.value = ph < 0.45 ? Math.sin((ph / 0.45) * Math.PI) : 0;
    } else u.value = 0;
    this.rig.x = this.view.follow(b.x); this.rig.z = b.z * 0.04;
    this.rig.zoom = this.holding ? 0.985 : 1; // leans in a hair while working
    if (p >= DONE_AT) { this.slide.set(0); this.rustle.set(0); this._leave(); }
  }

  /** Until the first touch the iron shows what it does: one short stroke, then a hop now and then. */
  _beckon() {
    const b = this.body, t = this.time;
    if (t < INTRO && !this.touched) {
      const k = (t - 0.7) / (INTRO - 1.0);
      const on = k > 0 && k < 1;
      if (on && !b.held) { this.sfx.steam(true); this._steamBurst(1); }
      b.held = on;
      b.aim(this.homeX + ease(clamp01(k)) * 4.4, START.z - ease(clamp01(k)) * 0.5);
      this.rest = null;
      return;
    }
    b.held = false;
    if (b.speed > 0.05 || b.lift < 0.9) return;
    this.rest ??= { x: b.x, t };
    const q = (t - this.rest.t) % 3.8;
    const hop = q > 1.6 && q < 2.3 ? Math.sin(((q - 1.6) / 0.7) * Math.PI) : 0;
    b.x = this.rest.x + hop * 0.5;
    b.lift = 1 + hop * 0.45;
    if (hop > 0.95 && t - this.hopped > 1) { this.hopped = t; this._steamBurst(0); this._steamBurst(0); }
  }

  _leave() {
    const b = this.body;
    this.strip.cell.uniforms.uFlash.value = 0;
    this.from = { x: b.x, z: b.z, h: b.heading, lift: b.lift };
    this.done++;
    b.held = false; b.vx = b.vz = b.spin = 0;
    this._enter('settle');
    this.rig.x = 0; this.rig.z = 0.1;
    this.rig.zoom = this.view.reveal() / Math.min(1, this.view.closeness()); // the whole picture must be in view, even if zoomed in
    this.sfx.steam(true);
    this._steamBurst(1);
    this.sfx.buzz(18);
  }

  /** Iron flies between the cloth and its mat. k 0..1; from → to */
  _fly(k, a, to) {
    const b = this.body, e = ease(clamp01(k));
    b.x = a.x + (to.x - a.x) * e;
    b.z = a.z + (to.z - a.z) * e;
    b.heading = a.h + wrap(to.h - a.h) * e;
    b.lift = (a.lift ?? 0) * (1 - e) + (to.lift ?? 0) * e + Math.sin(Math.PI * e) * 2.2;
    b.pitch = Math.sin(Math.PI * 2 * e) * 0.12;
    b.bank *= 0.9; b.wave *= Math.exp(-0.2); b.speed = 0;
  }

  _settle(dt) {
    this.strip.cell.relax(Math.exp(-dt * 7));
    this._fly(this.t / SETTLE, this.from, { x: REST.x, z: REST.z, h: REST.heading, lift: 0.2 });
    this.strip.prepare(6);
    if (this.t < SETTLE) return;
    this.strip.cell.fill(0);
    this.sfx.knock(0.8);
    this._enter('dye');
    this.row = -1;
    this.nx0 = 8; this.nx1 = 36; // ends of the needle's swing, in stitches
  }

  _dye(dt) {
    if (this.hurry) this.t += dt * 1.5;
    const u = this.strip.cell.uniforms.uDye;
    u.value = this.t * ROWS_PER_S;
    const row = Math.floor(u.value);
    if (row !== this.row && row < GH) {
      this.row = row;
      const i = Math.floor(row / 2);
      if (row % 2 === 0) this.sfx.pluck(note(i), 0.5); else this.sfx.pluck(note(i) / 2, 0.22);
    }
    // the needle swings from side to side along the row in work
    const q = clamp01((u.value - 0.6) / GH) * (GH - 1), r = this.strip.cell.chart.rows[Math.round(q)];
    this.nx0 += (r.x0 - this.nx0) * Math.min(1, dt * 12); this.nx1 += (r.x1 - this.nx1) * Math.min(1, dt * 12);
    const sw = 0.5 - 0.5 * Math.cos(this.t * 5.2);
    const k = clamp01(this.t * 5) * clamp01((GH + 2.6 - u.value) / 2);
    this.needle.step(dt, (this.nx0 + (this.nx1 - this.nx0) * sw - GW / 2) * STITCH, (q + 0.5 - GH / 2) * STITCH, k, r.color);
    this.strip.prepare(6);
    if (u.value < GH + 2.6) return;
    this.needle.hide();
    u.value = 99;
    this._enter('act');
    this.sfx.chime([523.25, 659.25, 783.99]);
  }

  _act(dt) {
    if (this.hold) return;
    if (this.hurry) this.t += dt * 1.5;
    const c = this.strip.cell;
    c.uniforms.uLoop.value = clamp01(this.t / 1.5);
    // a few stitched "frames": open, move, open, move
    const seq = [0, 1, 2, 1, 2, 0, 1, 0];
    c.setFrame(seq[Math.min(seq.length - 1, Math.floor(this.t / 0.27))]);
    this.strip.prepare(12);
    const last = this.strip.cur % 10 === 9; // the fox is home: a bigger moment
    if (last && !this.cheered && this.t > 0.25) {
      this.cheered = true;
      this._confetti(150);
      this.sfx.chime([392, 523.25, 659.25, 783.99, 1046.5, 1318.5]);
      this.onRound?.(Math.floor(this.strip.cur / 10) + 1);
    }
    if (this.t < ACT + (last ? 2.2 : 0)) return;
    c.setFrame(0);
    this._enter('roll');
    this.sfx.knock(1);
    this.clunk = false;
    this.back0 = null;
    this.table.arrange(Math.floor((this.strip.cur + 1) / 10), true); // new round, new things on the table
  }

  _roll(dt) {
    const k = clamp01(this.t / ROLL_T);
    const e = ease(k);
    this.moved = this.movedBase + e * CELL_W;
    if (k > 0.45 && !this.clunk) { this.clunk = true; this.sfx.knock(1.18); }
    this.rustle.set(Math.sin(Math.PI * k) * 0.7, 900);
    // the iron comes back over the fresh cell during the last third
    const back = clamp01((this.t - (ROLL_T - 0.62)) / 0.62);
    if (back > 0) {
      this.back0 ??= { x: this.body.x, z: this.body.z, h: this.body.heading, lift: this.body.lift };
      this._fly(back, this.back0, { x: -6.2 + (this.view.portrait() ? TALL_IN * 0.6 : 0), z: 1.2, h: -0.12, lift: 1 });
    }
    this.strip.setRoll(k >= 1 ? 1 : Math.min(e, 0.99999)); // 1 means "arrived" and must be sent once
    if (k >= 1) {
      this.movedBase += CELL_W;
      this.moved = this.movedBase;
      this.rustle.set(0);
      const b = this.body;
      b.reset(b.x, b.z, b.heading);
      const at = this.pressAt; // still holding: carry straight on with the new cell
      this.hurry = false;
      this._enter('iron');
      if (at) this.press(at.x, at.z);
    }
  }

  /** Copy the simulation into the scene objects and shared uniforms. */
  _pose() {
    const b = this.body, sh = this.shared;
    this.iron.pose(b, this.state === 'iron' ? 0.03 : 0.03 + 0.14 * clamp01((-b.z - 5) / 2), this.dialA);
    this.iron.object.updateMatrixWorld(true);
    this.plug.copy(this.iron.plug).applyMatrix4(this.iron.body.matrixWorld);
    this.back.set(-Math.cos(b.heading), 0, -Math.sin(b.heading));
    const on = this.state === 'iron' ? 1 : 0;
    sh.uIron.value.set(b.x, b.z, Math.cos(b.heading), Math.sin(b.heading));
    sh.uWave.value.set(b.wx, b.wz, b.wave, on * clamp01(1 - b.lift * 2.2));
    sh.uDrag.value.set(b.dx, b.dz).multiplyScalar(on);
    sh.uThump.value.set(0.15 + b.thump * 6.5, on * 0.3 * Math.exp(-b.thump * 5.5));
    const n = CLOTHS.length;
    this.table.turn(this.moved, Math.floor(Math.max(0, this.strip.cur - 1) / 10) % n, Math.floor((this.strip.cur + 1 + (this.strip.roll > 0.4 ? 1 : 0)) / 10) % n);
    const wide = this.focusWide = on ? 0 : 1;
    this.focus.set(wide ? 0 : b.x * 0.6, 0, wide ? 0 : b.z * 0.5);
  }

  hint() {
    if (this.state === 'iron') {
      if (this.strip.cell.progress >= 0.9) return '还差一点，找找哪里没烫到';
      return this.coarse ? '按住拖动熨斗' : '按住拖动熨斗 · 深的褶多烫一遍';
    }
    return this.state === 'roll' ? '' : '烫好了，看看绣的是什么';
  }

  // ---------------------------------------------------------------- debug
  /** Jump to k cells done; the fraction is how much of the current cell is ironed, left to right. */
  demo(k) {
    this.reset();
    const i = Math.max(0, Math.floor(k));
    const f = k - i;
    this._jump(i);
    const cell = this.strip.cell;
    if (f > 0) {
      const X = -9.4 + f * 18.8;
      for (let pass = 0; pass < 3; pass++) for (let z = -5.6; z <= 5.6; z += 0.4) for (let x = -9.4; x <= X - 1.6; x += 0.25) cell.press(x, z, 1, 0, 10 + pass * 9 + z * 0.01, 1, {});
      cell.last.fill(-9);
      cell.freed.length = 0; // no celebration for a jump
      const b = this.body;
      b.reset(X - 1.9, 0.6, -0.2);
      b.aim(Math.min(9, X + 3), 0.1);
      b.held = this.holding = true;
      b.vx = 9; b.vz = -1.2; b.lift = 0; b.wave = 0.4;
      for (let n = 0; n < 8; n++) this.update(1 / 60);
      this.holding = b.held = false;
      b.vx = b.vz = 0; b.speed = 0;
    }
  }

  /** Show picture i fully stitched, held still. */
  show(i, frame = 0) {
    this._jump(i);
    this.steam.clear();
    const c = this.strip.cell;
    c.finish();
    c.setFrame(frame);
    this._enter('act');
    this.hold = true;
    Object.assign(this.body, { x: REST.x, z: REST.z, heading: REST.heading, lift: 0.2, wave: 0 });
    c.uniforms.uLoop.value = 1;
    this.cord.ready = false;
    this.rig.zoom = this.view.reveal();
    if (this.view.portrait()) this.rig.x = this.rig.z = 0;
    this._pose();
    this.cord.settle(this.plug);
  }

  _jump(i) {
    this.needle.hide();
    this.strip.start(i);
    this.done = i;
    this.table.arrange(Math.floor(i / 10));
    this._enter('iron');
    this.touched = true;
  }
}
