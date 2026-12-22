import * as THREE from 'three';
import { Builder } from '../core/geo.js';
import { C, OUTFITS } from '../core/palette.js';
import { TAU, clamp, damp, lerp } from '../core/util.js';

const SKIN = 0x9fb0da; // faces sit in moonlight; lamps and headlights warm them up
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** Base: a group plus the geometries it owns. Local +Z forward, y = 0 on the ground. */
class Character {
  constructor(mat, kind, cycle) {
    this.mat = mat;
    this.kind = kind;
    this.cycle = cycle;
    this.o = OUTFITS[kind] ? OUTFITS[kind][cycle % OUTFITS[kind].length] : {};
    this.object = new THREE.Group();
    this.body = new THREE.Group(); // animated inside the placed object
    this.object.add(this.body);
    this.geos = [];
    this.t = 0;
    this.dist = 0;
    this.wave = 0;
    this.len = 1.6; // length in the line
    this.radius = 0.5;
  }
  mesh(builder, parent = this.body) {
    const g = builder.build();
    this.geos.push(g);
    const m = new THREE.Mesh(g, this.mat);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  pivot(x, y, z, parent = this.body) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  /** `wave` may overshoot 1 to hold the pose a little longer. */
  get waving() { return clamp(this.wave); }
  update(dt, v) { this.t += dt; this.dist += v * dt; this.animate(dt, v); }
  animate() {}
  dispose() { this.object.removeFromParent(); for (const g of this.geos) g.dispose(); this.geos.length = 0; }
}

/** Two-bone limb in the body's YZ plane: keeps the foot on the pedal and the knee bent. */
class Leg {
  constructor(ch, color, shoe, l1, l2, w = 0.15) {
    this.l1 = l1; this.l2 = l2;
    const up = new Builder(); up.box(w, l1, w, color, { pos: [0, -l1 / 2, 0] });
    const lo = new Builder(); lo.box(w * 0.85, l2, w * 0.85, color, { pos: [0, -l2 / 2, 0] }); lo.box(w, 0.1, 0.28, shoe, { pos: [0, -l2, 0.06] });
    this.a = ch.mesh(up); this.b = ch.mesh(lo);
  }
  solve(x, hy, hz, fy, fz) {
    const dy = fy - hy, dz = fz - hz;
    const d = clamp(Math.hypot(dy, dz), 0.1, this.l1 + this.l2 - 0.005);
    const base = Math.atan2(dz, -dy);
    const A = Math.acos(clamp((this.l1 ** 2 + d * d - this.l2 ** 2) / (2 * this.l1 * d), -1, 1));
    const th = base + A; // knee forward
    this.a.position.set(x, hy, hz);
    this.a.rotation.x = -th;
    const ky = hy - Math.cos(th) * this.l1, kz = hz + Math.sin(th) * this.l1;
    this.b.position.set(x, ky, kz);
    this.b.rotation.x = -Math.atan2(fz - kz, -(fy - ky));
  }
}

// ------------------------------------------------------------------ 1 postman on a bicycle
export function postCap(b, o, pos, s = 1, tilt = 0) {
  const R = [tilt, 0, 0];
  b.cyl(0.25 * s, 0.22 * s, 0.17 * s, 8, o.coat, { pos, rot: R });
  b.cyl(0.29 * s, 0.25 * s, 0.07 * s, 8, o.dark, { pos: [pos[0], pos[1] + 0.1 * s, pos[2]], rot: R });
  b.box(0.34 * s, 0.04 * s, 0.2 * s, 0x1b2340, { pos: [pos[0], pos[1] - 0.07 * s, pos[2] + 0.27 * s], rot: [0.2 + tilt, 0, 0] });
  b.box(0.12 * s, 0.1 * s, 0.03 * s, C.white, { pos: [pos[0], pos[1] + 0.02 * s, pos[2] + 0.235 * s], rot: R });
}

class Postman extends Character {
  constructor(mat, cycle) {
    super(mat, 'postman', cycle);
    const o = this.o;
    this.len = 2.3;
    const f = new Builder();
    // frame
    const W = 0.46;
    const hub = [[0, W, -0.62], [0, W, 0.68]], bb = [0, 0.46, -0.02], seat = [0, 1.02, -0.22], head = [0, 1.06, 0.48];
    f.bar(hub[0], bb, 0.06, o.frame); f.bar(bb, seat, 0.06, o.frame); f.bar(bb, head, 0.07, o.frame);
    f.bar(seat, head, 0.06, o.frame); f.bar(hub[0], seat, 0.05, o.frame); f.bar(hub[1], [0, 1.2, 0.44], 0.06, C.blade);
    f.box(0.22, 0.08, 0.34, 0x1b2340, { pos: [0, 1.08, -0.24] });
    f.box(0.62, 0.05, 0.05, C.blade, { pos: [0, 1.24, 0.42] });
    f.box(0.16, 0.16, 0.12, 0xffd58a, { pos: [0, 1.06, 0.62], glow: 2.4 }); // bike lamp
    f.box(0.08, 0.1, 0.03, 0xff4a36, { pos: [0, 0.8, -1.06], glow: 2.2 });
    f.box(0.34, 0.05, 0.5, C.metal, { pos: [0, 0.96, -0.78] });
    // panniers stuffed with letters
    for (const x of [-1, 1]) {
      f.box(0.2, 0.46, 0.56, o.bag, { pos: [x * 0.24, 0.74, -0.78] });
      f.box(0.22, 0.14, 0.6, o.dark, { pos: [x * 0.24, 0.96, -0.78] });
      for (let i = 0; i < 3; i++) f.box(0.12, 0.2, 0.02, C.white, { pos: [x * 0.24, 1.04, -0.95 + i * 0.17], rot: [0.2 * (i - 1), 0, 0.1 * x] });
    }
    this.mesh(f);
    const w = new Builder();
    w.add(new THREE.TorusGeometry(0.42, 0.055, 4, 12), C.tire, { rot: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 4; i++) w.box(0.02, 0.82, 0.02, C.blade, { rot: [(i * Math.PI) / 4, 0, 0] });
    this.wheels = [-0.62, 0.68].map((z, i) => { const m = i ? new THREE.Mesh(this.geos.at(-1), mat) : this.mesh(w); if (i) { m.castShadow = true; this.body.add(m); } m.position.set(0, W, z); return m; });
    const cr = new Builder();
    cr.box(0.05, 0.36, 0.05, C.blade, { pos: [0.09, 0, 0] }); cr.box(0.05, 0.36, 0.05, C.blade, { pos: [-0.09, 0, 0] });
    this.crank = this.mesh(cr); this.crank.position.set(...bb);
    // rider
    this.torso = this.pivot(0, 1.12, -0.22);
    const t = new Builder();
    t.box(0.46, 0.66, 0.32, o.coat, { pos: [0, 0.34, 0.06], rot: [0.26, 0, 0] });
    t.box(0.5, 0.12, 0.36, o.dark, { pos: [0, 0.1, 0.0], rot: [0.26, 0, 0] });
    t.box(0.1, 0.8, 0.05, o.bag, { pos: [0.02, 0.36, 0.25], rot: [0.26, 0, 0.6] });
    t.box(0.38, 0.14, 0.34, 0x9fd0ea, { pos: [0, 0.69, 0.16] }); // scarf
    t.box(0.12, 0.1, 0.5, 0x9fd0ea, { pos: [0.1, 0.66, -0.14], rot: [0.5, 0, 0] });
    t.box(0.32, 0.32, 0.32, SKIN, { pos: [0, 0.9, 0.2] });
    t.box(0.07, 0.07, 0.07, 0x8fa0cc, { pos: [0, 0.88, 0.39] });
    for (const x of [-0.08, 0.08]) t.box(0.04, 0.05, 0.02, 0x1b2340, { pos: [x, 0.95, 0.365] });
    postCap(t, o, [0, 1.1, 0.18], 1.05);
    this.mesh(t, this.torso);
    this.arms = [1, -1].map((x) => {
      const p = this.pivot(x * 0.27, 0.6, 0.12, this.torso);
      const a = new Builder();
      a.box(0.13, 0.62, 0.14, o.coat, { pos: [0, -0.3, 0] }); a.box(0.14, 0.12, 0.15, C.white, { pos: [0, -0.62, 0] });
      this.mesh(a, p);
      return p;
    });
    this.legs = [new Leg(this, o.dark, 0x1b2340, 0.42, 0.44), new Leg(this, o.dark, 0x1b2340, 0.42, 0.44)];
    this.toss = 0;
  }
  animate(dt, v) {
    const r = this.dist / 0.46;
    for (const w of this.wheels) w.rotation.x = r;
    const c = r * 0.55;
    this.crank.rotation.x = c;
    this.legs.forEach((l, i) => { const a = c + i * Math.PI; l.solve(i ? -0.13 : 0.13, 1.06, -0.16, 0.46 + Math.cos(a) * 0.17, -0.02 + Math.sin(a) * 0.17); });
    const go = clamp(v / 4);
    this.body.rotation.z = Math.sin(c) * 0.035 * go;
    this.torso.rotation.x = 0.04 * Math.sin(c * 2) * go;
    this.toss = Math.max(0, this.toss - dt * 1.6);
    const up = this.waving;
    this.arms[0].rotation.set(lerp(-0.95, -2.7, up), 0, up * (0.35 + 0.35 * Math.sin(this.t * 11)));
    this.arms[1].rotation.set(lerp(-0.95, -1.5, Math.sin(this.toss * Math.PI)), 0, -Math.sin(this.toss * Math.PI) * 1.3);
  }
}

// ------------------------------------------------------------------ 2 dog
class Dog extends Character {
  constructor(mat, cycle) {
    super(mat, 'dog', cycle);
    const o = this.o;
    this.len = 1.5;
    this.free = true; // runs about along the line
    const b = new Builder();
    b.box(0.42, 0.42, 0.95, o.fur, { pos: [0, 0.62, -0.05] });
    b.box(0.46, 0.46, 0.4, o.fur, { pos: [0, 0.64, 0.28] });
    b.box(0.44, 0.2, 0.5, o.patch, { pos: [0, 0.78, -0.2] });
    b.box(0.5, 0.16, 0.2, o.scarf, { pos: [0, 0.82, 0.42], rot: [0.5, 0, 0] });
    b.box(0.2, 0.3, 0.05, o.scarf, { pos: [0.14, 0.62, 0.54], rot: [0.2, 0, 0.2] });
    this.mesh(b);
    this.head = this.pivot(0, 0.94, 0.5);
    const h = new Builder();
    h.box(0.38, 0.36, 0.36, o.fur, { pos: [0, 0.1, 0.1] });
    h.box(0.22, 0.18, 0.28, o.fur, { pos: [0, 0.02, 0.38] });
    h.box(0.1, 0.08, 0.06, 0x1b2340, { pos: [0, 0.09, 0.53] });
    for (const x of [-1, 1]) { h.box(0.05, 0.06, 0.02, 0x1b2340, { pos: [x * 0.1, 0.17, 0.285] }); h.box(0.1, 0.3, 0.18, o.patch, { pos: [x * 0.22, 0.14, 0.04], rot: [0.1, 0, x * 0.25] }); }
    this.mesh(h, this.head);
    this.jaw = this.pivot(0, -0.02, 0.28, this.head);
    const j = new Builder(); j.box(0.18, 0.06, 0.24, o.patch, { pos: [0, -0.03, 0.1] }); this.mesh(j, this.jaw);
    this.tail = this.pivot(0, 0.8, -0.5);
    tail(this, this.tail, o);
    this.legs = [[0.15, 0.3], [-0.15, 0.3], [0.15, -0.38], [-0.15, -0.38]].map(([x, z]) => {
      const p = this.pivot(x, 0.5, z);
      const l = new Builder(); l.box(0.14, 0.5, 0.15, o.fur, { pos: [0, -0.24, 0] }); l.box(0.15, 0.08, 0.2, C.white, { pos: [0, -0.46, 0.03] });
      this.mesh(l, p);
      return p;
    });
    this.bark = 0;
  }
  animate(dt, v) {
    const p = this.dist * 2.6, go = clamp(Math.abs(v) / 5);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(p + (i % 3 ? 0 : Math.PI) * 0.9) * 0.95 * go; });
    this.body.position.y = Math.abs(Math.sin(p)) * 0.13 * go;
    this.body.rotation.x = Math.sin(p) * 0.1 * go;
    this.tail.rotation.set(0.5, 0, Math.sin(this.t * 17) * 0.6);
    this.bark = Math.max(0, this.bark - dt * 3.4);
    const bk = Math.sin(this.bark * Math.PI);
    this.head.rotation.x = -0.1 - bk * 0.5 - this.waving * 0.3 + Math.sin(p + 1) * 0.08 * go;
    this.jaw.rotation.x = bk * 0.7;
  }
}
function tail(ch, parent, o) {
  const b = new Builder();
  b.box(0.13, 0.36, 0.14, o.fur, { pos: [0, 0.16, 0] });
  b.box(0.16, 0.26, 0.17, o.patch, { pos: [0, 0.42, -0.02], rot: [0.2, 0, 0] });
  b.box(0.1, 0.12, 0.1, C.white, { pos: [0, 0.58, -0.05] });
  return ch.mesh(b, parent);
}

