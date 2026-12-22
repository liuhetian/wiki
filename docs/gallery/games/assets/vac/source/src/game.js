import * as THREE from 'three';
import { P, BEAN_RGB, css, rgb } from './palette.js';
import { shared, updateVisibility, knock, ALWAYS_SEEN } from './fx/light.js';
import { bodyMaterial, hullMaterial } from './fx/materials.js';
import { lineMaterial } from './fx/lines.js';
import { rayHit } from './world/collide.js';
import { Slot } from './world/slot.js';
import { Room, WALL } from './world/room.js';
import { ROOMS } from './rooms/layouts.js';
import { Robot, ROBOT } from './actors/robot.js';
import { Cat } from './actors/cat.js';
import { Pilot } from './actors/pilot.js';
import { Guide } from './actors/guide.js';
import { Trail } from './fx/trail.js';
import { Jets, Sparks } from './fx/jet.js';
import { EVENTS, eventFor } from './events/index.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SEED = 20417;

/** Game rules and story: rooms coming and going, the cat, counting, sounds. No rendering here. */
export class Game {
  constructor({ scene, rig, sfx, ui, refl, mirror, touch }) {
    Object.assign(this, { scene, rig, sfx, ui, refl, mirror, touch });
    this.roomRoot = new THREE.Group();
    scene.add(this.roomRoot);
    this.slots = [new Slot(refl), new Slot(refl)];
    // the second slot starts with the same programs, so nothing compiles at the first door
    this.actorMats = {
      shell: bodyMaterial({ self: 1.25, rim: 0.5, accent: { value: new THREE.Color(0x5a648c) } }),
      body: bodyMaterial({}), glass: bodyMaterial({ transparent: true, opacity: 0.3 }), hull: hullMaterial({}), line: lineMaterial({ seen: ALWAYS_SEEN, halo: 0.12 }),
    };
    this.trail = new Trail(scene);
    this.jets = new Jets(scene);
    this.sparks = new Sparks(scene);
    this.robot = new Robot({ scene, mats: this.actorMats, hooks: {
      rgb: BEAN_RGB,
      onEat: (c) => this.ate(c),
      onBeat: (colors, r) => this.beat(r),
      onPuff: (colors, r) => this.puff(colors, r),
      onBump: (v, o, r) => this.bumped(v, o, r),
    } });
    this.robots = [this.robot];
    this.cat = new Cat(scene, sfx);
    this.guide = new Guide(scene);
    this.hum = sfx.loop({ kind: 'osc', wave: 'triangle', freq: 62, vol: 0.17 });
    this.whirr = sfx.loop({ kind: 'osc', wave: 'triangle', freq: 310, vol: 0.05 }); // the part of the motor a phone speaker can play
    this.air = sfx.loop({ kind: 'noise', freq: 620, q: 0.6, vol: 0.12 });
    this.purr = sfx.purrLoop(25, 120, 0.16);
    this.input = { ground: null, dir: null, forward: false }; // filled by main.js
    this.auto = null;
    this.seed = SEED;
    this.start(1);
  }

  // ---------------------------------------------------------------- rooms
  /** Throw everything away and begin in room `index` (1 = the real beginning). */
  start(index = 1, { event, type } = {}) {
    for (const r of [this.current, this.next, this.leaving]) r?.dispose();
    this.current = this.next = this.leaving = null;
    this.robots = [this.robot];
    this.trail.clear(); this.jets.clear(); this.sparks.clear();
    this.cat.hide(); this.guide.reset();
    this.look = this.aim = this.detour = null;
    shared.uSweep.value = 0;
    this.forced = event !== undefined || type !== undefined ? { index, event, type } : null; // event null = none
    this.eaten = 0; this.beats = 0; this.combo = 0; this.comboT = 0; this.roomTime = 0; this.idle = 0;
    this.time = 0; this.pingT = 0; this.seenEvents = this.seenEvents ?? new Set();
    this.story = ''; this.catAt = undefined;
    this.current = this.makeRoom(index, this.slots[0], 0, 0);
    const c = this.current;
    c.state = 'closed';
    this.robot.reset(c.entryX, c.z0 - 2.2, Math.PI);
    this.robot.heading = Math.PI + clamp((c.exitX - c.entryX) * -0.03, -0.3, 0.3);
    c.slot.soakFrom(c.entryX, c.z0 - 2, index === 1 ? 9 : 5, 0.25);
    // until the first touch a ring on the floor says "press here"
    this.fresh = this.robot.asleep = index === 1;
    if (this.fresh) this.robot.power = 0;
    this.first = { x: c.entryX + Math.sin(this.robot.heading) * 5, z: this.robot.z + Math.cos(this.robot.heading) * 5 };
    if (index > 2) this.cat.rideOn(this.robot); else if (index === 2) this.seatCat();
    this.next = this.makeRoom(index + 1, this.slots[1], c.exitX, c.z1 - WALL);
    this.next.openEntry(); // its low inner doors would only stand hidden behind ours
    this.rig.reset(this.robot, this.bounds());
    this.ui.hideToast?.();
  }

