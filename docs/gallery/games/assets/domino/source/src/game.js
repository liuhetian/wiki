import * as THREE from 'three';
import { C, D } from './palette.js';
import { Builder, turned, ball } from './geo.js';
import { createChalkMaterial } from './materials.js';
import { Dominoes, ST, TAU } from './dominoes.js';
import { Layer } from './layer.js';
import { Segment } from './segment.js';
import { Followers } from './followers.js';
import { Effects } from './particles.js';
import { Refusal } from './refuse.js';
import { boxObb, rayObb } from './obb.js';
import { Tweens, ease } from './tween.js';
import { Rig } from './rig.js';
import { Shots } from './camera.js';
import { DOLLS } from './dolls.js';

const SEED = 5;
const MECH_LINES = { bell: '木钟敲响了', train: '小火车出发了', windmill: '风车转起来了', xylo: '小球跳下木琴台阶', marble: '木球滚下来了', flag: '小旗升起来了' };
const NO = { // why nothing can stand there, said beside the pointer
  lane: '这条道留给木偶和小火车', far: '太远啦，够不着', side: '摆到外面去啦', mech: '机关这儿不能摆', obstacle: '这里被挡住了', doll: '嘘，它还在睡',
  crate: '这是下一盒骨牌', pad: '这里放骨牌盒', full: '骨牌用完了，撤回几块', tight: '这里挤不下一块',
};
const WINDUP = 0.46; // the peg swings round behind the first domino and nudges it

/**
 * The story loop: lay → run (→ broken → run) → mech → wake → travel → lay …
 * `update(dt)` advances everything without drawing, so it can be fast-forwarded.
 */
export class Game {
  constructor(stage, sfx, ui) {
    Object.assign(this, { stage, sfx, ui });
    this.scene = stage.scene;
    this.fx = new Effects(this.scene);
    this.no = new Refusal(this.scene);
    this.tw = new Tweens();
    this.chalk = createChalkMaterial();
    this.dom = new Dominoes(this.scene, {
      onLand: (d, late) => { sfx.timed(late + this.left, () => sfx.tock()); this.buzz(5); },
      onTopple: (d, k, w, late) => { sfx.timed(late + this.left, () => sfx.topple(w.side ? k + 5 : k)); this.toppled++; },
      onFlat: () => sfx.knock(0.8, 0.22),
      onStuck: (d, w) => this.onStuck(d, w),
      onPlate: (w) => this.onPlate(w),
    }, stage.quality === 'high');
    this.layer = new Layer(this.dom);
    this.layer.onPut = (d) => { for (const s of this.segs.values()) if (s.makeWay(d.x, d.z)) this.sfx.pop(0.8); };
    this.followers = new Followers(this.scene, stage.wood, sfx);
    this.rig = new Rig(stage.camera);
    this.shots = new Shots(stage.camera, this.dom);
    this.ctx = { scene: this.scene, mat: stage.wood, chalk: this.chalk, sfx, fx: this.fx, seed: SEED };
    this.segs = new Map();
    this.buildMarker();
    this.front = new THREE.Vector3();
    this.left = 0;
    this.held = null; // pointer in play: { x, y, sx, sy, moved, t, touch }
    this.reset();
  }

  // ------------------------------------------------------------------ set-up
  buildMarker() {
    const b = new Builder();
    b.add(turned([[0, -0.62], [0.06, -0.6], [0.46, 0.1], [0.46, 0.2], [0.4, 0.26], [0, 0.26]], 26), C.red);
    b.add(turned([[0, 0.24], [0.22, 0.24], [0.22, 0.62], [0.17, 0.68], [0, 0.68]], 20), C.white);
    b.add(ball(0.16, 14, 10), C.yellow, { pos: [0, 0.8, 0] });
    this.marker = new THREE.Mesh(b.build(), this.stage.wood);
    this.marker.castShadow = true;
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.pulse = 0;
  }

  ensure(i, override) {
    if (!this.segs.has(i)) this.segs.set(i, new Segment(this.ctx, i, override));
    return this.segs.get(i);
  }

  reset(at = 0, override) {
    this.tw.clear();
    this.dom.clear();
    this.followers.clear();
    this.fx.clear();
    this.sfx.roll(0);
    for (const s of this.segs.values()) s.dispose();
    this.segs.clear();
    this.toppled = 0;
    this.awake = at;
    this.time = 0;
    this.wave = null;
    this.stuck = null;
    this.held = this.early = this.word = null;
    this.no.clear();
    this.handed = false;
    this.poke = null;
    this.marker.quaternion.identity();
    this.notes = 0;
    this.layer.order = 0;
    this.layer.nextBorn = 0;
    this.rig.user = { az: 0, el: 0, zoom: 1 };
    this.enter(at, override);
    this.rig.snap(this.goal());
  }

