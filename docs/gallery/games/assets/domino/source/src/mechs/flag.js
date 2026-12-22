import { C } from '../palette.js';
import { Builder, block, rod, ball, turned } from '../geo.js';
import { Mech } from './base.js';

const TOP = 7.2, PX = 4.1;

/** Flagpole: a counterweight drops on one side and hoists a slatted wooden flag on the other. */
export class Flag extends Mech {
  constructor(...a) {
    super(...a);
    this.dur = 3.0;
    this.tall = 7.9;
    this.solids = [{ x: PX, z: 0, hx: 1.9, hz: 1.7, y1: 7 }];
    const b = new Builder();
    b.add(turned([[0, 0], [1.75, 0], [1.8, 0.08], [1.8, 0.34], [1.72, 0.42], [0, 0.42]], 36), C.wood, { raw: true, pos: [PX, 0, 0] });
    b.add(turned([[0, 0], [1.3, 0], [1.34, 0.07], [1.34, 0.3], [1.27, 0.37], [0, 0.37]], 36), C.green, { pos: [PX, 0.42, 0] });
    b.add(turned([[0, 0], [0.85, 0], [0.88, 0.06], [0.88, 0.26], [0.82, 0.32], [0, 0.32]], 32), C.white, { pos: [PX, 0.79, 0] });
    b.add(rod(0.13, 0.17, TOP - 1.0, 0.03, 18), C.woodPale, { raw: true, pos: [PX, (TOP + 1.0) / 2, 0] });
    for (let i = 0; i < 4; i++) b.add(rod(0.185, 0.19, 0.3, 0.03, 18), C.red, { pos: [PX, 1.7 + i * 1.5, 0] });
    b.add(ball(0.3), C.yellow, { pos: [PX, TOP + 0.36, 0] });
    b.add(block(1.5, 0.2, 0.3, 0.05), C.blue, { pos: [PX - 0.2, TOP - 0.1, 0], grain: 'x' });
    // catch at the foot
    b.add(block(1.6, 0.26, 0.4, 0.06), C.wood, { raw: true, pos: [2.2, 0.2, 0], grain: 'x' });
    this.mesh(b);
    const p = new Builder();
    p.add(rod(0.3, 0.3, 0.16, 0.04, 22), C.red, { rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) p.add(ball(0.05, 8, 6), C.white, { pos: [Math.cos(i * 1.57) * 0.18, Math.sin(i * 1.57) * 0.18, 0.09] });
    this.pulley = this.mesh(p);
    this.pulley.position.set(PX - 0.45, TOP + 0.02, 0.22);
    const w = new Builder();
    w.add(block(0.8, 0.9, 0.8, 0.1), C.red, { pos: [0, 0, 0] });
    w.add(block(0.84, 0.18, 0.84, 0.05), C.white, { pos: [0, 0.1, 0] });
    w.add(ball(0.13, 12, 8), C.yellow, { pos: [0, 0.54, 0] });
    this.weight = this.mesh(w);
    const cord = new Builder();
    cord.add(rod(0.035, 0.035, 1, 0.005, 8), C.white, { pos: [0, -0.5, 0] });
    this.cordA = this.mesh(cord);
    this.cordA.position.set(PX - 0.95, TOP, 0.1);
    // flag: six slats hinged one after another
    this.flag = this.pivot(PX + 0.16, 1.7, 0);
    this.slats = [];
    let parent = this.flag;
    for (let i = 0; i < 6; i++) {
      const g = this.pivot(i ? 0.42 : 0.06, 0, 0, parent);
      const s = new Builder();
      const h = 1.5 - i * 0.07;
      s.add(block(0.4, h, 0.12, 0.04), i % 2 ? C.white : C.blue, { pos: [0.2, 0, 0] });
      if (i === 2 || i === 3) s.add(rod(0.2, 0.2, 0.17, 0.04, 18), C.yellow, { pos: [i === 2 ? 0.36 : 0.04, 0, 0], rot: [Math.PI / 2, 0, 0] });
      this.mesh(s, g);
      this.slats.push(g);
      parent = g;
    }
    this.clock = 0;
    this.pose(0, 0.12);
    this.view = { x: 4.2, y: 3.7, z: 0.5, az: -0.24, el: 0.16, dist: 19.5 };
  }

  pose(k, wave) {
    const y = TOP - 1.0 - k * (TOP - 1.0 - 1.55);
    this.weight.position.set(PX - 0.95, y, 0.1);
    this.cordA.scale.y = TOP - y - 0.5;
    this.flag.position.y = 1.75 + k * (TOP - 1.75 - 1.05);
    this.pulley.rotation.z = k * 15;
    const c = this.clock;
    this.slats.forEach((s, i) => { s.rotation.y = wave * (0.55 + i * 0.16) * Math.sin(c * 5.2 - i * 0.95); });
  }
  idle(dt) { this.clock += dt * 0.35; this.pose(0, 0.16); }
  run(t, dt) {
    this.clock += dt;
    const u = Math.min(1, Math.max(0, t - 0.16) / 1.55);
    const k = u < 1 ? u * u * (1.7 - 0.7 * u) : 1;
    const bounce = t > 1.71 ? Math.abs(Math.sin((t - 1.71) * 12)) * 0.05 * Math.exp(-(t - 1.71) * 5) : 0;
    this.pose(k - bounce, 0.14 + 0.3 * Math.min(1, Math.max(0, t - 0.5)));
    if (u > 0 && u < 1 && Math.floor(u * 12) !== this.tick) { this.tick = Math.floor(u * 12); this.sfx?.knock(1.5 + u * 1.2, 0.16); }
    this.once('thud', 1.71, () => { this.sfx?.knock(0.45, 0.7); });
    this.once('top', 1.78, () => { this.sfx?.ding(2); this.fx?.burst(this.world(PX + 0.6, TOP - 0.4, 0.3), 16); });
  }
}
