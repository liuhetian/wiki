import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from './core/stage.js';
import { Rig, VIEWS, FREE, REWARDS } from './core/rig.js';
import { UI } from './core/ui.js';
import { Sfx } from './core/sfx.js';
import { mulberry32 } from './core/rand.js';
import { YARD, POOL, LOW } from './config.js';
import { initShared, setPalette, shared, createPlainMaterial } from './mat/surface.js';
import { Yard, groundY } from './world/yard.js';
import { Props } from './world/props.js';
import { Backdrop } from './world/backdrop.js';
import { Spray, NOZZLES } from './dirt/spray.js';
import { RunOff } from './dirt/flow.js';
import { Jet, Drops, Mist, Rainbow, Glints } from './fx/water.js';
import { Gun } from './actors/gun.js';
import { Plants } from './world/plants.js';
import { Moss, Leaves } from './world/litter.js';
import { Decor } from './world/decor.js';
import { Fountain } from './actors/fountain.js';
import { Lemonade } from './actors/treats.js';
import { Cat } from './actors/cat.js';
import { Probe } from './core/probe.js';
import { detail } from './core/geo.js';
import { mergeStatics } from './core/rigid.js';

const NAMES = ['地面', '喷泉', '台阶和矮墙'];
const FULL = 0.97;           // the last 3 % falls off by itself
const UP = new THREE.Vector3(0, 1, 0);
const { clamp, smoothstep } = THREE.MathUtils;

/** Rules and flow. step(dt) is pure simulation, render() only draws, so time can be fast-forwarded without a GPU. */
export class Game {
  constructor() {
    initShared();
    this.stage = new Stage();
    const { scene, camera, quality, coarse } = this.stage;
    this.coarse = coarse;
    detail.q = quality === 'high' ? 0.8 : quality === 'mid' ? 0.6 : 0.5;
    this.rig = new Rig(camera);
    this.sfx = new Sfx();
    this.yard = new Yard(scene, { dens: quality === 'high' ? 24 : quality === 'mid' ? 18 : 14 });
    this.props = new Props(scene, this.yard);
    this.yard.build();
    this.backdrop = new Backdrop(scene);
    this.run = new RunOff(this.yard);
    this.jet = new Jet(scene); this.drops = new Drops(scene, quality === 'low' ? 450 : 900); this.mist = new Mist(scene, quality === 'low' ? 36 : 70); this.bow = new Rainbow(scene); this.glints = new Glints(scene);
    this.gun = new Gun(camera);
    this.spray = new Spray();
    this.plants = new Plants(scene, quality);
    this.moss = new Moss(scene, this.yard, quality === 'high' ? 22 : quality === 'mid' ? 11 : 6);
    this.cat = new Cat(scene, this);
    this.actors = [this.plants, new Leaves(scene, this), new Fountain(scene, this), new Lemonade(scene, this), this.cat, (this.decor = new Decor(scene))];
    this.decor.layDown(this.gun);
    mergeStatics(scene, [this.yard.group, this.plants.group, this.decor.group, this.backdrop.group], () => createPlainMaterial({ rough: 0 }));

    // a thin ring shows where the water will land and how wide, until it does
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    this.ring.renderOrder = 30; scene.add(this.ring);
    this.probe = new Probe(this.stage, quality === 'high' ? 256 : 128);
    this.notInProbe = [this.yard.groundMesh, ...this.moss.meshes, this.gun.root, this.drops.mesh, this.mist.mesh, this.bow.mesh, this.glints.mesh, this.ring, ...this.jet.layers];

    this.ui = new UI({ onNozzle: (n) => { this.sfx.unlock(); this.setNozzle(n); }, onSound: (on) => { this.sfx.unlock(); this.sfx.setEnabled(on); }, onReset: () => { this.sfx.unlock(); this.ui.flash(); this.sfx.release(); this.reset(); } });

    // pointer state, also settable from the debug hooks
    this.ptr = new THREE.Vector2(0, -0.1); this.aim = this.ptr.clone(); this.pressed = false; this.touch = false;
    this.power = 0; this.reach = 0; this.spread = 1;
    this.hit = { p: new THREE.Vector3(0, 0, 2), n: UP.clone(), kind: 'ground', item: null, air: false };
    this.lead = this.hit.p.clone(); this.along = new THREE.Vector3(0, 0, 1);
    this.ray = new THREE.Raycaster(); this.out = { moss: 0, mud: 0 };
    this.now = 0.1; this.round = -1; this.emitAcc = 0; this.muddy = 0; this.mossy = 0; this.spikeT = 0; this.runT = 0; this.covT = 0;
    this.frameMs = 0;

    // one clock: gsap runs on game time, so fast-forwarding and pausing work for tweens too
    gsap.ticker.remove(gsap.updateRoot);
    this.setNozzle('fan', true);
    this.sfx.set('sea', 1); this.sfx.set('cicada', 1);
  }