  makeRoom(index, slot, doorX, z0) {
    const f = this.forced?.index === index ? this.forced : null;
    const type = f?.type ?? (index - 1) % ROOMS.length;
    const event = f?.event ? EVENTS[f.event] : f?.event === null ? null : eventFor(index, this.seed);
    const room = new Room({ game: this, slot, index, type, event, seed: (this.seed * 31 + index * 7919) >>> 0, doorX, z0 });
    if (index === 2) this.catWaits = room;
    return room;
  }

  /**
   * Build a room of some type far away so its shaders can be compiled before anybody gets there.
   * `work(objects, x, z)` may take its time (compileAsync); then the room is thrown away. The spare
   * slot stays: its materials keep the programs alive.
   */
  async rehearse(index, work) {
    this.spare ??= new Slot(this.refl);
    const { look, story } = this;
    const room = new Room({ game: this, slot: this.spare, index, type: (index - 1) % ROOMS.length, event: index === 3 ? EVENTS.twin : index === 5 ? EVENTS.dog : null, seed: 99 + index, doorX: 0, z0: -4000 });
    Object.assign(this, { look, story });
    room.beans.upload();
    await work([room.group, this.cat.object, ...(room.guests ?? []).map((b) => b.object)], room.ox, room.oz);
    room.dispose();
    for (const r of [this.leaving, this.current, this.next]) for (const f of r?.rebind ?? []) f();
  }

  seatCat() {
    const c = this.current, s = c.L.sofa;
    if (!s) { this.cat.rideOn(this.robot); return; }
    const o = -0.9, x = s.x + Math.cos(s.ry) * o + Math.sin(s.ry) * 0.35, z = s.z - Math.sin(s.ry) * o + Math.cos(s.ry) * 0.35;
    this.cat.sitAt(c.ox + x, s.y, c.oz + z, s.ry);
  }

  bounds() {
    const c = this.current;
    return { x0: c.x0, x1: c.x1, z0: c.z1, z1: c.z0 };
  }

  /** The robot is through the door: shut it, forget the old room, prepare another one. */
  advanceRoom() {
    this.leaving = this.current;
    this.current = this.next;
    this.next = null;
    this.leaveT = 0.95;
    const c = this.current;
    c.closeEntry();
    c.slot.soakFrom(c.entryX, c.z0 - 1, 2.8, 2.2);
    this.roomTime = 0; this.story = ''; this.look = null;
    this.robots = [this.robot, ...(c.guests ?? [])];
    if (c.index === 2 && this.cat.state === 'none') this.seatCat();
    if (c.index > 2 && this.cat.state !== 'ride') this.cat.rideOn(this.robot);
    this.ui.toast(c.def.name, `第 ${c.index} 间`);
    this.onRoom?.(c);
  }

  // ---------------------------------------------------------------- reactions
  ate() {
    this.eaten++; this.feeding.eaten++;
    this.comboT = 0.42;
    this.combo = Math.min(160, this.combo + 1);
    this.sfx.bean(this.combo / 13);
  }

  /** A lap of the ring is complete: the robot holds its breath... */
  beat(r) {
    if (r !== this.robot) return;
    this.combo = Math.min(this.combo, 40); // the run of notes starts over with the ring, so every lap is one climb
    this.beats++; this.sfx.beat(); this.cat.perk(0.8);
  }

