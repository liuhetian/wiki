import * as THREE from 'three';
import { Rand } from '../rand.js';
import { P, rgb } from '../palette.js';
import { Kit, roundRect } from './kit.js';
import { NavGrid, box as obBox, distance, rayHit } from './collide.js';
import { BEAN_R } from './beans.js';
import * as Pat from './patterns.js';
import { ROOMS } from '../rooms/layouts.js';
import { trainSet } from '../events/train.js';

export const WALL = 1.3; // thickness of the wall between two rooms
export const DOOR = 4.2; // opening
const H = 2.3; // wall height
const ROBOT_R = 1.2;
const OPEN_AT = 0.9;

/**
 * One room of the endless flat. Rooms are stacked along -Z; the door in is in the near wall, the
 * door out in the far wall. Layout, furniture and beans come from the seed alone.
 */
export class Room {
  /** @param {object} o  game, slot, index, type (0..6), event (module or null), seed, doorX, z0 (near edge) */
  constructor({ game, slot, index, type, event, seed, doorX, z0 }) {
    Object.assign(this, { game, slot, index, event, seed, z0 });
    this.def = ROOMS[type];
    this.r = new Rand(seed);
    this.trash = [];
    this.live = [];
    this.rebind = [];
    this.group = new THREE.Group();
    game.roomRoot.add(this.group);
    slot.accent.value.set(this.def.accent);

    this.layout(doorX);
    this.group.position.set(this.ox, 0, this.oz);
    const { w, d } = this;
    slot.start(this.x0, this.z1, w, d);
    slot.beans.clear(this.x0, this.z1, w, d);
    this.beans = slot.beans;

    this.state = 'closed'; // closed → open → (robot leaves) → gone
    this.openK = 0; this.entryK = 1; this.entryGoal = 1;

    this.buildFloor();
    this.buildWalls();
    this.buildDoors();
    for (const make of this.L.live) { const o = make(this); if (o) this.live.push(o); }
    this.fillBeans();
    if (this.L.track) { this.train = trainSet(this, this.L.track, event?.id === 'train'); this.live.push(this.train); }
    if (!this.tries.ok) console.warn(`room ${index} ${this.def.id} ${event?.id ?? ''}: no clean layout found`);
    if (event) this.story = event.create(this, game) ?? null;
    this.trash.push(...this.kit.finish(this.group, slot.mats));
    this.total = this.beans.count + this.beans.carried;
    this.eaten = 0;
    this.group.add(this.beans.mesh); // bean positions are in world space; the shader ignores the group's offset
  }

  // ---------------------------------------------------------------- planning
  /** Try layouts until one is fully drivable; then run it again for real. */
  layout(doorX) {
    const best = this.tries = this.search(doorX);
    const [bw, bd] = this.def.size ?? [30, 20];
    const { L } = this.plan(best.seed, bw, bd, doorX, false, best.loose);
    this.L = L; this.kit = L.k;
    this.r = new Rand(best.seed ^ 0x5bd1e995);
  }

  search(doorX) {
    const { def, r } = this;
    const [bw, bd] = def.size ?? [30, 20];
    let best = null;
    for (let t = 0; t < 90; t++) {
      const seed = r.int(1, 2 ** 30);
      const plan = this.plan(seed, bw, bd, doorX, true, t > 45);
      if (plan.ok) { best = { seed, loose: t > 45, ok: true, t }; break; }
      if (!best || plan.score > best.score) best = { seed, score: plan.score, loose: t > 45, t };
    }
    return best;
  }

