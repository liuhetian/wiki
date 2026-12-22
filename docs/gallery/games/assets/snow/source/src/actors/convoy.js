import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, wrapAngle, TAU } from '../core/util.js';
import { Rope } from './characters.js';
import { TAIL } from './plow.js';

const MAX = 5; // when a sixth joins, the head of the line goes home
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3();

/**
 * Everybody who follows the truck. Every member has its own road coordinates (s, d); the order and
 * the gaps are decided along the road only, never from world positions, so bends cannot mix the
 * line up.
 *
 * Member states: leap → shake → lap → join → follow → farewell → home (gone) | parked
 */
export class Convoy {
  constructor({ scene, world, actorMat, tasks, fx, onEvent }) {
    Object.assign(this, { scene, world, actorMat, tasks, fx, onEvent });
    this.members = [];
    this.leavers = [];
    this.parked = [];
    this.gap = 0; // extra room behind the truck while somebody runs a lap around it
  }

  get following() { return this.members.filter((m) => m.state === 'follow').length; }
  get busy() { return this.members.some((m) => m.state === 'leap' || m.state === 'shake' || m.state === 'lap'); }
  /** Whoever is saying goodbye right now (not while still rolling along). */
  get parting() { return this.leavers.find((m) => m.state === 'bye' || m.state === 'walk' || m.state === 'enter') ?? null; }
  /** Length of the line behind the truck, for the camera. */
  get length() { return this.members.reduce((a, m) => a + m.ch.len + 0.8, 0); }

  add(ch, s, d) {
    this.scene.add(ch.object);
    const m = { ch, s, d, h: 1, vs: 0, vd: 0, yaw: 0, state: 'leap', t: 0, s0: s, hop: 0, slot: 0 };
    if (ch.towed) m.rope = new Rope(this.scene, this.actorMat);
    if (m.rope) m.rope.mesh.visible = false;
    this.members.push(m);
    if (this.members.length > MAX) {
      const first = this.members.find((x) => x.state === 'follow' || x.state === 'join');
      if (first) this.sendHome(first);
    }
    return m;
  }

  sendHome(m) {
    this.members.splice(this.members.indexOf(m), 1);
    m.state = 'leaving'; // keeps rolling along in front of the line until its doorstep comes up
    m.home = null;
    this.leavers.push(m);
  }

  /** Distance behind the blade tip for each member, from the truck's hook backward. */
  slots() {
    let off = TAIL + 1.5 + this.gap;
    const lead = this.leavers.filter((m) => m.state === 'leaving');
    for (const m of lead) { m.slot = off + m.ch.len / 2; off += m.ch.len + 0.8; }
    for (const m of this.members) {
      if (m.ch.towed && m.ch.kind === 'van') off += 0.9;
      m.slot = off + m.ch.len / 2;
      off += m.ch.len + 0.8;
    }
  }

  surface(s, d) { return this.world.surface(s, d); }

  update(dt, t, plowS, plowV, pileFill) {
    this.gap += ((this.busy ? 3.2 : 0) - this.gap) * damp(2.5, dt);
    this.slots();
    for (const m of this.members) this.step(m, dt, t, plowS, plowV, pileFill);
    for (let i = this.leavers.length - 1; i >= 0; i--) {
      const m = this.leavers[i];
      this.stepLeaver(m, dt, t, plowS, plowV);
      if (m.state === 'gone') { this.free(m); this.leavers.splice(i, 1); }
      if (m.state === 'parked') { this.leavers.splice(i, 1); this.parked.push(m); }
    }
    for (let i = this.parked.length - 1; i >= 0; i--) { // freed when their stretch of road goes
      const m = this.parked[i];
      m.ch.wave = Math.max(0, m.ch.wave - dt * 0.3);
      m.ch.update(dt, 0);
      if (m.s < this.world.first * 64) { this.free(m); this.parked.splice(i, 1); }
    }
    for (const m of [...this.members, ...this.leavers]) this.drawRope(m);
  }