  /** ...and lets go: a band of everything it ate, out of the back. */
  puff(colors, r) {
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    let free = 9;
    for (const o of this.current.solids()) if (o.wall) free = rayHit(o, r.x - fx * 1.2, r.z - fz * 1.2, -fx, -fz, free);
    this.jets.fire(r, colors, free);
    for (let i = 0; i < 46; i++) {
      const c = colors[(i * 7) % colors.length], a = (Math.random() - 0.5) * 1.1, v = 4 + Math.random() * 10;
      const dx = -(fx * Math.cos(a) + fz * Math.sin(a)), dz = -(fz * Math.cos(a) - fx * Math.sin(a));
      this.sparks.emit(r.x - fx * 1.2, 0.35, r.z - fz * 1.2, dx * v, 0.8 + Math.random() * 3, dz * v, c, { size: 0.05 + Math.random() * 0.07, life: 0.6 + Math.random() * 0.8, g: 3.5, drag: 2.2, gain: 2.2 });
    }
    if (r === this.robot) this.rig.push(fx * 1.8, 0.9, fz * 1.8);
  }

  bumped(v, o, r) {
    const side = Math.sign((o.x - r.x) * Math.cos(r.heading) - (o.z - r.z) * Math.sin(r.heading)) || 1;
    o.onHit?.(v, side, this, r);
    if (r !== this.robot) return;
    this.sfx.bump(v);
    this.rig.push(-r.hitNx * v * 0.3, -v * 0.1, -r.hitNz * v * 0.3);
    if (this.cat.state === 'ride') this.cat.bumped(v);
    const px = r.x - r.hitNx * r.R, pz = r.z - r.hitNz * r.R, c = rgb(this.current.def.accent);
    knock(0, px, pz, Math.min(1.6, 0.35 + v * 0.17));
    for (let i = 0; i < Math.min(14, 3 + v * 1.4); i++) {
      const a = Math.random() * 6.28, s = 0.8 + Math.random() * 2.4;
      this.sparks.emit(px, 0.3, pz, Math.cos(a) * s + r.hitNx * 1.5, 1 + Math.random() * 2, Math.sin(a) * s + r.hitNz * 1.5, c, { size: 0.05, life: 0.35 + Math.random() * 0.3, g: 7, gain: 1.6 });
    }
  }

  onDoor(room) { this.sfx.door(); this.rig.push(0, -1.6, 0); this.pingT = 2.2; knock(1, room.exitX, room.z1, 2.2); }
  onTank() { this.seenEvents.add('tank'); }

