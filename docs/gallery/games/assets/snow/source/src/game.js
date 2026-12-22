import * as THREE from 'three';
import { Tasks } from './core/tasks.js';
import { LampSet, createActorMaterial, createSnowMaterial, shared } from './core/materials.js';
import { clamp, damp, lerp, smoothstep } from './core/util.js';
import { World, BEHIND, ROAD } from './world/world.js';
import { sharedGeometry } from './world/chunk.js';
import { Plow, TIP } from './actors/plow.js';
import { Convoy } from './actors/convoy.js';
import { Mound } from './actors/mound.js';
import { CAST, NAMES, Villager, createCharacter, nameOf } from './actors/characters.js';
import { Lumps, Powder } from './fx/snowfx.js';
import { FarLand } from './world/farland.js';
import { Guide } from './fx/guide.js';
import { Halos } from './fx/halos.js';

export const START_S = BEHIND + 64 + 14;
const CRUISE = 6.6; // units per second
const FILL_DIST = 5.9; // road it takes to fill the heap; with the moment it needs to tip over, 7 to 8 units per beat
const AIR_TIME = 0.62; // seconds the thrown snow is in the air
const TIP_TIME = 0.3; // seconds for a full heap to go over the ends of the blade
const DIG_TIME = 3.3; // seconds of pushing to free somebody
const VILLAGERS = 7;
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _m = new THREE.Matrix4(), _qt = new THREE.Quaternion(), _e = new THREE.Euler();

/**
 * The whole simulation, free of rendering and input: `update(dt, throttle)` advances it by dt and
 * can be called in a tight loop. Builds the scene objects that live for the whole session once;
 * `reset()` rebuilds only the world and the story.
 */
