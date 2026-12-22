import * as THREE from 'three';
import { C } from '../palette.js';
import { Builder, block, rod } from '../geo.js';
import { makeObb } from '../obb.js';

const PW = 1.9, PH = 1.9, PT = 0.3; // trigger paddle

/**
 * Base of every contraption. Local frame: the trigger paddle stands at the origin, the route arrives
 * along +x, +z faces the usual camera. `start()` runs once when the last domino hits the paddle;
 * subclasses animate from `this.t` (seconds since then) in `run(t, dt)`.
 */
export class Mech {
  constructor(ctx, x, z) {
    Object.assign(this, ctx); // parent, mat, sfx, R, fx
    this.x = x; this.z = z;
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    this.parent.add(this.group);
    this.geos = [];
    this.t = -1;
    this.dur = 3;
    this.solids = []; // local { x, z, hx, hz, y1 }
    this.doll = { x: 6.3, z: 2.9 };
    this.box = { x: 8.5, z: 2.2 };
    this.view = { x: 3.6, y: 2.6, z: 0.4, az: -0.22, el: 0.3, dist: 17.5 };

    // the paddle: a striped board on a hinge, hit by the last domino
    const b = new Builder();
    b.add(block(PT, PH, PW, 0.06), C.white, { pos: [0, PH / 2, 0] });
    for (const y of [0.55, 1.3]) b.add(block(PT + 0.03, 0.3, PW - 0.02, 0.05), C.red, { pos: [0, y, 0] });
    b.add(rod(0.09, 0.09, PW + 0.3, 0.02, 12), C.wood, { raw: true, pos: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0] });
    this.paddle = this.mesh(b);
    const base = new Builder();
    for (const s of [-1, 1]) base.add(block(0.7, 0.3, 0.22, 0.05), C.wood, { raw: true, pos: [0, 0.15, s * (PW / 2 + 0.16)] });
    this.mesh(base);
    // what the domino solver sees: a box that tips like a domino
    this.plate = { x, z, fx: 1, fz: 0, obb: makeObb(), down: false };
    this.setPaddle(0);
  }

  mesh(builder, parent = this.group) {
    const g = builder.build ? builder.build() : builder;
    this.geos.push(g);
    const m = new THREE.Mesh(g, this.mat);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  pivot(x, y, z, parent = this.group) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

  setPaddle(th) {
    this.paddle.rotation.z = -th;
    const s = Math.sin(th), c = Math.cos(th), o = this.plate.obb;
    o[0] = this.x + (s * PH) / 2; o[1] = (c * PH) / 2; o[2] = this.z;
    o[3] = 0; o[4] = 0; o[5] = 1;
    o[6] = s; o[7] = c; o[8] = 0;
    o[9] = c; o[10] = -s; o[11] = 0;
    o[12] = PW / 2; o[13] = PH / 2; o[14] = PT / 2;
  }

  start() {
    if (this.t >= 0) return;
    this.t = 0;
    this.sfx?.knock(0.6, 0.5);
    this.begin?.();
  }
  get done() { return this.t >= this.dur; }

  update(dt) {
    if (this.t < 0) { this.idle?.(dt); return; }
    this.t += dt;
    // knocked over with a bounce
    const u = Math.min(1, this.t / 0.24);
    const over = this.t < 0.24 ? u * u : 1 - 0.12 * Math.abs(Math.sin((this.t - 0.24) * 16)) * Math.exp(-(this.t - 0.24) * 9);
    this.setPaddle(0.98 * over);
    this.run(this.t, dt);
  }

  /** Call fn once when this.t passes `at`. */
  once(key, at, fn) {
    this.fired ??= new Set();
    if (this.t >= at && !this.fired.has(key)) { this.fired.add(key); fn(); }
  }
  world(x, y, z) { return [this.x + x, y, this.z + z]; }

  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); this.geos.length = 0; }
}
