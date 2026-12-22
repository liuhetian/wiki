import * as THREE from 'three';
import { Builder, matrix } from '../core/geo.js';
import { C } from '../core/palette.js';
import { Rand } from '../core/rand.js';

/*
 * What every building is put together from: windows with curtains and the odd silhouette, the lit
 * hallway behind a front door, plank walls, snowed-in gable roofs with a loose slab, chimneys.
 * Local frame: y = 0 is the snow surface, +Z faces the road.
 */
const WARM = [0xffc35a, 0xffb84a, 0xffcf74];

/** One window or doorway: a single quad in the glow layer. */
export function pane(w, h, o, color, curtains = false) {
  const b = new Builder({ vary: 0 });
  if (!curtains) return b.add(new THREE.PlaneGeometry(w, h), color, o).template();
  // drawn-back curtains: two dimmer wedges left and right of the bright middle, one flat layer
  const W = w / 2, H = h / 2, a = W * 0.42, c = W * 0.8;
  const tri = (p) => { const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(([px, py]) => [px, py, 0]), 3)); return x; };
  b.add(tri([[-a, H], [-c, -H], [c, -H], [-a, H], [c, -H], [a, H]]), color, o);
  const dim = new THREE.Color(color).multiplyScalar(0.42).getHex();
  b.add(tri([[-W, H], [-W, -H], [-c, -H], [-W, H], [-c, -H], [-a, H]]), dim, o);
  b.add(tri([[a, H], [c, -H], [W, -H], [a, H], [W, -H], [W, H]]), dim, o);
  return b.template();
}

/** An open front door: dim hall floor and ceiling around a warm back wall with a picture on it. */
export function doorPane(w, h, o) {
  const b = new Builder({ vary: 0 });
  const W = w / 2, H = h / 2, a = W * 0.62, t = H * 0.72, f = -H * 0.62;
  const quad = (p, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => [...p[i], 0]), 3)); b.add(g, c, o); };
  quad([[-a, f], [a, f], [a, t], [-a, t]], 0xe8a03c); // back wall
  quad([[-W, -H], [W, -H], [a, f], [-a, f]], 0x7a4414); // floor
  quad([[-W, H], [-a, t], [a, t], [W, H]], 0xa8682a); // ceiling
  quad([[-W, -H], [-a, f], [-a, t], [-W, H]], 0xc07e2c);
  quad([[W, -H], [W, H], [a, t], [a, f]], 0xb06f24);
  quad([[-a * 0.2, t * 0.25], [a * 0.6, t * 0.25], [a * 0.6, t * 0.7], [-a * 0.2, t * 0.7]], 0x8a5218);
  return b.template();
}

export class HouseKit {
  constructor(seed) {
    this.r = new Rand(seed);
    this.b = new Builder();
    this.panes = [];
    this.slabs = [];
    this.trim = this.r.pick([0xa3adcc, 0xb0b9d4, 0x929dbf]);
  }