  /** Make stretch i the current one. */
  enter(i, override) {
    this.index = i;
    if (override) this.ensure(i, override);
    this.seg = this.ensure(i);
    this.seg.adopt(this.segs.get(i - 1));
    // the next crate starts out beside the doll that is still asleep here
    const next = this.ensure(i + 1);
    next.crate.position.copy(this.seg.nextCrate);
    next.crate.rotation.y = 0.5;
    for (const [k, s] of this.segs) if (k < i - 1 || k > i + 1) { this.dom.releaseSegment(k); s.dispose(); this.segs.delete(k); }
    this.dom.statics = this.seg.statics;
    this.rig.avoid = this.seg.solids;
    this.dom.plate = this.seg.machine.plate;
    this.layer.bind(this.seg);
    this.followers.x0 = this.seg.x0;
    this.followers.frontX = null;
    this.pan = { x: 0, z: 0 };
    this.ready = null;
    this.wave = null;
    this.stuck = null;
    this.idle = 0;
    this.go('lay');
    const e = this.early;
    this.early = null;
    if (e) this.down(e.x, e.y, e.touch); // already pressing when the new stretch came into view
  }

  go(state) { this.state = state; this.t = 0; this.rig.relax = state !== 'lay' && state !== 'broken'; }

  // ------------------------------------------------------------------ chain bookkeeping
  /** Trace from a domino both ways and keep the direction that gets somewhere. */
  planFrom(d) {
    if (d.st === ST.STUCK) return this.dom.trace(d, d.sign);
    const a = this.dom.trace(d, 1), b = this.dom.trace(d, -1);
    if (a.end !== b.end) return a.end === 'plate' ? a : b;
    return b.chain.length > a.chain.length ? b : a;
  }

  /** Is there a complete line, and which domino starts it? */
  inspect() {
    this.ready = this.tail = null;
    if (this.state === 'broken') {
      const p = this.dom.trace(this.stuck, this.stuck.sign);
      if (p.end === 'plate') this.ready = { d: this.stuck, plan: p };
      else if (p.chain.length > 1) this.ready = { d: this.stuck, plan: p, partial: true };
      return;
    }
    // every line can be entered from either end: collect the ends, trace from each, keep the longest
    // one that reaches the paddle
    const all = this.dom.standing(this.seg.index);
    if (!all.length) return;
    const tried = new Set();
    let best = null;
    const consider = (d, sign) => {
      const id = `${d.i}:${sign}`;
      if (tried.has(id)) return null;
      tried.add(id);
      const p = this.dom.trace(d, sign);
      if (p.end === 'plate' && (!best || p.chain.length > best.plan.chain.length)) best = { d, plan: p };
      return p.chain[p.chain.length - 1];
    };
    for (const s of this.layer.strokes) {
      for (const d of [s.list.find((q) => q.st === ST.STAND), s.list[s.list.length - 1]]) {
        if (!d || d.st !== ST.STAND) continue;
        for (const sign of [1, -1]) { const e = consider(d, sign); if (e) consider(e.d, -e.sign); }
      }
    }
    if (!best) return;
    // a short tail at the paddle is not a finished line: the rest of what was laid should be in it
    if (best.plan.chain.length >= all.length * 0.8) { this.ready = best; return; }
    // where the rest of the line stops short of it
    const own = new Set(best.plan.chain.map((c) => c.d));
    let near = null, bd = Infinity;
    for (const d of all) { if (own.has(d)) continue; const q = Math.hypot(d.x - best.d.x, d.z - best.d.z); if (q < bd) { bd = q; near = d; } }
    this.tail = { ...best, gap: new THREE.Vector3((near.x + best.d.x) / 2, 0.04, (near.z + best.d.z) / 2) };
  }

  // ------------------------------------------------------------------ actions
  push(d, plan = this.planFrom(d)) {
    if (this.state !== 'lay' && this.state !== 'broken') return;
    this.layer.stroke = this.layer.tip = null;
    const resumed = d === this.stuck;
    const wait = Math.max(0, this.layer.nextBorn - this.dom.time + 0.2); // let the last blocks land
    this.wave = this.dom.launch(plan, { delay: WINDUP + (wait > 0.25 ? wait : 0), note: resumed ? this.notes ?? 0 : 0 });
    this.shots.plan(this.wave, this.seg);
    this.poke = { d, sign: plan.chain[0].sign, t: -(wait > 0.25 ? wait : 0) };
    this.stuck = null;
    this.ready = null;
    this.held = null;
    this.go('run');
  }

  auto() {
    const { layer, dom } = this;
    if (this.state === 'lay') {
      if (layer.stroke) return;
      this.inspect();
      if (this.ready) { this.nudge = 1; return; }
      // carry on from what the player laid; if its end is boxed in, take back a few and try again
      for (const back of [0, 4, 6, 10, 14]) {
        const line = this.frontier();
        if (!line && back) break;
        if (line && back >= line.length) break;
        if (back) for (const d of line.splice(-back)) dom.pop(d, Math.random() * 0.1);
        if (!layer.auto(line?.[line.length - 1] ?? null, !back)) continue;
        this.inspect();
        this.idle = 0;
        if (this.ready || layer.full) return;
      }
      // something the player built is in the way: clear it and lay a fresh line
      this.sweep(dom.standing(this.seg.index));
      layer.auto(null);
    } else if (this.state === 'broken') {
      if (this.ready && !this.ready.partial) { this.nudge = 1; return; }
      if (this.repair()) return;
      // no way through from here: sweep up and start this stretch again
      this.sweep(dom.live.filter((d) => d.seg === this.seg.index));
      this.stuck = null;
      this.go('lay');
      layer.auto(null);
    }
  }