  plan(seed, bw, bd, doorX, dry, loose) {
    const r = new Rand(seed);
    const w = bw + (bw > 20 ? r.float(-1, 1.2) : 0), d = bd + r.float(-0.5, 1);
    // the entry lines up with the door we came from; the exit is somewhere else
    const en = bw > 20 ? r.float(-0.3, 0.3) * w : r.float(-0.12, 0.12) * w;
    const ex = bw > 20 ? r.pick([-1, 1]) * r.float(4.4, 8.6) : r.pick([-1, 1]) * r.float(2.6, 3.4);
    const ox = doorX - en, oz = this.z0 - d / 2;
    const obstacles = [];
    const k = new Kit({ accent: this.def.accent, obstacles, origin: [ox, oz], dry });
    const L = { k, r, w, d, hx: w / 2, hz: d / 2, en, ex, s: ex > 0 ? -1 : 1, index: this.index, heaps: [], spills: [], covers: [], clear: [], live: [], after: [],
      roomy: Boolean(this.event?.space) || loose, needWindow: Boolean(this.event?.window) };
    this.walls(obstacles, L, ox, oz);
    this.def.layout(L);
    let ok = true, score = 0, why = null;
    if (this.event?.layout) ok = this.event.layout(L) !== false;
    for (const f of L.after) f();
    if (dry) {
      const solids = obstacles.filter((o) => !o.soft), at = [ox - L.hx, oz - L.hz, w, d, 0.4], from = [ox + en, this.z0 - 2];
      const nav = new NavGrid(...at), tight = new NavGrid(...at);
      const [got, free] = nav.fill(solids, ROBOT_R + 0.18, ...from);
      // No slits: every place the robot can just squeeze into must be right next to a place where
      // it has room to spare. (Anything narrower than the robot is shut and cannot trap it.)
      tight.fill(solids, ROBOT_R, ...from);
      for (let c = 0; c < tight.reach.length && ok; c++) {
        if (!tight.reach[c] || nav.reach[c]) continue;
        const i = c % nav.nx, j = (c / nav.nx) | 0;
        let near = false;
        for (let q = -2; q <= 2 && !near; q++) for (let p = -2; p <= 2; p++) {
          const u = i + p, v = j + q;
          if (u >= 0 && v >= 0 && u < nav.nx && v < nav.nz && nav.reach[v * nav.nx + u]) { near = true; break; }
        }
        if (!near) { ok = false; why = [nav.cx(c) - ox, nav.cz(c) - oz]; }
      }
      const exit = nav.idx(ox + ex, this.z0 - d + 1.6);
      score = got / Math.max(1, free) + (exit >= 0 && nav.reach[exit] ? 1 : 0) + (ok ? 1 : 0);
      if (got < free * 0.97 || !(exit >= 0 && nav.reach[exit])) ok = false;
      return { ok, score, why, share: got / free };
    }
    Object.assign(this, { w, d, ox, oz, x0: ox - w / 2, x1: ox + w / 2, z1: this.z0 - d, entryX: ox + en, exitX: ox + ex, obstacles });
    this.nav = new NavGrid(this.x0, this.z1, w, d, 0.5);
    this.nav.fill(obstacles.filter((o) => !o.soft), ROBOT_R + 0.08, this.entryX, this.z0 - 2);
    return { L };
  }