  /** Window on a wall. face: 0 front (+Z), 1 right (+X), 2 back, 3 left. u along the wall, at = wall offset. */
  window(face, u, y, at, w = 0.7, h = 0.85, o = {}) {
    const { b, r } = this;
    const ry = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face];
    const [ox, oz] = o.origin ?? [0, 0];
    const M = new THREE.Matrix4().makeRotationY(ry).setPosition(ox, 0, oz);
    const put = (x, yy, z) => [x, yy, z];
    b.box(w + 0.2, h + 0.2, 0.1, this.trim, { pos: put(u, y, at + 0.02), matrix: M });
    const warm = r.pick(WARM);
    this.panes.push(pane(w, h, { pos: put(u, y, at + 0.085), matrix: M }, warm, w > 0.55 && r.chance(0.6)));
    const roll = r.next();
    if (roll < 0.16 && w > 0.6 && y < 2) { // somebody standing inside
      const sx = u + r.float(-0.12, 0.12) * w;
      b.box(0.17, 0.17, 0.015, 0x2a2233, { pos: put(sx, y + h * 0.06, at + 0.094), matrix: M, vary: 0 });
      b.box(0.3, h * 0.44, 0.015, 0x2a2233, { pos: put(sx, y - h * 0.27, at + 0.094), matrix: M, vary: 0 });
    } else if (roll < 0.36 && w > 0.5) { // plant or candle on the sill
      b.cone(0.1, 0.22, 5, 0x1f3a44, { pos: put(u + w * 0.22, y - h * 0.36, at + 0.12), matrix: M });
    }
    b.box(0.07, h, 0.05, C.walls[3], { pos: put(u, y, at + 0.1), matrix: M });
    b.box(w, 0.07, 0.05, C.walls[3], { pos: put(u, y + h * 0.08, at + 0.1), matrix: M });
    b.box(w + 0.34, 0.1, 0.24, C.snow, { pos: put(u, y - h / 2 - 0.1, at + 0.12), matrix: M, jitter: 0.05 });
    if (o.shutters) for (const k of [-1, 1]) b.box(w * 0.42, h + 0.1, 0.07, this.door ?? C.door, { pos: put(u + k * (w * 0.5 + w * 0.3), y, at + 0.04), matrix: M });
  }

  /** Horizontal boards on all four walls of a box body, and posts on its corners. */
  boards(w, d, y0, y1, step = 0.34) {
    const { b } = this;
    const c = new THREE.Color(this.wall).multiplyScalar(0.8).getHex();
    for (let y = y0 + step; y < y1 - 0.05; y += step) {
      for (const k of [-1, 1]) { b.box(w + 0.03, 0.045, 0.05, c, { pos: [0, y, k * (d / 2)], vary: 0.02 }); b.box(0.05, 0.045, d + 0.03, c, { pos: [k * (w / 2), y, 0], vary: 0.02 }); }
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.16, y1 - y0, 0.16, this.trim, { pos: [x * w / 2, (y0 + y1) / 2, z * d / 2] });
  }

  /** Front door; its pane is the lit doorway once somebody opens. */
  doorway(x, at, w = 0.85, h = 1.6) {
    const { b } = this;
    b.box(w + 0.24, h + 0.18, 0.12, this.trim, { pos: [x, h / 2 + 0.16, at + 0.02] });
    this.panes.push(doorPane(w, h, { pos: [x, h / 2 + 0.1, at + 0.09] }));
    b.box(w + 0.7, 0.16, 0.75, C.stone, { pos: [x, 0.04, at + 0.4] });
    // little roof over the door with its own snow
    b.box(w + 0.8, 0.08, 0.8, C.roofs[0], { pos: [x, h + 0.42, at + 0.36], rot: [0.28, 0, 0] });
    b.box(w + 0.86, 0.17, 0.84, C.snow, { pos: [x, h + 0.54, at + 0.36], rot: [0.28, 0, 0], jitter: 0.08 });
    for (const k of [-1, 1]) b.bar([x + k * (w / 2 + 0.28), 0.1, at + 0.62], [x + k * (w / 2 + 0.28), h + 0.3, at + 0.62], 0.08, this.trim);
    this.door2 = { x, z: at + 0.75 };
  }

  /**
   * Gable roof. ridge 'x' runs along the road, 'z' points at it. The front (or one side) slope gets
   * a loose slab of snow that slides off when the house wakes up.
   */
  gable(w, d, y, h, { ridge = 'x', over = 0.42, at = [0, 0], slab = true, roof = this.roof, skylight = false } = {}) {
    const { b, r } = this;
    const M = new THREE.Matrix4().makeRotationY(ridge === 'x' ? 0 : Math.PI / 2).setPosition(at[0], 0, at[1]);
    const W = (ridge === 'x' ? w : d) + over * 2;
    const D = (ridge === 'x' ? d : w) / 2 + over;
    const half = (ridge === 'x' ? d : w) / 2;
    const H = h * (D / half);
    const y0 = y + h - H; // eaves hang below the wall top
    const a = Math.atan2(H, D), L = Math.hypot(H, D);
    // gable walls
    b.prism([[-half, y], [half, y], [0, y + h]], -(W / 2 - over), W / 2 - over, this.wall, { matrix: M });
    const slope = (sg, along, u0, u1, t, lift, color, jitter, x = 0, ww = W) => {
      // a slab on slope sg, from u0 to u1 of the slope length measured from the ridge
      const um = (u0 + u1) / 2;
      const len = (u1 - u0) * L;
      const c = Math.cos(a), s = Math.sin(a);
      const z = sg * (um * D + s * (lift + t / 2)), yy = y0 + H - um * H + c * (lift + t / 2);
      return { pos: [x, yy, z], rot: [sg * a, 0, 0], size: [ww, t, len], color, jitter };
    };
    const put = (p) => b.box(...p.size, p.color, { pos: p.pos, rot: p.rot, matrix: M, jitter: p.jitter });
    for (const sg of [1, -1]) put(slope(sg, W, -0.01, 1, 0.12, 0, roof, 0));
    const T = 0.26;
    const sw = W * r.float(0.46, 0.6);
    const sx = (W - sw) * r.float(-0.22, 0.22);
    // the back slope: snow in three tongues of different length, dark boards showing below them
    const hold = skylight ? 0.5 : 0.9; // a steep roof keeps less
    const cut = [-W / 2 + 0.04, -W * r.float(0.12, 0.22), W * r.float(0.12, 0.22), W / 2 - 0.04];
    for (let i = 0; i < 3; i++) put(slope(-1, W, 0.02, hold + r.float(-0.14, 0.08), T, 0.11, C.snow, 0.12, (cut[i] + cut[i + 1]) / 2, cut[i + 1] - cut[i]));
    if (skylight) for (const sg of [-1, 1]) {
      const f = slope(sg, W, 0.6, 0.6 + 1.0 / L, 0.1, 0.1, this.trim, 0, 0, 1.15), g = slope(sg, W, 0.6, 0.6 + 1.0 / L, 0.01, 0.22, 0, 0);
      put(f);
      this.panes.push(pane(0.9, 0.76, { pos: g.pos, rot: [sg * a - Math.PI / 2, 0, 0], matrix: M }, WARM[1]));
      put({ ...slope(sg, W, 0.6, 0.6 + 1.0 / L, 0.04, 0.23, C.walls[3], 0, 0, 0.06) });
      for (const u of [0.3, 0.45, 0.8, 0.93]) put(slope(sg, W, u, u + 0.012, 0.05, 0.12, C.walls[3], 0, 0, W - 0.1)); // battens
    }
    if (slab) {
      // snow that stays: a band under the ridge and the two ends
      put(slope(1, W, 0.02, 0.24, T, 0.11, C.snow, 0.1, 0, W - 0.08));
      const xl = -W / 2 + 0.04, xr = W / 2 - 0.04;
      const a0 = sx - sw / 2, a1 = sx + sw / 2;
      put(slope(1, W, 0.22, 0.97, T, 0.11, C.snow, 0.12, (xl + a0) / 2, a0 - xl));
      put(slope(1, W, 0.22, 0.95, T, 0.11, C.snow, 0.12, (a1 + xr) / 2, xr - a1));
      const p = slope(1, W, 0.25, 0.99, T + 0.06, 0.11, C.snow, 0, sx, sw - 0.06);
      const m = matrix({ pos: p.pos, rot: p.rot, scale: p.size }).premultiply(M);
      const dir = new THREE.Vector3(0, -Math.sin(a), Math.cos(a)).transformDirection(M);
      this.slabs.push({ m, dir, len: L * 0.8 });
    } else put(slope(1, W, 0.02, 0.98, T, 0.11, C.snow, 0.1, 0, W - 0.08));
    // rounded-off snow on the ridge, and a few icicles on the eaves
    b.prism([[-0.34, 0], [0.34, 0], [0, 0.26]], -W / 2 + 0.06, W / 2 - 0.06, C.snow, { matrix: M, pos: [0, y0 + H + 0.2, 0], jitter: 0.09 });
    const n = r.int(3, 6);
    for (let i = 0; i < n; i++) {
      const ih = r.float(0.18, 0.42);
      b.cone(0.05, ih, 4, C.ice, { matrix: M, pos: [r.float(-W / 2 + 0.2, W / 2 - 0.2), y0 - ih / 2 + 0.02, r.pick([1, -1]) * (D - 0.04)], rot: [Math.PI, 0, 0] });
    }
    return { ridgeY: y0 + H, M };
  }

  chimney(x, y, z, h = 1.1) {
    const { b } = this;
    b.box(0.52, h, 0.52, C.stone, { pos: [x, y, z] });
    b.box(0.66, 0.14, 0.66, C.walls[3], { pos: [x, y + h / 2, z] });
    b.box(0.7, 0.16, 0.7, C.snow, { pos: [x, y + h / 2 + 0.13, z], jitter: 0.08 });
    b.box(0.3, 0.2, 0.3, C.steel, { pos: [x, y + h / 2 + 0.2, z] });
    this.smoke = [x, y + h / 2 + 0.35, z];
  }

  done(r, extra = {}) {
    return { stat: this.b.template(), panes: this.panes, slabs: this.slabs, smoke: this.smoke ?? null, door: this.door2, r, ...extra };
  }
}
