import * as THREE from 'three';
import { makeRound, makeFinal, css, LAYER, TOOLS } from './config.js';
import { shared } from './lib.js';
import { Studio } from './studio.js';
import { Body } from './body.js';
import { Pile } from './pile.js';
import { Grains } from './grains.js';
import { Balls } from './balls.js';
import { Chunks } from './chunks.js';
import { Knife, Plate, Scraper } from './tools.js';
import { Finale } from './finale.js';
import { Hand, clamp } from './hand.js';
import { Sfx } from './sfx.js';
import { UI } from './ui.js';
import { cutting } from './cutting.js';
import { pressing } from './pressing.js';
import { phases } from './phases.js';
import { wording } from './words.js';
import { hurrying } from './hurry.js';

const STEP = 1 / 60;
const KEEP = 0.27; // share of a slice's volume that ends up in the heap (the rest is air and dust)

/**
 * The toy itself: owns every part, the round and the clock. The class is split over five files; this
 * one has set-up, rounds, input and the step. update() never draws, draw() never moves anything.
 */
export class Game {
  constructor() {
    const st = this.studio = new Studio();
    this.sfx = new Sfx();
    const cap = { low: 3200, mid: 4800, high: 6000 }[st.quality];
    this.density = { low: 90, mid: 140, high: 200 }[st.quality];
    this.body = new Body(st.table);
    this.pile = new Pile(st.table);
    this.grains = new Grains(st.table, this.pile, cap);
    this.balls = new Balls(st.table, this.pile, this.sfx);
    this.chunks = new Chunks(this.body);
    this.tools = { knife: new Knife(st.scene, false), wave: new Knife(st.scene, true), press: new Plate(st.scene) };
    this.show = { knife: 0, wave: 0, press: 0 };
    this.scraper = new Scraper(st.scene);
    this.finale = new Finale(st.table);
    this.hand = new Hand();
    this.slabs = [];
    this.coarse = st.coarse;
    this.ui = new UI({ tool: (t) => this.setTool(t, true), sound: (on) => this.sfx.setEnabled(on), reset: () => this.reset() });
    this.round = -1; this.time = 0; this.paused = false;
    this.cpu = { last: 0, avg: 0, max: 0, n: 0 };
    this._calm(); this._pointer(); this._keys();
    this.startRound(0);
    this._warm();
  }

  /** Compile every shader up front, so the first slice does not stutter. */
  _warm() {
    const { studio } = this, box = new THREE.BoxGeometry(0.01, 0.01, 0.01), group = new THREE.Group(), seg = this.body.pool[0];
    const mats = [seg.solid, seg.slab, this.chunks.mat, this.scraper.mat, this.tools.press.mat, this.finale.frameMat, this.finale.lidMat, this.finale.fill.material, studio.disc.material, studio.cyc.material, this.pile.mat];
    for (const m of mats) for (const k of [m, m.userData.heightMat]) if (k) group.add(new THREE.Mesh(box, k));
    const ball = this.balls.mesh.material; this.balls.mesh.material = ball.userData.heightMat; studio.renderer.compile(this.balls.mesh, studio.camera); this.balls.mesh.material = ball;
    studio.renderer.compile(group, studio.camera, studio.scene); studio.renderer.compile(studio.scene, studio.camera);
    box.dispose();
  }

  // ---------------------------------------------------------------- rounds and blocks
  startRound(n) {
    this.round = n;
    this.blocks = makeRound(n);
    this.index = 0; this.total = 0; this.over = false;
    this.dotColors = this.blocks.map((b) => `#${new THREE.Color(b.outer === 0xfaf6ee ? 0xffffff : b.outer).getHexString()}`);
    this._wipe();
    this.ui.hideToast();
    this.load(0, true);
  }
  reset() { this.sfx.unlock(); this.sfx.tap(); this.startRound(this.round + 1); }

  _wipe() {
    for (const s of this.slabs) s.finish();
    this.slabs.length = 0;
    this.chunks.reset(); this.grains.clear(); this.pile.clear(); this.balls.clear(); this.finale.stop();
    this.scraper.group.visible = false; this.sfx.quiet(); this.hand.end();
    this.breaking = false; this.held = false; this.slit = null; this.cutDone = false; this.follow = false; this.stuck = 0; this.toastEnd = 0; this.grains.body = this.body;
    this.pile.lidRect = null; this.pile.lid = Infinity;
    const t = this.rush.touch; this._calm(); if (t) this.rush.touch = { ...t, dead: true }; // a finger still down stays without effect
  }