  // ---------------------------------------------------------------- rounds

  /** New round: other colours, other dirt. Pass a round number to repeat it (debug). */
  reset(round = this.round + 1) {
    gsap.globalTimeline.clear();
    this.round = round;
    const rnd = mulberry32(1013 * (this.round + 1) + 7);
    this.palette = setPalette(this.round);
    this.yard.ground.fill(rnd); this.yard.field.fill(rnd); this.props.fill(rnd);
    this.run.clear(); this.drops.clear(); this.mist.clear(); this.glints.clear(); this.streakN = 0; this.drip = 0; this.reveal = 0;
    this.region = 0; this.doneCount = 0; this.phase = 'wash'; this.phaseT = 0; this.cov = 0; this.shownCov = 0; this.pressed = false; this.power = 0; this.gunOut = 0; this.nearT = 0;
    shared.uSweep.value.set(-99, 2.5, 0, -1); shared.uBlink.value.set(0, -1); shared.uPool.value.w = -10;
    this.yard.doorPivot.rotation.y = 0;
    this.sfx.set('fountain', 0);
    for (const a of this.actors) a.reset?.(rnd);
    this.moss.reset();
    this.rig.jump(VIEWS[0]);
    this.probe.refresh();
    this.ui.hideToast();
    this._ui();
  }

  setNozzle(key, quiet = false) {
    if (!NOZZLES[key]) return;
    this.nz = NOZZLES[key]; this.spray.setNozzle(this.nz); this.gun.setNozzle(key); this.ui.nozzle(key);
    if (!quiet) this.sfx.click();
    if (this.pressed) { this.reach = 0; this.power = 0.2; }        // the head turns over: water breaks off and comes back in the new shape
  }

  // ---------------------------------------------------------------- input

  press(on) {
    if (on === this.pressed) return;
    this.pressed = on;
    if (on) { this.sfx.trigger(); this.fresh = true; this.reach = 0; this.gun.jolt(this.nz.key === 'jet' ? 1 : 0.7); this.rig.shake = Math.max(this.rig.shake, 0.003); } else { this.sfx.release(); this.drip = 0.9; }
  }

  /** Any touch of the controls ends the closing camera flight. */
  interrupt() { if (this.phase === 'finale' || (this.phase === 'free' && this.rig.k < 1)) { this.rig.release(); this._enterFree(); } }

  _cast(nx, ny, out) {
    this.ray.setFromCamera(_ndc.set(nx, ny), this.stage.camera);
    const all = (this.hits = this.ray.intersectObjects(this.yard.colliders, false)), h = all[0];
    if (h) {
      out.p.copy(h.point); out.n.copy(h.face.normal);
      if (out.n.dot(this.ray.ray.direction) > 0) out.n.negate();
      out.kind = h.object.userData.kind; out.item = h.object.userData.item ?? null; out.air = false;
      if (out.kind === 'ground' && out.n.y > 0.9 && out.p.y < 0.01) out.p.y = groundY(out.p.x, out.p.z);
    } else { this.ray.ray.at(46, out.p); out.n.copy(this.ray.ray.direction).negate(); out.kind = 'air'; out.item = null; out.air = true; }
    return out;
  }

  // ---------------------------------------------------------------- simulation

  step(dt) {
    this.now += dt; shared.uTime.value = this.now;
    gsap.updateRoot(this.now);
    this.phaseT += dt;
    this._water(dt);
    this.run.update(dt); this.drops.update(dt); this.mist.update(dt); this.glints.update(dt);
    this.props.update(dt); this.props.vol.update(dt);
    this.yard.ground.dry(this.now); this.yard.field.dry(this.now);
    this._rules(dt);
    for (const a of this.actors) a.update?.(dt, this.now);
    this.backdrop.update(this.now);
    if (this.pressed && this.phase !== 'finale') this.rig.follow(this.ptr.x, this.ptr.y); else this.rig.leanTo.set(0, 0);
    this.rig.update(dt);
    this._gun(dt);
    this._sound(dt);
    this._ui();
  }