  sweep(list) {
    for (const d of list) this.dom.pop(d, Math.random() * 0.2);
    this.layer.strokes = [];
    this.ready = this.tail = null;
  }

  /** The line that starts at the pad, in order, if the player has laid one; headings point along it. */
  frontier() {
    const l = this.layer.strokes.flatMap((s) => s.list).filter((d) => d.st === ST.STAND);
    if (!l.length) return null;
    return this.planFrom(l[0]).chain.map((c) => { c.d.h = c.sign > 0 ? c.d.yaw : c.d.yaw + Math.PI; return c.d; });
  }

  /** Fill the gap in front of the rocking domino; true once the chain from it reaches the paddle. */
  repair() {
    const { dom, layer } = this;
    const good = () => dom.trace(this.stuck, this.stuck.sign).end === 'plate';
    const end = () => {
      const c = dom.trace(this.stuck, this.stuck.sign).chain, e = c[c.length - 1];
      e.d.h = e.sign > 0 ? e.d.yaw : e.d.yaw + Math.PI;
      return { tip: e.d, mine: new Set(c.map((q) => q.d)) };
    };
    // first choice: the nearest standing line that already reaches the paddle
    let { tip, mine } = end();
    const starts = dom.standing(this.seg.index).filter((d) => !mine.has(d) && layer.isStart(d) && dom.trace(d, d.sign).end === 'plate')
      .sort((a, b) => Math.hypot(a.x - tip.x, a.z - tip.z) - Math.hypot(b.x - tip.x, b.z - tip.z));
    for (const s of starts.slice(0, 3)) if (layer.bridge(tip, s)) { if (good()) return true; ({ tip, mine } = end()); }
    // second: follow the dashed route from here; third: the same with everything else put away, and then
    // from the rocking domino itself
    if (layer.auto(tip, true) && good()) return true;
    ({ tip, mine } = end());
    this.sweep(dom.standing(this.seg.index).filter((d) => !mine.has(d)));
    if (layer.auto(tip) && good()) return true;
    this.sweep(dom.standing(this.seg.index).filter((d) => d !== this.stuck));
    return layer.auto(this.stuck) && good();
  }

  undo() {
    if (this.state !== 'lay' && this.state !== 'broken') return;
    if (this.layer.undo()) { this.sfx.pop(0.8); this.ready = null; }
  }

  // ------------------------------------------------------------------ chain events
  onStuck(d, w) {
    if (w !== this.wave || this.state !== 'run') return;
    this.stuck = d;
    this.notes = w.note + w.i;
    d.h = d.sign > 0 ? d.yaw : d.yaw + Math.PI;
    this.sfx.hollow();
    this.pan = { x: 0, z: 0 };
    this.go('broken');
    this.inspect();
  }

  onPlate() {
    if (this.state === 'mech' || this.state === 'wake' || this.state === 'travel') return;
    const { machine, dollActor } = this.seg;
    if (this.seg.mech === 'train' && dollActor.key === 'driver') machine.stopAt = this.seg.x0 + D.L + 1.5;
    this.stuck = null;
    machine.start();
    this.rig.kick(0.16);
    this.buzz(22);
    this.go('mech');
  }

  wakeDoll() {
    const doll = this.seg.dollActor;
    doll.set('wake');
    this.sfx.wake();
    this.awake++;
    if (doll.key === 'duck') this.tw.after(this, 0.9, () => this.sfx.quack());
    if (doll.key === 'robot') this.tw.after(this, 0.8, () => this.sfx.ratchet());
    this.fx.ring([doll.object.position.x, 0.04, doll.object.position.z], 3.4, { flat: true });
    this.go('wake');
  }

