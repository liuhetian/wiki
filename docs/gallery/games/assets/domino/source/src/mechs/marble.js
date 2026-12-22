import * as THREE from 'three';
import { C } from '../palette.js';
import { Builder, block, rod, ball, turned } from '../geo.js';
import { Mech } from './base.js';

const R = 0.34; // ball
const CHUTES = [[2.25, 5.55, 6.35, 4.85], [6.9, 4.1, 2.75, 3.4], [2.2, 2.75, 6.1, 2.05]]; // x0,y0 → x1,y1
const CUP = [7.15, 0];

/** Zig-zag marble run: one wooden ball rolls down three chutes and drops into a cup. */
export class Marble extends Mech {
  constructor(...a) {
    super(...a);
    this.tall = 6.8;
    this.solids = [{ x: 4.6, z: 0, hx: 3.2, hz: 1.2, y1: 6 }];
    this.doll = { x: 1.9, z: 3.1 }; // left, so the cup stays in view
    this.box = { x: -0.5, z: 3.7 };
    const b = new Builder();
    b.add(block(6.6, 0.3, 2.2, 0.08), C.wood, { raw: true, pos: [4.6, 0.15, 0], grain: 'x' });
    for (const [x, c] of [[1.85, C.blue], [7.3, C.blue]]) {
      b.add(block(0.4, x < 4 ? 5.9 : 4.9, 0.5, 0.07), C.wood, { raw: true, pos: [x, (x < 4 ? 5.9 : 4.9) / 2 + 0.25, -0.62] });
      b.add(ball(0.32), c, { pos: [x, (x < 4 ? 5.9 : 4.9) + 0.5, -0.62] });
    }
    const tint = [C.red, C.yellow, C.green];
    CHUTES.forEach(([x0, y0, x1, y1], i) => {
      const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const M = new THREE.Matrix4().makeRotationZ(x1 > x0 ? ang : ang - Math.PI).setPosition(cx, cy, 0);
      b.add(block(len, 0.14, 0.92, 0.04), C.woodPale, { raw: true, pos: [0, 0, 0], grain: 'x', matrix: M });
      for (const z of [-0.46, 0.46]) b.add(block(len + 0.06, 0.34, 0.14, 0.05), tint[i], { pos: [0, 0.1, z], grain: 'x', matrix: M });
      // braces back to the posts
      b.add(block(0.2, 0.2, 0.6, 0.04), C.wood, { raw: true, pos: [x0 < 4 ? 1.95 : 7.2, y0 - 0.12, -0.35] });
      // bumper where the ball turns round
      if (i < 2) b.add(block(0.16, 0.8, 0.92, 0.05), C.white, { pos: [x1 > 4 ? 7.22 : 1.98, CHUTES[i + 1][1] + 0.35, 0.0] });
    });
    b.add(block(1.3, 0.4, 1.2, 0.07), C.blue, { pos: [CUP[0], 0.5, 0] });
    for (const z of [-0.52, 0.52]) b.add(block(0.16, 1.9, 0.14, 0.04), C.white, { pos: [2.86, 6.1, z] });
    b.add(block(0.2, 0.16, 1.3, 0.04), C.yellow, { pos: [2.86, 7.08, 0] });
    this.mesh(b);
    const cup = new Builder();
    cup.add(turned([[0, 0.12], [0.5, 0.12], [0.62, 1.0], [0.6, 1.06], [0.68, 1.06], [0.74, 1.0], [0.6, 0.02], [0.54, 0], [0, 0]].reverse(), 30), C.red);
    cup.add(turned([[0.67, 0.5], [0.715, 0.52], [0.74, 0.72], [0.7, 0.74]].reverse(), 30), C.white);
    this.cup = this.mesh(cup);
    this.cup.position.set(CUP[0], 0.7, 0);
    const gate = new Builder();
    gate.add(block(0.14, 0.8, 0.8, 0.05), C.red, { pos: [0, 0.4, 0] });
    gate.add(rod(0.04, 0.04, 0.7, 0.01, 8), C.wood, { raw: true, pos: [0, 1.1, 0] });
    this.gate = this.mesh(gate);
    this.gate.position.set(2.86, 5.5, 0);
    const bl = new Builder();
    bl.add(ball(R, 26, 18), C.blue);
    bl.add(turned([[R * 0.985, -0.06], [R * 1.012, -0.05], [R * 1.012, 0.05], [R * 0.985, 0.06]], 26), C.white);
    this.ball = this.mesh(bl);
    this.build();
    this.dur = this.total + 0.7;
    this.pose(0);
    this.view = { x: 4.6, y: 2.9, z: 0.4, az: -0.16, el: 0.22, dist: 17, right: 8.4 };
  }