  step(m, dt, t, plowS, plowV, pileFill) {
    m.t += dt;
    const { ch } = m;
    const big = ch.kind === 'van';
    if (m.state === 'leap') {
      // out of the snow in an arc, landing on the fresh snow ahead and toward the viewer
      const T = 0.8, k = clamp(m.t / T);
      m.s = lerp(m.s0, plowS + 5.2, k);
      m.d = lerp(0, big ? -0.6 : -1.6, k);
      const ground = lerp(0.4, this.surface(m.s, m.d), k);
      this.pose(m, dt, ground + Math.sin(k * Math.PI) * (big ? 2.6 : 3.6), big ? k * TAU : k * TAU * 1.0, 0);
      ch.wave = 1;
      if (k >= 1) { m.state = 'shake'; m.t = 0; this.onEvent('land', m); }
      return;
    }
    if (m.state === 'shake') {
      const w = Math.sin(m.t * 42) * Math.max(0, 1 - m.t / 0.85);
      m.s += plowV * dt;
      this.pose(m, dt, this.surface(m.s, m.d) + Math.abs(w) * 0.1, w * 0.32, 0);
      ch.body.rotation.z += w * 0.16;
      ch.wave = 1;
      if (Math.random() < dt * 60) this.fx.shakeOff(ch.object.position, ch.radius);
      if (m.t > 0.75) { m.state = 'lap'; m.t = 0; this.onEvent('lap', m); }
      return;
    }
    if (m.state === 'lap') {
      // once around the truck, over both snow walls
      const T = big ? 3.7 : 2.9, k = clamp(m.t / T);
      const kk = k * k * (3 - 2 * k) * 0.6 + k * 0.4;
      const a0 = big ? -0.1 : -0.3, a = a0 + kk * (TAU + Math.PI * 0.72 - 0.3);
      const A = big ? 9.2 : 8.4, B = big ? 4.9 : 4.4;
      const s = plowS - 4.2 + Math.cos(a) * A, d = Math.sin(a) * B;
      const enter = smoothstep(0, 0.12, k);
      const ns = lerp(m.s, s, enter), nd = lerp(m.d, d, enter);
      m.vs = (ns - m.s) / dt; m.vd = (nd - m.d) / dt;
      m.s = ns; m.d = nd;
      const hop = big ? Math.abs(Math.sin(m.t * 5)) * 0.14 : Math.abs(Math.sin(m.t * 7.5)) * 0.42;
      this.pose(m, dt, this.surface(m.s, m.d) + hop, 0, 1);
      ch.wave = 0.6;
      if (Math.random() < dt * 14) this.fx.puff(ch.object.position, 0.5);
      if (k >= 1) { m.state = 'join'; m.t = 0; }
      return;
    }
    // join / follow: chase the slot along the road only
    let goal = plowS - m.slot, lane = 0;
    if (ch.free && m.state === 'follow') [goal, lane] = this.roam(m, dt, plowS, pileFill);
    else if (ch.kind === 'postman') lane = 0.55;
    else if (ch.kind === 'kid') lane = Math.sin(m.t * 1.6) * 0.75;
    else if (ch.kind === 'deer') lane = Math.sin(m.t * 0.6) * 0.3;
    const e = goal - m.s;
    let v = plowV * (m.state === 'follow' || e > 0 ? 1 : 0) + e * (ch.free ? 2.2 : 3.2);
    const top = ch.free ? 12 : 11;
    v = clamp(v, m.state === 'join' ? -4.5 : -2.5, top);
    if (Math.abs(e) < 0.05 && Math.abs(plowV) < 0.05) v = 0;
    m.vs += (v - m.vs) * damp(ch.free ? 9 : 7, dt);
    if (plowV < 0.03 && Math.abs(m.vs) < 0.12) m.vs = 0;
    m.s += m.vs * dt;
    // while joining stay out on the side until the line has gone past
    const side = m.state === 'join' && Math.abs(e) > 1.6 ? Math.sign(m.d || -1) * 3.6 : lane;
    const pd = m.d;
    m.d += (side - m.d) * damp(m.state === 'join' ? 2.4 : ch.free ? 4 : 3, dt);
    m.vd = (m.d - pd) / dt;
    if (m.state === 'join' && Math.abs(e) < 0.7 && Math.abs(m.d - lane) < 0.8) { m.state = 'follow'; m.t = 0; this.onEvent('joined', m); }
    const ground = this.surface(m.s, m.d);
    m.hop = Math.max(0, m.hop - dt * 1.8); // tapped: one happy jump
    const hop = (Math.abs(m.d) > 2.6 ? Math.abs(Math.sin(m.t * 7)) * 0.3 : 0) + Math.sin(m.hop * Math.PI) * (big ? 0.45 : 0.8);
    this.pose(m, dt, ground + hop, 0, 1);
    ch.wave = m.state === 'join' ? 0.4 : Math.max(0, ch.wave - dt);
  }

