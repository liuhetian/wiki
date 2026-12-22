import * as THREE from 'three';
import { SAND, HEADS } from './config.js';
import { FEEL } from './rake.js';
import { Stone } from './props/stone.js';
import { Moss } from './props/moss.js';
import { Pine } from './props/pine.js';

// Stones are listed main stone first; the main stone stands in moss. `lines` is what is already
// drawn in the sand when the garden opens; `circles` are only used by the autoplay of demo();
// `hills` mirrors and shifts the painting behind the garden, so no two gardens have the same view.
export const LAYOUTS = [
  {
    name: '一主两从',
    stones: [
      { seed: 11, x: -4.9, z: -1.7, rot: 0.4, size: [1.55, 2.5, 1.25], lean: 0.25 },
      { seed: 23, x: -7.75, z: 0.35, rot: 1.9, size: [1.15, 0.95, 0.85] },
      { seed: 37, x: -3.35, z: 1.3, rot: 2.6, size: [0.8, 0.75, 0.62] },
    ],
    pine: { x: 11.0, z: -7.0, rot: 2.75, scale: 1.02, seed: 5 },
    hills: [1, 0],
    lines: 'rings',
    circles: [{ x: 5.0, z: 1.1, r: 4.6, start: 2.2, dir: 1 }],
  },
  {
    name: '隔空相望',
    stones: [
      { seed: 52, x: -6.1, z: 2.5, rot: 0.9, size: [1.5, 1.75, 1.2], lean: -0.2 },
      { seed: 64, x: -8.6, z: 0.6, rot: 0.2, size: [0.85, 0.7, 0.7] },
      { seed: 71, x: 5.3, z: -3.1, rot: 2.2, size: [1.2, 2.2, 1.0], lean: 0.2 },
      { seed: 83, x: 7.7, z: -1.5, rot: 1.2, size: [1.15, 0.8, 0.85] },
    ],
    pine: { x: -11.2, z: -7.0, rot: 0.25, scale: 1.0, seed: 8 },
    hills: [-1, 1.5],
    lines: 'straight',
    circles: [{ x: 0.2, z: -1.0, r: 3.1, start: 1.0, dir: -1 }],
  },
  {
    name: '一串岛',
    stones: [
      { seed: 97, x: -4.0, z: -1.5, rot: 0.3, size: [1.4, 2.05, 1.1], lean: 0.2 },
      { seed: 105, x: -9.3, z: 2.1, rot: 1.1, size: [1.0, 0.85, 0.8] },
      { seed: 118, x: 1.6, z: -3.6, rot: 2.0, size: [0.95, 0.75, 0.75] },
      { seed: 121, x: 6.6, z: -2.3, rot: 0.6, size: [1.2, 1.35, 0.95], lean: -0.15 },
      { seed: 133, x: 9.9, z: 1.5, rot: 2.9, size: [0.75, 0.6, 0.6] },
    ],
    pine: { x: -11.3, z: -7.1, rot: 2.9, scale: 1.0, seed: 14, flip: true },
    hills: [1, -4.5],
    open: true,
    lines: 'none',
  },
];

const halfOf = (h) => ((h.n - 1) / 2) * h.sp;

/** Stones, moss and pine of one layout, plus the obstacle field derived from them. */
export class Garden {
  constructor(scene, field, obstacles, detail = 26) {
    this.scene = scene; this.field = field; this.obstacles = obstacles; this.detail = detail;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.items = [];
  }

