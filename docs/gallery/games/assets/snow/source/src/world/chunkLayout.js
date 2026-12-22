import * as THREE from 'three';
import { Bag } from '../core/geo.js';
import { Rand } from '../core/rand.js';
import { TAU, clamp, lerp } from '../core/util.js';
import { CHUNK, hillside, padWeight } from './terrain.js';
import { propLibrary } from './props.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

/**
 * The seeded half of a chunk: what stands where. Homes, landmarks, lamps, fences, trees are chosen
 * and stamped into two bags (solid things, glowing things); nothing here touches the GPU. The same
 * seed and index always give the same stretch of road.
 */
export class ChunkLayout {
  constructor(world, index) {
    this.world = world;
    this.index = index;
    this.s0 = index * CHUNK;
    this.s1 = this.s0 + CHUNK;
    this.r = new Rand((world.seed * 7919 + index * 104729) >>> 0);
    this.origin = world.path.toWorld(this.s0, 0);
    this.group = new THREE.Group();
    this.group.position.copy(this.origin);
    this.pads = []; // ground flattened under buildings
    this.taken = []; // occupied circles in (s, d)
    this.houses = [];
    this.posts = []; // street lamps
    this.movers = []; // sails, cable cars: called with the time every frame
    this.tracks = [];
    this.bag = new Bag();
    this.glow = new Bag();
    this.layout();
  }

  surface(s, d) {
    let h = hillside(s, d);
    for (const p of this.pads) {
      const w = padWeight(Math.hypot(s - p.s, d - p.d), p.r);
      if (w > 0) h = lerp(h, p.h, w);
    }
    return h;
  }

  free(s, d, r) {
    for (const t of this.taken) if (Math.hypot(t.s - s, t.d - d) < t.r + r) return false;
    return true;
  }
  take(s, d, r) { this.taken.push({ s, d, r }); }