// ------------------------------------------------------------------ 3 broken-down van on a rope
function rack(b, o, y) {
  for (const x of [-0.72, 0.72]) b.box(0.07, 0.07, 2.5, C.blade, { pos: [x, y + 0.16, -0.2] });
  for (let i = 0; i < 4; i++) b.box(1.5, 0.06, 0.07, C.blade, { pos: [0, y + 0.16, -1.3 + i * 0.75] });
  for (const x of [-0.72, 0.72]) for (const z of [-1.3, 0.95]) b.box(0.06, 0.2, 0.06, C.blade, { pos: [x, y + 0.06, z] });
  b.box(0.9, 0.36, 0.66, 0x7b86b8, { pos: [-0.2, y + 0.38, -0.85], rot: [0, 0.1, 0] });
  b.box(0.94, 0.07, 0.12, o.low, { pos: [-0.2, y + 0.38, -0.85], rot: [0, 0.1, 0] });
  b.box(0.66, 0.3, 0.9, 0x5b6fae, { pos: [0.25, y + 0.35, 0.1], rot: [0, -0.14, 0] });
  b.cyl(0.18, 0.18, 1.2, 7, 0x93a8d8, { pos: [-0.35, y + 0.38, 0.15], rot: [Math.PI / 2, 0, 0.1] });
  for (const x of [-0.45, -0.3]) b.box(0.09, 0.05, 2.1, 0xb7c6ec, { pos: [x, y + 0.6, -0.3], rot: [0.02, x, 0] }); // skis
  b.box(0.8, 0.12, 0.6, C.snow, { pos: [-0.2, y + 0.62, -0.85], jitter: 0.08 });
  b.box(0.6, 0.1, 0.8, C.snow, { pos: [0.25, y + 0.55, 0.1], jitter: 0.07 });
}
class Van extends Character {
  constructor(mat, cycle) {
    super(mat, 'van', cycle);
    const o = this.o;
    this.len = 4.7;
    this.radius = 1.2;
    this.parks = true;
    this.towed = true;
    const b = new Builder();
    b.box(1.9, 0.72, 3.9, o.low, { pos: [0, 0.82, 0] });
    b.box(1.94, 0.08, 3.94, C.blade, { pos: [0, 1.19, 0] });
    b.box(1.88, 0.5, 3.86, o.body, { pos: [0, 1.46, 0] });
    // greenhouse: roof on pillars, so you see the driver, the seats and the luggage inside
    b.box(1.78, 0.1, 3.54, o.body, { pos: [0, 2.37, -0.1] });
    b.box(1.6, 0.12, 3.2, C.snow, { pos: [0, 2.48, -0.12], jitter: 0.12 });
    for (const x of [-1, 1]) {
      for (const z of [1.6, 0.48, -0.62, -1.8]) b.bar([x * 0.87, 1.68, z], [x * 0.84, 2.36, z > 1 ? 1.44 : z], 0.1, o.body);
      b.box(0.08, 0.1, 3.4, o.body, { pos: [x * 0.87, 1.73, -0.1] });
    }
    b.box(1.7, 0.1, 0.08, o.body, { pos: [0, 1.73, 1.62] }); b.box(1.7, 0.1, 0.08, o.body, { pos: [0, 1.73, -1.8] });
    b.box(0.06, 0.64, 0.06, o.body, { pos: [0, 2.03, 1.54], rot: [-0.24, 0, 0] });
    b.box(1.66, 0.05, 3.3, 0x1b2444, { pos: [0, 1.7, -0.1] });
    b.box(0.5, 0.05, 0.16, 0xffce86, { pos: [0.2, 2.3, 0.62], glow: 1.8 }); // dome light left on
    for (const z of [0.1, -0.75]) b.box(1.5, 0.34, 0.16, 0x3d4a7c, { pos: [0, 1.88, z] });
    b.box(0.6, 0.3, 0.5, 0x6f7fb4, { pos: [-0.4, 1.86, -1.35], rot: [0, 0.2, 0] }); b.box(0.5, 0.22, 0.4, 0x8a7cc4, { pos: [0.35, 1.82, -1.3], rot: [0, -0.3, 0] });
    // face
    b.prism([[0, 1.62], [0, 1.2], [0.06, 1.2], [0.06, 1.62]], -0.62, 0.62, o.low, { pos: [0, 0, 1.92] });
    for (const x of [-1, 1]) {
      b.cyl(0.19, 0.19, 0.08, 8, C.blade, { pos: [x * 0.66, 0.98, 1.97], rot: [Math.PI / 2, 0, 0] });
      b.cyl(0.14, 0.14, 0.1, 8, 0x8fa4d6, { pos: [x * 0.66, 0.98, 1.98], rot: [Math.PI / 2, 0, 0] });
      b.box(0.2, 0.12, 0.06, 0xffa53a, { pos: [x * 0.78, 1.3, 1.97], glow: -3.4 }); // hazards blink
      b.box(0.2, 0.16, 0.06, 0xffa53a, { pos: [x * 0.8, 1.06, -1.97], glow: -3.4 });
      b.box(0.2, 0.12, 0.06, 0xff4a36, { pos: [x * 0.8, 0.86, -1.97], glow: 1.5 });
      b.box(0.1, 0.22, 0.16, C.blade, { pos: [x * 1.04, 1.72, 1.5] });
    }
    b.box(2.0, 0.2, 0.18, C.blade, { pos: [0, 0.56, 1.98] });
    b.box(2.0, 0.2, 0.18, C.blade, { pos: [0, 0.56, -1.98] });
    b.box(0.5, 0.16, 0.04, C.white, { pos: [0, 0.78, 1.98] });
    b.box(1.5, 0.2, 3.2, 0x1b2340, { pos: [0, 0.42, 0] });
    rack(b, o, 2.4);
    b.bar([0.8, 2.36, 1.3], [0.95, 3.4, 0.8], 0.03, C.blade);
    this.mesh(b);
    // driver waving from the window
    this.driver = this.pivot(0.4, 1.62, 0.78);
    const d = new Builder();
    d.box(0.5, 0.36, 0.32, 0x35407a, { pos: [0, 0.14, 0] }); d.box(0.5, 0.1, 0.36, 0x8fd6e8, { pos: [0, 0.3, 0] }); // coat, scarf
    d.box(0.27, 0.22, 0.27, SKIN, { pos: [0, 0.42, 0.01], glow: 0.22 }); // the dome light falls on the face
    for (const x of [-0.07, 0.07]) d.box(0.04, 0.05, 0.02, 0x1b2340, { pos: [x, 0.44, 0.155] });
    d.box(0.33, 0.13, 0.33, 0x6fb7d8, { pos: [0, 0.58, 0] }); d.box(0.1, 0.09, 0.1, C.white, { pos: [0, 0.68, 0] });
    this.mesh(d, this.driver);
    this.arm = this.pivot(0.98, 1.78, 0.95);
    const a = new Builder(); a.box(0.1, 0.5, 0.1, 0x5560a0, { pos: [0, 0.25, 0] }); a.box(0.13, 0.13, 0.12, SKIN, { pos: [0, 0.54, 0] });
    this.mesh(a, this.arm);
    const w = new Builder();
    w.cyl(0.42, 0.42, 0.28, 10, C.tire, { rot: [0, 0, Math.PI / 2] }); w.cyl(0.24, 0.24, 0.31, 8, C.white, { rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 3; i++) w.box(0.33, 0.05, 0.36, C.metal, { rot: [(i * Math.PI) / 3, 0, 0] });
    const g = w.build(); this.geos.push(g);
    this.wheels = [[0.86, 1.2], [-0.86, 1.2], [0.86, -1.2], [-0.86, -1.2]].map(([x, z]) => { const m = new THREE.Mesh(g, mat); m.position.set(x, 0.42, z); m.castShadow = true; this.object.add(m); return m; });
    this.front = new THREE.Vector3(0, 0.6, 2.05);
    this.back = new THREE.Vector3(0.35, 0.7, -2.05);
  }
  animate(dt, v) {
    for (const w of this.wheels) w.rotation.x = this.dist / 0.42;
    const go = clamp(Math.abs(v) / 5);
    this.body.position.y = Math.sin(this.dist * 2.1) * 0.03 * go;
    this.body.rotation.set(Math.sin(this.dist * 1.3) * 0.012 * go, 0, Math.sin(this.dist * 1.7 + 1) * 0.022 * go);
    this.arm.rotation.z = this.waving * (-0.5 + 0.45 * Math.sin(this.t * 10)) - (1 - this.waving) * 2.6;
    this.arm.visible = this.waving > 0.05;
  }
}

// ------------------------------------------------------------------ 4 kid on skis
function poles(b, o, x, lean) {
  b.bar([x, 0, 0], [x + lean, 1.25, 0.05], 0.045, o.ski);
  b.cyl(0.06, 0.06, 0.2, 6, o.dark, { pos: [x + lean, 1.28, 0.05] });
  b.cyl(0.11, 0.11, 0.03, 6, o.dark, { pos: [x + lean * 0.1, 0.14, 0] });
}
class Kid extends Character {
  constructor(mat, cycle) {
    super(mat, 'kid', cycle);
    const o = this.o;
    this.len = 2.2;
    this.towed = true;
    const s = new Builder();
    for (const x of [-0.17, 0.17]) {
      s.box(0.13, 0.05, 1.7, o.ski, { pos: [x, 0.06, 0.05] });
      s.box(0.13, 0.05, 0.3, o.ski, { pos: [x, 0.13, 1.0], rot: [-0.5, 0, 0] });
      s.box(0.16, 0.16, 0.34, o.dark, { pos: [x, 0.16, 0] });
    }
    this.mesh(s);
    const b = new Builder();
    for (const x of [-0.17, 0.17]) { b.box(0.17, 0.4, 0.18, o.dark, { pos: [x, 0.36, 0.06], rot: [-0.45, 0, 0] }); b.box(0.19, 0.4, 0.2, o.dark, { pos: [x, 0.62, -0.03], rot: [0.55, 0, 0] }); }
    b.box(0.5, 0.56, 0.36, o.suit, { pos: [0, 1.0, -0.06], rot: [0.16, 0, 0] });
    b.box(0.54, 0.1, 0.4, o.hat, { pos: [0, 0.84, -0.08], rot: [0.16, 0, 0] });
    b.box(0.34, 0.42, 0.2, o.dark, { pos: [0, 1.04, -0.33], rot: [0.16, 0, 0] });
    b.box(0.36, 0.34, 0.34, SKIN, { pos: [0, 1.46, 0.02] });
    b.box(0.38, 0.12, 0.06, 0x2a3a78, { pos: [0, 1.52, 0.2] }); b.box(0.3, 0.07, 0.02, 0x9fd8f2, { pos: [0, 1.52, 0.235] }); // goggles
    b.box(0.42, 0.2, 0.42, o.hat, { pos: [0, 1.68, 0] });
    b.cone(0.22, 0.3, 6, o.hat, { pos: [0, 1.9, -0.02] });
    b.rock(0.1, C.white, { pos: [0, 2.08, -0.03] });
    b.box(0.4, 0.13, 0.4, o.hat, { pos: [0, 1.27, 0.0] });
    b.box(0.12, 0.1, 0.6, o.hat, { pos: [0.12, 1.26, -0.4], rot: [0.25, 0.1, 0] });
    this.up = this.pivot(0, 0.1, 0);
    this.mesh(b, this.up);
    this.arms = [1, -1].map((x) => {
      const p = this.pivot(x * 0.28, 1.18, 0, this.up);
      const a = new Builder(); a.box(0.13, 0.52, 0.13, o.suit, { pos: [0, -0.24, 0] }); a.box(0.15, 0.14, 0.15, o.dark, { pos: [0, -0.52, 0] });
      poles(a, o, 0, 0); // poles dangle from the wrists
      this.mesh(a, p);
      return p;
    });
    this.front = new THREE.Vector3(0, 1.1, 0.55);
  }
  animate(dt, v) {
    const go = clamp(Math.abs(v) / 4);
    const sw = Math.sin(this.t * 1.6);
    this.sway = sw * go;
    this.body.rotation.z = -sw * 0.2 * go;
    this.body.rotation.y = Math.cos(this.t * 1.6) * 0.22 * go;
    this.up.rotation.x = -0.12 * go + Math.sin(this.t * 6) * 0.015;
    const w = this.waving;
    this.arms[0].rotation.set(lerp(-1.35, -2.8, w), 0, w * 0.4 * Math.sin(this.t * 11));
    this.arms[1].rotation.set(-1.35, 0, 0);
  }
}

// ------------------------------------------------------------------ 5 reindeer, the tail light
function antlers(b, o, y, z, s = 1) {
  for (const k of [-1, 1]) {
    const P = (x, yy, zz) => [k * x * s, y + yy * s, z + zz * s];
    b.bar(P(0.08, 0, 0), P(0.24, 0.34, -0.08), 0.07 * s, o.antler);
    b.bar(P(0.24, 0.34, -0.08), P(0.42, 0.78, 0.02), 0.06 * s, o.antler);
    b.bar(P(0.24, 0.34, -0.08), P(0.2, 0.62, 0.2), 0.05 * s, o.antler);
    b.bar(P(0.34, 0.58, -0.03), P(0.58, 0.72, -0.12), 0.05 * s, o.antler);
    b.bar(P(0.34, 0.58, -0.03), P(0.3, 0.88, -0.16), 0.045 * s, o.antler);
  }
}
class Deer extends Character {
  constructor(mat, cycle) {
    super(mat, 'deer', cycle);
    const o = this.o;
    this.len = 2.6;
    this.radius = 0.6;
    const b = new Builder();
    b.box(0.6, 0.62, 1.35, o.fur, { pos: [0, 1.22, -0.1] });
    b.box(0.5, 0.2, 1.2, o.belly, { pos: [0, 0.9, -0.1] });
    b.box(0.5, 0.5, 0.4, o.fur, { pos: [0, 1.3, 0.55], rot: [-0.3, 0, 0] });
    b.box(0.66, 0.14, 0.7, o.scarf, { pos: [0, 1.5, -0.1] });
    b.box(0.68, 0.34, 0.08, C.white, { pos: [0, 1.4, 0.24] });
    b.box(0.68, 0.34, 0.08, C.white, { pos: [0, 1.4, -0.44] });
    b.box(0.2, 0.26, 0.14, o.belly, { pos: [0, 1.4, -0.82], rot: [0.5, 0, 0] });
    this.mesh(b);
    this.neck = this.pivot(0, 1.42, 0.6);
    const n = new Builder();
    n.box(0.34, 0.72, 0.36, o.fur, { pos: [0, 0.3, 0.14], rot: [0.42, 0, 0] });
    n.box(0.42, 0.18, 0.46, o.scarf, { pos: [0, 0.16, 0.08], rot: [0.42, 0, 0] });
    n.box(0.1, 0.1, 0.1, 0xc9d8ff, { pos: [0, 0.06, 0.34] }); // bell
    n.box(0.36, 0.34, 0.42, o.fur, { pos: [0, 0.74, 0.34] });
    n.box(0.26, 0.24, 0.36, o.belly, { pos: [0, 0.68, 0.68] });
    n.rock(0.12, 0xff3b30, { pos: [0, 0.74, 0.89], glow: 4.8, detail: 0 }); // the nose
    for (const x of [-1, 1]) { n.box(0.05, 0.08, 0.06, 0x1b2340, { pos: [x * 0.18, 0.82, 0.44] }); n.box(0.28, 0.12, 0.06, o.fur, { pos: [x * 0.3, 0.9, 0.22], rot: [0, 0, x * 0.35] }); }
    antlers(n, o, 0.9, 0.28, 1.15);
    this.mesh(n, this.neck);
    this.legs = [[0.2, 0.42], [-0.2, 0.42], [0.2, -0.62], [-0.2, -0.62]].map(([x, z]) => {
      const p = this.pivot(x, 1.0, z);
      const l = new Builder(); l.box(0.18, 0.5, 0.2, o.fur, { pos: [0, -0.2, 0] }); l.box(0.12, 0.56, 0.13, o.belly, { pos: [0, -0.64, 0] }); l.box(0.15, 0.12, 0.18, 0x1b2340, { pos: [0, -0.94, 0.02] });
      this.mesh(l, p);
      return p;
    });
  }
  animate(dt, v) {
    const p = this.dist * 1.75, go = clamp(Math.abs(v) / 4);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(p + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.62 * go; });
    this.body.position.y = Math.abs(Math.sin(p)) * 0.08 * go;
    this.neck.rotation.x = Math.sin(p * 2) * 0.05 * go + Math.sin(this.t * 1.4) * 0.03 - this.waving * 0.25 + this.waving * 0.3 * Math.sin(this.t * 8);
  }
}

