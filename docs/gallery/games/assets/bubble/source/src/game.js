import * as THREE from 'three';
import { Drape } from './drape.js';
import { Wrap, optics } from './wrap.js';
import { Popper } from './popper.js';
import { Sequencer, ease, lerp, clamp } from './seq.js';
import { Rand } from './rand.js';
import { disposeTree } from './geo.js';
import { createMug } from './items/mug.js';
import { createCamera } from './items/filmcam.js';
import { createLamp } from './items/lamp.js';

const PARCELS = [
  { make: createMug, kind: 'big', count: 150 },
  { make: createCamera, kind: 'small', count: 260 },
  { make: createLamp, kind: 'mixed', count: 220 },
];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _v2 = new THREE.Vector2(), ray = new THREE.Raycaster();
const DUSK = 0.30; // how far daylight drops once the lamp is on

/** Three parcels, one after another: wrapped -> bursting -> unwrapped -> shown -> put aside. */
export class Game {
  constructor({ stage, table, ui, sfx }) {
    Object.assign(this, { stage, table, ui, sfx });
    this.seq = new Sequencer();
    this.round = 0;
    this.day = 1; this.dayWant = 1;
    this.combo = 0; this.comboT = 0;
    this.pointer = { down: false, x: 0, y: 0, speed: 0, last: null };
    this.note = null; // temporary hint { text, t }
    this._build();
  }

  // ------------------------------------------------------------------ set-up and reset

  _build() {
    const { stage } = this;
    const portrait = stage.portrait;
    this.portrait = portrait;
    this.sheet = portrait ? { w: 20, d: 25.5 } : { w: 26, d: 18.8 };
    stage.frame = this.sheet; stage.fit();
    this.table.layout(portrait);
    const R = new Rand(77 + this.round * 101);
    this.parcels = PARCELS.map((spec, i) => ({ spec, index: i, seed: R.int(1, 1e6), job: null, ready: false }));
    for (const p of this.parcels) p.job = this._assemble(p);
    this._need(0);
    this.index = 0; this.phase = 'play';
    this.day = this.dayWant = 1;
    this._enter(0, true);
  }

  /** Builds one parcel in slices of some tens of milliseconds; see _need() and present(). */
  *_assemble(p) {
    const { stage } = this, { spec } = p, rand = new Rand(p.seed);
    const item = p.item = spec.make(this.round);
    const root = p.root = new THREE.Group();
    root.visible = false; root.add(item.group); stage.scene.add(root);
    const k = item.packed;
    item.group.rotation.set(-Math.PI / 2 + k.pitch, k.tilt, 0, 'YXZ');
    item.group.position.set(k.x, k.sink, k.z);
    if (item.id !== 'lamp') item.group.traverse((o) => { if (o.isMesh && o.castShadow) o.layers.enable(3); });
    root.updateMatrixWorld(true);
    yield;
    const drape = new Drape({ objects: [item.group], ...this.sheet, rand });
    yield;
    p.wrap = new Wrap({ drape, kind: spec.kind, count: Math.round(spec.count * [1, 0.95, 1.04][this.round % 3]), turn: (this.round + p.index) % 2 === 1, rand, quality: stage.quality });
    root.add(p.wrap.group);
    p.popper = new Popper(p.wrap, rand, {
      press: (b) => { if (this.combo < 3) this.sfx.touch(b.x / 13); }, // lost under a run of bursts anyway
      pop: (b) => this._onPop(b),
      puff: (b) => { this.sfx.puff(this._size(b), b.x / 13); this.puffs = (this.puffs ?? 0) + 1; if (this.puffs <= 2) this.note = { text: '有几个不听话，再按一下', t: 2.2 }; },
    });
    p.ready = true; p.job = null;
    if (p.index === this.index + 1) this._stow(p.index);
  }
  /** The next parcel already lies in the box, waiting. */
  _stow(i) {
    const p = this.parcels[i];
    if (!p?.ready || p.gone) return;
    this.dirty = true;
    const m = this.table.mouth;
    p.wrap.setFar(true);
    p.root.visible = true; p.root.scale.setScalar(0.72); p.root.position.set(m.x, 3.0, m.z); p.root.rotation.set(0.05, this.table.boxTurn, 0.02);
  }
  /** Finish building parcel i right now. */
  _need(i) { const p = this.parcels[i]; while (p.job) p.job.next(); return p; }
  needAll() { this.parcels.forEach((p, i) => this._need(i)); this._settle(); }
  _free(set) { for (const p of set) { p.wrap?.dispose(); if (p.root) disposeTree(p.root); } }
  /** Once the new set is complete it takes over the shaders, then the old one can go. */
  _settle() {
    if (!this.retired || this.parcels.some((p) => p.job)) return;
    this.stage.precompile(this.stage.scene);
    this._free(this.retired); this.retired = null;
  }

