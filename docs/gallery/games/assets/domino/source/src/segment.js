import * as THREE from 'three';
import { C, D } from './palette.js';
import { Builder, turned, at } from './geo.js';
import { Rand } from './rand.js';
import { Route, KINDS, END } from './route.js';
import { OBSTACLES, toWorld } from './obstacles.js';
import { scatter, furnish, crateFor, fillCrate } from './decor.js';
import { buildTrack } from './train.js';
import { boxObb } from './obb.js';
import { Doll, DOLLS } from './dolls.js';
import { MECHS } from './mechs/index.js';

const ORDER = ['bell', 'train', 'windmill', 'xylo', 'marble', 'flag']; // everyone gets one turn first

/** What stretch `i` is made of; pure, so neighbours can be asked without building them. */
export function recipe(i, seed) {
  const R = new Rand((seed * 7919 + i * 104729) >>> 0);
  const roll = [0, 1, 2].map(() => R.next());
  let mech = i < ORDER.length ? ORDER[i] : null;
  if (!mech) { const last = recipe(i - 1, seed).mech; mech = ORDER.filter((k) => k !== last)[Math.floor(roll[0] * (ORDER.length - 1))]; }
  let kind = 'wave';
  if (i > 0) { const last = recipe(i - 1, seed).kind; const l = KINDS.filter((k) => k !== last); kind = l[Math.floor(roll[1] * l.length)]; }
  return { mech, kind, doll: i % DOLLS.length, coat: Math.floor(i / DOLLS.length) % 3 };
}

/**
 * One stretch of floor, x from index·L: pad, chalk route, obstacles, toys around the edge, the
 * contraption and the doll asleep beside it. `dispose()` frees everything it owns.
 */
export class Segment {
  constructor(ctx, index, override = {}) {
    this.ctx = ctx;
    this.index = index;
    this.x0 = index * D.L;
    Object.assign(this, recipe(index, ctx.seed), override);
    const R = this.R = new Rand((ctx.seed * 7919 + index * 104729 + 17) >>> 0);
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.geos = [];
    this.solids = []; // world: { kind, x, z, hx, hz | r, yaw, y0, y1, stand, tag: what it belongs to }
    this.platforms = [];
    this.statics = []; // boxes a falling domino can hit
    this.obstacles = [];
    this.stay = []; // dolls that said goodbye here

    this.route = new Route(this.kind, R, this.x0, this.mech === 'train' ? -6.4 : this.mech === 'windmill' ? -6.4 : null);
    this.buildMech();
    this.buildScenery();
    this.buildChalk();
    this.buildDoll();
  }