// ------------------------------------------------------------------ villager at the door
export class Villager extends Character {
  constructor(mat, i) {
    super(mat, '', 0);
    const coat = [0x5a6cb8, 0x3f8796, 0x7a6cc0, 0x4c76b4, 0x6b79ab, 0x8794cf][i % 6], hat = [0x9fd0ea, 0xb7a9ee, 0x86c9c4][i % 3];
    const b = new Builder();
    const old = i % 3 === 2, small = i % 4 === 3;
    for (const x of [-0.12, 0.12]) b.box(0.17, 0.42, 0.2, 0x2a3358, { pos: [x, 0.2, 0] });
    if (i % 2) b.cone(0.42, 0.95, 6, coat, { pos: [0, 0.8, 0] }); else b.box(0.5, 0.66, 0.34, coat, { pos: [0, 0.74, 0] });
    b.box(0.4, 0.14, 0.36, hat, { pos: [0, 1.1, 0] });
    b.box(0.33, 0.33, 0.33, SKIN, { pos: [0, 1.3, 0] });
    for (const x of [-0.08, 0.08]) b.box(0.04, 0.05, 0.02, 0x1b2340, { pos: [x, 1.33, 0.17] });
    if (old) { b.rock(0.17, C.white, { pos: [0, 1.5, -0.1] }); b.box(0.36, 0.1, 0.36, C.white, { pos: [0, 1.48, -0.02] }); } else { b.box(0.38, 0.16, 0.38, hat, { pos: [0, 1.49, 0] }); b.rock(0.09, C.white, { pos: [0, 1.62, 0] }); }
    this.mesh(b);
    this.arm = this.pivot(0.28, 1.0, 0);
    const a = new Builder(); a.box(0.13, 0.46, 0.13, coat, { pos: [0, 0.22, 0] }); a.box(0.14, 0.14, 0.13, SKIN, { pos: [0, 0.5, 0] });
    this.mesh(a, this.arm);
    const c = new Builder(); c.box(0.13, 0.46, 0.13, coat, { pos: [0, -0.22, 0] });
    this.mesh(c, this.pivot(-0.3, 1.0, 0));
    this.size = small ? 0.7 : 1;
  }
  animate(dt) {
    const w = this.waving;
    this.arm.rotation.z = lerp(-2.9, -0.35 + Math.sin(this.t * 9) * 0.42, w);
    this.body.position.y = w * Math.abs(Math.sin(this.t * 4.5)) * 0.07;
  }
}