  load(index) {
    for (const i of this.items) { this.root.remove(i.group); i.dispose(); }
    const L = this.layout = LAYOUTS[index];
    const stones = L.stones.map((s) => new Stone({ ...s, detail: this.detail }));
    const moss = new Moss({ x: stones[0].x, z: stones[0].z, contour: stones[0].contour, seed: index + 3 });
    const pine = new Pine(L.pine);
    const pineMoss = new Moss({ x: pine.x, z: pine.z, contour: pine.contour, width: 0.75, seed: index + 13, dots: 240, height: 0.16 });
    this.stones = stones; this.pine = pine;
    this.items = [...stones, moss, pine, pineMoss];
    for (const i of this.items) this.root.add(i.group);

    this.stoneBlobs = [{ x: stones[0].x, z: stones[0].z, contour: moss.contour }, ...stones.slice(1)];
    // the corner behind the pine is closed: a rake in there would have no way to turn
    const corner = { x: Math.sign(pine.x) * (SAND.w / 2 + 0.6), z: -SAND.d / 2 - 0.6, contour: new Float32Array(32).fill(2.1) };
    this.obstacles.build([...this.stoneBlobs, { x: pine.x, z: pine.z, contour: pineMoss.contour }, corner]);

    /** Circle around pine and corner: nobody can be sent in there. */
    this.fence = { x: pine.x + Math.sign(pine.x) * 0.6, z: pine.z - 0.6, r: 3.6 };

    this._measure();

    /**
     * Where the middle of each head may go. Corners between stones are rounded to the turning radius
     * of the head, or it would have to fold its grooves there. That also closes narrow gaps, so it is
     * kept below half the width of every way round, and where the stones stand apart on purpose
     * (`open`) the rounding is small and the rake can pass between them.
     */
    this.rooms = {};
    for (const [k, h] of Object.entries(HEADS)) this.rooms[k] = this.obstacles.room(halfOf(h) + FEEL.bar, L.open ? (k === 'wide' ? 0.9 : 0.28) : Math.min(1.25, (halfOf(h) + h.sp / 2) * 1.05));

    // what counts: inside the garden, off the stones, and within reach of the default head
    const half = halfOf(HEADS.normal), reach = this.obstacles.reach(this.rooms.normal);
    const hx = SAND.w / 2 - 0.75, hz = SAND.d / 2 - 0.75, r = SAND.round;
    this.field.setActive((x, z) => {
      const qx = Math.abs(x) - hx + r, qz = Math.abs(z) - hz + r;
      if (Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) > r) return false;
      return this.obstacles.at(x, z) > 0.16 && reach(x, z) < half + 0.04;
    });
  }

  /** Height of whatever stands in the garden, on a grid of its own: head and handle of the rake have to clear it. */
  _measure() {
    const G = this.obstacles, f = this.fine = 2, W = G.w * f, H = G.h * f, u = this.tallPpu = G.ppu * f, t = this.tall = new Float32Array(W * H);
    const V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.tallW = W; this.tallH = H;
    this.root.updateMatrixWorld(true);
    const put = (i, j, y) => { if (i >= 0 && j >= 0 && i < W && j < H && y > t[j * W + i]) t[j * W + i] = y; };
    for (const m of [...this.stones.map((s) => s.group.children[0]), this.pine.group.children[0]]) {
      const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
      for (let k = 0; k + 2 < n; k += 3) {
        // corners in grid units; every cell a triangle touches gets its height there
        for (let c = 0; c < 3; c++) { const v = V[c].fromBufferAttribute(p, ix ? ix.getX(k + c) : k + c).applyMatrix4(m.matrixWorld); v.x = (v.x - G.minX) * u; v.z = (v.z - G.minZ) * u; put(Math.floor(v.x), Math.floor(v.z), v.y); }
        const [a, b, c] = V, det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (Math.abs(det) < 1e-9) continue;
        const i0 = Math.floor(Math.min(a.x, b.x, c.x)), i1 = Math.floor(Math.max(a.x, b.x, c.x)), j0 = Math.floor(Math.min(a.z, b.z, c.z)), j1 = Math.floor(Math.max(a.z, b.z, c.z));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = i + 0.5 - a.x, z = j + 0.5 - a.z, s = (x * (c.z - a.z) - z * (c.x - a.x)) / det, r = (z * (b.x - a.x) - x * (b.z - a.z)) / det;
          if (s >= 0 && r >= 0 && s + r <= 1) put(i, j, a.y + (b.y - a.y) * s + (c.y - a.y) * r);
        }
      }
    }
  }
  tallAt(x, z) {
    const G = this.obstacles, i = Math.floor((x - G.minX) * this.tallPpu), j = Math.floor((z - G.minZ) * this.tallPpu);
    return i >= 0 && j >= 0 && i < this.tallW && j < this.tallH ? this.tall[j * this.tallW + i] : 0;
  }

  /** World boxes around the stones for rings up to `extent`, overlapping ones merged. */
  ringBoxes(extent) {
    const out = [];
    for (const b of this.stoneBlobs) {
      const m = Math.max(...b.contour) + extent + 0.5;
      let box = { x0: b.x - m, z0: b.z - m, x1: b.x + m, z1: b.z + m };
      for (let i = 0; i < out.length; i++) {
        const o = out[i];
        if (o.x0 < box.x1 && o.x1 > box.x0 && o.z0 < box.z1 && o.z1 > box.z0) {
          box = { x0: Math.min(o.x0, box.x0), z0: Math.min(o.z0, box.z0), x1: Math.max(o.x1, box.x1), z1: Math.max(o.z1, box.z1) };
          out.splice(i, 1); i = -1;
        }
      }
      out.push(box);
    }
    return out;
  }
}