  // ---------------------------------------------------------------- simulation
  /** One step of at most 1/30 s. */
  update(dt) {
    if (!(dt > 1e-5)) return; // accelerations divide by it
    const { robot, current: c } = this;
    shared.uTime.value += dt;
    for (const q of shared.uKnock.value) q.z += dt;
    this.time += dt; this.roomTime += dt;

    // what is solid right now
    const obs = c.solids();
    if (this.next && c.openK > 0.5) obs.push(...this.next.solids());

    // steering: autopilot, pointer, or keys
    if (this.auto) this.drive(dt); else robot.wish = this.around(dt, this.readInput());
    this.idle = robot.wish ? 0 : this.idle + dt;
    if (robot.wish && this.fresh) { // switched on
      this.fresh = robot.asleep = false;
      robot.wink(0.3); robot.squashV += 2.5; robot.power = 0.6;
      this.sfx.beep(true);
    }
    robot.update(dt, obs);
    for (let i = 1; i < this.robots.length; i++) this.robots[i].update(dt, obs.filter((o) => o.owner !== this.robots[i]));

    // headlights: how far each ray gets
    this.robots.forEach((r) => {
      const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
      const lx = r.x + fx * 0.9, lz = r.z + fz * 0.9;
      const near = obs.filter((o) => o.light && o.owner !== r && (o.r !== undefined ? Math.hypot(o.x - lx, o.z - lz) - o.r : 0) < 26);
      updateVisibility(r.row, lx, lz, r.heading, (x, z, dx, dz, max) => { let m = max; for (const o of near) m = rayHit(o, x, z, dx, dz, m); return m; });
    });

    // a little more pull while mopping up, so the last stragglers are not a chore
    robot.reach = ROBOT.reach * (1 + 0.18 * clamp((c.progress - 0.6) / 0.25, 0, 1));
    for (const r of this.robots) r.load = 0;
    this.feeding = c;
    c.beans.update(dt, this.robots, obs);
    // suction reaches across the sill, and what was in the air behind the robot still comes along
    if (this.next && c.openK > 0.5) { this.feeding = this.next; this.next.beans.update(dt, [robot], obs); }
    if (this.leaving) { this.feeding = this.leaving; this.leaving.beans.update(dt, [robot, ...(this.leaving.guests ?? [])], this.leaving.solids()); }
    c.slot.update(dt, robot);
    if (this.next && c.openK > 0.3) this.next.slot.update(dt, robot, false);

    c.update(dt);
    this.next?.update(dt);
    if (c.done && c.state === 'closed') { this.next?.openEntry(); c.open(); }

    // over the sill: front wheels, then back wheels
    if (this.next && c.openK > 0.5) {
      const past = c.z1 - robot.z, n = past > 0.55 ? 2 : past > -0.75 ? 1 : 0;
      if (n > (c.sill ?? 0)) { robot.tiltVX += n === 1 ? -1.5 : 1.3; robot.squashV += 1.6; this.sfx.sill(n); this.rig.push(0, -0.35, 0); }
      c.sill = Math.max(c.sill ?? 0, n);
    }
    // through the door?
    if (this.next && c.openK > 0.5 && robot.z < this.next.z0 - 1.35) this.advanceRoom();
    if (this.leaving) {
      this.leaveT -= dt;
      this.leaving.slot.gain.value = clamp(this.leaveT / 0.8, 0, 1);
      this.leaving.beans.uGain.value = clamp(this.leaveT / 0.8, 0, 1);
      if (this.leaveT <= 0) {
        const slot = this.leaving.slot;
        this.leaving.dispose();
        this.leaving = null;
        slot.beans.uGain.value = 1;
        const now = this.current;
        this.next = this.makeRoom(now.index + 1, slot, now.exitX, now.z1 - WALL);
        this.next.openEntry(); // its low inner doors would only stand hidden behind ours
      }
    }

    this.updateCat(dt);
    this.guide.update(dt, this);
    const m = robot.mouthCol, a = rgb(this.current.def.accent);
    _c.setRGB(0.25 * a[0] + m.r * 0.75, 0.25 * a[1] + m.g * 0.75, 0.25 * a[2] + m.b * 0.75);
    this.trail.update(robot.x, robot.z, _c, dt);
    // dust drifting through the headlight
    this.dust = (this.dust ?? 0) - dt;
    if (this.dust <= 0 && robot.lamp > 0.6) {
      this.dust = 0.09;
      const a2 = robot.heading + (Math.random() - 0.5) * 0.75, d = 1.6 + Math.random() * 3.6;
      this.sparks.emit(robot.x + Math.sin(a2) * d, 0.15 + Math.random() * 0.75, robot.z + Math.cos(a2) * d, (Math.random() - 0.5) * 0.5, 0.12, (Math.random() - 0.5) * 0.5, DUST, { size: 0.022 + Math.random() * 0.018, life: 0.9 + Math.random() * 0.9, g: -0.05, drag: 0.3, gain: 0.75 });
    }
    this.jets.update(dt);
    this.sparks.update(dt);

    // pitch of the bean blips falls back when the stream stops
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = Math.max(0, this.combo - dt * 160);
    const sp = Math.min(1, robot.speed / 9);
    this.hum.set(0.22 + sp * 0.5, 56 + sp * 46 + Math.abs(robot.spinRate) * 2.5);
    this.whirr.set(robot.power * (0.2 + sp * 0.5) + Math.min(0.35, robot.flow * 0.02), 296 + sp * 120 + Math.min(90, robot.flow * 5));
    this.air.set(0.25 * robot.power + Math.min(0.75, robot.flow * 0.05), 560 + robot.flow * 30 + sp * 200);
    this.purr.set(this.cat.state === 'ride' ? 0.8 : 0, 0);

    // leftovers flash now and then once the way out is open
    this.pingT -= dt;
    const ping = this.current.beans.uPing.value;
    const searching = this.guide.dry > 1.6;
    if (searching || (this.current.done && this.current.state !== 'closed')) {
      if (this.pingT <= 0) this.pingT = 4.2;
      const u = 1 - this.pingT / 2.2;
      ping.set(robot.x, robot.z, u * 34, this.pingT < 2.2 ? 1 : 0);
    } else ping.w = 0;

    // glance at what matters: the cat on its errand, the door as it opens
    const cat = this.cat.object.position, away = ['run', 'dig', 'idle'].includes(this.cat.state);
    this.rig.glance = away ? { x: cat.x, z: cat.z, w: 0.3 } : c.state === 'opening' ? { x: c.exitX, z: c.z1, w: 0.22 } : null;
    this.rig.tiltGoal = clamp((c.z1 + 12 - robot.z) / 8, 0, 1) * (c.L.mirror ? 0.4 : 0.1);
    this.rig.update(dt, robot, this.bounds());
  }