  /** Put block i on the (lowered) turntable and start turning it up. */
  load(i, instant = false) {
    this.index = i;
    const def = this.def = i < 8 ? this.blocks[i] : makeFinal(this.blocks);
    this.handleColor = new THREE.Color(def.handle);
    this.chunks.reset();
    this.body.load(def);
    this.balls.fill(this.body, def.pal);
    this.studio.setBackground(def.back, instant);
    const outer = new THREE.Color(def.outer);
    this.tools.knife.setColors(this.handleColor, outer); this.tools.wave.setColors(this.handleColor, outer);
    this.tools.knife.setDust(0); this.tools.wave.setDust(0); this.dust = 0;
    this.tools.press.build(def.W + 0.9, Math.min(def.L + 0.9, 7.2), this.handleColor);
    this.cuts = 0; this.thick = 2; this.breaking = false; this.slit = null; this.pressing = 0; this.doneHold = 0;
    this.tool = def.tool;
    this.front0 = this.body.front;
    // upright the width of the knife decides, otherwise how high it hovers: the whole grip stays in the picture
    this.studio.roomFor = { tall: (this._grip(true).k / 0.78) ** 0.85, wide: def.shape === 'pyramid' ? 1.06 : 1 + 0.26 * Math.max(0, def.H - 2.7) }; // (a pyramid has only its tip up there)
    this._footprint();
    this._aim(true);
    this.ky = this._hover() + 3.5; this.py = this.def.H + 4;
    this._phase(i === 8 ? 'play' : 'enter');
    if (i < 8) { this.studio.table.position.y = -4.7; this.studio.table.rotation.y = -2.6; }
    this.ui.accent(css(this.handleColor));
  }

  _phase(p) { this.phase = p; this.pt = 0; this.flag = 0; }
  _footprint() { this.pile.setFootprint(this.body.gone ? null : (x, z) => this.body.covers(x, z)); }