  /** Matrix (relative to the chunk) for something at (s, d), h above the road, facing the road. */
  place(s, d, h, { yaw = 0, scale = 1, face = true } = {}) {
    const w = this.world;
    w.path.toWorld(s, d, h, _p).sub(this.origin);
    const y = (face ? w.path.facing(s, Math.sign(d) || 1) : w.path.heading(s)) + yaw;
    return new THREE.Matrix4().compose(_p, _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, y), _s.setScalar(scale));
  }

  stand(tpl, s, d, o = {}) {
    this.bag.add(tpl, this.place(s, d, this.surface(s, d) + (o.lift ?? 0), o), o.shade ?? 1);
  }

  layout() {
    const { r, world, s0, s1 } = this;
    const lib = propLibrary();
    const plan = world.planFor(this.index);

    // landmark first: it needs the most room
    if (plan.landmark === 'lake') this.addLake(lib);
    else if (plan.landmark) {
      const tpl = lib[plan.landmark];
      this.addHouse(tpl, s0 + r.float(22, 42), tpl.r * 1.25 + 7.4 + r.float(0, 1.6), 1, plan.landmark); // always where the camera looks
    }

    // homes: first row along the road, second row further out
    let lastType = null;
    for (const side of [1, -1]) {
      let s = s0 + 5.2 + r.float(0, 5);
      while (s < s1 - 4.6) {
        // the camera flies over the downhill side: homes there stand behind it, or their roofs fill the corner of the picture
        if (r.chance(plan.homes * (side > 0 ? 1.2 : 0.65))) {
          let tpl = r.pick(lib.houses);
          while (tpl.type === lastType) tpl = r.pick(lib.houses); // never two of a kind next door
          lastType = tpl.type;
          const d = side * (7.5 + tpl.r * 1.22 + (side > 0 ? r.float(0.1, 2.4) : r.float(12, 15)));
          this.addHouse(tpl, s, d, 1, 'home');
        }
        s += side > 0 ? r.float(8.6, 11) : r.float(10, 15);
      }
      s = s0 + 5 + r.float(0, 8);
      while (s < s1 - 5) {
        if (r.chance(plan.homes * 0.75)) this.addHouse(r.pick(lib.houses), s, side > 0 ? r.float(20, 27) : -r.float(33, 41), 2, 'home');
        s += r.float(11, 18);
      }
    }

    // street lamps, all on the uphill side: on the other one they would pass right in front of the camera
    for (let k = Math.ceil((s0 + 3) / 21); k * 21 + 3 < s1 - 1; k++) {
      const s = k * 21 + 3, d = 6.5;
      if (s < s0 + 1) continue;
      const m = this.place(s, d, this.surface(s, d) - 0.1);
      this.bag.add(lib.lampPost, m);
      const at = this.glow.add(lib.lampGlow, m);
      const lamp = new THREE.Vector4(...new THREE.Vector3(0, 4.5, 1.7).applyMatrix4(m).add(this.origin).toArray(), 0);
      this.posts.push({ s, at, n: lib.lampGlow.n, lamp, power: 2.3 });
      this.take(s, d, 1.0);
    }

    // power poles every 32 units on the uphill side
    for (const s of [s0, s0 + 32]) {
      const d = 8.1;
      this.bag.add(lib.pole, this.place(s, d, this.surfaceRaw(s, d), { yaw: Math.PI / 2 }));
      this.take(s, d, 0.8);
    }

    // stakes mark where the road is under the snow
    for (let s = s0 + 2; s < s1; s += 8) for (const side of [1, -1]) {
      this.bag.add(lib.stake, this.place(s + r.float(-0.4, 0.4), side * 5.25, 0, { yaw: r.float(-0.3, 0.3) }));
    }

    // per home: a mailbox at the roadside, sometimes a fence, snowman, wood pile, buried car
    for (const h of this.houses) {
      if (h.row !== 1 || h.kind !== 'home') continue;
      const ms = clamp(h.s + r.pick([-1, 1]) * r.float(1.9, 2.6), s0 + 0.5, s1 - 0.5), md = h.side * 7.35;
      if (this.free(ms, md, 0.4)) {
        this.stand(r.pick(lib.mailboxes), ms, md, { lift: -0.12 });
        this.take(ms, md, 0.5);
        h.mailbox = world.path.toWorld(ms, md, this.surface(ms, md) + 1.35);
      }
      if (r.chance(0.45)) {
        for (const k of [-1, 1]) for (let i = 0; i < 2; i++) {
          const fs = h.s + k * (2.9 + i * 2.4), fd = h.side * 8.5;
          if (fs > s0 + 1.2 && fs < s1 - 1.2 && this.free(fs, fd, 1.0)) { this.stand(r.pick(lib.fences), fs, fd, { lift: -0.1 }); this.take(fs, fd, 1.0); }
        }
      }
      const extra = r.next();
      const es = h.s + r.pick([-1, 1]) * r.float(3.4, 4.6), ed = h.side * (Math.abs(h.d) - r.float(0, 1.6));
      if (es > s0 + 1 && es < s1 - 1 && this.free(es, ed, 1.1)) {
        if (extra < 0.22) this.stand(r.pick(lib.snowmen), es, ed, { yaw: r.float(-0.6, 0.6) });
        else if (extra < 0.45) this.stand(r.pick(lib.wood), es, ed, { yaw: r.float(0, 3) });
        else if (extra < 0.62) this.stand(lib.car, es, ed, { yaw: r.float(-0.5, 0.5), lift: -0.2 });
        if (extra < 0.62) this.take(es, ed, 1.4);
      }
    }

    // signs
    const ns = r.int(0, 2);
    for (let i = 0; i < ns; i++) {
      const s = r.float(s0 + 2, s1 - 2), side = r.pick([1, -1]);
      if (this.free(s, side * 7.1, 0.8)) { this.stand(r.pick(lib.signs), s, side * 7.1, { yaw: side * 1.1, lift: -0.2 }); this.take(s, side * 7.1, 0.8); }
    }

    this.bootMarks(lib);
    this.scatter(lib);
    this.plant(lib, plan);
  }

  surfaceRaw(s, d) { return hillside(s, d); }

  /** Somebody has been out to the road and back: boot marks from the door across the yard. */
  bootMarks(lib) {
    for (const { home, bend } of this.tracks) {
      for (let i = 0; i < 40; i++) {
        const z = 0.1 + i * 0.4, d = home.doorD - home.side * z;
        if (Math.abs(d) < 7.7) break;
        const s = home.doorS + home.side * (bend * z + (i % 2 ? 0.14 : -0.14));
        this.stand(lib.foot, s, d, { yaw: bend, lift: 0.05 });
      }
    }
  }

  /** Low things beside the road, mostly on the downhill side where trees would block the view. */
  scatter(lib) {
    const { r, s0, s1 } = this;
    let s = s0 + r.float(3, 12);
    while (s < s1 - 4) {
      const side = r.chance(0.72) ? -1 : 1, d = side * r.float(9, 15);
      const roll = r.next();
      if (roll < 0.36) { // a run of dry stone wall, gently broken up
        const n = r.int(2, 4), wd = side * r.float(8.9, 10.4);
        for (let i = 0; i < n; i++) {
          const ws = s + i * 3.5;
          if (ws > s1 - 2 || !this.free(ws, wd, 1.5) || r.chance(0.15)) continue;
          this.stand(r.pick(lib.walls), ws, wd, { lift: -0.08, yaw: r.float(-0.05, 0.05) });
          this.take(ws, wd, 1.6);
        }
        s += n * 3.5;
      } else if (this.free(s, d, 1.5)) {
        const tpl = roll < 0.58 ? r.pick(lib.bales) : roll < 0.68 ? lib.well : roll < 0.8 ? lib.bench : roll < 0.92 ? r.pick(lib.sleds) : r.pick(lib.snowmen);
        this.stand(tpl, s, tpl === lib.bench ? side * 8.7 : d, { yaw: tpl === lib.bench ? 0 : r.float(-0.8, 0.8), lift: -0.08 });
        this.take(s, d, 1.5);
      }
      s += r.float(6, 15);
    }
  }

  /** Forest, bushes and rocks. Clumps come from a noise field so the density breathes. */
  plant(lib, plan) {
    const { r, s0, s1 } = this;
    const n = Math.round(150 * plan.trees * this.world.detail); // last thing placed, so homes are the same at any quality
    for (let i = 0; i < n; i++) {
      const s = r.float(s0 + 0.3, s1 - 0.3);
      const side = r.pick([1, -1]);
      const ad = 8.4 + r.next() ** 1.25 * 56;
      const d = side * ad;
      if (Math.abs(this.world.path.clampD(s, d * 1.12)) < ad) continue; // inside of a tight bend
      const near = ad < 17;
      if (near && r.chance(side < 0 ? 0.62 : 0.4)) continue; // keep the view of the road open
      const grove = Math.sin(s * 0.09 + side * 2) + Math.sin(ad * 0.17 + s * 0.05);
      if (grove < -0.35 && r.chance(0.75)) continue;
      const big = r.float(0.7, 1.15) * (near && side < 0 ? 0.72 : 1) * (ad > 34 ? 1.2 : 1);
      if (!this.free(s, d, 1.0 * big)) continue;
      // nothing tall right under the camera: it would stand in front of the truck
      const roll = side < 0 && ad < 20 ? r.float(0.84, 1) : r.next();
      if (roll < 0.76) this.stand(r.pick(lib.pines), s, d, { yaw: r.float(0, TAU), scale: big, shade: r.float(0.86, 1.06), lift: -0.15 });
      else if (roll < 0.84) this.stand(r.pick(lib.dead), s, d, { yaw: r.float(0, TAU), scale: big, lift: -0.1 });
      else if (roll < 0.92) this.stand(r.pick(lib.bushes), s, d, { yaw: r.float(0, TAU), scale: r.float(0.8, 1.2), lift: -0.1 });
      else this.stand(r.pick(lib.rocks), s, d, { yaw: r.float(0, TAU), scale: r.float(0.7, 1.4), lift: -0.15 });
      this.take(s, d, 0.7 * big);
    }
  }

  /** `base`: stand on this height without a pad of its own or a collision check (hut on the ice). */
  addHouse(tpl, s, d, row, kind, base = null) {
    const R = tpl.r;
    if (s < this.s0 + R * 1.25 || s > this.s1 - R * 1.25) s = clamp(s, this.s0 + R * 1.25 + 0.1, this.s1 - R * 1.25 - 0.1);
    if (base == null && !this.free(s, d, R * 1.12)) return null;
    const { r } = this;
    const side = Math.sign(d);
    const h = base ?? hillside(s, d);
    if (base == null) { this.pads.push({ s, d, r: R, h }); this.take(s, d, R * 1.12); }
    const m = this.place(s, d, h - 0.06, { yaw: tpl.big ? 0 : r.float(-0.14, 0.14) });
    this.bag.add(tpl.stat, m, r.float(0.9, 1.08));
    const order = tpl.panes.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = r.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
    const panes = order.map((i) => ({ at: this.glow.add(tpl.panes[i], m), n: tpl.panes[i].n }));
    const w = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m).add(this.origin);
    const la = tpl.lampAt ?? [tpl.door.x * 0.6, 1.9, tpl.door.z + 0.9];
    const home = {
      s, d, side, row, kind, m, panes, lit: false, tpl,
      lamp: new THREE.Vector4(...w(...la).toArray(), 0),
      power: tpl.big ? 1.5 : 1,
      door: w(tpl.door.x, 0.12, tpl.door.z),
      doorS: s + side * tpl.door.x, doorD: d - side * tpl.door.z,
      yaw: Math.atan2(m.elements[8], m.elements[10]),
      smoke: tpl.smoke ? new THREE.Vector3(...tpl.smoke).applyMatrix4(m) : null,
      slabs: tpl.slabs, slabAt: 0, chunk: this,
      far: Math.abs(d),
    };
    if (base == null && row === 1 && r.chance(0.75)) this.tracks.push({ home, bend: r.float(-0.22, 0.22) });
    if (tpl.mover === 'sails') this.addSails(m, tpl);
    if (tpl.mover === 'cable') this.addCable(s, d, h);
    this.houses.push(home);
    return home;
  }

  addSails(m, tpl) {
    const mesh = (this.sails = new THREE.Mesh(propLibrary().sailsGeo, undefined)); // gets this chunk's material in build()
    mesh.castShadow = true;
    mesh.applyMatrix4(m.clone().multiply(_m.makeTranslation(...tpl.moverAt)));
    const q0 = mesh.quaternion.clone();
    this.group.add(mesh);
    this.movers.push((t) => mesh.quaternion.copy(q0).multiply(_q.setFromAxisAngle(_p.set(0, 0, 1), t * 0.55)));
  }

  /** Cable line from the station up the hillside with two lit cabins passing each other. */
  addCable(s, d, h) {
    const { world } = this;
    const a = world.path.toWorld(s, d + 2.6, h + 5.2).sub(this.origin);
    const top = world.path.toWorld(s, 66, this.surfaceRaw(s, 66) + 7).sub(this.origin);
    const mid = world.path.toWorld(s, 36, this.surfaceRaw(s, 36) + 8.5).sub(this.origin);
    const lib = propLibrary();
    const across = new THREE.Vector3(top.z - a.z, 0, a.x - top.x).normalize().multiplyScalar(1.5);
    const pos = [];
    const at = (k, lane, out) => {
      const i = k < 0.5 ? 0 : 1, f = k < 0.5 ? k * 2 : k * 2 - 1;
      out.lerpVectors(i ? mid : a, i ? top : mid, f);
      out.y -= Math.sin(f * Math.PI) * 1.1;
      return out.addScaledVector(across, lane);
    };
    for (const lane of [-1, 1]) for (let i = 0; i < 16; i++) { at(i / 16, lane, _p); pos.push(_p.x, _p.y, _p.z); at((i + 1) / 16, lane, _p); pos.push(_p.x, _p.y, _p.z); }
    this.lines = [...(this.lines ?? []), ...pos];
    // pylon under the middle support
    const gy = world.path.toWorld(s, 36, this.surfaceRaw(s, 36)).sub(this.origin);
    this.pylon = { base: gy, top: mid, across };
    const cabins = [0, 1].map(() => { const c = new THREE.Mesh(lib.cabinGeo, world.actorMat); this.group.add(c); return c; });
    const yaw = Math.atan2(top.x - a.x, top.z - a.z);
    this.movers.push((t) => cabins.forEach((c, i) => {
      const k = 0.5 - 0.46 * Math.cos(t * 0.09 + i * Math.PI);
      at(k, i ? 1 : -1, c.position);
      c.rotation.set(0, yaw, Math.sin(t * 1.3 + i) * 0.03);
    }));
    for (let x = 14; x < 64; x += 3) this.take(s, d > 0 ? x : -x, 2.2);
  }

  addLake(lib) {
    const { r, s0 } = this;
    const side = 1, s = s0 + r.float(26, 38), d = side * 18, R = 7.6; // a tarn on a ledge above the road
    const h = hillside(s, d) - 0.45;
    this.pads.push({ s, d, r: R * 1.36, h }); // flat right up to the shore, then a bank
    this.take(s, d, R * 0.98);
    // ice sheet: an irregular faceted polygon just above the flattened snow
    const pos = [], col = [], nor = [];
    const N = 15;
    const ringAt = (i, k) => {
      const a = (i / N) * TAU;
      const rr = R * k * (0.86 + 0.13 * Math.sin(a * 3 + s) + 0.07 * Math.sin(a * 5));
      return this.world.path.toWorld(s + Math.cos(a) * rr * 0.98, d + Math.sin(a) * rr * 0.86, h + 0.13).sub(this.origin);
    };
    const c = this.world.path.toWorld(s, d, h + 0.13).sub(this.origin);
    const shade = [new THREE.Color(0x5f86c8), new THREE.Color(0x6f97d6), new THREE.Color(0x547abd)], white = new THREE.Color(0xc4d6f6);
    const tri = (a, b, e, q) => { for (const v of [a, b, e]) { pos.push(v.x, v.y, v.z); nor.push(0, 1, 0); col.push(q.r, q.g, q.b); } };
    for (let i = 0; i < N; i++) {
      const a = ringAt(i, 0.5), b = ringAt(i + 1, 0.5), e = ringAt(i, 0.93), f = ringAt(i + 1, 0.93);
      tri(c, a, b, shade[i % 3]); tri(a, f, b, shade[(i + 1) % 3]); tri(a, e, f, shade[(i + 2) % 3]);
      // scratches left by skates
      if (i % 2) { const u = ringAt(i + 0.3, 0.3), w = ringAt(i + 3.4, 0.62), o = new THREE.Vector3(0.05, 0.012, 0.05); tri(u.clone().add(o), w.clone().add(o), u.clone().sub(o).setY(u.y + 0.012), white); tri(w.clone().add(o), u.clone().add(o), u.clone().sub(o).setY(u.y + 0.012), white); }
    }
    const n = pos.length / 3;
    this.bag.add({ n, pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col) }, new THREE.Matrix4());
    for (let i = 0; i < 9; i++) { // rocks and bushes along the shore
      const a = r.float(0, TAU);
      const rs = s + Math.cos(a) * R * 1.02, rd = d + Math.sin(a) * R * 0.92;
      if (Math.abs(rd) > 9) this.stand(r.pick(r.chance(0.5) ? lib.rocks : lib.bushes), rs, rd, { yaw: r.float(0, 6), scale: r.float(0.5, 0.9) });
    }
    // fishing hut on the ice, a household of its own
    this.addHouse(lib.hut, s + r.float(-2, 2), d - 1.2, 1, 'hut', h + 0.12);
  }
}