// ------------------------------------------------------------------ what sticks out of the snow
/** The single thing you can see before the character is dug out. Returns { object, update, dispose }. */
export function createClue(mat, kind, cycle) {
  const ch = new Character(mat, kind, cycle);
  const o = ch.o;
  if (kind === 'postman') { const b = new Builder(); postCap(b, o, [0, 0.1, 0], 2.1, -0.12); b.rock(0.3, C.snow, { pos: [0.1, 0.36, -0.05], scale: [1, 0.4, 1] }); ch.mesh(b).rotation.z = 0.2; ch.animate = () => { ch.body.position.y = Math.max(0, Math.sin(ch.t * 2.4)) * 0.12; ch.body.rotation.y = Math.PI + Math.sin(ch.t * 1.2) * 0.3; }; }
  if (kind === 'dog') { const p = ch.pivot(0, -0.1, 0); tail(ch, p, o); p.scale.setScalar(2.2); ch.animate = () => { p.rotation.z = Math.sin(ch.t * 13) * 0.65; }; }
  if (kind === 'van') { const b = new Builder(); rack(b, o, 0); b.bar([0.8, 0, 1.1], [1.0, 1.5, 0.7], 0.05, C.blade); ch.mesh(b).scale.setScalar(0.95); ch.animate = () => { ch.body.rotation.z = Math.sin(ch.t * 9) * 0.012; }; }
  if (kind === 'kid') { const b = new Builder(); poles(b, o, -0.55, -0.2); poles(b, o, 0.55, 0.25); ch.mesh(b).scale.setScalar(1.25); ch.animate = () => { ch.body.rotation.z = Math.sin(ch.t * 5) * 0.1; }; }
  if (kind === 'deer') { const b = new Builder(); antlers(b, o, -0.1, 0, 1.7); ch.mesh(b); ch.animate = () => { ch.body.rotation.z = Math.sin(ch.t * 2.6) * 0.14; }; }
  return ch;
}