  _water(dt) {
    const want = this.pressed ? 1 : 0;
    this.power += (want - this.power) * (1 - Math.exp(-dt * (want ? 22 : 15)));
    if (this.power < 0.01 && !want) this.power = 0;
    this.reach = this.pressed ? Math.min(1, this.reach + dt * 7.5) : this.reach;
    // the spot trails the pointer: a wide fan is heavier than a needle
    const k = 1 - Math.exp(-dt * (this.nz.key === 'fan' ? 13 : 21));
    const ax = this.aim.x, ay = this.aim.y;
    if (this.fresh) { this.aim.copy(this.ptr); this.fresh = false; } else this.aim.lerp(this.ptr, k);
    this._cast(this.ptr.x, this.ptr.y, _lead); this.lead.copy(_lead.p);
    _prev.copy(this.hit.p);
    const wet = this.power > 0.35 && this.reach > 0.9;
    const span = Math.hypot((this.aim.x - ax) * this.stage.camera.aspect, this.aim.y - ay);
    const n = wet ? clamp(Math.ceil(span / 0.035), 1, 16) : 1;
    this.out.moss = this.out.mud = 0;
    this.spikeT -= dt;
    if (this.spikeT <= 0) { this.spray.reshape(0.45, Math.random); this.spikeT = 0.035; }
    for (let i = 1; i <= n; i++) {
      _last.copy(this.hit.p);
      this._cast(ax + ((this.aim.x - ax) * i) / n, ay + ((this.aim.y - ay) * i) / n, this.hit);
      _d.subVectors(this.hit.p, _last);
      const moved = _d.length();
      // the fan lies across the stroke; going back the way it came is the same line, so it must not swing round
      if (moved > 0.004 && moved < 4) { _d.divideScalar(moved); if (_d.dot(this.along) < 0) _d.negate(); this.along.lerp(_d, Math.min(0.5, moved * 0.9)); }
      if (wet && !this.hit.air) this._stamp(dt / n);
    }
    this.speed = _prev.distanceTo(this.hit.p) / dt;
    if (wet) this._splash(dt); else this.emitAcc = 0;
    const f = 1 - Math.exp(-dt * 10);
    this.mossy += (this.out.moss / dt - this.mossy) * f; this.muddy += (this.out.mud / dt - this.muddy) * f;
  }

  _stamp(dt) {
    const sp = this.spray, h = this.hit, { ground, field } = this.yard;
    sp.dt = dt; sp.now = this.now; sp.gain = this.power; sp.region = this.region;
    // the spray opens up with distance, so far corners are as quick to do as near ones
    const wide = (this.spread = clamp(h.p.distanceTo(this.stage.camera.position) / 19, 0.64, 1.36));
    const hitAll = () => { ground.stamp(sp, this.out); field.stamp(sp, this.out); this.props.vol.stamp(sp, this.out); };
    sp.place(h.p, h.n, this.along, wide * (h.item ? 1.1 : 1)); hitAll();
    if (h.item) {
      // water sheets off a prop onto the floor under it, and some shoots past it
      _q.copy(h.p); _q.y = h.item.region === 2 ? h.item.home.y : h.item.region === 1 ? POOL.floorY : groundY(_q.x, _q.z);
      sp.gain = this.power * 0.75; sp.place(_q, UP, this.along, wide); hitAll();
      this.props.vol.wrap(h.item.dirt, h.p.y, Object.assign(sp, { gain: this.power }), this.out);
    }
    for (const it of this.props.shove(h.p, this.ray.ray.origin, this.ray.ray.direction, this.nz.key === 'jet' ? 1.5 : 1, dt, this.through ??= [])) {
      if (it !== h.item && it.region === this.region) this.props.vol.wrap(it.dirt, it.dirt.center.y, Object.assign(sp, { gain: this.power * 0.6 }), this.out);
    }
    this._runDown(h.p, h.n, wide, hitAll);
    // spray also carries over low things (jars, the pool wall) to what they hide, but only within the current area
    let from = this.hits[0].distance;
    sp.only = this.region;
    for (let i = 1; i < this.hits.length; i++) {
      const prev = this.hits[i - 1].object.userData;
      if (!prev.item && !prev.over) break;
      const b = this.hits[i]; if (b.distance - from < 0.2) continue;
      from = b.distance; _m.copy(b.face.normal); if (_m.dot(this.ray.ray.direction) > 0) _m.negate();
      sp.gain = this.power * 0.7; sp.place(b.point, _m, this.along, wide); hitAll();
      this._runDown(b.point, _m, wide, hitAll);
    }
    // floor right behind the steps or the basin, which the home view cannot see: spray blown over the edge comes down there
    if (this.region === 0 && this.hits[0].point.y > 0.1) {
      const g = this.hits.find((b) => b.point.y < 0.02);
      if (g && g.distance - this.hits[0].distance < 5) { _q.copy(g.point); _q.y = groundY(_q.x, _q.z); sp.only = 0; sp.gain = this.power * 0.6; sp.place(_q, UP, this.along, wide); hitAll(); }
    }
    sp.only = -1;
    this._flecks(dt);
  }