  /** The dog ranges up and down the line and runs up to bark at a full heap. */
  roam(m, dt, plowS, fill) {
    m.think = (m.think ?? 0) - dt;
    if (m.think <= 0) {
      const tail = TAIL + 2 + this.length;
      const heap = Math.random() < 0.45;
      m.want = heap ? 4.4 : lerp(TAIL - 1, tail, Math.random());
      m.lane = (Math.random() < 0.5 ? -1 : 1) * (heap ? 2.05 : lerp(1.8, 2.2, Math.random()));
      m.think = heap ? 2.6 : 1.1 + Math.random() * 1.6;
      m.heap = heap;
    }
    m.quiet = (m.quiet ?? 0) - dt;
    if (m.heap && fill > 0.72 && Math.abs(plowS - m.want - m.s) < 2 && m.quiet <= 0) { m.ch.bark = 1; m.quiet = 3.5; this.onEvent('bark', m); }
    return [plowS - m.want, m.lane];
  }

  stepLeaver(m, dt, t, plowS, plowV) {
    const { ch, world } = { ch: m.ch, world: this.world };
    m.t += dt;
    if (m.state === 'leaving') {
      // still head of the line; pick the next front door that is ahead of it
      if (!m.home || m.home.s < m.s - 8) m.home = world.nextHome(m.s + 5);
      const e = plowS - m.slot - m.s;
      const v = clamp(plowV + e * 3.2, -2.5, 11);
      m.vs += (v - m.vs) * damp(7, dt);
      m.s += m.vs * dt;
      const pd = m.d;
      m.d += (0 - m.d) * damp(3, dt);
      m.vd = (m.d - pd) / dt;
      this.pose(m, dt, this.surface(m.s, m.d), 0, 1);
      if (m.home && m.s >= m.home.doorS - 2) { m.state = 'bye'; m.t = 0; m.sd = [m.s, m.d]; this.onEvent('farewell', m); }
      return;
    }
    const h = m.home, side = h.side;
    if (m.state === 'bye') { // swing out to the edge of the road, look back at the truck and wave
      const k = smoothstep(0, 0.7, m.t);
      const ns = lerp(m.sd[0], h.doorS, k), nd = lerp(m.sd[1], side * 4.1, k);
      m.vs = (ns - m.s) / dt; m.vd = (nd - m.d) / dt; m.s = ns; m.d = nd;
      ch.wave = smoothstep(0.4, 0.8, m.t);
      this.pose(m, dt, this.surface(m.s, m.d) + (k >= 1 ? Math.abs(Math.sin(m.t * 6)) * 0.16 : 0), 0, k < 0.98 ? 1 : 0, this.world.path.heading(m.s) + side * 0.5);
      if (m.t > 1.9) { m.state = 'walk'; m.t = 0; m.sd = [m.s, m.d]; }
      return;
    }
    if (m.state === 'walk') {
      const stop = ch.parks ? h.doorD - side * 1.9 : h.doorD;
      const T = Math.abs(stop - m.sd[1]) / 4.6, k = clamp(m.t / T);
      const ns = lerp(m.sd[0], h.doorS + (ch.parks ? 3.4 : 0), k), nd = lerp(m.sd[1], stop, k);
      m.vs = (ns - m.s) / dt; m.vd = (nd - m.d) / dt; m.s = ns; m.d = nd;
      ch.wave = Math.max(0, ch.wave - dt * 2);
      this.pose(m, dt, this.surface(m.s, m.d) + Math.abs(Math.sin(m.t * 7)) * (ch.parks ? 0.1 : 0.3), 0, 1);
      if (k >= 1) { m.state = ch.parks ? 'parked' : 'enter'; m.t = 0; ch.wave = 1; if (ch.parks) this.onEvent('home', m); }
      return;
    }
    if (m.state === 'enter') { // one last wave from the doorstep, then inside
      const k = smoothstep(0.8, 1.25, m.t);
      ch.wave = 1 - k;
      this.pose(m, dt, this.surface(m.s, m.d) + 0.1, 0, 0, k > 0 ? h.yaw + Math.PI : h.yaw);
      ch.object.scale.setScalar(Math.max(0.001, 1 - k));
      if (m.t > 1.3) { m.state = 'gone'; this.onEvent('home', m); }
    }
  }