export const CAST = ['postman', 'dog', 'van', 'kid', 'deer'];
export const NAMES = { postman: '邮差', dog: '小狗', van: '面包车', kid: '滑雪的小孩', deer: '驯鹿' };
/** From the second time round they are somebody new. */
export const nameOf = (kind, cycle) => (cycle > 0 ? { postman: '又一位', dog: '又一只', van: '又一辆', kid: '又一个', deer: '又一头' }[kind] : '') + NAMES[kind];
const CLS = { postman: Postman, dog: Dog, van: Van, kid: Kid, deer: Deer };
export const createCharacter = (mat, kind, cycle) => new CLS[kind](mat, cycle);

/** A rope drawn as a thin square tube through points given every frame. */
export class Rope {
  constructor(scene, mat, n = 14, w = 0.045) {
    this.n = n; this.w = w;
    this.pts = Array.from({ length: n }, () => new THREE.Vector3()); // fill these, then call set()
    const g = new THREE.BufferGeometry();
    const V = n * 4;
    this.attr = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 3).map((_, i) => [0.5, 0.6, 0.85][i % 3]), 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(V), 1));
    const idx = [];
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + ((k + 1) % 4); idx.push(a, a + 4, b, b, a + 4, b + 4); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    scene.add(this.mesh);
  }
  set() {
    const P = this.attr.array, w = this.w, pts = this.pts;
    for (let i = 0; i < this.n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(this.n - 1, i + 1)];
      _a.subVectors(b, a).normalize();
      _b.set(_a.z, 0, -_a.x).normalize().multiplyScalar(w);
      const p = pts[i], o = i * 12;
      P[o] = p.x + _b.x; P[o + 1] = p.y; P[o + 2] = p.z + _b.z;
      P[o + 3] = p.x; P[o + 4] = p.y + w; P[o + 5] = p.z;
      P[o + 6] = p.x - _b.x; P[o + 7] = p.y; P[o + 8] = p.z - _b.z;
      P[o + 9] = p.x; P[o + 10] = p.y - w; P[o + 11] = p.z;
    }
    this.attr.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
export { TAU, damp };