export class Game {
  constructor({ scene, sfx, ui, quality, seed = 7 }) {
    Object.assign(this, { scene, sfx, ui, seed });
    this.detail = { high: 1, mid: 0.72, low: 0.5 }[quality] ?? 1;
    this.tasks = new Tasks();
    this.lamps = new LampSet(); // lamps near the truck, for everything that moves
    this.actorMat = createActorMaterial(this.lamps);
    this.plowMat = createActorMaterial(this.lamps, { roughness: 0.5, fill: 0.56 }); // the hero keeps its orange in the dark
    this.snowMat = createSnowMaterial(this.lamps, 0.13); // the snow being moved
    this.lumpMat = createSnowMaterial(this.lamps, 0.2);
    const geo = sharedGeometry();
    this.geo = geo;
    this.lumps = new Lumps(scene, geo.clod, this.lumpMat);
    this.powder = new Powder(scene);
    this.plow = new Plow(scene, this.plowMat, this.snowMat, geo.clod, this.lumpMat, quality);
    this.villagers = Array.from({ length: VILLAGERS }, (_, i) => {
      const v = new Villager(this.actorMat, i);
      v.object.visible = false;
      scene.add(v.object);
      return { v, t: 99, home: null };
    });
    // letters the postman throws
    this.letters = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.03, 0.24), new THREE.MeshLambertMaterial({ color: 0xe6ecfb, emissive: 0x33406e }), 8);
    this.letters.frustumCulled = false;
    this.letterPool = Array.from({ length: 8 }, () => ({ t: 1 })); // t: 0..1 in flight, 2 put away
    this.letterI = 0;
    scene.add(this.letters);
    this.far = new FarLand(scene, this.detail);
    this.guide = new Guide(scene);
    this.halos = new Halos(scene);
    this.camera = { getWorldPosition: (o) => o.set(0, 0, 0) };
    this.world = null;
    this.reset();
  }

  reset() {
    this.tasks.clear();
    this.convoy?.clear();
    for (const m of this.mounds ?? []) m.dispose();
    this.world?.dispose();
    this.lumps.clear();
    this.powder.clear();
    this.time = 0;
    this.world = new World({ scene: this.scene, tasks: this.tasks, actorMat: this.actorMat, work: this.plow.work, detail: this.detail, seed: this.seed, startS: START_S });
    this.world.onHouse = (h) => this.onHouse(h);
    this.world.onSlab = (p, f) => this.onSlab(p, f);
    this.convoy = new Convoy({ scene: this.scene, world: this.world, actorMat: this.actorMat, tasks: this.tasks, fx: this, onEvent: (k, m) => this.onMember(k, m) });
    this.mounds = [];
    this.nextMound = 0;
    this.rescued = 0;
    this.phase = 'cruise'; // cruise | spotted | digging | rescued
    this.phaseT = 0;
    this.hintHold = 0;
    this.hint = '';
    this.streak = 0; this.streakT = 0;
    this.dumps = 0;
    this.held = 0;
    this.everDrove = false;
    this.strain = 0;
    this.idle = 0.22;
    this.steam = 0; this.spray = 0; this.lampT = 0; this.tired = 0;
    const p = this.plow;
    p.v = 0; p.pitch = p.pitchV = p.lift = p.liftV = p.roll = p.spin = 0;
    p.pile.reset();
    p.was = p.accel = p.sway = 0;
    this.sfx.freeAt = -9; this.rolled = false;
    p.pile.fill = 0.12;
    for (const o of this.villagers) { o.t = 99; o.home = null; o.v.object.visible = false; }
    for (const l of this.letterPool) l.t = 1;
    this.mail = [];
    this.world.ensure(START_S);
    this.world.clearYard();
    this.far.key = null;
    this.guide.place(this.world.path, START_S);
    p.place(this.world.path, START_S);
    p.pile.update(0, 0);
    this.spawnMounds();
    this.update(1 / 60, 0);
    this.ui?.reset();
  }

  // ---------------------------------------------------------------- per step
  update(dt, throttle) {
    const { world, plow, sfx } = this;
    this.time += dt;
    const t = this.time;
    shared.uTime.value = t;
    shared.uBlink.value = (t * 1.5) % 1 < 0.5 ? 1 : 0;
    this.phaseT += dt;
    this.tasks.update(dt);

    // --- speed: weight in, weight out
    const driving = throttle > 0;
    if (driving) this.everDrove = true;
    this.held = driving ? this.held + dt : 0;
    let goal = driving ? CRUISE * throttle * (1 + 0.14 * smoothstep(2, 7, this.held)) : 0;
    const mound = this.mounds[0];
    const limit = mound ? mound.stopS() : Infinity;
    const gap = limit - plow.s;
    if (this.convoy.busy) goal = Math.min(goal, 2.5); // let whoever just got out do their lap
    else if (this.convoy.parting) goal = Math.min(goal, 2.4); // and roll slowly while somebody says goodbye
    if (mound && gap < 5) goal = Math.min(goal, 1.6 + Math.max(0, gap) * 1.3);
    goal *= 1 - 0.12 * plow.pile.fill; // a full blade is heavier
    const rate = goal > plow.v ? 3.4 : driving ? 5 : 4.2;
    plow.v += clamp(goal - plow.v, -rate * 2.2 * dt, rate * dt * (0.5 + 0.5 * smoothstep(0, 1.5, plow.v + 0.6)) * 1.6);
    if (plow.v > 3) this.rolled = true;
    if (!driving && plow.v < 0.05) { plow.v = 0; if (this.rolled) { this.rolled = false; sfx.air(); } }
    const touching = mound && gap < 0.12;
    let moved = Math.min(plow.v * dt, Math.max(0, gap));
    if (touching) plow.v = Math.min(plow.v, 0.7);

    // --- digging somebody out
    const digging = touching && driving;
    this.strain += ((digging ? 1 : 0) - this.strain) * damp(digging ? 9 : 6, dt);
    if (digging) {
      const surge = 0.72 + 0.56 * Math.max(0, Math.sin(this.phaseT * 5.2)); // it gives in heaves
      const broke = mound.setProgress(mound.progress + (dt / DIG_TIME) * surge);
      if (broke > 0) { sfx.crumble(); this.puffAt(mound, broke); }
      moved = Math.min(0.75 * dt, Math.max(0, mound.stopS() - plow.s));
      if (mound.progress >= 1) this.free(mound);
    }
    if (mound === this.mounds[0]) mound?.update(dt, digging); // not if it just blew apart
    for (let i = 1; i < this.mounds.length; i++) this.mounds[i].update(dt, false);

    // --- forward
    const s = plow.s + moved;
    world.ensure(s);
    world.advanceTo(s);
    plow.place(world.path, s);
    this.spawnMounds();
    this.updatePile(dt, moved, driving, digging);
    plow.update(dt, t, moved, this.strain, this.camera);
    world.update(dt, t);
    this.far.update(world, s);
    this.guide.update(dt, this.everDrove);

    // --- everybody else
    plow.object.updateMatrixWorld();
    this.convoy.hook = plow.toWorld(plow.hook, this.convoy.hook);
    this.convoy.hookS = s - TIP - 4.95;
    this.convoy.update(dt, t, s, moved / dt, plow.pile.fill);
    this.updateVillagers(dt);
    this.updateLetters(dt);
    this.trail(dt, moved / dt);
    this.lumps.update(dt);
    this.powder.update(dt);

    if ((this.lampT -= dt) <= 0) { this.lampT = 0.1; this.lamps.set(world.lampsNear(s - 5, 12)); this.halos.gather(world); }
    this.streakT -= dt;
    this.story(dt, mound);
    this.idle += ((driving || plow.v > 0.3 ? 1 : 0.22) - this.idle) * damp(driving ? 8 : 0.9, dt); // settles to a faint tick-over
    sfx.drive(t, clamp(plow.v / CRUISE), this.strain, plow.pile.fill, this.idle);
    this.ui?.update(dt);
  }

  // ---------------------------------------------------------------- the heap
  updatePile(dt, moved, driving, digging) {
    const { plow } = this;
    const pile = plow.pile;
    const v = moved / dt;
    // grows with distance, a little faster at speed
    const gain = (moved / FILL_DIST) * lerp(0.9, 1.12, clamp(v / CRUISE));
    const front = this.mounds[0] ? this.mounds[0].contactS - plow.s : 99;
    if (digging) pile.fill += (0.22 - pile.fill) * damp(2.5, dt); // the heap merges into the mound
    else if (front < 2.5 && pile.fill > 0.5) pile.fill += (0.5 - pile.fill) * damp(3, dt);
    else if (pile.burst >= 1) pile.fill += gain; // one thing at a time: empty first, then it starts to grow again
    const still = v < 0.2 && !digging;
    pile.sag += ((still ? 1 : 0) - pile.sag) * damp(still ? 0.5 : 4, dt);
    pile.burst = Math.min(1, pile.burst + dt / TIP_TIME);
    if (pile.fill >= 1 && !digging) this.dump(1);
    pile.update(dt, moved);
  }

  /**
   * The beat. The heap goes over the ends of the blade on both sides, the nose of the truck kicks,
   * and where the snow comes down the wall rises: first the lumps fly, then it lands, then the
   * wall springs up with a wobble.
   */
  dump(power) {
    const { plow, world, lumps, powder } = this;
    this.dumps++;
    plow.pile.tip();
    plow.kick(power);
    this.onKick?.(power);
    this.sfx.dump(0.9 + Math.random() * 0.15, AIR_TIME, this.time);
    const v = plow.v;
    const s0 = plow.s - 0.9;
    for (const side of [1, -1]) {
      const land = s0 + v * AIR_TIME + (Math.random() - 0.5) * 1.1;
      const size = (1.02 + Math.random() * 0.5) * power;
      const T = AIR_TIME;
      this.tasks.after(T * 0.86, () => world.addWall(land, side, size, 1.55 + Math.random() * 0.35), this);
      this.tasks.after(T * 0.9, () => world.addWall(land + (Math.random() < 0.5 ? -1 : 1) * (1.9 + Math.random() * 0.8), side, size * 0.38, 0.9), this);
      const f = world.path.frame(plow.s - 1);
      for (let i = 0; i < 54; i++) {
        const big = i < 22;
        const u = Math.random();
        // leaves from the whole half of the heap and fans out, so it reads as a sheet, not a clump
        const from = world.world(plow.s - 1.4 + Math.random() * 3.2, side * (0.7 + u * 2.6), 1.1 + (1 - u * 0.5) * Math.random() * 2, _p);
        const ls = land + (Math.random() - 0.5) * (big ? 4.4 : 7), ld = side * (3.4 + u * 1.2 + Math.random() ** 1.4 * (big ? 2.2 : 4.6));
        const wh = world.surface(ls, ld) + size * 0.5 * Math.exp(-(((ls - land) / 1.7) ** 2)) * (Math.abs(ld) < 5 ? 1 : 0.2);
        const to = world.world(ls, ld, wh, _q);
        const size1 = big ? 0.22 + Math.random() * 0.28 : 0.07 + Math.random() * 0.12;
        const stay = big && Math.random() < 0.34;
        lumps.lob(from.toArray(), to.toArray(), T * (0.78 + u * 0.12 + Math.random() * 0.22), size1 * power, stay ? () => this.settle(ls, ld, size1 * 0.74, side) : null);
      }
      for (let i = 0; i < 15; i++) {
        const w = world.world(plow.s - 1.2 + Math.random() * 1.6, side * (2 + Math.random() * 1.4), 1.2 + Math.random() * 1.2, _p);
        const o = 2.5 + Math.random() * 4.5;
        powder.emit(w.x, w.y, w.z, f.nx * side * o + f.tx * v * 0.8, 1.6 + Math.random() * 3, f.nz * side * o + f.tz * v * 0.8, { size: 0.8 + Math.random() * 0.8, grow: 2.2, life: 0.8 + Math.random() * 0.7, alpha: 0.3, drag: 1.9, rise: -2.2 });
      }
      this.tasks.after(T, () => {
        for (let i = 0; i < 9; i++) {
          const w = world.world(land + (Math.random() - 0.5) * 3, side * (3.6 + Math.random() * 1.4), world.surface(land, side * 4.2) + 0.2, _p);
          powder.emit(w.x, w.y, w.z, (Math.random() - 0.5) * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2, { size: 0.7, grow: 1.7, life: 0.7 + Math.random() * 0.5, alpha: 0.24, drag: 1.5, rise: -1 });
        }
      }, this);
    }
  }

  /** A lump that stays where it fell: rides up with the wall once the wall has finished rising. */
  settle(s, d, size, side) {
    this.tasks.after(0.3, () => {
      const c = this.world.chunkAt(s);
      if (!c) return;
      const w = this.world.world(s, d, this.world.surface(s, d) + size * 0.22, _p).sub(c.origin);
      c.putClod(w.x, w.y, w.z, size);
    }, this);
  }

  // ---------------------------------------------------------------- small snow
  /** Fine spray off the blade ends, lumps spilling over the heap, exhaust. */
  trail(dt, v) {
    const { plow, world } = this;
    const k = clamp(v / CRUISE);
    this.spray += dt * k * 34;
    const f = world.path.frame(plow.s - 1);
    while (this.spray > 1) {
      this.spray--;
      const side = Math.random() < 0.5 ? 1 : -1;
      const p = world.world(plow.s - 1.3 - Math.random() * 0.5, side * (2.7 + Math.random() * 0.5), 0.5 + Math.random() * 0.8, _p);
      const o = 1.4 + Math.random() * 2.6;
      if (Math.random() < 0.6) this.lumps.emit({ pos: p.toArray(), vel: [f.nx * side * o + f.tx * v * 0.5, 1.5 + Math.random() * 2.4, f.nz * side * o + f.tz * v * 0.5], size: 0.05 + Math.random() * 0.1, life: 0.8, floor: f.y + 1.0 });
      else this.powder.emit(p.x, p.y, p.z, f.nx * side * o * 0.8 + f.tx * v * 0.4, 0.8 + Math.random(), f.nz * side * o * 0.8 + f.tz * v * 0.4, { size: 0.5, grow: 1.5, life: 0.7, alpha: 0.17, drag: 2, rise: -0.8 });
    }
    // a nearly full heap sheds lumps over its crest: the sign that it is about to go
    const full = plow.pile.fill;
    if (k > 0.2 && full > 0.66 && Math.random() < dt * 26 * (full - 0.6)) {
      const x = (Math.random() - 0.5) * 5;
      const p = world.world(plow.s - 0.2 + Math.random() * 1.6, x, plow.pile.heightAt(x) * 0.95, _p);
      this.lumps.emit({ pos: p.toArray(), vel: [f.nx * Math.sign(x) * 1.6 + f.tx * (v + 1), 1.8, f.nz * Math.sign(x) * 1.6 + f.tz * (v + 1)], size: 0.1 + Math.random() * 0.14, life: 0.9, floor: f.y + 0.95 });
    }
    // a thin steady spill keeps the wall continuous between throws
    if (v > 0.5) { this.tired += v * dt; if (this.tired > 1.6) { this.tired = 0; for (const side of [1, -1]) world.addWall(plow.s - 2.2, side, 0.07 + Math.random() * 0.1, 1.1); } }
    // exhaust: puffs at idle, a hard chug while digging
    const pull = clamp(plow.accel / 5); // a thick breath when it pulls away
    this.steam += dt * (11 + 16 * k + 18 * this.strain + 22 * pull);
    if (this.steam > 1) {
      this.steam = 0;
      const p = plow.toWorld(plow.stack, _p);
      this.powder.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.5 + 0.3, 1.5 + this.strain * 1.6 + pull * 1.5, (Math.random() - 0.5) * 0.5, { size: 0.34, grow: 1.3 + this.strain * 0.7 + pull * 0.5, life: 1.25, alpha: 0.17 + Math.max(this.strain, pull) * 0.13, drag: 0.8, rise: 0.5 });
    }
  }
  shakeOff(pos, r) {
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * 6.28, o = 1.6 + Math.random() * 2.4;
      this.lumps.emit({ pos: [pos.x + Math.cos(a) * r * 0.6, pos.y + 0.5 + Math.random() * r * 1.6, pos.z + Math.sin(a) * r * 0.6], vel: [Math.cos(a) * o, 1.5 + Math.random() * 2, Math.sin(a) * o], size: 0.06 + Math.random() * 0.1, life: 0.7, floor: pos.y });
    }
    this.puff(pos, 0.7);
  }
  puff(pos, size = 0.6) {
    this.powder.emit(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 0.2, pos.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.5, 0.7 + Math.random(), (Math.random() - 0.5) * 1.5, { size, grow: 1.4, life: 0.6, alpha: 0.2, drag: 2, rise: -0.6 });
  }
  puffAt(m, n) {
    for (let i = 0; i < 3 + n * 2; i++) {
      const p = this.world.world(m.s - m.size[2] * 0.7 + Math.random(), (Math.random() - 0.5) * 4.6, 0.6 + Math.random() * 1.8, _p);
      this.powder.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 3, { size: 0.7, grow: 1.6, life: 0.7, alpha: 0.24, drag: 2, rise: -1 });
    }
  }

  // ---------------------------------------------------------------- homes
  onHouse(h) {
    this.streak = this.streakT > 0 ? this.streak + 1 : 0;
    this.streakT = 3.2;
    this.sfx.light(this.streak);
    if (h.row !== 1) return;
    this.tasks.after(0.75, () => this.greet(h), this);
    const post = this.convoy.members.find((m) => m.ch.kind === 'postman' && m.state === 'follow');
    if (post && h.mailbox) this.mail.push(h);
  }
  onSlab(p, f) {
    this.sfx.slab();
    for (let i = 0; i < 14; i++) {
      const u = (Math.random() - 0.5) * f.sc.x;
      const x = p.x + f.axis.x * u, z = p.z + f.axis.z * u;
      this.lumps.emit({ pos: [x, p.y + Math.random() * 0.4, z], vel: [f.dir.x * 2 * Math.random() + (Math.random() - 0.5), 1 + Math.random() * 2.4, f.dir.z * 2 * Math.random() + (Math.random() - 0.5)], size: 0.1 + Math.random() * 0.18, life: 1, floor: p.y - 0.15 });
      this.powder.emit(x, p.y + 0.2, z, (Math.random() - 0.5) * 2.4, 0.7, (Math.random() - 0.5) * 2.4, { size: 0.8, grow: 1.8, life: 0.8, alpha: 0.22, drag: 2, rise: -0.5 });
    }
  }
  /** Somebody steps onto the doorstep and waves. The pool recycles whoever has been out longest. */
  greet(h) {
    const o = this.villagers.reduce((a, b) => (b.t > a.t ? b : a));
    o.t = 0; o.home = h;
    o.v.object.position.copy(h.door);
    o.v.object.rotation.y = h.yaw;
    o.v.object.visible = true;
  }
  updateVillagers(dt) {
    for (const o of this.villagers) {
      if (!o.home) continue;
      o.t += dt;
      const k = o.t < 0.35 ? o.t / 0.35 : 1;
      const back = smoothstep(9, 9.5, o.t); // goes back in once the truck is gone
      o.v.object.scale.setScalar(Math.max(0.001, (k * (1.7 - 0.7 * k)) * (1 - back) * o.v.size));
      o.v.wave = smoothstep(0.3, 0.6, o.t) * (1 - smoothstep(5, 5.6, o.t));
      if (o.home.chunk) { // turn to follow the truck
        const d = o.v.object.position, p = this.plow.object.position;
        const a = Math.atan2(p.x - d.x, p.z - d.z), e = Math.atan2(Math.sin(a - o.home.yaw), Math.cos(a - o.home.yaw));
        o.v.object.rotation.y = o.home.yaw + clamp(e, -0.8, 0.8);
      }
      o.v.update(dt, 0);
      if (back >= 1) { o.home = null; o.v.object.visible = false; o.t = 99; }
    }
  }
  updateLetters(dt) {
    const post = this.convoy.members.find((m) => m.ch.kind === 'postman' && m.state === 'follow');
    if (this.mail.length) {
      const h = this.mail[0];
      if (!post || h.s < post.s - 6) this.mail.shift();
      else if (post.s > h.s - 1.5) { this.mail.shift(); this.throwLetter(post, h); }
    }
    if (this.letterPool.every((l) => l.t >= 2)) return; // nothing in the air
    const m = _m, q = _qt, e = _e;
    this.letterPool.forEach((l, i) => {
      if (l.t < 1) {
        l.t += dt / 0.6;
        const k = Math.min(1, l.t);
        _p.lerpVectors(l.a, l.b, k);
        _p.y += Math.sin(k * Math.PI) * 1.6;
        m.compose(_p, q.setFromEuler(e.set(k * 9, k * 12, 0)), _q.setScalar(k < 1 ? 1.15 : 0));
      } else { l.t = 2; m.makeScale(0, 0, 0); }
      this.letters.setMatrixAt(i, m);
    });
    this.letters.instanceMatrix.needsUpdate = true;
  }
  throwLetter(post, h) {
    const l = this.letterPool[this.letterI++ % this.letterPool.length];
    l.a = post.ch.object.position.clone().setY(post.ch.object.position.y + 1.6);
    l.b = h.mailbox.clone();
    l.t = 0;
    post.ch.toss = 1;
    this.sfx.letter();
  }

  // ---------------------------------------------------------------- story
  spawnMounds() {
    while (this.world.moundS(this.nextMound) + 8 < this.world.next * 64) {
      const n = this.nextMound++;
      this.mounds.push(new Mound({
        world: this.world, n, kind: CAST[n % CAST.length], cycle: Math.floor(n / CAST.length),
        actorMat: this.actorMat, snowMat: this.snowMat, lumpGeo: this.geo.clod, lumpMat: this.lumpMat, lumps: this.lumps,
      }));
    }
  }

  free(mound) {
    const { world, plow } = this;
    this.mounds.shift();
    mound.explode();
    const ch = createCharacter(this.actorMat, mound.kind, mound.cycle);
    this.rescued++;
    this.last = mound.kind;
    const name = (this.lastName = nameOf(mound.kind, mound.cycle));
    const f = world.path.frame(mound.s);
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * 6.28, o = 2 + Math.random() * 6.5, r = Math.random() * 1.8;
      this.lumps.emit({ pos: [f.x + Math.cos(a) * r, f.y + 0.6 + Math.random() * 2, f.z + Math.sin(a) * r], vel: [Math.cos(a) * o, 4 + Math.random() * 6, Math.sin(a) * o], size: 0.1 + Math.random() * 0.3, life: 1.6, floor: f.y + 0.95 });
    }
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.28, o = 2 + Math.random() * 5;
      this.powder.emit(f.x, f.y + 0.6 + Math.random() * 2, f.z, Math.cos(a) * o, 1 + Math.random() * 4, Math.sin(a) * o, { size: 1.2 + Math.random(), grow: 2.4, life: 1 + Math.random() * 0.8, alpha: 0.3, drag: 1.8, rise: -1.5 });
    }
    mound.dispose();
    plow.pile.fill = Math.max(plow.pile.fill, 0.75);
    this.dump(1.25);
    for (const side of [1, -1]) this.tasks.after(0.5, () => { world.addWall(mound.s - 1, side, 0.7, 2); world.addWall(mound.s + 1.5, side, 0.5, 2); }, this);
    this.convoy.add(ch, mound.s + 0.4, 0);
    this.sfx.chord();
    this.tasks.after(0.62, () => this.sfx.voice(mound.kind), this);
    this.setPhase('rescued');
    this.ui?.toast(`${name}得救了`, this.rescued === 1 ? '他想跟着你一起走' : `一共救出 ${this.rescued} 位`);
  }

  onMember(k, m) {
    if (k === 'land') { this.sfx.hop(); for (let i = 0; i < 8; i++) this.puff(m.ch.object.position, 0.8); }
    if (k === 'lap' || k === 'joined') this.sfx.voice(m.ch.kind);
    if (k === 'bark') this.sfx.bark(2);
    if (k === 'farewell') { this.sfx.farewell(); this.tasks.after(0.6, () => this.sfx.voice(m.ch.kind), this); this.say(`${NAMES[m.ch.kind]}到家了，挥手说再见`, 4); }
    if (k === 'home') this.sfx.light(7);
  }

  /** Tap somebody in the line and they hop and answer; tap the truck and it honks. */
  greetAt(ray) {
    let best = null, bd = Infinity;
    for (const m of this.convoy.members) {
      const d = ray.distanceSqToPoint(_p.copy(m.ch.object.position).setY(m.ch.object.position.y + 1));
      const r = m.ch.radius + 0.7;
      if (d < r * r && d < bd) { bd = d; best = m; }
    }
    if (best) { best.ch.wave = 1.6; best.hop = 1; best.ch.bark = 1; this.sfx.voice(best.ch.kind); } else if (ray.distanceSqToPoint(_p.copy(this.plow.object.position).setY(this.plow.object.position.y + 1.6)) < 5) { this.sfx.voice('van'); this.plow.kick(0.5); }
  }

  setPhase(p) {
    if (this.phase === p) return;
    this.phase = p; this.phaseT = 0;
    if (p === 'spotted') this.sfx.notice();
    if (p === 'digging') this.sfx.thud();
  }
  say(text, hold = 0) { this.hint = text; this.hintHold = hold; }

  story(dt, mound) {
    const { plow, convoy } = this;
    const gap = mound && this.mounds[0] === mound ? mound.contactS - plow.s : Infinity;
    if (this.phase === 'rescued') {
      if (!convoy.busy && this.phaseT > 3) this.setPhase('cruise');
    } else if (gap < 0.5) this.setPhase('digging');
    else if (gap < 30) this.setPhase('spotted');
    else this.setPhase('cruise');

    this.hintHold -= dt;
    if (this.phase === 'digging') this.say(this.strain > 0.3 || mound.progress > 0 ? '顶住！继续按' : '碰到雪堆了，按住往里拱');
    else if (this.phase === 'rescued') this.say(`${this.lastName}得救了，${this.last === 'dog' || this.last === 'deer' ? '它' : this.last === 'van' ? '挂上绳子' : '他'}跟上来了`);
    else if (this.phase === 'spotted') this.say('前面雪里好像有东西……');
    else if (this.hintHold <= 0) this.say(this.idleHint());
  }
  idleHint() {
    if (this.ui?.touch) return this.everDrove && this.held > 3 ? '松手就停 · 双指转视角' : '按住右下角按钮往前开';
    return this.everDrove && this.held > 4 ? '松手就停，不着急 · 右键拖动转视角' : '按住空格或拖动铲雪车往前开 · 右键拖动转视角';
  }

  get metres() { return Math.max(0, Math.floor(this.plow.s - START_S)); }
  get digFocus() {
    if (this.phase === 'digging') return 1;
    if (this.phase === 'rescued') return 0.75;
    if (this.phase === 'spotted') { const g = this.mounds[0].contactS - this.plow.s; return 0.55 * smoothstep(18, 3, g); }
    return 0;
  }
}
export { ROAD };
