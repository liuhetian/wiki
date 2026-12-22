import * as THREE from 'three';
import { C, D } from './palette.js';
import { Builder, block, rod, turned, ball, cut, polyShape } from './geo.js';

const WHEEL = 0.34;
export const CAR = 2.5; // distance between car centres

let shared = null;
/** Car bodies and wheel axle, built once and reused by every train. Cars face local +z. */
function geometries() {
  if (shared) return shared;
  const axle = new Builder();
  for (const s of [-1, 1]) {
    axle.add(rod(WHEEL, WHEEL, 0.2, 0.05, 22), C.red, { pos: [s * 0.5, 0, 0], rot: [0, 0, Math.PI / 2] });
    axle.add(rod(0.12, 0.12, 0.26, 0.03, 14), C.yellow, { pos: [s * 0.52, 0, 0], rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 4; i++) axle.add(rod(0.045, 0.045, 0.22, 0.01, 8), C.woodPale, { raw: true, pos: [s * 0.52, Math.cos(i * 1.571) * 0.2, Math.sin(i * 1.571) * 0.2], rot: [0, 0, Math.PI / 2] });
  }
  axle.add(rod(0.07, 0.07, 1.0, 0.02, 10), C.wood, { raw: true, rot: [0, 0, Math.PI / 2] });

  const engine = new Builder();
  engine.add(block(1.0, 0.3, 2.1, 0.07), C.wood, { raw: true, pos: [0, 0.5, 0], grain: 'z' });
  engine.add(rod(0.46, 0.46, 1.25, 0.07), C.blue, { pos: [0, 1.06, 0.35], rot: [Math.PI / 2, 0, 0] });
  engine.add(rod(0.49, 0.49, 0.12, 0.03), C.yellow, { pos: [0, 1.06, 0.62], rot: [Math.PI / 2, 0, 0] });
  engine.add(rod(0.4, 0.4, 0.14, 0.05), C.red, { pos: [0, 1.06, 1.03], rot: [Math.PI / 2, 0, 0] });
  engine.add(ball(0.11, 14, 10), C.yellow, { pos: [0, 1.06, 1.12] });
  engine.add(turned([[0, 0], [0.15, 0], [0.15, 0.36], [0.26, 0.5], [0.26, 0.58], [0.16, 0.6], [0, 0.6]]), C.red, { pos: [0, 1.42, 0.68] });
  engine.add(turned([[0, 0], [0.17, 0], [0.17, 0.14], [0.1, 0.24], [0, 0.26]]), C.yellow, { pos: [0, 1.46, 0.16] });
  engine.add(block(0.98, 0.95, 0.16, 0.05), C.blue, { pos: [0, 1.12, -0.3] });
  engine.add(block(0.98, 0.62, 0.8, 0.06), C.blue, { pos: [0, 0.92, -0.62] });
  for (const s of [-1, 1]) for (const z of [-0.34, -0.94]) engine.add(rod(0.06, 0.06, 0.75, 0.02, 10), C.woodPale, { raw: true, pos: [s * 0.4, 1.55, z] });
  engine.add(block(1.2, 0.14, 1.05, 0.06), C.red, { pos: [0, 1.97, -0.64] });
  engine.add(cut(polyShape([[-0.55, 0], [0.55, 0], [0.3, 0.32], [-0.3, 0.32]]), 0.2, { bevel: 0.04 }), C.yellow, { pos: [0, 0.2, 1.1] });

  const wagon = (color, load) => {
    const b = new Builder();
    b.add(block(1.0, 0.24, 1.9, 0.06), C.wood, { raw: true, pos: [0, 0.48, 0], grain: 'z' });
    b.add(block(1.06, 0.5, 0.12, 0.04), color, { pos: [0, 0.84, 0.88] });
    b.add(block(1.06, 0.5, 0.12, 0.04), color, { pos: [0, 0.84, -0.88] });
    for (const s of [-1, 1]) b.add(block(0.12, 0.4, 1.7, 0.04), color, { pos: [s * 0.47, 0.8, 0], grain: 'z' });
    b.add(ball(0.09, 12, 8), C.yellow, { pos: [0, 0.48, 1.05] });
    load(b);
    return b.build();
  };
  shared = {
    axle: axle.build(),
    engine: engine.build(),
    blocks: wagon(C.green, (b) => {
      b.add(block(0.6, 0.6, 0.6), C.red, { pos: [0.02, 0.95, 0.42], rot: [0, 0.3, 0] });
      b.add(block(0.55, 0.55, 0.55), C.yellow, { pos: [0.05, 0.92, -0.35], rot: [0, -0.2, 0] });
      b.add(ball(0.3), C.blue, { pos: [-0.04, 1.42, 0.02] });
    }),
    seat: wagon(C.yellow, (b) => { b.add(block(0.8, 0.12, 1.4, 0.04), C.woodPale, { raw: true, pos: [0, 0.66, 0] }); }),
  };
  return shared;
}

/** A little wooden train. `path(s)` gives { x, y, z, yaw, pitch } for an arc length s. */
export class Train {
  constructor(parent, mat, path, s) {
    this.object = new THREE.Group();
    parent.add(this.object);
    this.path = path;
    this.s = s;
    const g = geometries();
    this.cars = ['engine', 'seat', 'blocks'].map((k, i) => {
      const o = new THREE.Group();
      const body = new THREE.Mesh(g[k], mat);
      body.castShadow = body.receiveShadow = true;
      o.add(body);
      const axles = [0.62, -0.62].map((z) => {
        const a = new THREE.Mesh(g.axle, mat);
        a.castShadow = true;
        a.position.set(0, WHEEL, z);
        o.add(a);
        return a;
      });
      this.object.add(o);
      return { o, body, axles, off: i * CAR };
    });
    this.place(s);
  }
  place(s) {
    const ds = s - this.s;
    this.s = s;
    for (const c of this.cars) {
      const p = this.path(s - c.off);
      c.o.position.set(p.x, p.y + 0.14, p.z);
      c.o.rotation.set(p.pitch ?? 0, p.yaw, 0, 'YXZ');
      for (const a of c.axles) a.rotation.x += ds / WHEEL;
    }
  }
  /** Where the driver sits: in the cab, or standing in the first wagon. */
  get seat() { return this.cars[1].o; }
  dispose() { this.object.removeFromParent(); }
}

/** The straight line along the far edge of the floor: s is simply world x. */
export const mainLine = (s) => ({ x: s, y: 0, z: D.TRACK, yaw: Math.PI / 2, pitch: 0 });

/** Wooden track pieces along the far edge, local x from 0 to `len`. */
export function buildTrack(b, len) {
  const n = Math.round(len / 4.6), l = len / n;
  for (let i = 0; i < n; i++) trackPiece(b, l - 0.05, { pos: [(i + 0.5) * l, 0, D.TRACK], yaw: Math.PI / 2 });
}
export function trackPiece(b, l, { pos, yaw = 0, pitch = 0 }) {
  const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).setPosition(...pos);
  b.add(block(1.5, 0.1, l, 0.03), C.wood, { raw: true, pos: [0, 0.05, 0], grain: 'z', matrix: M });
  for (const x of [-0.69, 0, 0.69]) b.add(block(x ? 0.16 : 0.72, 0.07, l, 0.025), C.woodPale, { raw: true, pos: [x, 0.12, 0], grain: 'z', matrix: M });
}