  /** Establishing shot on first load: the whole desk, then down to the sheet. Playable from the start. */
  intro() {
    const { rig } = this.stage, P = this.portrait;
    Object.assign(rig.shot, { az: 0.16, el: 0.74, dist: rig.home.dist * (P ? 1.25 : 1.5) }); rig.shot.target.set(0, 1, P ? -8 : -6);
    rig.mix = 1;
    this.seq.run((function* () { yield 0.5; yield* this.seq.tween(1.5, (k) => { rig.mix = 1 - ease.io5(k); }); rig.mix = 0; }).call(this));
  }

  _size(b) { return clamp((b.r - 0.5) / 0.6, 0, 1); }
  get cur() { return this.parcels[this.index]; }

  reset() {
    this.round++;
    this.seq.clear();
    const old = this.parcels;
    this._build();
    // Freeing a material frees its shader. Keep one finished set, out of sight, until the new set holds the shaders too.
    if (this.retired) this._free(old); else { this.retired = old; for (const p of old) p.root?.removeFromParent(); }
    this.stage.rig.mix = this.stage.rig.free = 0; this.stage.rig.reset();
    this.combo = 0; this.ui.combo(0); this.ui.hideToast(); this.note = null;
    this.sfx.rub(0);
    this.pointer.down = false; this.pointer.last = null;
  }

  // ------------------------------------------------------------------ input