  /** Water that lands on an outer wall sheets down it and scours the strip of floor at its foot, behind whatever stands there. */
  _runDown(p, n, wide, hitAll) {
    if (this.region !== 0 || n.y > 0.3 || p.y > 4 || this.hits.length === 0) return;
    const x = p.x + n.x * 0.45, z = p.z + n.z * 0.45;
    if (x < YARD.x0 || x > YARD.x1 || z < YARD.z0 || z > YARD.z1) return;
    const sp = this.spray, keep = sp.only;
    sp.only = 0; sp.gain = this.power * 0.6; _q.set(x, groundY(x, z), z); sp.place(_q, UP, this.along, wide); hitAll();
    sp.only = keep;
  }

  /** Radial streaks torn into the dirt around the spot. */
  _flecks(dt) {
    const h = this.hit, nz = this.nz;
    const onFloor = h.n.y > 0.7, c = (onFloor && this.yard.ground.chartAt(h.p, h.n, 0.3)) || this.yard.field.chartAt(h.p, h.n, 0.12);
    if (!c) return;
    const f = c === this.yard.cGround ? this.yard.ground : this.yard.field;
    let k = nz.flecks * dt + Math.random();
    const s = (h.p.x - c.O.x) * c.U.x + (h.p.y - c.O.y) * c.U.y + (h.p.z - c.O.z) * c.U.z, t = (h.p.x - c.O.x) * c.V.x + (h.p.y - c.O.y) * c.V.y + (h.p.z - c.O.z) * c.V.z;
    const w = this.spray.wide, r = this.spray.narrow;
    const wu = w.dot(c.U), wv = w.dot(c.V), nu = r.dot(c.U), nv = r.dot(c.V);
    while ((k -= 1) > 0) {
      const a = Math.random() * Math.PI * 2, ca = Math.cos(a) * nz.ra * this.spread, sa = Math.sin(a) * nz.rb * this.spread;
      const dx = ca * wu + sa * nu, dy = ca * wv + sa * nv, L = Math.hypot(dx, dy) + 1e-6;
      const r0 = 0.72 + Math.random() * 0.25, len = (0.2 + Math.pow(Math.random(), 1.6) * 1.0) * this.spread;
      f.streak(c, s + dx * r0, t + dy * r0, s + dx * r0 + (dx / L) * len, t + dy * r0 + (dy / L) * len, 0.04 + Math.random() * 0.045, 0.5 + Math.random() * 0.7, nz.key === 'jet' ? 0.4 : 0.2, this.now);
    }
  }