  /**
   * It is a robot, after all: when the player keeps pushing it against something, it looks up a way
   * round on the room's map and takes it. Steering somewhere else cancels the detour at once.
   */
  around(dt, w) {
    const { robot: r, current: c } = this;
    if (!w) { this.pushing = 0; this.detour = null; return w; }
    const d = this.detour;
    if (d) {
      d.t -= dt;
      while (d.pts.length && Math.hypot(d.pts[0][0] - r.x, d.pts[0][1] - r.z) < 0.9) d.pts.shift();
      if (d.t > 0 && d.pts.length && w.x * d.x + w.z * d.z > 0.5) {
        const dx = d.pts[0][0] - r.x, dz = d.pts[0][1] - r.z, L = Math.hypot(dx, dz);
        return { x: dx / L, z: dz / L, k: Math.max(0.6, w.k) };
      }
      this.detour = null;
    }
    this.pushing = r.speed < 0.8 && w.k > 0.3 ? (this.pushing ?? 0) + dt : 0;
    if (this.pushing > 0.5) {
      this.pushing = 0;
      const to = this.aim ?? { x: r.x + w.x * 8, z: r.z + w.z * 8 }, pts = c.nav.route(r.x, r.z, to.x, to.z);
      if (pts.length > 1) this.detour = { pts, t: 2.6, x: w.x, z: w.z };
    }
    return w;
  }

  readInput() {
    const { input, robot, rig } = this;
    this.aim = null;
    if (input.dir) { // keys or touch stick, relative to the view
      const [dx, dy] = input.dir, L = Math.hypot(dx, dy);
      if (L < 0.08) return null;
      const c = Math.cos(rig.yaw), s = Math.sin(rig.yaw);
      return { x: (dx * c + dy * s) / L, z: (-dx * s + dy * c) / L, k: Math.min(1, L) };
    }
    const g = input.ground?.();
    if (g) {
      this.aim = { x: g.x, z: g.z };
      const dx = g.x - robot.x, dz = g.z - robot.z, d = Math.hypot(dx, dz);
      return d < 0.45 ? null : { x: dx / d, z: dz / d, k: clamp((d - 0.3) / 3.4, 0.05, 1) };
    }
    if (input.forward) return { x: Math.sin(robot.heading), z: Math.cos(robot.heading), k: 1 };
    return null;
  }

  /** Autopilot for demos and long runs: clean, then leave through the door. */
  drive(dt) {
    const { robot: r, current: c } = this;
    const p = this.auto;
    if (c.state === 'open' || c.openK > 0.6) {
      if (!this.autoOut) { this.autoOut = true; p.go(c, c.exitX, c.z1 + 1.7); }
      const near = Math.hypot(r.x - c.exitX, r.z - (c.z1 + 1.7)) < 1.2 || r.z < c.z1 + 0.6;
      if (near || this.autoThru) {
        this.autoThru = true;
        const dx = c.exitX - r.x, dz = c.z1 - WALL - 4 - r.z, d = Math.hypot(dx, dz);
        r.wish = { x: dx / d, z: dz / d, k: 0.8 };
      } else p.update(dt, c, this.robots);
      return;
    }
    if (this.autoOut) { this.autoOut = this.autoThru = false; p.route = []; }
    p.update(dt, c, this.robots);
  }