  _project(b) {
    const { camera } = this.stage, root = this.cur.root;
    _v.copy(b.pos).addScaledVector(b.nor, b.tall * b.r * 0.55 - (b.mode === 'done' ? 0.4 : 0)).add(root.position);
    _w.copy(camera.position).sub(_v);
    const dist = _w.length();
    b.face = _w.dot(b.nor) / dist;
    _v.project(camera);
    b.sx = (_v.x * 0.5 + 0.5) * innerWidth; b.sy = (-_v.y * 0.5 + 0.5) * innerHeight;
    b.sr = b.r * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360) * dist);
  }

  /** Live bubbles the stroke from a to b runs over, in order. A tap also accepts near misses. */
  pick(a, b, tap, touch) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, hits = [];
    let best = null, bd = 1e9;
    for (const o of this.cur.wrap.bubbles) {
      this._project(o);
      if (o.face < -0.05) continue;
      const t = l2 > 0 ? clamp(((o.sx - a.x) * dx + (o.sy - a.y) * dy) / l2) : 0;
      const d = Math.hypot(a.x + dx * t - o.sx, a.y + dy * t - o.sy);
      if (tap) {
        if (o.mode === 'done' || o.mode === 'burst') continue;
        const reach = Math.max(o.sr * 1.3, touch ? 22 : 13) * (this.cur.popper.few ? 1.5 : 1);
        if (d < reach && d / o.sr < bd) { bd = d / o.sr; best = o; }
      } else if (d < o.sr * 0.95) hits.push({ o, t });
    }
    if (tap) return best ? [best] : [];
    return hits.sort((p, q) => p.t - q.t).map((h) => h.o);
  }

  down(x, y, touch = false) {
    this.sfx.unlock();
    const p = this.pointer;
    p.down = true; p.x = x; p.y = y; p.over = new Set(); p.touch = touch; p.speed = 0;
    if (this.phase === 'play') {
      const hit = this.pick(p, p, true, touch);
      for (const b of hit) { this.cur.popper.press(b); p.over.add(b); }
      if (hit.length) { this.idle = 0; return; }
    }
    if (this.phase === 'play' || this.phase === 'done') this._poke(x, y);
    if (this.phase === 'show' && this.cur.item.t > 1) this.skip = true;
  }
  /** Finished things answer a tap: the mug rings, the camera fires, the lamp switches. */
  _poke(x, y) {
    const { camera } = this.stage;
    ray.setFromCamera(_v2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
    let best = null, bd = 1e9;
    for (const p of this.parcels) if (p.parked) { const h = ray.intersectObject(p.item.group, true)[0]; if (h && h.distance < bd) { bd = h.distance; best = p; } }
    if (!best || best.poked) return;
    const { item } = best, o = item.group;
    if (item.id === 'mug') this.sfx.ding();
    if (item.id === 'camera') { this.sfx.shutter(); item.fire(); }
    if (item.id === 'lamp') { this.sfx.click(); const on = item.want < 0.5; item.light(on ? 1 : 0); this.dayWant = on ? DUSK : 1; }
    best.poked = true;
    this.seq.run((function* () { yield* this.seq.tween(0.4, (k) => { const s = Math.exp(-k * 4) * Math.sin(k * 20) * 0.05; o.scale.set(1 - s, 1 + s, 1 - s); }); o.scale.setScalar(1); best.poked = false; }).call(this));
  }
  move(x, y) {
    const p = this.pointer;
    if (!p.down) return;
    const a = { x: p.x, y: p.y }, b = { x, y };
    p.x = x; p.y = y;
    p.speed = Math.min(1.4, p.speed + Math.hypot(b.x - a.x, b.y - a.y) / 70);
    if (this.phase !== 'play') return;
    const hits = this.pick(a, b, false, p.touch), now = new Set(hits);
    let n = 0;
    for (const o of hits) {
      if (p.over.has(o)) continue; // needs to leave and come back
      if (o.mode === 'done') { if (Math.random() < 0.25) this.sfx.crinkle(o.x / 13); continue; }
      if (this.cur.popper.press(o, { delay: n * 0.014 + Math.random() * 0.022 })) n++;
    }
    p.over = now;
  }
  up() {
    this.sfx.unlock(); // touch screens only count the release as a gesture
    this.pointer.down = false; this.pointer.over = null;
  }
  hover(x, y) { const on = this.phase === 'play' && this.pick({ x, y }, { x, y }, true, false).length > 0; this.stage.canvas.style.cursor = on ? 'pointer' : 'default'; }

  _onPop(b) {
    this.sfx.pop(this._size(b), b.x / 13);
    this.combo++; this.comboT = 0.55;
    if (this.combo % 15 === 0) { this.cur.popper.ripple(b); this.sfx.flutter(); } // a good run makes the sheet shiver
    if (navigator.vibrate && this.stage.coarse) { try { navigator.vibrate(8); } catch { /* not allowed */ } }
    if (this.cur.popper.left === 0) this._finish();
  }

  // ------------------------------------------------------------------ the story of one parcel

  slot(i) {
    return this.portrait
      ? [{ x: -8.3, z: -17.8, r: -0.25 }, { x: 7.0, z: -19.2, r: -0.16 }, { x: 0, z: 0, r: 0 }][i]
      : [{ x: -20.8, z: -5.4, r: -0.42 }, { x: 22.4, z: -6.8, r: -0.5 }, { x: 0, z: 0, r: 0 }][i];
  }
  /** Final line-up, left to right. */
  row(i) {
    return this.portrait
      ? [{ x: -7.4, z: 2.2, r: 0.12 }, { x: 5.4, z: 6.4, r: -0.2 }, { x: 1.6, z: -7.6, r: 0 }][i]
      : [{ x: -12.2, z: 1.2, r: 0.28 }, { x: 12.2, z: 0.6, r: -0.26 }, { x: 0.2, z: -3.4, r: 0 }][i];
  }

  /** Bring parcel i onto the mat; `now` skips the flight out of the box. */
  _enter(i, now) {
    this.index = i; this.dirty = true;
    const p = this._need(i), root = p.root;
    p.wrap.setFar(false);
    root.visible = true;
    const go = function* () {
      this.phase = now ? 'play' : 'enter';
      if (now) { this._stow(i + 1); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1); return; }
      const m = this.table.mouth, rig = this.stage.rig;
      this.sfx.slide();
      yield* this.seq.tween(0.55, (k) => {
        const e = ease.out(k);
        root.scale.setScalar(lerp(0.72, 0.84, e));
        root.position.set(m.x + 1.5 * e, lerp(3, 12.5, ease.io(k)), m.z + lerp(0, 6, e)); root.rotation.set(lerp(0.05, 0.26, e), lerp(this.table.boxTurn, 0.2, e), 0);
      });
      const a = root.position.clone();
      yield* this.seq.tween(0.62, (k) => {
        const e = ease.io(k);
        root.position.set(lerp(a.x, 0, e), lerp(a.y, 0, k * k) + Math.sin(k * Math.PI) * 2.2, lerp(a.z, 0, e));
        root.rotation.set(lerp(0.26, 0, e), lerp(0.2, 0, e), 0); root.scale.setScalar(lerp(0.84, 1, e)); rig.mix = 1 - ease.io(clamp(k * 1.1));
      });
      rig.mix = 0;
      this._stow(i + 1);
      this.sfx.thud(0.5); this.sfx.crinkle();
      this._bounceAll(p);
      this.phase = 'play';
    };
    this.seq.run(go.call(this));
  }
  _bounceAll(p) { this.jolt = 1; this.joltP = p; }

  _finish() {
    if (this.phase !== 'play') return;
    this.phase = 'peel';
    this.up(); this.stage.rig.reset();
    this.seq.run(this._story());
  }

  *_story() {
    const p = this.cur, { item, wrap, root } = p, { rig } = this.stage, T = (s, f) => this.seq.tween(s, f);
    yield 0.42;
    // lifted by one corner, rolls up, leaves over the top left
    this.sfx.rustle(1.9);
    const g = wrap.group;
    yield* T(1.25, (k) => { wrap.peel(lerp(0.02, 1, ease.io(k) * 0.75 + k * 0.25), [0.80, 0.60]); g.position.y = 2.0 * ease.in(clamp((k - 0.5) / 0.5)); });
    const y0 = g.position.y;
    this.seq.run((function* () { // the bundle keeps flying while the object already stands up
      yield* T(0.75, (k) => { const e = ease.in(k) * 0.75 + k * 0.25; g.position.set(-30 * e, y0 + 24 * e, -14 * e); g.rotation.set(-0.5 * e, 0.4 * e, 0.9 * e); });
      g.visible = false;
    }).call(this));

    this.phase = 'show';
    this._aim(item.shot, root.position, item.shot.az0);
    this.seq.run((function* () { yield* T(1.25, (k) => { rig.mix = ease.io5(k); }); }).call(this));
    yield 0.12;
    // hops upright
    const o = item.group, from = { x: o.position.x, y: o.position.y, z: o.position.z, t: item.packed.tilt };
    yield* T(0.52, (k) => {
      const e = ease.io(k);
      o.rotation.set(lerp(-Math.PI / 2 + item.packed.pitch, 0, ease.io(clamp(k * 1.15))), lerp(from.t, item.face, e), 0);
      o.position.set(lerp(from.x, 0, e), lerp(from.y, 0, e) + Math.sin(k * Math.PI) * 5.2, lerp(from.z, 0, e));
    });
    this.sfx.thud(0.6);
    item.start();
    this.seq.run((function* () { yield* T(0.55, (k) => { const s = Math.exp(-k * 5) * Math.cos(k * 19); o.scale.set(1 + 0.07 * s, 1 - 0.11 * s, 1 + 0.07 * s); }); o.scale.setScalar(1); }).call(this));
    this.skip = false;
    this.seq.run((function* () { yield* T(3.4, (k) => { if (this.phase === 'show') this._aim(item.shot, root.position, lerp(item.shot.az0, item.shot.az1, ease.io(k))); }); }).call(this));
    yield 0.35;
    if (item.id === 'mug') this.sfx.ding();
    if (item.id === 'camera') { yield 0.35; this.sfx.shutter(); item.fire(); }
    if (item.id === 'lamp') { this.sfx.click(); yield 0.06; item.light(1); this.dayWant = DUSK; }
    yield 0.35;
    this.sfx.chord(this.index === 2 ? [523.25, 698.46, 880] : this.index ? [493.88, 622.25, 739.99] : [440, 554.37, 659.25]);
    for (let t = item.id === 'camera' ? 1.95 : 2.3; t > 0 && !this.skip; t -= this.seq.dt) yield; // a tap moves on

    if (this.index < 2) {
      this.phase = 'next';
      const s = this.slot(this.index);
      const c = rig.shot, f = { t: c.target.clone(), az: c.az, el: c.el, d: c.dist }, P = this.portrait, to = new THREE.Vector3(0, 2, P ? -13 : -13.5);
      this.seq.run((function* () { yield* T(0.95, (k) => { const e = ease.io(k); c.target.lerpVectors(f.t, to, e); c.az = lerp(f.az, 0, e); c.el = lerp(f.el, 0.86, e); c.dist = lerp(f.d, P ? 84 : 60, e); }); }).call(this));
      yield* this._carry(p, s, 0.85);
      p.parked = true;
      wrap.dispose(); p.gone = true;
      this._enter(this.index + 1, false);
    } else {
      this.phase = 'lineup';
      const moves = this.parcels.map((q, i) => this._carry(q, this.row(i), 0.9, i * 0.12));
      for (const m of moves) this.seq.run(m);
      this._lineShot(rig, true);
      yield 1.25;
      wrap.dispose(); p.gone = p.parked = true;
      this._celebrate();
    }
  }

  *_carry(p, s, sec, delay = 0) {
    if (delay) yield delay;
    const r = p.root, a = r.position.clone(), r0 = r.rotation.y;
    this.sfx.slide();
    yield* this.seq.tween(sec, (k) => { const e = ease.io(k); r.position.set(lerp(a.x, s.x, e), Math.sin(k * Math.PI) * 3.4, lerp(a.z, s.z, e)); r.rotation.y = lerp(r0, s.r, e); });
    r.position.y = 0;
    this.sfx.thud(0.35);
  }

  _aim(s, at, az) { const r = this.stage.rig.shot, k = this.portrait ? 1.42 : 1; r.target.set(at.x, at.y + s.y, at.z); r.az = az; r.el = s.el; r.dist = s.dist * k; }
  _lineShot(rig, glide) {
    const from = { t: rig.shot.target.clone(), az: rig.shot.az, el: rig.shot.el, d: rig.shot.dist }, P = this.portrait;
    const to = { t: new THREE.Vector3(0, P ? 6.0 : 6.6, P ? -2 : -1), az: P ? 0.02 : 0.10, el: P ? 0.62 : 0.46, d: P ? 88 : 60 };
    const set = (e) => { rig.shot.target.lerpVectors(from.t, to.t, e); rig.shot.az = lerp(from.az, to.az, e); rig.shot.el = lerp(from.el, to.el, e); rig.shot.dist = lerp(from.d, to.d, e); };
    if (!glide) { set(1); rig.mix = 1; return; }
    this.seq.run((function* () { yield* this.seq.tween(1.5, (k) => set(ease.io(k))); }).call(this));
  }

  _celebrate() {
    this.phase = 'done';
    this.stage.rig.reset(); this.stage.rig.free = 1;
    this.ui.toast('都拆完了', '按「重来」换一批新的');
    this.sfx.chord([392, 523.25, 659.25, 783.99, 1046.5], 0.12, 0.14);
    this.parcels.forEach((p, i) => this.seq.run((function* () {
      yield 0.15 + i * 0.14;
      const o = p.item.group;
      yield* this.seq.tween(0.5, (k) => { o.position.y = Math.sin(k * Math.PI) * 2.6; const s = Math.sin(k * Math.PI * 2) * 0.05; o.scale.set(1 - s, 1 + s, 1 - s); });
      o.position.y = 0; o.scale.setScalar(1); this.sfx.thud(0.25);
      if (p.item.id === 'camera') { this.sfx.shutter(); p.item.fire(); }
      if (p.item.id === 'mug') this.sfx.ding();
    }).call(this)));
  }

  // ------------------------------------------------------------------ per step

  update(dt) {
    this.seq.update(dt);
    for (const p of this.parcels) p.item?.update(dt);
    const p = this.cur;
    if (this.phase === 'play' || this.phase === 'peel') p.popper.update(dt);
    if (this.jolt > 0) { // the whole sheet settles after landing
      this.jolt = Math.max(0, this.jolt - dt * 2.6);
      const s = Math.sin(this.jolt * 22) * this.jolt * this.jolt * 0.05;
      this.joltP.root.scale.set(1 + s * 0.4, 1 - s, 1 + s * 0.4);
      if (this.jolt === 0) this.joltP.root.scale.setScalar(1);
    }
    for (const q of this.parcels) if (q.ready && !q.gone && q.root.visible) q.wrap.groundShade();
    this.day += (this.dayWant - this.day) * (1 - Math.exp(-dt * 3.2));
    // nobody has touched anything yet: one bubble keeps asking for it
    if (this.phase === 'play' && p.popper.popped === 0 && !this.pointer.down) { this.idle = (this.idle ?? 0) + dt; p.popper.invite(this.idle > 1.2 ? (this.idle - 1.2) % 1.7 / 0.9 : 0); }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.pointer.speed *= Math.exp(-dt * 11);
    if (this.note) { this.note.t -= dt; if (this.note.t <= 0) this.note = null; }
  }

  /** Once per drawn frame: UI, lights, focus. */
  present() {
    const { ui, stage } = this, p = this.cur, left = p.popper.left, total = p.popper.total;
    if (!p.gone) p.popper.commit();
    const w = this.pointer;
    // build the next parcels between strokes, one slice per frame
    if (!w.down) { const q = this.parcels.find((x) => x.job); if (q) q.job.next(); else this._settle(); }
    this.sfx.rub(w.down && this.phase === 'play' ? Math.max(0, w.speed - 0.06) : 0);
    ui.combo(this.combo);
    ui.meter(this.phase === 'done' || this.phase === 'lineup' ? '3 件都拆好了' : this.phase === 'play' || this.phase === 'enter' ? `第 ${this.index + 1} 件 · 还剩 ${left} 个` : `第 ${this.index + 1} 件 · 拆开了`);
    ui.progress((this.index + (total - left) / total) / 3);
    ui.hint(this._hint(left, total));

    const d = this.day;
    stage.sun.intensity = 3.9 * d * d; stage.fill.intensity = 0.12 + 1.15 * d * d + (this.parcels[1].item?.light ?? 0) * 1.6; stage.scene.environmentIntensity = 0.78 * lerp(0.2, 1, d);
    optics.uDay.value = lerp(0.2, 1, d) + (this.parcels[1].item?.light ?? 0) * 0.9;
    const L = stage.lampLight, S = stage.lampCone, cam = this.parcels[1].item, lamp = this.parcels[2].item;
    S.intensity = 0;
    if (lamp?.on > 0.002) {
      lamp.group.localToWorld(S.position.copy(lamp.bulb)); S.target.position.set(S.position.x, 0, S.position.z); S.intensity = lamp.on * 150;
      L.position.copy(S.position).setY(S.position.y + 2.5); L.color.set(0xff8a44); L.intensity = lamp.on * 60; // what glows through the cap
    } else if (cam?.light > 0.002) { cam.group.localToWorld(L.position.set(3.85, 6.6, 7)); L.color.set(0xffffff); L.intensity = cam.light * 2600; } else L.intensity = 0;

    stage.moving = this.dirty || this.seq.busy || this.jolt > 0 || this.phase === 'peel';
    this.dirty = false;
    if (!(lamp?.on > 0.002)) { S.position.set(0, -50, 0); S.target.position.set(0, -80, 0); }
    const r = stage.rig, f = stage.post.focus, m = r.mix;
    f.dist = r.pose.dist; f.band = lerp(4.6, 3.4, m); f.range = lerp(13, 30, m); f.max = 1;
  }
  _hint(left, total) {
    const touch = this.stage.coarse;
    if (this.phase === 'done') return '点点它们看';
    if (this.phase === 'lineup' || this.phase === 'next') return '';
    if (this.phase === 'enter') return '下一个包裹';
    if (this.phase === 'peel') return '揭开看看';
    if (this.phase === 'show') return this.cur.item.t < 0 ? '揭开看看' : `是${this.cur.item.name}`;
    if (this.note) return this.note.text;
    if (this.cur.popper.few) return '还有几个漏网的';
    if (left < total * 0.55 && left > total * 0.3) return '猜到是什么了吗';
    return touch ? '点一下，或者按住划过去' : '点一下破一个 · 按住划过去破一串';
  }

  // ------------------------------------------------------------------ debug hooks

  /** Put parcel i on the mat with a share of its bubbles burst, earlier items parked. frac 1 leaves none. */
  jump(i, frac = 0) {
    if (this.phase !== 'play' || this.index > i || this.parcels.some((p) => p.gone) || this.cur.popper.popped) { this.round--; this.reset(); }
    this.needAll();
    for (let q = 0; q < i; q++) this._park(this.parcels[q], this.slot(q));
    this.seq.clear();
    this._enter(i, true);
    const p = this.parcels[i], R = new Rand(5 + i);
    // a believable order: sweeps from the front left, with gaps
    const order = p.wrap.bubbles.slice().sort((a, b) => (a.x * 0.7 - a.z + R.float(-3, 3)) - (b.x * 0.7 - b.z + R.float(-3, 3)));
    const n = Math.min(order.length, Math.round(order.length * clamp(frac)));
    for (let q = 0; q < n; q++) p.popper.burstNow(order[q]);
    p.wrap.flush();
    if (p.popper.left === 0) this._finish();
  }
  _park(p, s) {
    this.dirty = true;
    const o = p.item.group;
    p.root.visible = true; p.root.scale.setScalar(1); p.root.position.set(s.x, 0, s.z); p.root.rotation.set(0, s.r, 0);
    o.rotation.set(0, p.item.face, 0); o.position.set(0, 0, 0); o.scale.setScalar(1);
    if (p.item.t < 0) p.item.start();
    for (let i = 0; i < 120; i++) p.item.update(1 / 60);
    for (const b of p.wrap.bubbles) p.popper.burstNow(b);
    if (!p.gone) { p.wrap.dispose(); p.gone = true; }
    p.parked = true;
  }
  /** 0..1 over the whole session; 1 is the finished line-up. */
  demo(k) {
    k = clamp(k);
    if (k >= 1) return this.gallery();
    const t = k * 3, i = Math.min(2, Math.floor(t + 1e-6));
    this.jump(i, t - i);
  }
  gallery() {
    this.round--; this.reset(); this.needAll(); this.seq.clear();
    this.parcels.forEach((p, i) => this._park(p, this.row(i)));
    this.index = 2; this.parcels[2].item.light(1);
    for (let i = 0; i < 120; i++) this.parcels[2].item.update(1 / 60);
    this.day = this.dayWant = DUSK;
    this._lineShot(this.stage.rig, false);
    this._celebrate();
  }
  /** One finished item alone in front of the camera: 'mug' | 'camera' | 'lamp'. */
  showcase(id, az = null, zoom = 1) {
    this.round--; this.reset(); this.needAll(); this.seq.clear();
    const i = this.parcels.findIndex((p) => p.item.id === id), p = this.parcels[i];
    this.parcels.forEach((q) => { q.root.visible = false; q.root.scale.setScalar(1); });
    this._park(p, { x: 0, z: 0, r: 0 });
    this.index = i; this.phase = 'show';
    this._aim(p.item.shot, p.root.position, az ?? (p.item.shot.az0 + p.item.shot.az1) / 2);
    this.stage.rig.shot.dist *= zoom;
    this.stage.rig.mix = 1;
    if (id === 'lamp') { p.item.light(1); this.day = this.dayWant = DUSK; for (let q = 0; q < 120; q++) p.item.update(1 / 60); }
  }
  state() {
    const p = this.cur;
    return {
      phase: this.phase, parcel: this.index, item: p.item.id, total: p.popper.total, left: p.popper.left,
      progress: (this.index + p.popper.popped / p.popper.total) / 3, combo: this.combo, round: this.round,
      stubborn: p.popper.stubbornHits, chains: p.popper.chains, day: +this.day.toFixed(3), busy: p.popper.busy.size,
      pointer: this.pointer.down,
    };
  }
}