  /** The woken doll pushes the new crate to the next pad, waves, and joins the others. */
  handOver() {
    const seg = this.seg, doll = seg.dollActor, next = this.ensure(this.index + 1);
    seg.dollActor = null;
    const from = seg.nextCrate.clone(), to = next.crateHome.clone();
    const bye = this.followers.add(doll);
    if (bye) { // the oldest friend stays here and waves
      bye.doll.look = null;
      bye.doll.goal = null;
      if (bye.train) { bye.doll.set('wave'); this.tw.to(seg, 0.5, (k) => { bye.doll.object.rotation.y = -1.35 * k; }); // turns round in the wagon
        seg.stay.push({ update: (dt) => bye.doll.update(dt), dispose: () => this.followers.free(bye) }); } else { bye.doll.set('wave'); bye.doll.face(bye.doll.object.position.x + 2, 8); seg.stay.push({ update: (dt) => { if (bye.doll.mode !== 'wave') bye.doll.set('wave'); bye.doll.update(dt); }, dispose: () => this.followers.free(bye) }); }
    }
    const f = this.followers.list[this.followers.list.length - 1];
    f.busy = true;
    // dominoes left beside the contraption hop off before the crate comes through
    for (const d of [...this.dom.live]) if (d.x > seg.machine.x + 0.4 || Math.hypot(d.x - from.x, d.z - from.z) < 3.4) this.dom.pop(d, Math.random() * 0.35);
    // straight to the pad, or first past the contraption when the crate starts on its left
    const M = seg.machine, pts = [from.clone().setY(0)];
    if (M.box.x < 4) pts.push(new THREE.Vector3(M.x + 9.8, 0, M.z + 3.2));
    pts.push(to.clone().setY(0));
    const legs = pts.slice(1).map((p, i) => p.distanceTo(pts[i])), len = legs.reduce((x, y) => x + y, 0);
    const along = (d) => { let i = 0; while (i < legs.length - 1 && d > legs[i]) d -= legs[i++]; const p = pts[i], q = pts[i + 1], u = d / legs[i]; return { x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, yaw: Math.atan2(q.x - p.x, q.z - p.z) }; };
    const o = doll.object, start = o.position.clone(), first = along(0);
    const back = new THREE.Vector3(from.x - Math.sin(first.yaw) * 1.75, 0, from.z - Math.cos(first.yaw) * 1.75);
    let yaw = first.yaw;
    // step round behind the crate, then push it all the way
    doll.set('go');
    this.tw.to(seg, 0.45, (k) => { o.position.lerpVectors(start, back, k); o.position.y = 0; }, { done: () => {
      this.tw.to(seg, 2.1, (k) => {
        const p = along(len * k), turn = Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw));
        yaw += turn * 0.16; // swings round the corner instead of snapping
        next.crate.position.set(p.x, k > 0.93 ? 0.18 : 0.02, p.z);
        next.crate.rotation.y = yaw + (Math.PI / 2 - yaw) * Math.max(0, k * 4 - 3);
        o.position.set(p.x - Math.sin(yaw) * 1.75, 0, p.z - Math.cos(yaw) * 1.75);
        o.rotation.y = yaw;
        doll.phase += 0.035; doll.pushing = true;
      }, { done: () => {
        this.sfx.knock(0.8, 0.5);
        doll.pushing = false;
        doll.set('wave');
        doll.face(o.position.x - (this.shots.tall ? 6 : 1), this.shots.tall ? o.position.z : 12);
        this.tw.after(seg, 1.3, () => { f.busy = false; if (doll.key === 'driver') this.boardTrain(doll, seg); else doll.set('idle'); });
      } });
    } });
    next.crate.position.copy(from);
  }

  boardTrain(doll, seg) {
    const f = this.followers.list.find((q) => q.doll === doll);
    if (!f) return;
    f.busy = true;
    const t = seg.mech === 'train' && seg.machine.train ? seg.machine.release() : this.followers.spawnTrain(this.seg.x0 - 34);
    const s = this.seg.x0 + 3.5;
    const hop = () => {
      const o = doll.object, a = o.position.clone();
      doll.set('idle');
      this.tw.to('board', 0.75, (k) => {
        t.seat.updateWorldMatrix(true, false);
        const b = t.seat.localToWorld(new THREE.Vector3(0, 0.72, 0));
        o.position.lerpVectors(a, b, k); o.position.y += Math.sin(k * Math.PI) * 2.4;
        o.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      }, { ease: ease.linear, done: () => { f.busy = false; this.followers.board(doll, t); this.sfx.toot(); } });
    };
    if (t.s < s - 1) { this.sfx.toot(); const s0 = t.s; this.tw.to('board', 1.8, (k) => t.place(s0 + (s - s0) * k), { ease: ease.out, done: hop }); } else hop();
  }

  // ------------------------------------------------------------------ pointer
  /** Floor point under a screen position, climbing onto steps and bridges. */
  floorAt(px, py) {
    const { camera, canvas } = this.stage;
    const r = canvas.getBoundingClientRect();
    _ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    // highest surface first: the top of a step hides the floor behind it
    let p = null;
    for (const y of this.seg.levels) {
      _plane.constant = -y;
      p = _ray.ray.intersectPlane(_plane, _hit);
      if (!p) return null;
      if (this.seg.ground(p.x, p.z) === y) break;
    }
    return { x: p.x, z: p.z };
  }

  /** The following doll under a screen position. */
  friend(px, py) {
    return this.followers.list.map((f) => f.doll).find((doll) => {
      doll.object.getWorldPosition(_hit); _hit.y += 1.4;
      const s = this.toScreen(_hit);
      return Math.hypot(s.x - px, s.y - py) <= 34;
    });
  }
  /** Tap one of the dolls: it jumps and answers. */
  greet(px, py) {
    const doll = this.friend(px, py);
    if (!doll) return false;
    doll.poke();
    if (doll.key === 'duck') this.sfx.quack(); else if (doll.key === 'robot') this.sfx.ratchet(); else if (doll.key === 'driver') this.sfx.toot(); else this.sfx.pop(doll.key === 'horse' ? 0.7 : 1.3);
    return true;
  }

  /**
   * What keeps a domino away from the spot under the pointer (a key of NO), or null. p: the floor there.
   * `this.spot` is left at the point that was touched: on the thing in the way, or on the floor.
   */
  blockedAt(px, py, p) {
    this.spot = null;
    if (!p) return 'far';
    const o = this.stage.camera.position, y = this.seg.ground(p.x, p.z);
    _v.set(p.x - o.x, y - o.y, p.z - o.z);
    let tag = null, near = 0.999;
    for (const s of this.seg.solids) { // things standing between the eye and the floor
      if (s.stand || s.open || s.tag === 'pad') continue;
      s.box ??= s.kind === 'disc' ? boxObb(s.x, s.z, s.r * 0.86, s.r * 0.86, 0, s.y0, s.y1) : boxObb(s.x, s.z, s.hx, s.hz, s.yaw ?? 0, s.y0, s.y1);
      const t = rayObb(s.box, o, _v);
      if (t < near) { near = t; tag = s.tag; }
    }
    this.spot = tag ? { x: o.x + _v.x * near, y: o.y + _v.y * near, z: o.z + _v.z * near } : { x: p.x, y, z: Math.max(D.WALL + 1, p.z) };
    return tag ?? this.seg.outside(p.x, p.z) ?? this.layer.taken(p.x, p.z);
  }

  /** Say no at once, in the picture, in words and in sound. */
  refuse(why, px, py) {
    const { rig, stage } = this, touch = !!this.held?.touch;
    const unit = innerHeight / (2 * Math.tan((stage.camera.fov * Math.PI) / 360) * rig.dist); // pixels per world unit
    this.no.show(this.spot, rig.pose.az + rig.user.az + 0.5, Math.min(touch ? 3.4 : 2.2, Math.max(1.2, (touch ? 84 : 54) / (2 * unit)))); // tall enough to see beside a cursor or a fingertip
    this.word = { text: NO[why], x: px, y: py, touch, until: this.time + 1.5 };
    this.sfx.thud();
    this.buzz(9);
  }

  /** Standing domino under the finger. The one the game is asking for gets a much larger target. */
  pick(px, py, touch) {
    const want = this.ready?.d ?? this.stuck;
    let best = null, bd = touch ? 34 : 22;
    for (const d of this.dom.standing(this.seg.index)) {
      for (const y of [0.6, 1.5]) {
        _hit.set(d.x, d.y + y, d.z);
        const s = this.toScreen(_hit), dist = Math.hypot(s.x - px, s.y - py) - (d === want ? 26 : 0);
        if (dist < bd) { bd = dist; best = d; }
      }
    }
    if (want && this.marker.visible) { const s = this.toScreen(_hit.copy(this.marker.position)); if (Math.hypot(s.x - px, s.y - py) < (touch ? 46 : 36)) return want; }
    return best;
  }
  toScreen(v) {
    const r = this.stage.canvas.getBoundingClientRect();
    _v.copy(v).project(this.stage.camera);
    return { x: r.left + ((_v.x + 1) / 2) * r.width, y: r.top + ((1 - _v.y) / 2) * r.height };
  }

  down(x, y, touch) {
    if (this.state === 'travel') { this.early = { x, y, touch }; return; }
    if (this.state !== 'lay' && this.state !== 'broken') return;
    const h = this.held = { x, y, sx: x, sy: y, moved: false, began: false, touch, no: null, hit: this.pick(x, y, touch) };
    this.idle = 0;
    if (h.hit) return;
    const p = this.floorAt(x, y), s = this.seg.route.start;
    const fresh = this.state === 'lay' && !this.dom.standing(this.seg.index).length;
    // pressing on the chalk circle puts the first domino down at once
    if (p && fresh && Math.hypot(p.x - s.x, p.z - s.z) < 2.6) { this.layer.begin(p); this.layer.first(p); h.began = true; } else {
      const why = this.blockedAt(x, y, p);
      if (why && !(why === 'pad' && fresh)) { // a line can be dragged out of the crate
        h.no = why;
        if (!this.friend(x, y)) this.refuse(why, x, y);
        return;
      }
    }
    this.fx.ring([p.x, this.seg.ground(p.x, p.z) + 0.03, p.z], 1.5, { flat: true, dur: 0.45 });
  }
  move(x, y) {
    const h = this.held;
    if (this.early) { this.early.x = x; this.early.y = y; }
    if (!h) return;
    h.x = x; h.y = y;
    if (!h.moved && Math.hypot(x - h.sx, y - h.sy) > (h.touch ? 10 : 6)) {
      h.moved = true;
      const p = !h.began && this.floorAt(h.sx, h.sy);
      if (p) this.layer.begin(p);
    }
    if (h.moved) this.drag();
  }
  /** The line trails the finger by a couple of dominoes, so they land where they can be seen. */
  drag() {
    const h = this.held, { layer } = this, p = this.floorAt(h.x, h.y);
    if (p && !layer.stroke) layer.begin(p); // pressed above the floor, then came down to it
    if (p) layer.move(p, 0.9, this.reach());
    // the pointer is somewhere the line cannot follow
    const t = layer.tip, lag = t && p ? Math.hypot(t.x - p.x, t.z - p.z) : 99;
    const no = this.blockedAt(h.x, h.y, p), why = layer.done || lag < 2.4 ? null : layer.full ? 'full' : no;
    if (!why) { if (h.no) { this.no.drop(true); this.word = null; } } else if (why !== h.no) this.refuse(why, h.x, h.y);
    else { // keep it under the pointer
      this.no.move(this.spot);
      if (this.word) Object.assign(this.word, { x: h.x, y: h.y, until: this.time + 0.7 });
    }
    h.no = why;
  }
  /** How far the dashed route pulls: about a fingertip on screen. */
  reach() { return this.held?.touch ? Math.min(2.6, 1.0 + (44 * this.rig.dist * 0.536) / innerHeight) : 1.25; }
  up(x, y) {
    const h = this.held, reach = this.reach(), stroke = this.layer.stroke;
    this.held = this.early = null;
    this.no.drop();
    if (!h) return;
    if (this.word) this.word.until = Math.max(this.word.until, this.time + 0.7);
    const p = this.floorAt(h.moved ? x : h.sx, h.moved ? y : h.sy);
    if (!h.moved) {
      if (h.hit) { this.push(h.hit); return; }
      if (this.greet(h.sx, h.sy)) return;
      if (this.ready && !this.ready.partial && !h.began) { this.nudge = 1; if (!h.no) this.sfx.pop(0.9); return; } // all done: point at the domino to tap
      if (h.no || !p) return; // said so when it was pressed
      if (!h.began) this.layer.begin(p);
      const s = this.layer.stroke;
      this.layer.end(p, true);
      if (!s.list.length) this.tight(x, y, p);
    } else {
      if (p) this.layer.end(p, false, reach); else this.dropStroke();
      if (stroke && !stroke.list.length && !h.no) this.tight(x, y, p);
    }
    this.no.drop();
  }
  cancel() {
    this.held = this.early = this.word = null;
    this.no.drop(true);
    this.dropStroke();
  }
  /** The spot looked free, yet nothing fitted. */
  tight(x, y, p) { this.spot = p && { x: p.x, y: this.seg.ground(p.x, p.z), z: p.z }; this.refuse(this.layer.full ? 'full' : 'tight', x, y); }
  dropStroke() {
    this.layer.stroke = this.layer.tip = null;
    this.layer.strokes = this.layer.strokes.filter((s) => s.list.length);
  }

  /** Dragging near the edge of the screen slides the view along. */
  edgePan(dt) {
    const h = this.held;
    if (!h?.moved) return;
    const w = innerWidth, t = innerHeight, m = this.rig.user.zoom < 0.85 ? 0.15 : 0.05; // the whole stretch is in view unless zoomed in
    const ex = h.x < w * m ? h.x / (w * m) - 1 : h.x > w * (1 - m) ? 1 - (w - h.x) / (w * m) : 0;
    const ey = h.y < t * m ? h.y / (t * m) - 1 : h.y > t * (1 - m) ? 1 - (t - h.y) / (t * m) : 0;
    if (!ex && !ey) return;
    const az = this.rig.pose.az + this.rig.user.az, v = 11 * dt * Math.min(1, this.rig.dist / 40);
    const lim = this.state === 'broken' ? 16 : 9;
    this.pan.x = THREE.MathUtils.clamp(this.pan.x + (Math.cos(az) * ex + Math.sin(az) * ey) * v, -lim, lim);
    this.pan.z = THREE.MathUtils.clamp(this.pan.z + (-Math.sin(az) * ex + Math.cos(az) * ey) * v, -6, 6);
    this.drag();
  }

  key(code) {
    if (code === 'Space' || code === 'Enter') { if ((this.state === 'lay' || this.state === 'broken') && (this.ready || this.stuck)) this.push(this.ready?.d ?? this.stuck); return true; }
    if (code === 'KeyZ') { this.undo(); return true; }
    if (code === 'KeyA') { this.auto(); return true; }
    if (code === 'KeyR') { this.reset(); return true; }
    return false;
  }

  // ------------------------------------------------------------------ each step
  /** `left`: how much of the current video frame is still to be simulated after this step. */
  update(dt, left = 0) {
    this.left = left;
    this.time += dt;
    this.t += dt;
    this.tw.update(dt);
    this.edgePan(dt);
    this.dom.update(dt);
    if (this.layer.changed) { this.layer.changed = false; this.inspect(); this.idle = 0; this.seg.take(this.dom.live.filter((d) => d.seg === this.index && d.st !== ST.GONE).length); }
    for (const s of this.segs.values()) s.update(dt);
    this.followers.update(dt);
    this.fx.update(dt);
    this.no.update(dt);
    if (this.word && !(this.held && this.held.no) && this.time > this.word.until) this.word = null;
    this.story(dt);
    this.mark(dt);
    this.rig.update(dt, this.goal(), this.lag());
    if (this.state === 'run') { // the leash tightens over the first second, so leaving the overview stays one smooth move
      const limit = this.shots.tall ? 0.42 : 0.62, k = Math.min(1, this.t);
      this.rig.hold(_v.copy(this.front).setY(this.front.y + 1), 0.84 + (limit - 0.84) * k * k * (3 - 2 * k), dt);
    }
    const u = this.chalk.userData.u.uFade;
    u.value += ((this.state === 'lay' || this.state === 'broken' || this.state === 'travel' ? 1 : 0.1) - u.value) * (1 - Math.exp(-dt * 3));
  }

  story(dt) {
    const { seg } = this;
    if (this.state === 'run' || this.state === 'broken' || this.state === 'mech') {
      const w = this.wave;
      if (w) {
        const k = Math.min(this.dom.waveIndex(w), w.chain.length - 1);
        this.dom.frontAt(w, k, this.front);
        if (this.state !== 'broken') this.followers.frontX = this.front.x;
      }
      this.followers.look = this.front;
    } else if (this.state === 'lay') {
      // while laying, everyone watches the last domino that went down
      const l = this.dom.live, d = l[l.length - 1];
      this.followers.look = d && d.seg === this.index ? this.front.set(d.x, 0, d.z) : null;
      this.idle += dt;
    }
    if (this.state === 'mech') {
      this.followers.look = this.front.set(seg.machine.x + 4, 2, seg.machine.z);
      if (seg.machine.done && this.t > 1) this.wakeDoll();
    } else if (this.state === 'wake') {
      if (!this.handed && this.t > 2.25) { this.handed = true; this.handOver(); this.go('travel'); }
    } else if (this.state === 'travel') {
      this.followers.x0 = seg.x0 + D.L;
      this.followers.frontX = null;
      if (this.t > 2.5) { this.handed = false; this.enter(this.index + 1); }
    }
  }

  /** A tick in the hand on phones that can. */
  buzz(ms) { if (this.stage.coarse && this.sfx.enabled) navigator.vibrate?.(ms); }

  /** The peg swoops from above to behind the domino, draws back, and knocks it. */
  pokeStep(dt) {
    const p = this.poke, m = this.marker, { d } = p, was = p.t;
    p.t += dt;
    m.visible = true;
    const fx = Math.sin(d.yaw) * p.sign, fz = Math.cos(d.yaw) * p.sign;
    const u = Math.min(1, Math.max(0, p.t / WINDUP)), swing = ease.inOut(Math.min(1, u / 0.6));
    const back = u < 0.6 ? 1.15 * swing : u < 1 ? 1.15 + 0.35 * Math.sin(((u - 0.6) / 0.4) * Math.PI) - 0.42 * ((u - 0.6) / 0.4) ** 3 : 0.73 + (p.t - WINDUP) * 4;
    m.position.set(d.x - fx * back, d.y + 3.2 - 1.75 * swing + Math.max(0, p.t - WINDUP) * 5, d.z - fz * back);
    m.quaternion.setFromUnitVectors(_down, _v.set(fx * swing, -(1 - swing) - 0.001, fz * swing).normalize());
    m.scale.setScalar((this.shots.tall ? 1.5 : 1.15) * Math.max(0, 1 - Math.max(0, p.t - WINDUP) / 0.22));
    if (was < WINDUP && p.t >= WINDUP) { this.sfx.knock(1.2, 0.5); this.buzz(14); }
    if (p.t > WINDUP + 0.22) { this.poke = null; m.visible = false; m.quaternion.identity(); }
  }

  /** The bobbing peg that points at what to tap. */
  mark(dt) {
    if (this.poke) { this.pokeStep(dt); return; }
    const target = this.state === 'broken' ? this.stuck : this.state === 'lay' ? this.ready?.d : null;
    const m = this.marker;
    const busy = this.layer.stroke || this.layer.nextBorn > this.dom.time;
    m.visible = !!target && !busy && this.t > 0.5;
    this.nudge = Math.max(0, (this.nudge ?? 0) - dt);
    if (this.state === 'lay' && this.tail && !busy && this.time % 1.3 < dt) this.fx.ring(this.tail.gap.toArray(), 3.4, { flat: true, dur: 1.2 });
    if (!m.visible) { this.pulse = 0; return; }
    if (!this.pulse && this.ready && !this.ready.partial) this.sfx.chime(); // the line is complete
    this.pulse += dt;
    // the player turned or zoomed it out of reach: ease the view back
    const at = this.toScreen(_hit.set(target.x, target.y + 1, target.z));
    if (at.x < 40 || at.x > innerWidth - 40 || at.y < 90 || at.y > innerHeight - 110) this.rig.relax = true;
    else if (this.rig.relax && this.state === 'lay') this.rig.relax = false;
    const b = Math.abs(Math.sin(this.time * 3.4));
    m.position.set(target.x, target.y + 3.0 + b * 0.55 + this.nudge * Math.abs(Math.sin(this.time * 14)) * 0.9, target.z);
    m.rotation.y = this.time * 1.6;
    m.scale.setScalar(Math.min(1, this.pulse * 4) * (this.shots.tall ? 1.5 : 1.15));
    if (this.pulse % 1.6 < dt) this.fx.ring([target.x, target.y + 0.04, target.z], 3.2, { flat: true, dur: 1.1 });
  }

  // ------------------------------------------------------------------ camera
  goal() {
    const { shots, seg } = this;
    switch (this.state) {
      case 'run': {
        const w = this.wave, k = this.dom.waveIndex(w), n = w.chain.length;
        // let go of the last few blocks early, so the paddle is hit in frame
        if (w.end === 'plate' && k > n - 7) return shots.machine(seg.machine);
        return shots.chase(w, Math.max(0, k) + this.lag() / TAU);
      }
      case 'broken': return shots.gap(this.stuck, this.pan);
      case 'mech': { // creep in a little while the contraption runs
        const p = shots.machine(seg.machine);
        return { ...p, dist: p.dist * (1 - 0.08 * Math.min(1, this.t / 3)) };
      }
      case 'wake': return shots.doll(seg.dollActor?.object ?? seg.machine.group);
      case 'travel': return shots.lay(this.ensure(this.index + 1));
      default: return shots.lay(seg, this.pan);
    }
  }
  lag() {
    switch (this.state) {
      case 'run': {
        const left = this.wave.chain.length - this.dom.waveIndex(this.wave);
        if (this.wave.end === 'plate' && left < 7) return 0.72; // swing over to the contraption without a jerk
        return THREE.MathUtils.lerp(0.95, 0.45, THREE.MathUtils.smoothstep(this.t, 0.3, 2.4));
      }
      case 'mech': return 0.72;
      case 'wake': return 0.5;
      case 'travel': return 0.72;
      case 'broken': return 0.6;
      default: return 0.42;
    }
  }

  hintText() {
    const touch = this.stage.coarse;
    const { layer } = this;
    switch (this.state) {
      case 'lay':
        if (layer.full) return ['这盒骨牌用完了，撤回几块再摆', C.red];
        if (this.ready && !layer.stroke) return ['摆好了，点第一块推倒它', C.green];
        if (this.tail && !layer.stroke) return ['中间还断着一处，接上它', C.orange];
        return [touch ? '按住拖动摆骨牌' : '按住在地板上拖，摆出一串骨牌，一直摆到机关前', C.yellow];
      case 'broken':
        if (this.ready && !this.ready.partial) return ['接上了，点晃着的那块接着倒', C.green];
        return ['这里断了，补几块再点一下', C.red];
      case 'mech': return [MECH_LINES[this.seg.mech], C.blue];
      case 'wake': return [DOLLS[this.seg.doll].wake, C.green];
      case 'travel': return this.awake % 5 === 1 ? ['新的一盒骨牌送到下一段了', C.yellow] : [`${DOLLS[(this.awake - 1) % 5].name}跟上来了`, C.yellow];
      default: return ['', C.yellow];
    }
  }

  // ------------------------------------------------------------------ test hooks
  /** Lay and knock down without any input: k = stretch + progress (0 empty, .2 laid, .2–.7 wave, .7+ machine, .9 awake). */
  demo(k, override) {
    const i = Math.floor(k + 1e-6), f = Math.max(0, +(k - i).toFixed(4));
    const keep = this.index === i && !override && this.state === 'lay' && !this.dom.standing(i).length;
    if (!keep) { this.reset(i, override); this.fillFollowers(i); }
    if (f < 0.02) { this.run(1.2); return this; }
    this.auto();
    this.run(this.layer.nextBorn - this.dom.time + 0.8);
    if (f <= 0.2) return this;
    this.push(this.ready.d, this.ready.plan);
    const n = this.wave.chain.length * TAU;
    this.run(WINDUP + n * Math.min(1, (f - 0.2) / 0.5));
    if (f <= 0.7) return this;
    for (let g = 0; g < 400 && this.state === 'run'; g++) this.run(1 / 60);
    const dur = this.seg.machine.dur;
    if (f < 0.9) { this.run((dur * (f - 0.7)) / 0.2); return this; }
    for (let g = 0; g < 900 && this.state === 'mech'; g++) this.run(1 / 60);
    this.run((f - 0.9) * 10 * 2.2);
    return this;
  }
  /** Dolls that would be following by the time stretch i begins. */
  fillFollowers(i) {
    for (let j = Math.max(0, i - 4); j < i; j++) {
      const s = this.ensureDoll(j);
      const f = this.followers;
      f.add(s);
      if (s.key === 'driver') f.board(s, f.spawnTrain(this.seg.x0 + 2));
    }
    this.followers.list.forEach((f, n) => { if (!f.train) f.doll.object.position.set(this.followers.slot(n), 0, D.LANE); else f.train.place(this.followers.slot(n) + 1.5); });
  }
  ensureDoll(j) { const s = new DollMaker(j % 5, Math.floor(j / 5) % 3, this.stage.wood); this.scene.add(s.object); s.set('idle'); return s; }
  run(seconds) { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) this.update(1 / 60); }
}
import { Doll as DollMaker } from './dolls.js';
const _down = new THREE.Vector3(0, -1, 0);
const _ndc = new THREE.Vector2(), _ray = new THREE.Raycaster(), _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3(), _v = new THREE.Vector3();