  walls(obs, L, ox, oz) {
    const { hx, hz, en, ex } = L, T = WALL / 2, D = DOOR / 2;
    const put = (x0, x1, z0, z1, o = {}) => { const b = obBox(ox + (x0 + x1) / 2, oz + (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0, { wall: true, ...o }); obs.push(b); return b; };
    put(-hx - 2, -hx, -hz - WALL, hz + WALL);
    put(hx, hx + 2, -hz - WALL, hz + WALL);
    put(-hx - 2, ex - D, -hz - WALL, -hz); put(ex + D, hx + 2, -hz - WALL, -hz);
    put(-hx - 2, en - D, hz, hz + WALL); put(en + D, hx + 2, hz, hz + WALL);
    L.exitOb = put(ex - D, ex + D, -hz - T - 0.25, -hz - 0.15, { door: true });
    L.entryOb = put(en - D, en + D, hz + 0.15, hz + T + 0.25, { door: true });
  }

  // ---------------------------------------------------------------- shell
  buildFloor() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(this.w + 0.02, this.d + WALL).rotateX(-Math.PI / 2), this.slot.floorMat);
    m.position.set(0, 0, -WALL / 2);
    m.layers.set(1);
    this.group.add(m);
    this.floor = m;
    this.trash.push(m.geometry);
    this.slot.floorMat.uniforms.uStyle.value = this.def.floor;
    this.slot.floorMat.uniforms.uDoor.value.set(this.exitX, this.z1, DOOR / 2, 0);
  }

  buildWalls() {
    const { kit: k, L } = this, { hx, hz, en, ex } = L, D = DOOR / 2;
    const thin = { width: 0.06 };
    // far wall in two parts around the door, with a body so headlights have something to land on
    // (single planes facing inward: from outside, when the player turns the view, they are not there)
    const slab = (x0, x1, z) => k.body(new THREE.PlaneGeometry(x1 - x0, H), { pos: [(x0 + x1) / 2, H / 2, z] });
    slab(-hx, ex - D, -hz); slab(ex + D, hx, -hz);
    for (const s of [1, -1]) k.body(new THREE.PlaneGeometry(this.d, H), { pos: [s * hx, H / 2, 0], rot: [0, -s * Math.PI / 2, 0] });
    const rail = (a, b, g) => { k.seg([a[0], H, a[1]], [b[0], H, b[1]], g, thin); k.seg([a[0], 0.02, a[1]], [b[0], 0.02, b[1]], g * 0.8, thin); };
    rail([-hx, -hz], [ex - D, -hz], 0.8); rail([ex + D, -hz], [hx, -hz], 0.8);
    rail([-hx, -hz], [-hx, hz], 0.65); rail([hx, -hz], [hx, hz], 0.65);
    // the wall on the camera's side is only knee high
    const N = 0.8, near = (a, b) => { k.seg([a, N, hz], [b, N, hz], 0.4, thin); k.seg([a, 0.02, hz], [b, 0.02, hz], 0.4, thin); };
    near(-hx, en - D); near(en + D, hx);
    for (const s of [1, -1]) { k.seg([s * hx, 0.02, -hz], [s * hx, H, -hz], 0.8, thin); k.path([[s * hx, 0.02, hz], [s * hx, N, hz], [s * hx, H, hz]], 0.45, thin); }
    // door frames: tall at the far side, low at the near side so it never blocks the view
    const frame = (x, z, h, g) => k.path([[x - D, 0.02, z], [x - D, h, z], [x + D, h, z], [x + D, 0.02, z]], g, { width: 0.1 });
    frame(ex, -hz + 0.01, 3.7, 1); frame(ex, -hz - 0.3, 3.7, 0.4);
    frame(en, hz, 1.1, 0.5);
    // doormat
    const mat = roundRect(3.5, 1.35, 0.16).map(([a, b]) => [en + a, 0.012, hz - 1.15 + b]);
    k.path(mat, 0.4, { closed: true, width: 0.06 });
    for (let i = -3; i <= 3; i++) k.seg([en + i * 0.44 - 0.12, 0.012, hz - 0.72], [en + i * 0.44 + 0.12, 0.012, hz - 1.58], 0.16, { width: 0.05 });
    for (const s of [1, -1]) k.body(new THREE.BoxGeometry(0.14, 3.7, WALL), { pos: [ex + s * (D + 0.07), 1.85, -hz - WALL / 2] });
  }

  buildDoors() {
    const D = DOOR / 2;
    const leaf = (h, gain) => (k) => {
      k.body(new THREE.BoxGeometry(D, h, 0.16), { pos: [0, h / 2, 0] });
      k.path([[-D / 2 + 0.04, 0.05, 0.1], [D / 2 - 0.04, 0.05, 0.1], [D / 2 - 0.04, h - 0.05, 0.1], [-D / 2 + 0.04, h - 0.05, 0.1]], 0.8 * gain, { closed: true });
      k.path([[-D / 2 + 0.35, 0.4, 0.1], [D / 2 - 0.35, 0.4, 0.1], [D / 2 - 0.35, h * 0.46, 0.1], [-D / 2 + 0.35, h * 0.46, 0.1]], 0.35 * gain, { closed: true, width: 0.05 });
      k.path([[-D / 2 + 0.35, h * 0.54, 0.1], [D / 2 - 0.35, h * 0.54, 0.1], [D / 2 - 0.35, h - 0.4, 0.1], [-D / 2 + 0.35, h - 0.4, 0.1]], 0.35 * gain, { closed: true, width: 0.05 });
    };
    this.exitLeaves = [-1, 1].map((s) => this.mover((k) => { leaf(3.6, 1)(k); k.seg([-s * (D / 2 - 0.3), 1.5, 0.14], [-s * (D / 2 - 0.3), 2.0, 0.14], 1, { width: 0.1 }); }));
    this.entryLeaves = [-1, 1].map(() => this.mover(leaf(1.0, 0.6)));
    // a little lamp over the way out: red while shut, green once it opens
    this.signal = [P.red, P.green].map((hex) => this.mover((k) => { k.path(Array.from({ length: 15 }, (_, i) => [Math.cos(i * 0.4488) * 0.2, 4.15 + Math.sin(i * 0.4488) * 0.2, 0]), 0.9, { color: rgb(hex), width: 0.06 }); k.dot(0, 4.15, 0.02, hex, 1.5, 0.2); }));
    for (const g of this.signal) g.position.set(this.L.ex, 0, -this.L.hz + 0.02);
    this.signal[1].visible = false;
    // the crack of light between the leaves
    this.crack = this.mover((k) => k.seg([0, 0.05, 0], [0, 3.6, 0], 2.2, { color: rgb(P.lamp), width: 0.12 }));
    this.crack.position.set(this.L.ex, 0, -this.L.hz - 0.12);
    this.crack.visible = false;
    this.poseDoors();
  }

  poseDoors() {
    const { L } = this, D = DOOR / 2, e = ease(this.openK), c = ease(this.entryK);
    this.exitLeaves.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(L.ex + s * (D / 2 + e * (D - 0.12)), 0, -L.hz - 0.36 - 0.02 * i); });
    this.entryLeaves.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(L.en + s * (D / 2 + (1 - c) * (D - 0.05)), 0, L.hz + 0.42); g.visible = this.entryK > 0.01; });
  }

  /** A separate little kit for something that moves; returns its group, parented to the room. */
  mover(draw, accent = this.def.accent) {
    const k = new Kit({ accent });
    draw(k);
    const g = new THREE.Group();
    this.trash.push(...k.finish(g, this.slot.mats));
    this.group.add(g);
    return g;
  }

  // ---------------------------------------------------------------- beans
  /** Can the suction of a robot that drives as close as it can get at (x, z)? */
  within(x, z) {
    const { nav } = this;
    const R = 2.0, c = nav.cell, n = Math.ceil(R / c);
    const i0 = Math.floor((x - nav.x0) / c), j0 = Math.floor((z - nav.z0) / c);
    this.blockers ??= this.obstacles.filter((o) => !o.leg && !o.soft && !o.door);
    for (let q = 0; q <= n; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== q) continue;
      const a = i0 + i, b = j0 + j;
      if (a < 0 || b < 0 || a >= nav.nx || b >= nav.nz || !nav.reach[b * nav.nx + a]) continue;
      const cx = nav.x0 + (a + 0.5) * c, cz = nav.z0 + (b + 0.5) * c;
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d > R) continue;
      if (d < 0.3) return true;
      if (!this.blockers.some((o) => rayHit(o, cx, cz, dx / d, dz / d, d) < d)) return true;
    }
    return false;
  }

  /** Put a pattern down at room position (x, z), turned by ry. Returns how many beans fitted. */
  lay(points, x, z, ry = 0, { min = 0, keep = 0.2, air = 0 } = {}) {
    const c = Math.cos(ry), s = Math.sin(ry), { L } = this;
    const room = CAPACITY - this.beans.count;
    const good = [];
    for (const [px, pz, color, y, deep] of points) {
      const wx = this.ox + x + px * c + pz * s, wz = this.oz + z - px * s + pz * c;
      if (wx < this.x0 + 0.2 || wx > this.x1 - 0.2 || wz < this.z1 + 0.2 || wz > this.z0 - 0.2) continue;
      const lx = wx - this.ox, lz = wz - this.oz;
      if (Math.hypot(lx - L.en, lz - L.hz) < 2.6) continue; // the mat by the door stays clear
      if (L.clear.some(([a, b, q]) => Math.hypot(lx - a, lz - b) < q)) continue;
      if (distance(this.obstacles, wx, wz) < BEAN_R + keep * 0.5) continue;
      if ((y ?? 0) < BEAN_R + 0.05 && this.taken(wx, wz)) continue;
      if (!this.within(wx, wz)) continue;
      good.push([wx, y ?? BEAN_R, wz, color, deep ?? 0]);
    }
    if (good.length < points.length * min || good.length > room) return 0; // never half a heap
    if (air) { // shapes keep some dark floor between them, or they melt into one blob
      let crowd = 0;
      for (const [a, , b] of good) if (this.near(a, b)) crowd++;
      if (crowd > good.length * 0.05) return 0;
    }
    for (const [a, y, b, color, deep] of good) { this.beans.add(a, y, b, color, { seed: this.r.next(), shade: 1 - 0.62 * deep }); this.take(a, b); }
    return good.length;
  }

  taken(x, z) {
    const i = Math.round(x / 0.22), j = Math.round(z / 0.22);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const l = this.occ.get((i + a) * 100003 + j + b);
      if (l) for (const [u, v] of l) if ((u - x) ** 2 + (v - z) ** 2 < 0.044) return true;
    }
    return false;
  }

  /** Anything already lying within a body's width? (coarse grid of 0.8) */
  near(x, z) {
    const i = Math.floor(x / 0.8), j = Math.floor(z / 0.8);
    return this.wide.has(i * 100003 + j) || this.wide.has((i + 1) * 100003 + j) || this.wide.has((i - 1) * 100003 + j) || this.wide.has(i * 100003 + j + 1) || this.wide.has(i * 100003 + j - 1);
  }

  take(x, z) {
    this.wide.add(Math.floor(x / 0.8) * 100003 + Math.floor(z / 0.8));
    const k = Math.round(x / 0.22) * 100003 + Math.round(z / 0.22);
    if (!this.occ.has(k)) this.occ.set(k, []);
    this.occ.get(k).push([x, z]);
  }

  fillBeans() {
    const { r, L, def } = this, { hx, hz } = L;
    this.occ = new Map();
    this.wide = new Set();
    const reserve = this.event?.beans ?? 0; // beans an event brings along later
    const goal = Math.min(CAPACITY - reserve, this.index === 1 ? 1650 : r.int(1750, 2420) - Math.round(reserve * 0.5));
    const main = def.bean;
    const other = () => r.pick([0, 1, 2, 3, 4, 5].filter((c) => c !== main));
    const full = () => this.beans.count >= goal;

    // a stripe from the door mat into the room: the very first thing the robot meets
    const toward = Math.atan2(L.ex - L.en, -hz * 1.2);
    this.lay(Pat.band(r, main, [[0, 0], [0.4, 1.6], [-0.3, 3.4], [0.5, 5.4]], 5), L.en, hz - 2.9, toward + 0 * Math.PI);
    for (const [x, z, q] of L.heaps) this.lay(Pat.heap(r, r.chance(0.6) ? main : other(), q * 0.92), x, z);
    for (const [x, z, ry] of L.spills) this.lay(Pat.spill(r, other(), 6.5), x + Math.sin(ry) * 1.2, z + Math.cos(ry) * 1.2, ry);

    // arrows toward the way out
    const ax = L.ex, az = -hz + 4.2;
    this.lay(Pat.arrows(r, main, 3), ax, az, Math.PI, { min: 0.5 });

    // one picture, somewhere it fits nearly whole
    const names = Object.keys(Pat.PICTURES);
    let pic = this.index === 1 ? 'heart' : r.chance(0.65) ? r.pick(names) : null;
    for (let i = 0; pic && i < 90; i++) {
      const p = Pat.PICTURES[pic](r);
      if (this.lay(p, r.float(-hx + 3.5, hx - 3.5), r.float(-hz + 3.5, hz - 3.8), 0, { min: 0.97, air: 1 })) pic = null;
    }
    // along the foot of the walls
    const e = 0.75;
    const runs = [
      [[-hx + e, hz - 1.5], [-hx + e, -hz + 1.2]], [[hx - e, hz - 1.5], [hx - e, -hz + 1.2]],
      [[-hx + 1, -hz + e], [hx - 1, -hz + e]], [[-hx + 1, hz - e], [hx - 1, hz - e]],
    ];
    const order = r.shuffle([0, 1, 2, 3]).slice(0, r.int(1, 2));
    for (const i of order) this.lay(Pat.band(r, r.chance(0.5) ? main : other(), runs[i], 4), 0, 0);

    // loose shapes until the room is rich enough: big clean ones first, then small ones in the gaps
    let guard = 0;
    while (!full() && guard++ < 420) {
      const late = guard > 240, x = r.float(-hx + 1.6, hx - 1.6), z = r.float(-hz + 1.6, hz - 1.6), c = r.chance(0.42) ? main : other();
      const kind = guard < 60 ? 1 + (guard % 4) : r.int(1, 7), ry = r.float(0, 6.28), o = { min: late ? 0.7 : 0.92, air: late ? 0 : 1 };
      const q = late ? 0.7 : 1;
      if (kind === 1) this.lay(Pat.spiral(r, c, r.float(2.4, 3.3) * q, r.float(2.2, 2.8)), x, z, ry, o);
      else if (kind === 2) this.lay(Pat.heap(r, c, r.float(1.7, 2.6) * q), x, z, ry, o);
      else if (kind === 3) this.lay(Pat.paws(r, c, [[0, -4], [1.2, -1], [0.4, 2], [2, 5]]), x, z, r.float(-1.2, 1.2), { ...o, min: 0.8 });
      else if (kind === 4) this.lay(Pat.rings(r, c, r.pick([1.65, 2.7]) * q), x, z, ry, o);
      else if (kind === 5) { const a = r.float(0.8, 1.8); this.lay(Pat.band(r, c, Array.from({ length: 36 }, (_, i) => [Math.sin(i * 0.26) * a, (i - 18) * 0.26]), 5), x, z, ry, { ...o, min: 0.8 }); }
      else this.lay(Pat.heap(r, c, r.float(1.1, 1.6)), x, z, ry, o);
    }
    this.occ = this.wide = null;
  }

  // ---------------------------------------------------------------- life
  get progress() { return this.total ? Math.min(1, this.eaten / this.total) : 1; }
  get done() { return this.progress >= OPEN_AT; }


  open() {
    if (this.state !== 'closed') return;
    this.state = 'opening';
    this.crack.visible = true;
    this.crackT = 0;
  }

  closeEntry() { this.entryGoal = 1; this.L.entryOb.off = false; }
  openEntry() { this.entryK = this.entryGoal = 0; this.L.entryOb.off = true; this.poseDoors(); }

  /** Collision shapes that count right now. */
  solids() { return this.obstacles.filter((o) => !o.off); }

  update(dt) {
    const { game } = this;
    const u = this.slot.floorMat.uniforms.uDoor.value;
    if (this.state === 'opening') {
      // first the crack lights up, then the leaves slide apart
      this.crackT += dt;
      u.w = Math.min(1, this.crackT * 1.4) * 0.45;
      if (this.crackT > 0.7) {
        if (!this.boomed) { this.boomed = true; this.signal[0].visible = false; this.signal[1].visible = true; game.onDoor?.(this); }
        this.openK = Math.min(1, this.openK + dt * 1.15);
        u.w = 0.45 + this.openK * 0.75;
        this.crack.visible = this.openK < 0.15;
        if (this.openK > 0.55) this.L.exitOb.off = true;
        if (this.openK >= 1) this.state = 'open';
        this.poseDoors();
      }
    }
    if (this.entryK !== this.entryGoal) {
      this.entryK = Math.min(1, this.entryK + dt * 1.7);
      this.poseDoors();
      if (this.entryK >= 1) game.sfx.shut?.();
    }
    for (const o of this.live) o.update?.(dt, game);
    if (!this.story) return;
    // the room next door is already alive, but it must not talk over the current one
    const { story, look, catLow } = game;
    this.story.update?.(dt, game);
    if (game.current !== this) Object.assign(game, { story, look, catLow });
  }

  dispose() {
    this.story?.dispose?.();
    for (const o of this.live) o.dispose?.();
    this.beans.mesh.removeFromParent();
    this.group.removeFromParent();
    for (const t of this.trash) t.dispose();
    this.trash.length = 0;
    this.live.length = 0;
  }
}

const CAPACITY = 2500;
const ease = (t) => t * t * (3 - 2 * t);