  _splash(dt) {
    const h = this.hit, jet = this.nz.key === 'jet', { drops, mist } = this;
    if (h.air) return;
    const fy = h.n.y > 0.5 ? h.p.y - 0.05 : h.p.y - 2.2, w = this.spray.wide, r = this.spray.narrow;
    const spot = (o, k = 1) => { const a = Math.random() * Math.PI * 2, q = Math.sqrt(Math.random()) * k; return o.copy(h.p).addScaledVector(w, Math.cos(a) * this.nz.ra * this.spread * q).addScaledVector(r, Math.sin(a) * this.nz.rb * this.spread * q); };
    const fling = (o, up, side) => { o.copy(h.n).multiplyScalar(up * (0.45 + Math.random())); _e.subVectors(_s, h.p); const L = _e.length() + 0.08; o.addScaledVector(_e, (side * (0.5 + Math.random())) / L); o.x += (Math.random() - 0.5) * 1.6; o.z += (Math.random() - 0.5) * 1.6; return o; };
    this.emitAcc += dt * (jet ? 210 : 250) * this.power;
    while (this.emitAcc >= 1) {
      this.emitAcc--;
      spot(_s, jet ? 0.5 : 0.95); fling(_v, jet ? 4.6 : 2.5, jet ? 5.2 : 3.4);
      drops.emit(_s.x, _s.y + 0.03, _s.z, _v.x, _v.y, _v.z, (0.018 + Math.random() * (jet ? 0.034 : 0.028)) * this.spread, Math.random() < 0.5 ? 0xffffff : 0xcfeaff, { alpha: 0.9, life: 0.35 + Math.random() * 0.45, floor: fy });
    }
    const crumbs = (amount, cols, big) => {
      let n = Math.min(9, amount * 60) + Math.random();
      while ((n -= 1) > 0) { spot(_s, 1.05); fling(_v, jet ? 4.4 : 3.0, jet ? 4.6 : 3.6); drops.emit(_s.x, _s.y + 0.04, _s.z, _v.x, _v.y, _v.z, big * this.spread * (0.45 + 0.9 * Math.random()), cols[(Math.random() * cols.length) | 0], { alpha: 1, life: 0.6 + Math.random() * 0.7, floor: fy, water: false, gravity: 17 }); }
    };
    crumbs(this.out.moss, [0x4d5a2a, 0x3a4520, 0x66732f, 0x2f3a1a], 0.036);
    crumbs(this.out.mud, [0x7a7163, 0x5e5446, 0x8d8069], 0.03);
    // a burst of petals when the jet goes through the bougainvillea
    if (h.p.z < YARD.z0 + 0.8 && h.p.y > 2.7 && h.p.x > -7.6 && h.p.x < 3.9 && Math.random() < dt * (jet ? 26 : 34)) {
      spot(_s, 1.1); drops.emit(_s.x, _s.y, _s.z + 0.5, (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.6, 0.8 + Math.random() * 2.2, 0.06 + Math.random() * 0.035, [0xd1337a, 0xe0489a, 0xee6bb0][(Math.random() * 3) | 0], { alpha: 1, life: 1.8 + Math.random(), gravity: 2.6, floor: _s.x > LOW.x0 ? LOW.soil : 0, water: false });
    }
    if (Math.random() < dt * (jet ? 20 : 26)) { spot(_s, 0.9); mist.emit(_s.x, _s.y + 0.15, _s.z, (Math.random() - 0.5) * 1.5 + h.n.x, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 1.5 + h.n.z, (jet ? 0.8 : 1.25) * (0.7 + Math.random() * 0.6), jet ? 0.3 : 0.4, 0.8 + Math.random() * 0.6, h.n.y > 0.5 ? h.p.y : -99); }
    // the jump from grey to glaze: every so much mud gone, a glint and a tick
    this.reveal += this.out.mud / (this.spread * this.spread);
    if (this.reveal > 0.55) {
      this.reveal = 0; spot(_s, 0.8);
      const c = h.n.y > 0.7 ? this.yard.ground.bareAt(this.yard.cGround, _s.x, _s.z) : true;
      if (c) { this.glints.emit(_s.x + h.n.x * 0.1, _s.y + 0.08, _s.z + h.n.z * 0.1, (0.26 + Math.random() * 0.3) * this.spread, 0.45 + Math.random() * 0.25); this.sfx.glint([1, 1.125, 1.25, 1.5, 1.667][(Math.random() * 5) | 0]); }
    }
    // muddy rivulets
    this.runT -= dt;
    if (this.runT <= 0) {
      this.runT = 0.045;
      const silt = clamp((this.muddy * 0.17 + this.mossy * 0.06) / (this.spread * this.spread), 0.05, 1);
      spot(_s, 1.0); _m.copy(h.n);
      if (h.item && h.n.y < 0.7) { _s.y = groundY(_s.x, _s.z); _m.copy(UP); }
      this.run.spawn(_s, _m, silt, Math.random() * (0.4 + silt));
    }
  }

  _rules(dt) {
    this.covT -= dt;
    if (this.covT <= 0) { this.covT = 0.1; this._measure(); }
    const R = this.region;
    if (this.phase === 'wash') {
      // nobody should have to hunt for the last crumbs: the bar drops slowly once the area is nearly done
      this.nearT = this.cov > 0.9 ? (this.nearT ?? 0) + dt : 0;
      if (this.cov >= FULL - clamp((this.nearT - 14) * 0.004, 0, 0.05) && !this.noFill) this._finish();
      else {
        const b = shared.uBlink.value; b.y = R;
        // blink what is left near the end; one slow pulse on arrival says "this part now"
        b.x = this.cov > 0.9 ? Math.max(0, Math.sin(this.now * 4.2)) ** 2 : R > 0 && this.phaseT < 1.6 ? 0.32 * Math.sin((this.phaseT / 1.6) * Math.PI) ** 2 : 0;
      }
    } else if (this.phase === 'finish') {
      const t = this.phaseT, s = shared.uSweep.value, front = -19 + t * 21;
      s.set(front, 2.2, 1, R); shared.uBlink.value.x = 0;
      if (!this.closeUp && t > REWARDS[R].at) { this.closeUp = true; this.rig.go(REWARDS[R], REWARDS[R].dur); }
      if (!this.melted) {
        const end = front > 21;                      // always let the light run the whole way across, however little was left
        this.yard.ground.melt(R, dt * 5, SWEEP, front); this.yard.field.melt(R, dt * 5, SWEEP, front);
        for (const it of this.props.items) if (it.region === R && !it.dirt.clean && (end || it.home.x + it.home.z * 0.45 < front)) this._clean(it);
        if (end) { this.melted = true; this.probe.refresh(); s.z = 0; this.yard.ground.melt(R, 99); this.yard.field.melt(R, 99); this.moss.bare(R); }
      }
      if (t > this.holdFor && this.melted) this._advance();
    } else if (this.phase === 'move' && this.phaseT > 2.0) { this.phase = 'wash'; this.phaseT = 0; }
  }

  _measure() {
    const t = { got: 0, all: 0 }, R = this.region;
    this.yard.ground.tally(R, t); this.yard.field.tally(R, t); this.props.vol.tally(R, t);
    if (this.phase === 'wash') this.cov = t.all ? t.got / t.all : 0;
    for (const it of this.props.items) if (!it.dirt.clean && this.props.vol.coverageOf(it.dirt) > 0.88) this._clean(it);
  }

  _clean(it) {
    this.props.vol.finish(it.dirt); this.props.bounce(it);
    // things cleaned one after another climb a scale
    const n = this.streakN++;
    this.sfx.ding([1, 1.125, 1.25, 1.5, 1.667, 2][n % 6] * (it.name === 'column' ? 0.5 : 1));
    if (this.touch) try { navigator.vibrate?.(18); } catch { /* not allowed */ }
    this.glints.emit(it.dirt.center.x, it.dirt.center.y + it.dirt.radius * 0.6, it.dirt.center.z, 1.1, 0.6);
    const c = it.dirt.center, r = it.dirt.radius;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; this.drops.emit(c.x + Math.cos(a) * r * 0.7, c.y + (Math.random() - 0.3) * r * 0.6, c.z + Math.sin(a) * r * 0.7, Math.cos(a) * 2.6, 2.4 + Math.random() * 2, Math.sin(a) * 2.6, 0.045, i % 3 ? 0xffffff : 0xf4d03f, { life: 0.7, gravity: 7, floor: -9 }); }
  }