  mesh(geo, mat = this.ctx.mat, own = true) {
    if (own) this.geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  addSolid(s, tag) {
    if (tag) s.tag = tag;
    this.solids.push(s);
    if (s.kind === 'disc') for (const a of [0.2, 0.2 + Math.PI / 4]) this.statics.push(boxObb(s.x, s.z, s.r * 0.73, s.r * 0.73, a, s.y0, s.y1));
    else this.statics.push(boxObb(s.x, s.z, s.hx, s.hz, s.yaw ?? 0, s.y0, s.y1));
  }

  buildMech() {
    const { ctx, route } = this;
    const M = new MECHS[this.mech]({ parent: this.group, mat: ctx.mat, sfx: ctx.sfx, fx: ctx.fx, R: this.R }, route.end.x, route.end.z);
    this.machine = M;
    for (const s of M.solids) this.addSolid({ kind: 'box', x: M.x + s.x, z: M.z + s.z, hx: s.hx, hz: s.hz, yaw: 0, y0: 0, y1: s.y1 }, 'mech');
  }

  buildScenery() {
    const { route, R, x0 } = this;
    const b = new Builder();
    // start pad
    const p = route.pad, W = at(p.x, 0, p.z);
    b.add(turned([[0, 0], [1.95, 0], [2.0, 0.05], [2.0, 0.12], [1.93, 0.18], [0, 0.18]], 40), C.wood, { raw: true, matrix: W });
    b.add(turned([[1.76, 0.17], [1.74, 0.205], [1.5, 0.205], [1.48, 0.17]], 40), C.red, { matrix: W });
    this.addSolid({ kind: 'disc', x: p.x, z: p.z, r: 1.9, y0: 0, y1: 1.6 }, 'pad');

    this.placeObstacles(b);
    this.levels = [...new Set(this.platforms.map((q) => q.y)), 0].sort((a, c) => c - a);
    // stretches of the route inside an obstacle hold the player's line more firmly
    for (const q of route.samples) q.firm = this.obstacles.some((o) => Math.hypot(q.x - o.x, q.z - o.z) < o.len / 2 + 1.2);
    this.toys = [];
    scatterAt(b, R, x0, (x, z, draw) => {
      const own = new Builder();
      draw(own);
      const m = this.mesh(own.build());
      m.position.set(x0 + x, 0, z);
      this.toys.push({ m, x: x0 + x, z, r: m.geometry.boundingSphere.center.length() + m.geometry.boundingSphere.radius, t: -1 });
    });
    const t = new Builder();
    buildTrack(t, D.L);
    const track = this.mesh(t.build());
    track.position.x = x0;
    track.castShadow = false;
    this.mesh(b.build());

    this.crate = this.mesh(crateFor(Builder));
    this.crateHome = new THREE.Vector3(p.x - 0.15, 0.18, p.z);
    this.crate.position.copy(this.crateHome);
    this.crate.rotation.y = Math.PI / 2;
  }

  placeObstacles(b) {
    const { route, R } = this;
    // the first stretches introduce one or two new things each, after that anything goes
    const want = [['stepsLow', 'arch'], ['bridge', 'stumps', 'arch'], ['steps', 'gate', 'bridge'], ['stumps', 'stepsLow', 'arch']][this.index] ?? [];
    const pool = [...want, ...['arch', 'gate', 'steps', 'stepsLow', 'bridge', 'stumps'].filter((k) => !want.includes(k)).sort(() => R.next() - 0.5)];
    const n = this.index === 0 ? 2 : want.length || R.int(2, 3);
    const used = [];
    for (const key of pool) {
      if (this.obstacles.length >= n) break;
      if ((key === 'gate' && used.includes('arch')) || (key === 'arch' && used.includes('gate')) || (key === 'stepsLow' && used.includes('steps')) || (key === 'steps' && used.includes('stepsLow')) || used.includes(key)) continue;
      const o = OBSTACLES[key];
      const runs = route.runs.filter((r) => r.len > o.len).sort(() => R.next() - 0.5);
      for (const r of runs) {
        const slack = (r.len - o.len) / 2;
        // risers fall midway between two dominoes of the dashed route
        const snap = (k) => { if (!o.foot) return k; const s = r.s0 + r.len / 2 + k - o.foot, d = ((s - D.S / 2) % D.S + D.S) % D.S; return k - (d > D.S / 2 ? d - D.S : d); };
        const tries = [0, 0.6, -0.6, 0.95, -0.95].map((k) => snap(k * slack)).filter((k) => Math.abs(k) <= slack + 0.02);
        const off = tries.find((k) => this.fits(r, o, k));
        if (off == null) continue;
        const x = r.x + r.dx * off, z = r.z + r.dz * off;
        const made = o.build(b, at(x, 0, z, r.yaw), R);
        const w = toWorld(made, x, z, r.yaw);
        for (const s of w.solids) this.addSolid(s, 'obstacle');
        this.platforms.push(...w.platforms);
        this.obstacles.push({ key, x, z, yaw: r.yaw, len: o.len, half: o.half, top: made.top });
        used.push(key);
        break;
      }
    }
  }

  /** Is there room for obstacle o on run r, shifted along it by `off`? */
  fits(r, o, off) {
    const x = r.x + r.dx * off, z = r.z + r.dz * off, hl = o.len / 2;
    const local = (px, pz) => { const ax = px - x, az = pz - z; return [Math.abs(ax * r.dz - az * r.dx), Math.abs(ax * r.dx + az * r.dz)]; };
    const reach = Math.abs(r.dz) * hl + Math.abs(r.dx) * o.half; // extent in z
    if (Math.abs(z) + Math.min(reach, 99) > D.HALF + 2.2) return false;
    if (x - this.x0 < 9.6) return false;
    // other lanes of the route keep their distance
    for (const p of this.route.samples) {
      if (p.s > r.s0 - 1.5 && p.s < r.s1 + 1.5) continue;
      const [a, l] = local(p.x, p.z);
      if (a < o.half + 0.75 && l < hl + 0.75) return false;
    }
    for (const q of this.obstacles) if (Math.hypot(q.x - x, q.z - z) < (Math.hypot(q.half, q.len / 2) + Math.hypot(o.half, hl)) * 0.82) return false;
    for (const s of this.solids) {
      const [a, l] = local(s.x, s.z), rad = s.kind === 'disc' ? s.r : Math.hypot(s.hx, s.hz) * 0.8;
      if (a < o.half + rad && l < hl + rad) return false;
    }
    // leave a clear approach to the contraption
    return Math.hypot(x - this.route.end.x, z - this.route.end.z) > hl + 2.6;
  }

  /** Floor height at a point. */
  ground(x, z) {
    let y = 0;
    for (const p of this.platforms) {
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      if (p.y > y && Math.abs(dx * c - dz * s) <= p.hx && Math.abs(dx * s + dz * c) <= p.hz) y = p.y;
    }
    return y;
  }

  buildChalk() {
    const pos = [], dash = [];
    const quad = (x, z, yaw, hl, hw, y) => {
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
      const v = [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]];
      for (const [l, w] of v) { pos.push(x - this.x0 + fx * l * hl + rx * w * hw, y, z + fz * l * hl + rz * w * hw); dash.push(l, w); }
    };
    const { route } = this;
    for (let s = 0.9; s < route.length - 0.9; s += 1.35) {
      const p = route.at(s), a = route.at(s - 0.38), c = route.at(s + 0.38);
      const y = this.ground(p.x, p.z);
      if (this.ground(a.x, a.z) !== y || this.ground(c.x, c.z) !== y) continue;
      quad(p.x, p.z, p.yaw, 0.42, 0.1, y + 0.022);
    }
    // a chalk circle where the first domino goes
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; quad(route.start.x + Math.sin(a) * 0.95, route.start.z + Math.cos(a) * 0.95, a + Math.PI / 2, 0.2, 0.07, 0.022); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDash', new THREE.Float32BufferAttribute(dash, 2));
    this.chalk = new THREE.Mesh(g, this.ctx.chalk);
    this.chalk.position.x = this.x0;
    this.chalk.renderOrder = 1;
    this.group.add(this.chalk);
    this.geos.push(g);
    // wind upward
    const p = g.attributes.position.array, d = g.attributes.aDash.array;
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i + 3] - p[i], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], bz = p[i + 8] - p[i + 2];
      if (az * bx - ax * bz < 0) {
        for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
        const j = (i / 9) * 6;
        for (let k = 0; k < 2; k++) { const t = d[j + 2 + k]; d[j + 2 + k] = d[j + 4 + k]; d[j + 4 + k] = t; }
      }
    }
  }

  buildDoll() {
    const M = this.machine;
    this.dollActor = new Doll(this.doll, this.coat, this.ctx.mat);
    const o = this.dollActor.object;
    o.position.set(M.x + M.doll.x, 0, M.z + M.doll.z);
    o.rotation.y = this.dollActor.key === 'horse' || this.dollActor.key === 'duck' ? -0.95 : -0.3; // animals show their profile
    this.ctx.scene.add(o);
    this.nextCrate = new THREE.Vector3(M.x + M.box.x, 0, M.z + M.box.z);
    this.addSolid({ kind: 'disc', x: o.position.x, z: o.position.z, r: 1.0, y0: 0, y1: 3 }, 'doll');
    this.addSolid({ kind: 'disc', x: this.nextCrate.x, z: this.nextCrate.z, r: 1.2, y0: 0, y1: 1.5 }, 'crate');
    // past the paddle only the floor in front of the contraption is for dominoes; doll and crate are solids of their own
    this.front = Math.max(...this.solids.filter((s) => s.tag === 'mech').map((s) => s.z + s.hz)) + 0.6;
  }

  /** A domino goes down at (x, z): toys within reach of it, even when it falls, hop away. True if one did. */
  makeWay(x, z) {
    let any = false;
    for (const q of this.toys) if (q.t < 0 && Math.hypot(q.x - x, q.z - z) < q.r + 2.2) { q.t = 0; any = true; }
    return any;
  }

  /** Where this stretch overlaps the one before it: keep clear of the contraption left there. */
  adopt(prev) {
    if (!prev || this.back != null) return;
    const old = prev.solids.filter((s) => s.tag === 'mech' && s.x > prev.x0 + D.L / 2); // not what it adopted itself
    for (const s of old) this.addSolid({ ...s });
    this.back = Math.max(...old.map((s) => s.z + s.hz)) + 0.8;
  }

  /** Why no domino may stand here, as far as the edges of the floor go: 'lane' | 'far' | 'mech' | 'side', or null. */
  outside(x, z) {
    if (z < -D.HALF) return z < D.TRACK - 1.4 ? 'far' : 'lane';
    const M = this.machine;
    if (z > D.NEAR || x < this.x0 - D.BACK || x > this.x0 + D.L - 1) return 'side';
    if (x > M.x - 0.35 && z < this.front) return 'mech';
    if (this.back != null && x < this.x0 - 0.2 && z < this.back) return 'mech';
    return null;
  }

  /** The crate empties as dominoes go down: `laid` of them so far. */
  take(laid) { fillCrate(this.crate.geometry, Math.ceil(6 * (1 - laid / (this.route.length / D.S)) - 0.2)); }

  update(dt) {
    this.machine.update(dt);
    this.dollActor?.update(dt);
    for (const d of this.stay) d.update(dt);
    for (const q of this.toys) {
      if (q.t < 0 || q.t >= 1) continue;
      q.t = Math.min(1, q.t + dt / 0.42);
      q.m.position.y = Math.sin(q.t * Math.PI * 0.62) * 2.1;
      q.m.rotation.y = q.t * 2.4;
      q.m.scale.setScalar(Math.max(0.001, 1 - q.t ** 3));
      q.m.visible = q.t < 1;
    }
  }

  dispose() {
    this.machine.dispose();
    this.dollActor?.dispose();
    for (const d of this.stay) d.dispose();
    this.group.removeFromParent();
    for (const g of this.geos) g.dispose();
    this.geos.length = 0;
  }
}

function scatterAt(b, R, x0, near) {
  const tmp = new Builder();
  scatter(tmp, R, D.L, near);
  furnish(tmp, R, D.L);
  for (const g of tmp.parts) { g.translate(x0, 0, 0); b.parts.push(g); }
}
export { END };
