import { C, D } from '../palette.js';
import { Builder, block, rod, ball } from '../geo.js';
import { Train, trackPiece } from '../train.js';
import { Mech } from './base.js';

// Local layout: a raised siding behind the route, a ramp down along +x, then an S-bend that joins the
// main line along the far edge of the floor.
const ZR = -2.6, X0 = -4.3, XB = 3.5, XC = 7.8, HIGH = 1.45;

/** Little train: the chock is knocked away, the train rolls down the ramp and off into the next stretch. */
export class Railway extends Mech {
  constructor(...a) {
    super(...a);
    this.dur = 3.4;
    this.tall = 4.8;
    this.solids = [{ x: 1.8, z: ZR, hx: 6.4, hz: 0.95, y1: 2.8 }];
    this.doll = { x: 7.7, z: 3.5 };
    this.box = { x: 9.6, z: 2.2 };
    const dz = this.z + ZR - D.TRACK; // how far the S-bend has to move over
    const dx = 6.6;
    this.th = 2 * Math.atan(dz / dx);
    this.r = dz / (2 * (1 - Math.cos(this.th)));
    this.bend = 2 * this.r * this.th;
    this.joinX = this.x + XC + dx; // world x where the main line begins
    const b = new Builder();
    const sl = Math.atan2(HIGH, XC - XB), ln = Math.hypot(HIGH, XC - XB);
    for (let i = 0; i < 2; i++) trackPiece(b, (XB - X0) / 2 - 0.04, { pos: [X0 + ((XB - X0) * (i + 0.5)) / 2, HIGH, ZR], yaw: Math.PI / 2 });
    trackPiece(b, ln, { pos: [(XB + XC) / 2, HIGH / 2, ZR], yaw: Math.PI / 2, pitch: sl });
    const col = [C.red, C.yellow, C.blue, C.green, C.red];
    [-3.6, -1.3, 1.0, 3.1].forEach((x, i) => {
      b.add(block(0.9, HIGH - 0.02, 1.2, 0.08), i % 2 ? C.wood : col[i], { raw: i % 2 === 1, pos: [x, HIGH / 2 - 0.01, ZR] });
      if (i < 3) b.add(block(1.3, 0.34, 1.0, 0.06), col[i + 1], { pos: [x + 1.15, HIGH - 0.2, ZR], grain: 'x' });
    });
    b.add(block(0.5, 0.82, 1.1, 0.07), C.yellow, { pos: [5.0, 0.4, ZR] });
    b.add(block(0.5, 0.42, 1.1, 0.07), C.green, { pos: [6.3, 0.2, ZR] });
    b.add(block(0.2, 0.8, 1.5, 0.05), C.red, { pos: [X0 + 0.1, HIGH + 0.42, ZR] });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const p = this.pathAt(this.joinX - ((i + 0.5) / n) * this.bend);
      trackPiece(b, (this.bend / n) * 1.03, { pos: [p.x - this.x, 0, p.z - this.z], yaw: p.yaw });
    }
    // signal post, and the rod that links paddle and chock
    b.add(rod(0.1, 0.14, 4.4, 0.03, 14), C.white, { pos: [4.4, 2.2, ZR - 1.2] });
    b.add(ball(0.18, 14, 10), C.yellow, { pos: [4.4, 4.5, ZR - 1.2] });
    this.mesh(b);
    const link = new Builder();
    link.add(rod(0.07, 0.07, 3.1, 0.02, 10), C.woodPale, { raw: true, pos: [2.0, 0, 0], rot: [0, 0, Math.PI / 2] });
    for (const x of [0.45, 3.5]) link.add(ball(0.14, 12, 8), C.red, { pos: [x, 0, 0] });
    this.link = this.mesh(link);
    const arm = new Builder();
    arm.add(block(1.3, 0.3, 0.12, 0.04), C.red, { pos: [0.56, 0, 0] });
    arm.add(block(0.2, 0.31, 0.14, 0.02), C.white, { pos: [0.9, 0, 0] });
    this.arm = this.pivot(4.4, 4.05, ZR - 1.08);
    this.mesh(arm, this.arm);
    const ch = new Builder();
    ch.add(block(0.4, 0.62, 1.3, 0.08), C.red);
    ch.add(block(0.42, 0.64, 0.3, 0.05), C.white);
    this.chock = this.mesh(ch);
    this.train = new Train(this.parent.parent ?? this.parent, this.mat, (s) => this.pathAt(s), this.joinX - this.bend - (XC - 2.1));
    this.v = 0;
    this.pose(0);
    this.view = { x: 3.4, y: 1.6, z: -0.6, az: -0.1, el: 0.27, dist: 18.5, left: -3.4 };
  }

  /** World pose at arc length s, with s equal to world x on the main line. */
  pathAt(s) {
    const u = this.joinX - s, { r, th, bend } = this;
    if (u <= 0) return { x: s, y: 0, z: D.TRACK, yaw: Math.PI / 2, pitch: 0 };
    const z0 = this.z + ZR, x0 = this.x + XC;
    if (u < bend) {
      const w = bend - u; // distance into the bend
      if (w < r * th) { const q = w / r; return { x: x0 + Math.sin(q) * r, y: 0, z: z0 - (1 - Math.cos(q)) * r, yaw: Math.PI / 2 + q, pitch: 0 }; }
      const q = (bend - w) / r;
      return { x: this.joinX - Math.sin(q) * r, y: 0, z: D.TRACK + (1 - Math.cos(q)) * r, yaw: Math.PI / 2 + q, pitch: 0 };
    }
    const x = XC - (u - bend);
    const ramp = (p) => { const k = Math.min(1, Math.max(0, (p - XB) / (XC - XB))); return HIGH * (1 - k * k * (3 - 2 * k)); };
    return { x: this.x + x, y: ramp(x), z: z0, yaw: Math.PI / 2, pitch: Math.atan2(ramp(x - 0.6) - ramp(x + 0.6), 1.2) };
  }

  pose(t) {
    const u = Math.min(1, Math.max(0, t - 0.1) / 0.62);
    this.chock.position.set(3.62 + u * 1.2, HIGH + 0.42 - HIGH * u * u * 1.0 + Math.sin(u * Math.PI) * 1.0, ZR + u * 2.5);
    this.chock.rotation.set(u * 2.4, u * 0.8, -u * Math.PI);
    if (t > 0.72) this.chock.position.y = 0.36 + Math.abs(Math.sin((t - 0.72) * 9)) * 0.35 * Math.exp(-(t - 0.72) * 4);
    const push = Math.min(1, Math.max(0, t) / 0.2);
    this.link.position.set(push * 0.5, 1.35 + 0.1 * (1 - push), -1.15 - 0.1 * push);
    this.link.rotation.y = 0.36;
    this.arm.rotation.z = Math.min(1, Math.max(0, t - 0.25) * 3) * 0.8;
  }

  run(t, dt) {
    this.pose(t);
    this.once('land', 0.74, () => this.sfx?.knock(0.8, 0.5));
    this.once('toot', 0.95, () => this.sfx?.toot());
    if (!this.train || this.gone) return;
    if (t > 0.35) {
      const p = this.pathAt(this.train.s);
      const stop = this.stopAt ?? Infinity;
      const pull = p.pitch > 0.02 ? 11 : p.y > 0.5 ? 4.5 : 1.2;
      this.v = Math.min(this.stopAt ? 8.5 : 12, Math.max(1, this.v + pull * dt));
      const left = stop - this.train.s;
      const v = Math.min(this.v, Math.max(0, left) * 2.2 + 0.02);
      this.train.place(this.train.s + v * dt);
      this.sfx?.roll(Math.min(1, v / 9) * Math.max(0, 1 - Math.max(0, t - 3) / 2), 70 + v * 10);
      if (left < 0.05) { this.parked = true; this.sfx?.roll(0); }
      // drove out of sight: nothing left to animate
      if (!this.stopAt && this.train.s > this.x + 95) { this.gone = true; this.train.object.visible = false; this.sfx?.roll(0); }
    }
  }
  /** The driver takes the train over; it is no longer ours to move or dispose. */
  release() { const t = this.train; this.train = null; this.sfx?.roll(0); return t; }
  dispose() { this.train?.dispose(); this.sfx?.roll(0); super.dispose(); }
}