  updateCat(dt) {
    const { cat, current: c, robot } = this;
    if (cat.state === 'none') return;
    cat.tint.value.lerp(_c.set(c.def.accent), Math.min(1, dt * 1.5));
    if (c.index === 2 && cat.state === 'sofa' && c.progress > 0.4) {
      cat.robot = robot;
      this.sfx.meow({ pitch: 1.05, dur: 0.6 });
      cat.leapTo((v) => cat.saddle(v), { dur: 0.75, height: 2.4, then: () => { cat.rideOn(robot); robot.squashV -= 5; this.rig.push(0, -1.4, 0); this.sfx.meow({ pitch: 1.25, dur: 0.35, vol: 0.12, delay: 0.35 }); this.catAt = this.time; } });
    }
    // duck under table tops
    let low = this.catLow ?? 0;
    if (cat.state === 'ride') {
      const x = robot.x - c.ox, z = robot.z - c.oz, ahead = 0.16;
      const px = x + robot.vx * ahead, pz = z + robot.vz * ahead;
      for (const t of c.L.covers) if (Math.abs(px - t.x) < t.w / 2 + 0.75 && Math.abs(pz - t.z) < t.d / 2 + 0.75 && t.h < 2.9) low = Math.max(low, t.h < 2 ? 1.5 : 0.9);
    }
    cat.crouchGoal = low;
    this.catLow = 0;
    const at = cat.object.position;
    cat.update(dt, { look: this.look, robot, camYaw: this.rig.yaw, lit: c.slot.litAt(at.x, at.z) });
  }

  // ---------------------------------------------------------------- per frame
  upload() {
    this.current.beans.upload(); this.next?.beans.upload(); this.leaving?.beans.upload();
    this.trail.upload(); this.sparks.upload();
    const { ui, current: c } = this;
    ui.accent(css(c.def.accent));
    ui.meter(`第 ${c.index} 间 · 已吸 ${this.eaten.toLocaleString('en-US')} 颗`);
    ui.progress(c.progress);
    const [text, hot] = this.hint();
    ui.hint(text, hot);
  }

  hint() {
    const c = this.current;
    if (c.state !== 'closed') return ['门开了，去下一间', true];
    if (c.index === 2 && this.cat.state === 'sofa') return ['沙发上好像有什么在看你……', false];
    if (this.catAt !== undefined && this.time - this.catAt < 4.5) return ['猫上车了，坐稳', true];
    if (this.story) return [this.story, false];
    if (this.guide.dry > 2.5 && c.progress > 0.55) return ['剩下的在角落里，点「俯瞰」看看', false];
    if (this.time > 25 && this.idle < 6 && c.index < 3) return [c.index === 1 && c.progress < 0.9 ? '吸到九成，对面的门就会开' : '', false];
    if (c.index >= 3 && this.idle < 6) return ['', false];
    return [this.touch ? '按住拖动' : '按住拖动，机器人跟着走 · 开进豆子堆里试试', false];
  }

  state() {
    const c = this.current;
    return {
      room: c.index, type: c.def.id, name: c.def.name, event: c.event?.id ?? null, door: c.state, progress: +c.progress.toFixed(3),
      eaten: this.eaten, roomBeans: c.total, left: c.beans.count, active: c.beans.active, beats: this.beats, ring: +this.robot.fill.toFixed(2),
      cat: this.cat.state, catPose: { lean: +this.cat.lean.toFixed(2), tail: +this.cat.tail.toFixed(2), ears: +this.cat.ears.toFixed(2), crouch: +this.cat.crouch.toFixed(2) },
      robot: { x: +this.robot.x.toFixed(2), z: +this.robot.z.toFixed(2), heading: +this.robot.heading.toFixed(2), speed: +this.robot.speed.toFixed(2) },
      story: c.story?.state?.() ?? null, time: +this.time.toFixed(1), roomTime: +this.roomTime.toFixed(1),
    };
  }

  setAuto(on) { this.auto = on ? new Pilot(this.robot, { speed: 1 }) : null; this.autoOut = this.autoThru = false; if (!on) this.robot.wish = null; }
}

const _c = new THREE.Color();
const DUST = rgb(P.lamp);