  /** Timed pieces of the ball's trip: roll down a chute, fall to the next. */
  build() {
    this.legs = [];
    let t = 0.28, v = 0.6;
    const roll = (x0, y0, x1, y1) => {
      const len = Math.hypot(x1 - x0, y1 - y0), a = 7.5, dur = (-v + Math.sqrt(v * v + 2 * a * len)) / a;
      this.legs.push({ kind: 'roll', t0: t, t1: t + dur, x0, y0, x1, y1, v, a, len });
      t += dur; v += a * dur;
    };
    const fall = (x0, y0, x1, y1) => {
      const dur = Math.sqrt((2 * (y0 - y1)) / 26);
      this.legs.push({ kind: 'fall', t0: t, t1: t + dur, x0, y0, x1, y1 });
      t += dur; v = 0.8;
    };
    const lift = R + 0.07;
    CHUTES.forEach(([x0, y0, x1, y1], i) => {
      roll(i ? this.lastX : x0 + 0.1, y0 + lift - (i ? 0.02 : 0), x1, y1 + lift);
      const nx = CHUTES[i + 1];
      if (nx) { const X = x1 > 4 ? 6.82 : 2.35; const k = (X - nx[0]) / (nx[2] - nx[0]); fall(x1, y1 + lift, X, nx[1] + (nx[3] - nx[1]) * k + lift); this.lastX = X; } else fall(x1, y1 + lift, CUP[0], 0.84 + R);
    });
    this.total = t;
  }

  pose(t) {
    const L = this.legs, b = this.ball.position;
    let s = 0;
    if (t <= L[0].t0) { b.set(L[0].x0, L[0].y0, 0); return 0; }
    for (const l of L) {
      if (t < l.t0) break;
      const q = Math.min(t, l.t1) - l.t0;
      if (l.kind === 'roll') {
        const k = Math.min(1, (l.v * q + 0.5 * l.a * q * q) / l.len);
        b.set(l.x0 + (l.x1 - l.x0) * k, l.y0 + (l.y1 - l.y0) * k, 0);
        s = l.v + l.a * q;
        this.ball.rotation.z = -(b.x / R);
      } else {
        const k = q / (l.t1 - l.t0);
        b.set(l.x0 + (l.x1 - l.x0) * k, l.y0 - (l.y0 - l.y1) * k * k, 0);
        s = 0;
      }
    }
    return t < this.total ? s : 0;
  }

  run(t) {
    this.gate.position.y = 5.5 + Math.min(1, Math.max(0, t - 0.1) * 7) * 0.85;
    const v = this.pose(t);
    this.sfx?.roll(v > 0 ? Math.min(1, v / 7) : 0, 90 + v * 26);
    this.legs.forEach((l, i) => { if (l.kind === 'fall') this.once(`f${i}`, l.t1, () => { this.sfx?.knock(0.9 + i * 0.12, 0.55); }); });
    this.once('cup', this.total, () => { this.sfx?.ding(1); this.fx?.burst(this.world(CUP[0], 1.8, 0), 14); });
    const k = t - this.total;
    this.cup.rotation.z = k > 0 ? Math.sin(k * 20) * 0.09 * Math.exp(-k * 5) : 0;
    if (k > 0) this.ball.position.set(CUP[0], 0.84 + R + Math.abs(Math.sin(k * 11)) * 0.3 * Math.exp(-k * 6), 0);
  }
  dispose() { this.sfx?.roll(0); super.dispose(); }
}
