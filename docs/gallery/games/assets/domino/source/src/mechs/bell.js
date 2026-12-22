import { C } from '../palette.js';
import { Builder, block, rod, ball, turned, cut, triShape } from '../geo.js';
import { Mech } from './base.js';

// Seconds after the trigger at which the hammer lands.
const HITS = [0.5, 1.22, 1.84];
const PIVOT = [2.35, 2.4, 0.68];

/** Bell frame: a little hammer drops and strikes a wooden bell three times. */
export class Bell extends Mech {
  constructor(...a) {
    super(...a);
    this.tall = 7.4;
    this.dur = 3;
    this.solids = [{ x: 4.1, z: 0, hx: 2.7, hz: 1.5, y1: 6 }];
    const b = new Builder();
    b.add(block(5.6, 0.32, 2.7, 0.08), C.wood, { raw: true, pos: [4.2, 0.16, 0], grain: 'x' });
    b.add(block(5.0, 0.2, 2.2, 0.06), C.green, { pos: [4.2, 0.42, 0], grain: 'x' });
    for (const x of [1.95, 6.35]) {
      b.add(block(0.5, 4.9, 0.6, 0.08), C.wood, { raw: true, pos: [x, 2.9, 0] });
      b.add(block(0.66, 0.4, 0.8, 0.06), C.red, { pos: [x, 0.72, 0] });
      b.add(block(0.62, 0.28, 0.74, 0.06), C.yellow, { pos: [x, 4.75, 0] });
      const s = x < 4 ? -1 : 1;
      b.add(block(0.24, 1.5, 0.34, 0.06), C.wood, { raw: true, pos: [x - s * 0.62, 4.75, 0], rot: [0, 0, -s * 0.78] });
    }
    b.add(block(5.6, 0.46, 0.8, 0.08), C.blue, { pos: [4.15, 5.5, 0], grain: 'x' });
    b.add(cut(triShape(5.9, 1.5), 1.3), C.red, { pos: [4.15, 5.74, 0] });
    b.add(cut(triShape(2.6, 0.66), 1.4), C.white, { pos: [4.15, 5.98, 0] });
    b.add(ball(0.24), C.yellow, { pos: [4.15, 7.36, 0] });
    b.add(block(0.62, 0.44, 0.5, 0.07), C.red, { pos: [2.16, 2.4, 0.22] }); // bracket that carries the hammer in front of the post
    b.add(rod(0.15, 0.15, 0.9, 0.04, 16), C.woodPale, { raw: true, pos: [PIVOT[0], PIVOT[1], 0.55], rot: [Math.PI / 2, 0, 0] });
    this.mesh(b);

    this.bell = this.pivot(4.1, 5.26, 0);
    const bell = new Builder();
    bell.add(rod(0.07, 0.07, 0.62, 0.02, 12), C.wood, { raw: true, pos: [0, -0.28, 0] });
    bell.add(turned([[0, -0.5], [0.3, -0.52], [0.52, -0.66], [0.68, -1.05], [0.8, -1.6], [1.06, -2.05], [1.12, -2.2], [1.04, -2.26], [0.9, -2.16], [0.6, -1.5], [0, -1.3]].reverse(), 34), C.yellow);
    bell.add(turned([[0.79, -1.5], [0.85, -1.54], [0.9, -1.72], [0.86, -1.76]].reverse(), 34), C.red);
    bell.add(ball(0.2, 16, 12), C.red, { pos: [0, -0.5, 0] });
    this.mesh(bell, this.bell);
    this.clapper = this.pivot(0, -1.4, 0, this.bell);
    const cl = new Builder();
    cl.add(rod(0.05, 0.05, 0.8, 0.02, 10), C.wood, { raw: true, pos: [0, -0.4, 0] });
    cl.add(ball(0.22, 16, 12), C.wood, { raw: true, pos: [0, -0.9, 0] });
    this.mesh(cl, this.clapper);

    this.hammer = this.pivot(...PIVOT);
    const h = new Builder();
    h.add(rod(0.09, 0.1, 1.5, 0.03, 14), C.woodPale, { raw: true, pos: [0, 0.75, 0.0] });
    h.add(rod(0.3, 0.3, 1.0, 0.07, 22), C.blue, { pos: [0, 1.5, 0], rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) h.add(rod(0.32, 0.32, 0.12, 0.03, 22), C.white, { pos: [s * 0.43, 1.5, 0], rot: [0, 0, Math.PI / 2] });
    this.mesh(h, this.hammer);
    this.hammer.rotation.z = 0.72;
    this.view = { x: 4.2, y: 3.1, z: 0.6, az: -0.2, el: 0.2, dist: 17.5 };
  }

  run(t) {
    // hammer: falls onto the bell, rebounds lower each time
    const rest = 0.72, hit = -0.62;
    let a = rest;
    const seq = [[0.12, rest], [HITS[0], hit], [0.86, -0.02], [HITS[1], hit], [1.52, -0.28], [HITS[2], hit], [2.1, -0.5]];
    for (let i = 1; i < seq.length; i++) {
      if (t >= seq[i - 1][0]) {
        const u = Math.min(1, (t - seq[i - 1][0]) / (seq[i][0] - seq[i - 1][0]));
        const e = i % 2 ? u * u : 1 - (1 - u) * (1 - u);
        a = seq[i - 1][1] + (seq[i][1] - seq[i - 1][1]) * e;
      }
    }
    this.hammer.rotation.z = a;
    let swing = 0;
    HITS.forEach((h, i) => {
      this.once(`hit${i}`, h, () => { this.sfx?.bell(1 - i * 0.18); this.fx?.ring(this.world(3.7, 3.6, 1.2), 5.2, { dur: 0.55 }); });
      if (t > h) swing += (0.2 - i * 0.04) * Math.sin((t - h) * 5.2) * Math.exp(-(t - h) * 1.0);
    });
    this.bell.rotation.z = swing;
    this.clapper.rotation.z = -swing * 1.6;
  }
}