  /** Put the model at (s, d, h). Faces along its own motion when `follow`, else toward `yaw`. */
  pose(m, dt, h, twist, follow, yaw) {
    const { ch, world } = { ch: m.ch, world: this.world };
    world.path.toWorld(m.s, m.d, 0, _p);
    const jump = m.state === 'leap' ? 60 : 14;
    m.h += (h - m.h) * damp(jump, dt);
    ch.object.position.set(_p.x, _p.y + m.h, _p.z);
    const road = world.path.heading(m.s);
    let goal = yaw ?? road;
    const sp = Math.hypot(m.vs, m.vd);
    if (follow && sp > 0.6) goal = road + (Math.abs(m.vs) < 0.2 && Math.abs(m.vd) < 0.2 ? 0 : Math.atan2(m.vd, m.vs));
    m.yaw += wrapAngle(goal - m.yaw) * damp(m.state === 'lap' ? 16 : 9, dt);
    // pitch with the ground underfoot (over the walls, up the yard, along the slope)
    const l = ch.kind === 'van' ? 1.3 : 0.6;
    const dir = m.yaw - road, cs = Math.cos(dir), sn = Math.sin(dir);
    const gy = (k) => this.surface(m.s + cs * k, m.d + sn * k) + world.path.height(m.s + cs * k);
    const pitch = m.state === 'leap' ? 0 : -Math.atan2(gy(l) - gy(-l), 2 * l) * 0.8;
    m.pitch = (m.pitch ?? 0) + (pitch - (m.pitch ?? 0)) * damp(12, dt);
    ch.object.rotation.set(m.pitch, m.yaw + twist, 0, 'YXZ');
    ch.update(dt, m.state === 'leap' ? 0 : sp * (follow && Math.abs(wrapAngle(goal - road)) > 2 ? 1 : 1));
  }

  /** Ropes hang along the road: the van's to the truck's hook, the kid's to whoever is in front. */
  drawRope(m) {
    if (!m.rope) return;
    const on = m.state === 'follow' || (m.state === 'leaving');
    m.rope.mesh.visible = on;
    if (!on) return;
    const { world } = this;
    const list = this.members;
    const i = list.indexOf(m);
    let from = null;
    if (m.ch.kind === 'kid') { // hang on to the nearest vehicle ahead, else the truck
      const v = i >= 0 ? list.slice(0, i).reverse().find((x) => x.ch.kind === 'van' && x.state === 'follow') : null;
      if (v) from = v;
    }
    m.ch.object.updateMatrixWorld();
    const b = _q.copy(m.ch.front).applyMatrix4(m.ch.object.matrixWorld);
    let a, sa, da;
    if (from) { from.ch.object.updateMatrixWorld(); a = _r.copy(from.ch.back).applyMatrix4(from.ch.object.matrixWorld); sa = from.s - 2.1; da = from.d + 0.3; } else { a = this.hook; sa = this.hookS; da = -0.25; }
    const n = m.rope.n;
    const sb = m.s + m.ch.front.z, db = m.d;
    const stretch = Math.max(0, sa - sb);
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1);
      const p = world.path.toWorld(lerp(sa, sb, u), lerp(da, db, u) - Math.sin(u * Math.PI) * (stretch > 5 ? 0.75 : 0), 0, m.rope.pts[k]);
      const base = world.path.height(lerp(sa, sb, u));
      const sag = Math.sin(u * Math.PI) * Math.min(0.42, 0.05 * stretch + 0.1);
      p.y = Math.max(base + 0.07, lerp(a.y, b.y, u) - sag);
      const pin = Math.max(0, 1 - u * 4), pin2 = Math.max(0, 1 - (1 - u) * 4);
      p.x = lerp(lerp(p.x, a.x, pin), b.x, pin2); p.z = lerp(lerp(p.z, a.z, pin), b.z, pin2);
    }
    m.rope.set();
  }

  free(m) { m.ch.dispose(); m.rope?.dispose(); }
  clear() {
    for (const m of [...this.members, ...this.leavers, ...this.parked]) this.free(m);
    this.members.length = this.leavers.length = this.parked.length = 0;
    this.gap = 0;
  }
}
