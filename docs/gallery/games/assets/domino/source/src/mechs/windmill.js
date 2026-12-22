import { C } from '../palette.js';
import { Builder, block, rod, ball, turned, cut, archShape } from '../geo.js';
import { Mech } from './base.js';

const HUB = [4.5, 4.9, 1.35];

/** Windmill: the stop stick is knocked out, the sails spin up and a row of peg people nod along. */
export class Windmill extends Mech {
  constructor(...a) {
    super(...a);
    this.tall = 7.4;
    this.dur = 3.4;
    this.solids = [{ x: 4.4, z: 0.1, hx: 2.4, hz: 1.5, y1: 6 }, { x: 4.3, z: 2.35, hx: 2.5, hz: 0.5, y1: 2 }];
    this.doll = { x: 8.5, z: 2.3 };
    this.box = { x: 9.4, z: -0.3 };
    const b = new Builder();
    b.add(turned([[0, 0], [1.75, 0], [1.78, 0.06], [1.72, 0.5], [1.64, 0.56], [0, 0.56]], 8, 0.3), C.wood, { raw: true, pos: [HUB[0], 0, 0], rot: [0, Math.PI / 8, 0] });
    b.add(turned([[0, 0.5], [1.5, 0.5], [1.02, 4.3], [0.98, 4.36], [0, 4.36]], 8, 0.3), C.white, { pos: [HUB[0], 0, 0], rot: [0, Math.PI / 8, 0] });
    for (const [y, r] of [[1.75, 1.39], [3.0, 1.23]]) b.add(turned([[r - 0.1, 0], [r, 0.02], [r - 0.02, 0.2], [r - 0.12, 0.22]], 8, 0.3), C.blue, { pos: [HUB[0], y, 0], rot: [0, Math.PI / 8, 0] });
    b.add(turned([[0, 0], [1.22, 0], [1.26, 0.08], [0.92, 0.66], [0.4, 1.1], [0, 1.22]], 28), C.red, { pos: [HUB[0], 4.34, 0] });
    b.add(ball(0.2), C.yellow, { pos: [HUB[0], 5.64, 0] });
    b.add(rod(0.2, 0.2, 1.1, 0.04, 16), C.wood, { raw: true, pos: [HUB[0], HUB[1], 0.9], rot: [Math.PI / 2, 0, 0] });
    b.add(cut(archShape(0.9, 1.35, 0.0001), 0.16, { bevel: 0.04 }), C.blue, { pos: [HUB[0], 0.55, 1.36], rot: [-0.12, 0, 0] });
    b.add(ball(0.06, 10, 8), C.yellow, { pos: [HUB[0] + 0.26, 1.15, 1.44] });
    b.add(block(0.5, 0.5, 0.14, 0.04), C.yellow, { pos: [HUB[0], 2.5, 1.22], rot: [-0.12, 0, 0] });
    // long box with the peg people's camshaft
    b.add(block(5.0, 0.62, 0.9, 0.08), C.green, { pos: [4.3, 0.31, 2.35], grain: 'x' });
    b.add(block(5.1, 0.12, 1.0, 0.04), C.woodPale, { raw: true, pos: [4.3, 0.66, 2.35], grain: 'x' });
    this.mesh(b);
    this.rotor = this.pivot(...HUB);
    const r = new Builder();
    r.add(rod(0.34, 0.34, 0.3, 0.07, 22), C.yellow, { rot: [Math.PI / 2, 0, 0] });
    r.add(ball(0.17, 14, 10), C.red, { pos: [0, 0, 0.2] });
    const tint = [C.red, C.yellow, C.blue, C.green];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
      const P = (x, y) => [x * c - y * s, x * s + y * c];
      const put = (g, color, x, y, z, o = {}) => { const [px, py] = P(x, y); r.add(g, color, { pos: [px, py, z], rot: [0, 0, a], ...o }); };
      put(block(0.17, 2.75, 0.13, 0.04), C.wood, 0, 1.4, 0, { raw: true });
      for (let k = 0; k < 5; k++) put(block(0.86, 0.33, 0.09, 0.03), k % 2 ? C.white : tint[i], 0.4, 0.82 + k * 0.42, 0.08);
      put(block(0.1, 2.2, 0.1, 0.03), C.woodPale, 0.8, 1.64, 0.12, { raw: true });
    }
    this.mesh(r, this.rotor);
    const st = new Builder();
    st.add(rod(0.09, 0.09, 2.2, 0.03, 12), C.red, { pos: [0, 1.1, 0] });
    st.add(ball(0.18, 14, 10), C.yellow, { pos: [0, 2.25, 0] });
    this.stick = this.mesh(st);
    this.people = [0, 1, 2, 3, 4].map((i) => {
      const p = new Builder(), c = [C.red, C.yellow, C.blue, C.green, C.orange][i];
      p.add(turned([[0, 0], [0.3, 0], [0.32, 0.05], [0.26, 0.5], [0.15, 0.68], [0, 0.7]], 20), c);
      p.add(ball(0.26, 18, 12), C.woodPale, { raw: true, pos: [0, 0.88, 0] });
      for (const s of [-1, 1]) p.add(ball(0.035, 8, 6), C.ink, { pos: [s * 0.09, 0.92, 0.245] });
      if (i % 2) p.add(turned([[0, 0], [0.25, 0], [0.2, 0.12], [0, 0.2]], 18), c, { pos: [0, 1.02, -0.02] });
      else p.add(turned([[0, 0], [0.26, 0], [0.04, 0.4], [0, 0.42]], 18), c, { pos: [0, 1.02, -0.02] });
      const m = this.mesh(p);
      m.position.set(2.5 + i * 0.9, 0.72, 2.35);
      return m;
    });
    this.angle = 0.35;
    this.speed = 0;
    this.pose();
    this.view = { x: 4.6, y: 3.0, z: 1.0, az: -0.2, el: 0.2, dist: 18 };
  }

  pose() {
    this.rotor.rotation.z = -this.angle;
    this.people.forEach((p, i) => {
      const s = Math.sin(this.angle * 2.4 - i * 1.25), k = Math.min(1, this.speed / 2);
      p.rotation.x = 0.42 * Math.max(0, s) * k;
      p.position.y = 0.72 + 0.16 * Math.max(0, -s) * k;
    });
    const t = Math.max(0, this.t), u = Math.min(1, Math.max(0, t - 0.1) / 0.5);
    this.stick.position.set(2.45 - u * 0.4, 0.06 + Math.sin(u * Math.PI) * 0.7 * (u < 1 ? 1 : 0), 1.5 + u * 0.2);
    this.stick.rotation.set(0, 0, -0.75 + u * 2.3);
  }
  run(t, dt) {
    if (t > 0.3) this.speed += (4.6 - this.speed) * (1 - Math.exp(-dt * 1.1));
    const before = Math.floor(this.angle / (Math.PI / 2));
    this.angle += this.speed * dt;
    if (Math.floor(this.angle / (Math.PI / 2)) !== before && t < this.dur + 3) this.sfx?.bar((before % 5) + 1, 0.35);
    this.once('stick', 0.6, () => this.sfx?.knock(1.3, 0.4));
    this.once('whoosh', 0.35, () => this.sfx?.whoosh());
    this.pose();
  }
}