  // ---------------------------------------------------------------- tools
  setTool(name, byHand = false) {
    if (!TOOLS.includes(name) || name === this.tool || this.breaking) return false;
    this.sfx.unlock(); if (byHand) this.sfx.tap();
    this._letGo();
    const was = this.tool;
    this.tool = name;
    this.pidle = 0;
    if (name === 'press') this.py = this.def.H + 4;
    else if (was === 'press') { this.ky = this._hover() + 3; this._aim(true); }
    return true;
  }
  get isKnife() { return this.tool !== 'press'; }
  _letGo() {
    this.hand.end(); this.held = false; this.follow = false;
    if (this.slit) { this.slit.held = false; this.slit = null; }
  }
  // ---------------------------------------------------------------- input
  _pointer() {
    const c = this.studio.canvas;
    let id = null;
    c.addEventListener('pointerdown', (e) => {
      this.sfx.unlock();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (id != null) { if (e.pointerType === 'touch') { if (this.rush.touch) this.rush.touch.dead = true; this.release(); id = null; } return; }
      if (e.pointerType === 'touch' && this.studio.touches.size > 1) return;
      id = e.pointerId;
      try { c.setPointerCapture(id); } catch { /* synthetic event */ }
      this.press(e.clientX, e.clientY);
    });
    c.addEventListener('pointermove', (e) => { if (e.pointerId === id) this.drag(e.clientX, e.clientY); });
    const end = (e) => { if (e.pointerId === id) { id = null; this.release(); } };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    // phones only allow sound from a finished tap; a hidden tab must not keep hissing
    for (const ev of ['pointerup', 'click', 'keydown']) addEventListener(ev, () => this.sfx.unlock());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.release(); this.sfx.sleep(); } else this.sfx.wake(); });
    addEventListener('blur', () => { if (id != null) { id = null; this.release(); } });
  }
  _keys() {
    // keyboard: space or down arrow presses, left / right changes the thickness, 1 2 3 pick a tool
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return;
      const k = e.key;
      if (k === '1' || k === '2' || k === '3') this.setTool(TOOLS[+k - 1], true);
      else if (k === 'm' || k === 'M') this.ui.toggleSound();
      else if ((k === ' ' || k === 'ArrowDown' || k === 's') && !e.repeat) { e.preventDefault(); this.sfx.unlock(); this.auto = true; this._startAuto(); }
      else if (k === 'ArrowLeft' || k === 'ArrowRight') { this.slideFrom = this.body.front - this.thick * LAYER; this._slideTo(k === 'ArrowLeft' ? -LAYER : LAYER); }
    });
    addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 's') { this.auto = false; this.release(); } });
  }
  _startAuto() { this.press(innerWidth / 2, innerHeight * 0.3); if (!this.hand.down) return; this.hand.mode = 'cut'; this.hand.boost = 1; }

  press(x, y) {
    if (this._rushPress(x, y)) return;
    if (this.phase === 'play' && this.toastEnd) { this.toastEnd = 0; this.ui.hideToast(); }
    this.held = true; document.body.classList.add('held');
    if (!this.isKnife) return;
    if (this.cutDone) { this.cutDone = false; this._aim(); } // the finger was up in between, even if no frame saw it
    this.hand.down = true;
    this.hand.start(x, y, this._env());
    this.slideFrom = this.kzTo;
  }
  drag(x, y) {
    if (this._rushDrag(x, y) || !this.hand.down) return;
    const was = this.hand.mode;
    this.hand.move(x, y, this._env());
    if (this.hand.mode === 'slide') {
      if (was !== 'slide') this.slideFrom = this.body.front - this.thick * LAYER;
      if (this.phase === 'play' && !this.slit) this._slideTo(this.hand.slide);
    }
  }
  release() {
    this.auto = false; document.body.classList.remove('held');
    if (this._rushRelease()) return;
    // a quick flick ends before the blade is down: if the finger went all the way, the cut still goes through
    // (also when the blade was still on its way to the mark, over the keep of the castle for example)
    const whole = this.isKnife && this.phase === 'play' && !this.cutDone && this.hand.mode === 'cut' && this.hand.height(this._hover(), this.slit?.start ?? this._sandTop()) <= 0;
    if (whole) { this.follow = true; this.followEnd = this.time + 1.6; this.hand.end(); this.held = false; } else this._letGo();
  }

  // ---------------------------------------------------------------- simulation
  update(dt) {
    const t0 = performance.now();
    this.time += dt; this.pt += dt;
    const { body, studio } = this;
    this[`_${this.phase}`](dt);
    this._knife(dt);
    this._plate(dt);
    for (const s of this.slabs) {
      const before = s.progress ?? 0;
      s.update(dt, this.grains, KEEP);
      if (before === 0 && s.progress > 0) this.sfx.fall(clamp((s.volume ?? 3) / 5, 0.2, 1), s.o.chip);
    }
    if (this.slabs.some((s) => s.done)) this.slabs = this.slabs.filter((s) => !s.done);
    if (this.chunks.active) {
      const y = this.breaking === 'sink' ? (this.sinkY -= dt * 2.4) : Math.min(this.sinkY, this.py);
      this.sinkY = Math.max(0.05, y);
      this.chunks.update(dt, this.sinkY, this.grains, this.pile, KEEP * 1.15, () => this.sfx.crack(0.45), this.breaking === 'plate' ? { hx: this.tools.press.hx, hz: this.tools.press.hz, z: this.pz } : null);
    }
    body.update(dt);
    this.grains.update(dt);
    this.balls.update(dt, body);
    this.pile.update();
    // camera: creep in while the blade sinks, follow the face as the block gets shorter
    const deep = this.slit ? 1 - clamp(this.ky / Math.max(0.5, this.slit.top), 0, 1) : this.tool === 'press' && body.pressY < body.shape.H && this.held ? 0.7 : 0;
    studio.pushTo = deep;
    studio.dolly = 0.75 - (this.front0 - (body.gone ? -1 : body.front)) * 0.34;
    studio.focus.set(0, this.isKnife ? clamp(this.ky, 0.5, body.shape.H) : body.pressY * 0.7, this.isKnife ? this.kz : body.front * 0.6);
    studio.update(dt);
    this._hoverShadow();
    this.cpu.last = performance.now() - t0;
    this.cpu.n++; this.cpu.avg += (this.cpu.last - this.cpu.avg) / Math.min(this.cpu.n, 240); this.cpu.max = Math.max(this.cpu.max * 0.999, this.cpu.last);
  }

  // ---------------------------------------------------------------- frame
  frame(dt) {
    if (!this.paused) { const n = Math.max(1, Math.ceil(dt / STEP - 0.001)); for (let i = 0; i < n; i++) this.tick(dt / n); }
    // paused and nothing moved: keep the last picture (advance() and input mark the frame dirty)
    const key = `${this.time}|${innerWidth}x${innerHeight}|${this.tool}`;
    if (this.noDraw || (this.paused && key === this._drawn)) return;
    this._drawn = key;
    shared.uTime.value = this.time;
    this.draw();
  }
  draw() {
    this.words();
    this.pile.sync(); this.grains.sync();
    this.studio.render();
  }
}

Object.assign(Game.prototype, cutting, pressing, phases, wording, hurrying);