  _finish() {
    this.phase = 'finish'; this.phaseT = 0; this.melted = false; this.closeUp = false; this.cov = 1; this.doneCount = this.region + 1;
    this.sfx.chime([523.25, 587.33, 659.25][this.region]); this.sfx.shimmer();
    this.holdFor = [5.0, 7.0, 11.6][this.region];
    for (const a of this.actors) a.celebrate?.(this.region);
    if (this.region === 2) this._homecoming();
    this.say = ['地面洗好了，去看看喷泉', '喷泉洗好了，去看看台阶', '台阶和矮墙洗好了'][this.region];
  }

  /** Pots bloom one by one, the blue door opens a crack, the cat comes out. */
  _homecoming() {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    this.plants.bloom(1.3, 0.34, (i, p) => { this.sfx.pop(0.9 + i * 0.1); this.sfx.tone(scale[i], { dur: 0.5, type: 'triangle', vol: 0.1 }); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.28; this.drops.emit(p.x, p.y + 0.4, p.z, Math.cos(a) * 1.6, 1.5 + Math.random() * 2, Math.sin(a) * 1.6, 0.036, [0xffffff, 0xf4d03f, 0xd1337a][k % 3], { life: 0.8, gravity: 5, floor: -9, water: false }); } });
    gsap.to(this.yard.doorPivot.rotation, { y: -1.05, duration: 1.3, delay: 3.4, ease: 'power2.inOut', onStart: () => this.sfx.creak() });
    this.cat.come(4.0, 5.2); gsap.delayedCall(5.4, () => this.sfx.meow());
  }

  _advance() {
    this.phaseT = 0; this.probe.refresh(); shared.uSweep.value.z = 0;
    if (this.region < 2) { this.region++; this.phase = 'move'; this.cov = 0; this._measure(); this.phase = 'move'; this.rig.go(VIEWS[this.region], 2); } else {
      this.phase = 'finale'; this.press(false);
      this.rig.orbit(-80, 80, 22); this.rig.orbiting.done = () => { this.rig.go(FREE, 4.5); this._enterFree(); };
      this.sfx.finale(); gsap.delayedCall(8, () => this.ui.hideToast()); this.ui.toast('院子洗干净了', this.coarse ? '双指转视角，或者再来一次' : '右键拖动看看，或者按「重来」再洗一遍');
    }
  }

  _enterFree() { this.phase = 'free'; this.phaseT = 0; this.ui.hideToast(); }

  _gun(dt) {
    const cam = this.stage.camera, g = this.gun;
    const show = (this.phase !== 'finale' && this.phase !== 'free' && !(this.phase === 'finish' && this.closeUp)) || this.power > 0.01 || (this.phase === 'free' && this.pressed);
    this.gunOut = (this.gunOut ?? 0) + ((show ? 0 : 1) - (this.gunOut ?? 0)) * (1 - Math.exp(-dt * 5));
    // the fan's long axis as it appears on screen rolls the gun a little
    _v.copy(this.spray.wide).transformDirection(cam.matrixWorldInverse);
    let roll = Math.atan2(_v.y, _v.x); if (roll > Math.PI / 2) roll -= Math.PI; if (roll < -Math.PI / 2) roll += Math.PI;
    g.update(dt, cam, this.lead, this.aim, this.power, this.nz.key === 'fan' ? roll : 0, this.now, this.nz.key === 'jet');
    g.root.position.y -= this.gunOut * 0.9; g.root.visible = this.gunOut < 0.98;
    this.decor.lie(this.gunOut > 0.9 && (this.phase === 'finale' || this.phase === 'free'));
    cam.updateMatrixWorld(true);
    g.nozzle(this.mz ??= new THREE.Vector3());
    // vapour at the tip while it runs, a few drops after it stops
    if (this.power > 0.6 && Math.random() < dt * 16) this.mist.emit(this.mz.x, this.mz.y, this.mz.z, (Math.random() - 0.5) * 0.3, 0.12, (Math.random() - 0.5) * 0.3, 0.12, 0.2, 0.35);
    if (this.drip > 0) { const was = this.drip; this.drip -= dt; if (Math.floor(was * 7) !== Math.floor(this.drip * 7)) { this.drops.emit(this.mz.x, this.mz.y - 0.02, this.mz.z, 0, -0.2, 0, 0.011, 0xe8f6ff, { life: 0.7, gravity: 8, floor: -9 }); if (Math.random() < 0.5) this.sfx.drip(); } }
    this.jet.update(this.mz, this.lead, this.hit.p, this.spray.wide, this.nz, this.power, this.reach, this.spread);
    const show2 = !this.touch && !this.pressed && !_lead.air && (this.phase === 'wash' || this.phase === 'free') && this.hover ? 0.75 : 0, rm = this.ring.material;
    rm.opacity += (show2 - rm.opacity) * (1 - Math.exp(-dt * 12)); this.ring.visible = rm.opacity > 0.02;
    if (this.ring.visible) {
      const sc = clamp(_lead.p.distanceTo(cam.position) / 19, 0.64, 1.36);
      this.ring.position.copy(_lead.p).addScaledVector(_lead.n, 0.03); this.ring.quaternion.setFromUnitVectors(_z, _lead.n);
      this.ring.scale.set(this.nz.ra * sc * 0.8, (this.nz.key === 'fan' ? this.nz.rb : this.nz.ra) * sc * 0.8, 1);
    }
    // a bit of rainbow when looking away from the sun's side of the sky, only in standing mist
    const far = smoothstep(this.hit.p.x - this.hit.p.z * 0.6, -14, 4);
    const target = this.power > 0.5 && this.reach >= 1 && !this.hit.air ? (this.nz.key === 'fan' ? 0.4 : 0.26) * (0.35 + 0.65 * far) : 0;
    this.bow.update(dt, target, _s.copy(this.hit.p).addScaledVector(UP, 0.25), cam, this.nz.key === 'fan' ? 2.1 : 1.5);
    if (this.power > 0.5 && this.nz.key === 'jet') this.rig.shake = Math.max(this.rig.shake, 0.0016);
  }

  _sound() {
    const p = this.power, jet = this.nz.key === 'jet', s = this.sfx, hit = p > 0.35 && this.reach > 0.9 && !this.hit.air ? p : 0, k = this.hit.kind;
    const sw = clamp(this.speed / 22, 0, 1) || 0;
    s.set('hiss', p * (jet ? 0.9 : 0.75) * (0.85 + 0.3 * sw), jet ? 4300 : 2100, (jet ? 7800 : 4100) * (1 + 0.14 * sw));
    s.set('whistle', jet ? p * 0.5 : 0, 7000 + 900 * sw);
    s.set('floor', hit * (k === 'ground' || k === 'water' ? (jet ? 0.62 : 1) : 0.28), (jet ? 1350 : 820) * (1 + 0.25 * sw));
    s.set('clay', k === 'clay' ? hit * (jet ? 1.1 : 0.85) : 0); s.set('iron', k === 'iron' ? hit * (jet ? 1.1 : 0.8) : 0); s.set('soft', k === 'mat' || k === 'stone' ? hit : 0);
    // what it is washing can be heard: a rasp while dirt comes off, a thin bright sheet once the glaze is bare
    const rasp = clamp((this.mossy * 0.5 + this.muddy) / 9, 0, 1);
    s.set('grit', hit * rasp * (jet ? 0.8 : 1), jet ? 620 : 400); s.set('glaze', hit * (k === 'ground' ? (1 - Math.min(1, rasp * 2.2)) : 0));
    s.set('gurgle', Math.min(1, this.run.gurgle * 1.1 + this.run.active * 0.004));
  }

  _ui() {
    const u = this.ui, R = this.region;
    const full = this.phase === 'finish' || this.phase === 'finale' || this.phase === 'free';
    this.shownCov = full ? 1 : this.cov;
    u.meter(this.phase === 'finale' || this.phase === 'free' ? '三块都洗净了' : `${NAMES[R]} · 已洗净 ${full ? 100 : Math.min(99, Math.floor(this.cov * 100))}%`);
    u.progress(this.shownCov); u.regions(this.phase === 'finale' || this.phase === 'free' ? -1 : R, this.doneCount);
    const t = this.coarse;
    let h = '', warm = false;
    if (this.phase === 'finish' || this.phase === 'move') { h = this.say; warm = true; }
    else if (this.phase === 'wash') { if (this.cov > 0.9) { h = '还差一点'; warm = true; } else h = t ? '按住喷水' : '按住喷水 · 灰的地方再冲一遍'; }
    else if (this.phase === 'finale') h = t ? '点一下屏幕，自己转着看' : '点一下画面，自己转着看';
    else if (this.phase === 'free') h = t ? '双指转视角 · 捏合缩放' : '右键拖动转视角 · 滚轮缩放';
    u.hint(h, warm); u.nudge(this.phase === 'free');
  }

  // ---------------------------------------------------------------- drawing

  /** Draw everything once, hidden things included, so no shader or mesh is prepared in the middle of a celebration. */
  warm() {
    // the first shadow pass reads the lights of the frame before it; give it one, or every depth shader is built twice
    const { renderer, scene, camera } = this.stage, kids = scene.children.filter((o) => !o.isLight && o.visible);
    kids.forEach((o) => { o.visible = false; });
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.probe.rt, 3); renderer.render(scene, camera); renderer.setRenderTarget(null);
    kids.forEach((o) => { o.visible = true; });
    const was = [];
    this.stage.scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    this.render(true);
    for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; }
    this.probe.refresh();
  }

  render(all = false) {
    this.yard.ground.upload(); this.yard.field.upload(); this.props.vol.upload();
    this.probe.update(this.notInProbe, all);
    const restless = this.power > 0.02 || this.phase === 'finish' || this.phaseT < 1 || this.props.items.some((i) => i.popT >= 0) || (this.cat.root.visible && !this.cat.settled);
    this.stage.render(this.paused ? 1 : restless ? 2 : 4);
  }
}

const SWEEP = new THREE.Vector3(1, -0.5, 0.45);      // the band of light crosses the yard this way (see sweepBand in surface.js)
const _ndc = new THREE.Vector2();
const _prev = new THREE.Vector3(), _last = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Vector3();
const _lead = { p: new THREE.Vector3(), n: new THREE.Vector3() }, _z = new THREE.Vector3(0, 0, 1);

