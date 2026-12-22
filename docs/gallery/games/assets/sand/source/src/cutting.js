import * as THREE from 'three';
import { LAYER, TOOLS } from './config.js';
import { shared } from './lib.js';
import { damp } from './studio.js';
import { clamp, snap } from './hand.js';

const _c = new THREE.Color();

/** Game, part 2: the two knives. Where they wait, how they follow the hand, what happens in the sand. */
export const cutting = {
  /** Highest sand between the blade and its next mark (the keep of the castle!). */
  _wayTop() {
    let h = 0; const a = this.kz ?? this.kzTo, n = 8;
    for (let i = 0; i <= n; i++) h = Math.max(h, this.body.ridge(a + (this.kzTo - a) * i / n));
    return h;
  },
  /** Waiting height: clear of everything on the way. */
  _hover() { return Math.max(1.5, this._wayTop()) + (this.hand.down ? 0.46 : 0.72); }, // a touch alone already brings it closer: the knife answers at once
  /** Next cut: the player's thickness in front of the current face. */
  _aim(jump = false) {
    const b = this.body, lo = b.shape.z0 + LAYER, hi = b.front - LAYER;
    let t = this.thick;
    if (this.cuts === 0 && b.def.shape === 'dome' && b.front === b.shape.z1) t = Math.max(t, 4); // the very tip is too small to enjoy
    this.kzTo = clamp(snap(b.front - t * LAYER - b.shape.z0) + b.shape.z0, lo, Math.max(lo, hi));
    if (jump) this.kz = this.kzTo;
  },
  _slideTo(dz) {
    const b = this.body, n = clamp(Math.round((b.front - (this.slideFrom + dz)) / LAYER), 1, 6);
    const max = Math.max(1, Math.floor((b.length - LAYER * 0.5) / LAYER));
    const t = Math.min(n, max);
    if (t !== this.thick) { this.thick = t; this._aim(); this.sfx.tap(); this._buzz(4); }
  },

  _env() {
    const hover = this._hover(), top = this._sandTop();
    return { upp: this.studio.unitsPerPixel(), air: hover - top, sand: top, inSand: !!this.slit && this.ky < this.slit.top - 0.03, height: innerHeight };
  },
  // where resistance starts: an old slit lets the blade slide down to its tip
  _sandTop() { const s = this.slit ?? this.body.nearSlit?.(this.kz); return s ? Math.min(s.start ?? s.tip, this.body.ridge(this.kz)) : this.body.ridge(this.kz); },

  _hoverShadow() {
    const h = shared.uHover.value, s = shared.uHoverHalf.value;
    const air = clamp((this.ky - this.body.ridge(this.kz)) / 0.08, 0, 1); // inside the sand the blade shades nothing
    if (this.isKnife) { h.set(this.kx - 0.1 * this._grip().k, this.ky + 0.02, this.kz + 0.05, 0.85 * this.show[this.tool] * air); s.set(2.85 * this._grip().k, 0.07); } else { h.set(0, this.py, this.pz, 0.50 * this.show.press); s.set(this.tools.press.hx, this.tools.press.hz); }
  },

  _knife(dt) {
    const { body, hand } = this;
    const play = this.phase === 'play' && !body.gone;
    const coming = this.coming = (this.phase === 'enter' && this.pt > 0.6) || (this.phase === 'finale' && this.finale.leaving); // on its way in, before the player's turn starts
    const active = this.isKnife && play;
    if (this.follow && this.time > this.followEnd) this._letGo(); // never wait for a cut that cannot happen
    // park above the next cut
    const go = damp(this.kz ?? 0, this.kzTo, 10, dt); // straight up first, then along
    if (!this.slit && this.ky > Math.max(body.ridge(Math.min(go, body.front)), body.ridge(Math.min(go, body.front) - 0.04)) + 0.04) this.kz = go;
    const hover = active || this.phase === 'stub' || coming ? this._hover() : 8.5;
    this.kx = damp(this.kx ?? 0, play || this.phase === 'stub' || coming ? this._grip().x : 1.6, 6, dt);
    if (this.auto && hand.down && active) hand.depth += dt * 3.4;
    if (hand.down) this.idle = 0;
    if (active && (this.follow || (hand.down && hand.mode === 'cut'))) {
      const near = Math.abs(this.kz - this.kzTo) < 0.05;
      const top = this.slit ? this.slit.start : this._sandTop();
      let want = this.follow ? 0 : hand.height(hover, top);
      if (!near && !this.slit) want = Math.max(want, this._wayTop() + 0.12); // still travelling to its mark, over whatever stands in between
      if (this.cutDone) { // blade is on the table: it stays there until lifted
        want = Math.max(0, want);
        if (this.ky > body.ridge(this.kz - 0.05) + 0.12) { this.cutDone = false; this._aim(); hand.again(this._env()); } // lifted clear: the same finger may go straight into the next cut
      }
      const inSand = this.slit && this.ky <= this.slit.start + 0.01;
      const going = want < this.ky;
      if (inSand && going) {
        // thick sand pushes back: slower to follow, and a top speed
        const k = 1 - Math.exp(-dt * 14);
        let v = Math.min((this.ky - want) * k, dt * 8.5);
        if (want <= 0) v = Math.max(v, dt * 0.9); // the last few millimetres give way
        if (this.slit.crust) { // packed skin: holds for a moment, then lets go and the blade catches up with the hand
          const q = clamp((this.slit.start - this.ky) / 0.15, 0, 1);
          v *= 0.30 + 0.70 * q * q;
          if (q >= 1) { this.slit.crust = false; this.sfx.crack(0.22); this._buzz(5); }
        }
        if (this.slit.wave) v *= 0.84 + 0.16 * Math.sin(this.ky * 26); // ridge after ridge bites: in step with the purr in setCut
        this.ky -= v;
      } else this.ky += (want - this.ky) * (1 - Math.exp(-dt * (going ? 24 : 18)));
      const ridge = body.ridge(this.kz);
      if (!this.slit && !this.cutDone && near && this.ky < ridge + 0.02) {
        this.kz = this.kzTo;
        this.slit = body.open(this.kz, this.tool === 'wave');
        this.slit.held = true; this.slit.top = ridge; this.slit.start = this.slit.tip; this.kz = this.kzTo = this.slit.z;
        this.slit.x = hand.lx;
        this.slit.crust = this.slit.tip > ridge - 0.05; // an old cut has no skin left to break
      }
    } else {
      // nobody touched it yet: the knife dips towards the sand and back, which says what to do
      this.idle = active && !this.slit ? (this.idle ?? 0) + dt : 0;
      const wait = this.total ? 9 : 1.6, u = this.idle > wait ? ((this.idle - wait) % 2.4) / 1.1 : 2;
      const dip = u < 1 ? Math.sin(u * Math.PI) ** 2 * 0.64 : 0;
      this.ky += (hover - dip - this.ky) * (1 - Math.exp(-dt * (dip ? 14 : 8)));
      if (this.cutDone && !hand.down) { this.cutDone = false; this._aim(); }
      if (this.slit) { this.slit.held = false; this.slit = null; }
    }
    this.ky = Math.max(0, this.ky);
    const s = this.slit; let sink = 0;
    if (s) {
      const was = s.tip;
      s.tip = Math.min(s.tip, this.ky);
      const v = sink = (was - s.tip) / dt; // sand actually parted this step
      s.push = clamp(0.055 + v * 0.026, 0, 0.14);
      this._spill(s, was - s.tip, v);
      this.sfx.setCut(clamp(v / 4.2, 0, 1), this.ky / this.def.H, s.wave, this.ky);
      if (s.tip <= 0.03) this._through(s, v);
    } else this.sfx.setCut(0);
    this._crumbs(dt);
    this._poseKnives(dt, s, sink, play || coming || this.phase === 'stub');
  },

  /** Where the two knives are drawn: ky is the edge, everything else is the hand that holds it. `sink` is the speed of the cut. */
  _poseKnives(dt, s, sink, out) {
    const { body, hand } = this, size = this._grip().k, play = this.studio.portrait ? 0.07 : 0.16; // how far it may move along its own edge
    // the hand leans on the handle and draws the blade a little towards itself; sand grinding past makes it tremble
    this.strain = damp(this.strain ?? 0, clamp(sink / 5, 0, 1), sink ? 12 : 7, dt);
    // pulling sideways while the blade is stuck in the sand slides it along its own edge, a little
    this.side = damp(this.side ?? 0, s && hand.down && hand.mode === 'cut' ? clamp((hand.lx - s.x) * this.studio.unitsPerPixel() * 0.22, -play, play) : 0, 10, dt);
    const low = clamp(this.ky / 0.6, 0, 1), grit = this.strain * low;
    this.pull = damp(this.pull ?? 0, s ? play * (1 - this.ky / Math.max(s.start, 0.1)) : 0, s ? 14 : 5, dt);
    // held by a hand, so it is never quite still
    for (const name of ['knife', 'wave']) {
      const on = this.tool === name && out && this._roomFor(name) ? 1 : 0;
      this.show[name] = damp(this.show[name], on, on ? 7 : 6, dt);
      const g = this.tools[name].group, e = this.show[name];
      g.visible = e > 0.02; g.scale.setScalar(size);
      const air = clamp((this.ky - body.ridge(this.kz)) / 0.7, 0, 1), sway = air * 0.5 + 0.02;
      g.position.set(this.kx + this.pull + this.side + Math.sin(this.time * 71) * 0.006 * grit + (1 - e) * 5 + Math.sin(this.time * 0.9) * 0.03 * sway, this.ky + (1 - e) * 5.5 + Math.sin(this.time * 1.7) * 0.045 * sway, this.kz + 0.05);
      g.rotation.set(-0.02 + Math.sin(this.time * 1.1) * 0.012 * sway - 0.07 * air, 0.02 * sway * Math.sin(this.time * 0.7), 0.035 * air + Math.sin(this.time * 1.3) * 0.008 * sway + (1 - e) * 0.5 - 0.022 * grit + Math.sin(this.time * 57) * 0.0022 * grit);
    }
  },

  /** Upright screens get a knife no longer than the block needs, pushed as far to the tip side as it still cuts: the whole grip stays in the picture. */
  _grip(always = false) {
    if (!this.studio.portrait && !always) return { k: 1, x: 0 };
    const k = clamp((this.def.W + 0.75) / 5.7, 0.78, 1);
    return { k, x: Math.min(0, this.def.W / 2 + 0.26 - 2.75 * k) };
  },
  /** The last tool leaves before the next one comes in. */
  _roomFor(name) { return TOOLS.every((t) => t === name || this.show[t] < 0.3); },

  /** Fine sand trickles where the blade parts the block. */
  _spill(s, dy, v = 2) {
    if (dy <= 0) return;
    this.spill = (this.spill ?? 0) + dy * 34;
    const b = this.body, sh = b.shape, c = _c, f = 0.65 + 0.14 * Math.min(v, 7); // a slow cut dribbles, a fast one throws
    while (this.spill > 1) {
      this.spill -= 1;
      const side = Math.random() < 0.5 ? -1 : 1, y0 = Math.min(s.tip + Math.random() * 0.25, b.ridge(s.z) - 0.02);
      if (Math.random() < 0.62) { // out of both ends of the cut
        const w = sh.halfWidth(s.z, Math.max(0.02, y0 * sh.H / b.pressY));
        c.copy(b.colors.at(side * (w - 0.05), y0, s.z));
        this.grains.emit(side * (w + 0.06), y0 + 0.04, s.z + (Math.random() - 0.3) * 0.16, side * (0.35 + Math.random() * 0.8) * f, (0.3 + Math.random() * 0.6) * f, 0.1 + Math.random() * 0.5, 0.035 + Math.random() * 0.05, c, 0.00012);
      } else { // pushed up along the blade, tumbling onto the top edge
        const x = (Math.random() * 2 - 1) * sh.hw * 0.95, y = b.topAt(x, s.z);
        if (y < s.tip - 0.05) continue;
        c.copy(b.colors.at(x, y - 0.02, s.z));
        this.grains.emit(x, y + 0.05, s.z + 0.12, (Math.random() - 0.5) * 0.5, (0.7 + Math.random() * 0.8) * f, (0.5 + Math.random() * 0.9) * f, 0.035 + Math.random() * 0.05, c, 0.00012);
      }
    }
  },

  /** Sand that stuck to the blade drops off while it is lifted. */
  _crumbs(dt) {
    const up = (this.ky - (this.kyWas ?? this.ky)) / dt; this.kyWas = this.ky;
    if (!(this.stuck > 0) || up < 1.2 || !this.isKnife) return;
    this.stuckT = (this.stuckT ?? 0) + dt * 60;
    while (this.stuckT > 1 && this.stuck > 0) {
      this.stuckT -= 1; this.stuck--;
      const b = this.body, w = b.shape.halfWidth(clamp(this.kz, b.shape.z0, b.shape.z1), 0.1), x = (Math.random() * 2 - 1) * Math.min(w * 1.1, 2.3);
      this.grains.emit(x, this.ky + 0.03 + Math.random() * 0.2, this.kz + 0.12, (Math.random() - 0.5) * 0.4, up * 0.25, 0.35 + Math.random() * 0.5, 0.03 + Math.random() * 0.035, this.stuckC, 0.00006);
    }
  },

  /** A puff out of both ends when the edge meets the table, harder the faster it came down. */
  _puff(s, v) {
    const b = this.body, w = b.shape.halfWidth(s.z, 0.05), n = Math.round(5 + Math.min(v, 7) * 1.6), k = 0.6 + Math.min(v, 7) * 0.16;
    for (let i = 0; i < n * 2; i++) {
      const side = i & 1 ? 1 : -1;
      _c.copy(b.colors.at(side * (w - 0.04), 0.08, s.z));
      this.grains.emit(side * (w + 0.05), 0.05 + Math.random() * 0.08, s.z + (Math.random() - 0.5) * 0.2, side * (0.5 + Math.random() * 1.5) * k, (0.3 + Math.random() * 1.1) * k, (Math.random() - 0.5) * 0.9 * k, 0.03 + Math.random() * 0.045, _c, 0.0001);
    }
  },

  _buzz(ms) { if (this.coarse && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); },

  /** Blade has met the table: the slice comes off. */
  _through(s, v = 3) {
    const b = this.body, chip = !!s.wave, zf = b.front;
    s.held = false; this.slit = null;
    this.cutDone = this.hand.down && !this.follow; this.follow = false; // same finger still down: the blade rests on the table
    this.cuts++; this.total++;
    const slab = b.detach(s, chip);
    slab.seed(this.density, 1);
    slab.onLand = () => this.sfx.clack();
    this.slabs.push(slab);
    this.balls.cutAt(s.z, zf, slab);
    this.dust = Math.min(1, this.dust + 0.22); this.tools[this.tool].setDust(this.dust, b.colors.outer);
    this._footprint();
    this.sfx.setCut(0); this.sfx.tock(); this.sfx.lean();
    this._buzz(10); this._puff(s, v);
    this.stuck = 14; this.stuckT = 0; (this.stuckC ??= new THREE.Color()).copy(b.colors.outer);
    this.studio.kick = 0.55 + 0.1 * Math.min(v, 7);
    if (b.length <= LAYER * 2.3) this._phase('stub');
    else if (!this.cutDone) this._aim();
    else this.kzTo = this.kz;
  },
};
