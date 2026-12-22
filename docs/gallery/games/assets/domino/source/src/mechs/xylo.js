import { C } from '../palette.js';
import { Builder, block, ball, turned } from '../geo.js';
import { Mech } from './base.js';

const N = 8;
const X0 = 2.75, DX = 0.66, Y0 = 4.1, DY = 0.45, R = 0.3;
const BEAT = 0.26, T0 = 0.5;
const barX = (i) => X0 + i * DX;
const barY = (i) => Y0 - i * DY;
const TINT = [C.red, C.orange, C.yellow, 0x8fba55, C.green, 0x3f9fa6, C.blue, 0x7a62b0];

/** Xylophone stairs: a ball hops down eight bars, one note each, and lands in a bucket. */
export class Xylo extends Mech {
  constructor(...a) {
    super(...a);
    this.tall = 6;
    this.dur = T0 + BEAT * N + 1.0;
    this.solids = [{ x: 4.9, z: 0, hx: 3.3, hz: 1.6, y1: 5 }];
    this.doll = { x: 2.1, z: 3.2 }; // left, so the bucket stays in view
    this.box = { x: -0.3, z: 3.8 };
    const b = new Builder();
    b.add(block(7.1, 0.26, 2.9, 0.08), C.wood, { raw: true, pos: [5.0, 0.13, 0], grain: 'x' });
    for (let i = 0; i < N; i++) {
      const h = barY(i) - 0.2 - 0.26;
      b.add(block(DX - 0.05, h, 1.15, 0.05), i % 2 ? C.woodPale : C.wood, { raw: true, pos: [barX(i), 0.26 + h / 2, 0] });
    }
    // launching tower
    b.add(block(0.75, Y0 + 0.65, 1.15, 0.07), C.blue, { pos: [X0 - DX - 0.08, (Y0 + 0.65) / 2 + 0.2, 0] });
    b.add(block(0.95, 0.2, 1.35, 0.05), C.white, { pos: [X0 - DX - 0.08, Y0 + 0.94, 0] });
    b.add(block(0.16, 0.7, 1.1, 0.05), C.red, { pos: [X0 - DX - 0.42, Y0 + 1.3, 0] });
    const bx = barX(N) + 0.4;
    b.add(turned([[0, 0.1], [0.5, 0.1], [0.62, 0.8], [0.6, 0.86], [0.68, 0.86], [0.74, 0.8], [0.62, 0.02], [0.56, 0], [0, 0]].reverse(), 28), C.red, { pos: [bx, 0.26, 0] });
    this.bucket = bx;
    this.mesh(b);
    this.bars = [];
    for (let i = 0; i < N; i++) {
      const k = new Builder();
      const d = 2.7 - i * 0.13;
      k.add(block(DX - 0.07, 0.2, d, 0.06), TINT[i], { pos: [0, 0, 0], grain: 'z' });
      for (const s of [-1, 1]) k.add(ball(0.07, 12, 8), C.white, { pos: [0, 0.1, s * (d / 2 - 0.3)] });
      const m = this.mesh(k);
      m.position.set(barX(i), barY(i) - 0.1, 0);
      this.bars.push(m);
    }
    const bl = new Builder();
    bl.add(ball(R, 24, 16), C.red);
    bl.add(turned([[R * 0.98, -0.05], [R * 1.015, -0.04], [R * 1.015, 0.04], [R * 0.98, 0.05]], 24), C.white);
    this.ball = this.mesh(bl);
    this.pose(0);
    this.view = { x: 4.9, y: 2.4, z: 0.4, az: -0.12, el: 0.3, dist: 16.5, right: 9.4 };
  }

  pose(t) {
    const p = this.ball.position, start = [X0 - DX - 0.08, Y0 + 1.04 + R];
    const top = (i) => (i < 0 ? start : i < N ? [barX(i), barY(i) + R] : [this.bucket, 0.5 + R]);
    if (t < 0.2) { p.set(start[0], start[1], 0); return; }
    const f = t < T0 ? -1 + (t - 0.2) / (T0 - 0.2) : (t - T0) / BEAT;
    const i = Math.min(N - 1, Math.floor(f)), u = Math.min(1, f - i);
    const a = top(i), c = top(i + 1);
    const hop = i < 0 ? 0.45 : i === N - 1 ? 1.1 : 0.82;
    p.set(a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u + hop * 4 * u * (1 - u), 0);
    this.ball.rotation.z = -f * 2.4;
    if (f > N) { const k = f - N; p.set(c[0], c[1] + Math.abs(Math.sin(k * 3)) * 0.25 * Math.exp(-k * 1.6), 0); }
  }

  run(t) {
    this.pose(t);
    this.bars.forEach((m, i) => {
      const h = T0 + i * BEAT;
      this.once(`b${i}`, h, () => { this.sfx?.bar(i); });
      const k = t - h;
      m.position.y = barY(i) - 0.1 - (k > 0 ? 0.16 * Math.exp(-k * 8) * Math.cos(k * 26) : 0);
      m.rotation.z = k > 0 ? Math.sin(k * 24) * 0.07 * Math.exp(-k * 6) : 0;
    });
    this.once('end', T0 + N * BEAT, () => { this.sfx?.knock(0.7, 0.6); this.sfx?.ding(1.5); this.fx?.burst(this.world(this.bucket, 1.4, 0), 14); });
  }
}
