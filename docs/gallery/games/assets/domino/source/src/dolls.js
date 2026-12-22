import * as THREE from 'three';
import { C } from './palette.js';
import { Builder, block, rod, turned, ball, cut, blobShape, polyShape } from './geo.js';

export const DOLLS = [
  { key: 'ringer', name: '敲钟人', wake: '敲钟人醒了' },
  { key: 'driver', name: '火车司机', wake: '火车司机醒了' },
  { key: 'horse', name: '木马', wake: '木马醒了' },
  { key: 'duck', name: '拉线小鸭', wake: '拉线小鸭醒了' },
  { key: 'robot', name: '发条机器人', wake: '发条机器人醒了' },
];

// Coats of paint: main, second, accent. Each lap of the story wears the next one.
const COATS = {
  ringer: [[C.red, C.yellow, C.blue], [C.green, C.red, C.yellow], [C.blue, C.yellow, C.red]],
  driver: [[C.blue, C.red, C.yellow], [C.red, C.yellow, C.blue], [C.green, C.yellow, C.red]],
  horse: [[C.red, C.blue, C.yellow], [C.blue, C.yellow, C.red], [C.yellow, C.green, C.red]],
  duck: [[C.yellow, C.red, C.green], [C.white, C.blue, C.red], [C.green, C.yellow, C.red]],
  robot: [[C.white, C.green, C.red], [C.yellow, C.blue, C.red], [C.red, C.white, C.blue]],
};

// ------------------------------------------------------------------ faces
function face(b, { r, y = 0, z = 0, spread = 0.36, size = 1, closed }) {
  // features sit on a ball of radius r centred at (0, y, z), looking along +z
  const on = (a, e, k = 1) => [Math.sin(a) * Math.cos(e) * r * k, y + Math.sin(e) * r * k, z + Math.cos(a) * Math.cos(e) * r * k];
  for (const s of [-1, 1]) {
    const a = s * spread;
    if (closed) {
      const g = new THREE.TorusGeometry(0.1 * size, 0.022 * size, 6, 14, Math.PI);
      g.rotateZ(Math.PI); g.userData.kind = 'ball';
      b.add(g, C.ink, { pos: on(a, 0.02, 1.0), rot: [0, a, 0] });
    } else {
      b.add(ball(0.085 * size, 14, 10), C.ink, { pos: on(a, 0.05, 0.985), scale: [1, 1.2, 0.6], rot: [0, a, 0] });
      b.add(ball(0.028 * size, 8, 6), C.white, { pos: on(a + 0.05, 0.11, 1.065) });
    }
    b.add(ball(0.1 * size, 12, 8), C.pink, { pos: on(s * (spread + 0.28), -0.2, 0.965), scale: [1, 0.7, 0.35], rot: [0, s * (spread + 0.28), 0] });
  }
}
function smile(b, r, y) {
  const g = new THREE.TorusGeometry(0.1, 0.02, 6, 14, Math.PI * 0.9);
  g.rotateZ(Math.PI * 1.05); g.userData.kind = 'ball';
  b.add(g, C.red, { pos: [0, y - r * 0.24, r * 0.97], rot: [0.2, 0, 0] });
}

// ------------------------------------------------------------------ models
// Each returns { body, head, open, shut, headY, extra: { name: geometry } }.
const MODELS = {
  ringer([a, b2, c3]) {
    const body = new Builder();
    body.add(turned([[0, 0], [0.68, 0], [0.74, 0.08], [0.72, 0.5], [0.66, 0.62]]), C.wood, { raw: true });
    body.add(turned([[0.66, 0.62], [0.69, 0.66], [0.62, 1.15], [0.47, 1.5], [0.3, 1.62], [0, 1.64]]), a);
    body.add(turned([[0.66, 0.6], [0.74, 0.63], [0.74, 0.75], [0.67, 0.78]]), b2);
    for (const y of [0.98, 1.2]) body.add(ball(0.075, 12, 8), C.white, { pos: [0, y, 0.66 - (y - 0.9) * 0.28], scale: [1, 1, 0.6] });
    body.add(turned([[0.3, 1.5], [0.52, 1.52], [0.53, 1.6], [0.34, 1.68]]), C.white);
    const head = new Builder();
    head.add(ball(0.58, 28, 20), C.woodPale, { raw: true, pos: [0, 0.5, 0] });
    head.add(turned([[0.56, 0], [0.66, 0.02], [0.67, 0.14], [0.58, 0.2]]), C.white, { pos: [0, 0.72, -0.05], rot: [-0.16, 0, 0] });
    head.add(turned([[0, 0], [0.58, 0.02], [0.5, 0.32], [0.3, 0.72], [0.09, 1.08], [0, 1.12]]), a, { pos: [0, 0.84, -0.07], rot: [-0.16, 0, 0.06] });
    head.add(ball(0.17, 16, 12), b2, { pos: [-0.06, 1.96, -0.27] });
    const arm = new Builder();
    arm.add(rod(0.1, 0.12, 0.62, 0.04, 14), a, { pos: [0, -0.3, 0] });
    arm.add(ball(0.15, 14, 10), C.woodPale, { raw: true, pos: [0, -0.64, 0] });
    return { body, head, faceR: 0.58, faceY: 0.5, headY: 1.5, arm, armAt: [0.56, 1.34, 0] , c: c3 };
  },
  driver([a, b2, c3]) {
    const body = new Builder();
    body.add(turned([[0, 0], [0.7, 0], [0.76, 0.08], [0.74, 0.7], [0.62, 1.16], [0.45, 1.46], [0, 1.56]]), a);
    body.add(turned([[0.745, 0.2], [0.79, 0.22], [0.79, 0.34], [0.75, 0.36]]), C.wood, { raw: true });
    for (const s of [-1, 1]) {
      body.add(block(0.15, 0.9, 0.08, 0.03), C.white, { pos: [s * 0.25, 0.95, 0.63], rot: [-0.2, s * 0.36, 0] });
      body.add(ball(0.075, 12, 8), c3, { pos: [s * 0.25, 0.8, 0.71] });
    }
    body.add(turned([[0.3, 1.38], [0.56, 1.42], [0.55, 1.54], [0.3, 1.6]]), b2);
    body.add(cut(polyShape([[-0.2, 0], [0.2, 0], [0, -0.36]]), 0.1, { bevel: 0.03 }), b2, { pos: [0, 1.46, 0.52], rot: [-0.3, 0, 0] });
    const head = new Builder();
    head.add(ball(0.58, 28, 20), C.woodPale, { raw: true, pos: [0, 0.5, 0] });
    head.add(rod(0.6, 0.6, 0.2, 0.05), a, { pos: [0, 0.86, -0.02], rot: [-0.08, 0, 0] });
    head.add(turned([[0, 0], [0.6, 0], [0.72, 0.1], [0.7, 0.26], [0.5, 0.36], [0, 0.38]], 44, 1.0), a, { pos: [0, 0.93, -0.04], rot: [-0.08, 0, 0] });
    head.add(rod(0.62, 0.62, 0.08, 0.03), b2, { pos: [0, 0.86, -0.02], rot: [-0.08, 0, 0] });
    head.add(cut(blobShape([[-0.5, 0], [-0.36, 0.34], [0, 0.46], [0.36, 0.34], [0.5, 0], [0, 0.1]], 30), 0.09, { bevel: 0.03 }), C.ink, { pos: [0, 0.76, 0.4], rot: [Math.PI / 2 + 0.16, 0, 0] });
    head.add(ball(0.1, 12, 8), c3, { pos: [0, 1.06, 0.62], scale: [1, 1, 0.5] });
    const arm = new Builder();
    arm.add(rod(0.1, 0.12, 0.6, 0.04, 14), a, { pos: [0, -0.3, 0] });
    arm.add(ball(0.15, 14, 10), C.woodPale, { raw: true, pos: [0, -0.62, 0] });
    return { body, head, faceR: 0.58, faceY: 0.5, headY: 1.42, arm, armAt: [0.58, 1.26, 0] };
  },
  horse([a, b2, c3]) {
    const body = new Builder();
    // rockers: two bent runners joined by rungs
    const rock = [];
    for (let i = 0; i <= 14; i++) { const t = -0.72 + (i / 14) * 1.44; rock.push([Math.sin(t) * 2.2, 2.2 - Math.cos(t) * 2.2]); }
    const inner = rock.map(([x, y]) => [x * 0.94, y + 0.2]).reverse();
    for (const s of [-1, 1]) body.add(cut(polyShape([...rock, ...inner]), 0.18, { bevel: 0.05 }), a, { pos: [s * 0.46, 0, 0], rot: [0, -Math.PI / 2, 0] });
    for (const z of [-0.85, 0.85]) body.add(rod(0.07, 0.07, 1.0, 0.02, 12), C.wood, { raw: true, pos: [0, 0.32, z], rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) for (const z of [-0.62, 0.66]) body.add(block(0.26, 0.95, 0.3, 0.08), C.wood, { raw: true, pos: [s * 0.34, 0.72, z * 1.08], rot: [z > 0 ? -0.22 : 0.22, 0, 0] });
    body.add(cut(blobShape([[-1.05, 0.15], [-0.95, 0.66], [-0.3, 0.6], [0.5, 0.62], [1.0, 0.72], [1.0, 0.1], [0.3, -0.06], [-0.5, -0.06]]), 0.84, { bevel: 0.14 }), C.wood, { raw: true, pos: [0, 1.08, 0], rot: [0, -Math.PI / 2, 0], grain: 'x' });
    body.add(block(0.96, 0.18, 0.78, 0.07), a, { pos: [0, 1.72, -0.16] });
    body.add(block(0.92, 0.26, 0.16, 0.06), b2, { pos: [0, 1.9, -0.5] });
    body.add(block(0.98, 0.5, 0.2, 0.05), b2, { pos: [0, 1.5, -0.16] });
    for (let i = 0; i < 3; i++) body.add(ball(0.17 - i * 0.02, 12, 8), c3, { pos: [0, 1.62 - i * 0.24, -1.08 - i * 0.1] });
    const head = new Builder();
    head.add(cut(blobShape([[-0.5, -0.5], [-0.42, 0.2], [-0.12, 0.95], [0.18, 1.26], [0.42, 1.1], [0.98, 0.72], [1.04, 0.42], [0.8, 0.3], [0.42, 0.46], [0.34, 0.05], [0.42, -0.5]], 70), 0.5, { bevel: 0.1 }), C.wood, { raw: true, rot: [0, -Math.PI / 2, 0] });
    for (const s of [-1, 1]) {
      head.add(cut(polyShape([[-0.1, 0], [0.12, 0], [0.02, 0.34]]), 0.1, { bevel: 0.03 }), a, { pos: [s * 0.16, 1.16, 0.14], rot: [0, -Math.PI / 2, s * -0.12] });
      head.add(rod(0.1, 0.1, 0.1, 0.02, 14), c3, { pos: [s * 0.27, 0.52, 0.66], rot: [0, 0, Math.PI / 2] });
      head.add(block(0.05, 0.1, 0.62, 0.02), a, { pos: [s * 0.265, 0.66, 0.42], rot: [0.5, 0, 0] });
    }
    for (let i = 0; i < 6; i++) head.add(ball(0.17, 12, 8), i % 2 ? c3 : b2, { pos: [0, 1.2 - i * 0.26, 0.0 - i * 0.095] });
    return { body, head, sideEyes: { x: 0.25, y: 0.86, z: 0.36 }, headY: 1.62, headZ: 0.86 };
  },
  duck([a, b2, c3]) {
    const body = new Builder();
    body.add(block(1.15, 0.2, 2.0, 0.07), c3, { pos: [0, 0.5, 0], grain: 'z' });
    body.add(cut(blobShape([[-1.05, 0.62], [-0.72, 0.2], [0, 0.0], [0.62, 0.12], [0.84, 0.5], [0.6, 0.86], [0.05, 0.82], [-0.55, 0.7], [-1.12, 1.02]], 70), 0.9, { bevel: 0.2 }), a, { pos: [0, 0.58, 0], rot: [0, -Math.PI / 2, 0] });
    for (const s of [-1, 1]) body.add(cut(blobShape([[-0.55, 0.16], [-0.1, -0.14], [0.36, 0.04], [0.36, 0.32], [-0.1, 0.36]], 40), 0.14, { bevel: 0.04 }), b2, { pos: [s * 0.48, 0.98, -0.1], rot: [0, -Math.PI / 2, 0] });
    body.add(ball(0.11, 12, 8), b2, { pos: [0, 0.5, 1.05] });
    const head = new Builder();
    head.add(ball(0.5, 26, 18), a, { pos: [0, 0.36, 0.06] });
    head.add(cut(blobShape([[-0.26, 0], [-0.2, 0.36], [0, 0.46], [0.2, 0.36], [0.26, 0], [0, -0.1]], 30), 0.14, { bevel: 0.05 }), C.orange, { pos: [0, 0.33, 0.44], rot: [Math.PI / 2 - 0.12, 0, 0] });
    head.add(cut(blobShape([[-0.2, 0], [-0.15, 0.26], [0, 0.34], [0.15, 0.26], [0.2, 0], [0, -0.1]], 30), 0.1, { bevel: 0.035 }), C.orange, { pos: [0, 0.22, 0.42], rot: [Math.PI / 2 + 0.16, 0, 0] });
    for (let i = 0; i < 3; i++) head.add(ball(0.09, 10, 8), a, { pos: [0, 0.86 + i * 0.04, -0.02 - i * 0.13] });
    const wheel = new Builder();
    for (const s of [-1, 1]) {
      wheel.add(rod(0.36, 0.36, 0.2, 0.05, 22), b2, { pos: [s * 0.68, 0, 0], rot: [0, 0, Math.PI / 2] });
      wheel.add(rod(0.13, 0.13, 0.26, 0.03, 14), C.yellow, { pos: [s * 0.7, 0, 0], rot: [0, 0, Math.PI / 2] });
      wheel.add(rod(0.05, 0.05, 0.22, 0.01, 8), C.white, { pos: [s * 0.7, 0.23, 0], rot: [0, 0, Math.PI / 2] });
    }
    return { body, head, faceR: 0.5, faceY: 0.36, faceZ: 0.06, spread: 0.82, eye: 1.0, headY: 1.5, headZ: 0.46, wheel, wheels: [[0, 0.36, 0.62], [0, 0.36, -0.62]] };
  },
  robot([a, b2, c3]) {
    const body = new Builder();
    for (const s of [-1, 1]) {
      body.add(block(0.46, 0.34, 0.62, 0.08), C.ink, { pos: [s * 0.32, 0.17, 0.05] });
      body.add(rod(0.14, 0.14, 0.24, 0.03, 14), C.wood, { raw: true, pos: [s * 0.32, 0.42, 0] });
    }
    body.add(block(1.28, 1.1, 0.96, 0.12), a, { pos: [0, 1.05, 0] });
    body.add(block(0.86, 0.6, 0.08, 0.03), b2, { pos: [0, 1.12, 0.48] });
    body.add(rod(0.15, 0.15, 0.08, 0.02, 18), C.yellow, { pos: [-0.22, 1.2, 0.54], rot: [Math.PI / 2, 0, 0] });
    body.add(rod(0.08, 0.08, 0.08, 0.02, 14), c3, { pos: [0.14, 1.26, 0.54], rot: [Math.PI / 2, 0, 0] });
    body.add(rod(0.08, 0.08, 0.08, 0.02, 14), C.blue, { pos: [0.14, 1.04, 0.54], rot: [Math.PI / 2, 0, 0] });
    body.add(block(0.5, 0.07, 0.05, 0.02), C.white, { pos: [0, 0.7, 0.48] });
    body.add(rod(0.3, 0.34, 0.14, 0.04, 20), C.wood, { raw: true, pos: [0, 1.66, 0] });
    const head = new Builder();
    head.add(block(1.06, 0.84, 0.84, 0.12), a, { pos: [0, 0.5, 0] });
    head.add(block(0.84, 0.5, 0.06, 0.03), C.woodPale, { raw: true, pos: [0, 0.5, 0.42] });
    for (const s of [-1, 1]) head.add(rod(0.17, 0.17, 0.14, 0.04, 18), c3, { pos: [s * 0.57, 0.5, 0], rot: [0, 0, Math.PI / 2] });
    head.add(rod(0.04, 0.04, 0.36, 0.01, 10), C.ink, { pos: [0, 1.06, 0] });
    head.add(ball(0.13, 14, 10), c3, { pos: [0, 1.3, 0] });
    const arm = new Builder();
    arm.add(rod(0.15, 0.15, 0.2, 0.04, 16), b2, { pos: [0.06, 0, 0], rot: [0, 0, Math.PI / 2] });
    arm.add(block(0.2, 0.66, 0.26, 0.06), a, { pos: [0.1, -0.34, 0] });
    arm.add(ball(0.17, 14, 10), C.wood, { raw: true, pos: [0.1, -0.74, 0] });
    const key = new Builder(); // turns about local z
    key.add(rod(0.07, 0.07, 0.4, 0.02, 12), C.yellow, { pos: [0, 0, -0.2], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) { const g = new THREE.TorusGeometry(0.2, 0.075, 10, 22); g.userData.kind = 'ball'; key.add(g, C.yellow, { pos: [s * 0.23, 0, -0.46] }); }
    return { body, head, flatFace: { y: 0.52, z: 0.46 }, headY: 1.7, arm, armAt: [0.68, 1.42, 0], key, keyAt: [0, 1.15, -0.48] };
  },
};

const cache = new Map();
/** Geometries of a doll in one of its three coats, shared while anyone wears it and freed after. */
function model(key, coat) {
  const id = `${key}:${coat}`;
  if (cache.has(id)) { const c = cache.get(id); c.users++; return c; }
  const m = MODELS[key](COATS[key][coat]);
  const eyes = (closed) => {
    const b = new Builder();
    if (m.faceR) {
      face(b, { r: m.faceR, y: m.faceY, z: m.faceZ ?? 0, closed, spread: m.spread ?? 0.36, size: m.eye ?? 1 });
      if (!closed && key !== 'duck') smile(b, m.faceR, m.faceY);
      if (closed && key !== 'duck') b.add(ball(0.05, 10, 8), C.red, { pos: [0, m.faceY - 0.16, m.faceR * 0.97], scale: [1, 1, 0.5] });
    } else if (m.sideEyes) {
      const e = m.sideEyes;
      for (const s of [-1, 1]) {
        if (closed) { const g = new THREE.TorusGeometry(0.1, 0.024, 6, 14, Math.PI); g.rotateZ(Math.PI); g.userData.kind = 'ball'; b.add(g, C.ink, { pos: [s * e.x, e.y, e.z], rot: [0, Math.PI / 2, 0] }); } else {
          b.add(ball(0.09, 14, 10), C.ink, { pos: [s * e.x, e.y, e.z], scale: [0.5, 1.15, 1] });
          b.add(ball(0.03, 8, 6), C.white, { pos: [s * (e.x + 0.04), e.y + 0.05, e.z + 0.03] });
        }
        b.add(ball(0.1, 12, 8), C.pink, { pos: [s * e.x, e.y - 0.24, e.z + 0.22], scale: [0.3, 0.7, 1] });
      }
    } else {
      const f = m.flatFace;
      for (const s of [-1, 1]) {
        if (closed) b.add(block(0.2, 0.045, 0.05, 0.015), C.ink, { pos: [s * 0.2, f.y + 0.02, f.z] });
        else { b.add(rod(0.1, 0.1, 0.06, 0.02, 16), C.ink, { pos: [s * 0.2, f.y + 0.06, f.z], rot: [Math.PI / 2, 0, 0] }); b.add(ball(0.03, 8, 6), C.white, { pos: [s * 0.2 + 0.03, f.y + 0.1, f.z + 0.035] }); }
        b.add(ball(0.07, 10, 8), C.pink, { pos: [s * 0.33, f.y - 0.1, f.z], scale: [1, 0.8, 0.4] });
      }
      if (closed) b.add(block(0.14, 0.045, 0.05, 0.015), C.red, { pos: [0, f.y - 0.15, f.z] });
      else for (let i = 0; i < 3; i++) b.add(block(0.09, 0.07, 0.05, 0.015), C.red, { pos: [(i - 1) * 0.11, f.y - 0.15 + (i === 1 ? -0.02 : 0), f.z] });
    }
    return b.build();
  };
  const out = { ...m, open: eyes(false), shut: eyes(true), body: m.body.build(), head: m.head.build(), arm: m.arm?.build(), wheel: m.wheel?.build(), key: m.key?.build(), id, users: 1 };
  cache.set(id, out);
  return out;
}

let zGeo = null;
function zGeometry() {
  if (!zGeo) {
    const b = new Builder();
    b.add(cut(polyShape([[-0.3, 0.36], [0.3, 0.36], [0.3, 0.2], [-0.05, -0.2], [0.3, -0.2], [0.3, -0.36], [-0.3, -0.36], [-0.3, -0.2], [0.05, 0.2], [-0.3, 0.2]]), 0.16, { bevel: 0.035 }), C.blue);
    zGeo = b.build();
  }
  return zGeo;
}

const _v = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * One wooden character. Local +z is forward. `mode`: sleep, wake, idle, go, wave, ride.
 * `go` walks to `goal` with a gait of its own; heads turn toward `look` when it is set.
 */
export class Doll {
  constructor(kind, coat, mat) {
    this.kind = kind; // index into DOLLS
    this.key = DOLLS[kind].key;
    this.coat = coat;
    const g = model(this.key, coat);
    this.g = g;
    this.object = new THREE.Group();
    this.tilt = new THREE.Group(); // leans, hops, rocks
    this.object.add(this.tilt);
    const mesh = (geo, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    mesh(g.body, this.tilt);
    this.head = new THREE.Group();
    this.head.position.set(0, g.headY, g.headZ ?? 0);
    this.tilt.add(this.head);
    mesh(g.head, this.head);
    this.open = mesh(g.open, this.head);
    this.shut = mesh(g.shut, this.head);
    this.open.castShadow = this.shut.castShadow = false;
    if (g.arm) {
      this.arms = [1, -1].map((s) => {
        const a = new THREE.Group();
        a.position.set(g.armAt[0] * s, g.armAt[1], g.armAt[2]);
        const m = mesh(g.arm, a);
        if (s < 0) m.rotation.y = Math.PI;
        this.tilt.add(a);
        return a;
      });
    }
    if (g.wheel) this.wheels = g.wheels.map((p) => { const w = mesh(g.wheel, this.object); w.position.set(...p); return w; });
    if (g.key) { this.keyPart = mesh(g.key, this.tilt); this.keyPart.position.set(...g.keyAt); }
    this.zs = [0, 1, 2].map((i) => { const z = mesh(zGeometry(), this.object); z.scale.setScalar(0.62 + i * 0.22); return z; });
    this.t = Math.random() * 10;
    this.speed = 0;
    this.phase = 0;
    this.look = null;
    this.goal = null;
    this.armLift = 0;
    this.headYaw = 0;
    this.set('sleep');
  }

  set(mode) {
    this.mode = mode;
    this.modeT = 0;
    const asleep = mode === 'sleep';
    this.open.visible = !asleep;
    this.shut.visible = asleep;
    if (mode !== 'sleep' && mode !== 'wake') for (const z of this.zs) z.visible = false;
  }

  /** Poked by the player: a little jump and a shake of the head. */
  poke() { this.jump = 0.5; }

  get peg() { return this.key === 'ringer' || this.key === 'driver'; }
  goTo(x, z, speed = 5) { this.goal = { x, z, speed }; if (this.mode !== 'ride') this.set('go'); }
  face(x, z) { this.faceYaw = Math.atan2(x - this.object.position.x, z - this.object.position.z); }

  update(dt, camera) {
    this.t += dt;
    this.modeT += dt;
    const { t, modeT: m, tilt, object: o } = this;
    let lean = 0, roll = 0, hop = 0, arm = [0.1, 0.1], nod = 0;
    let look = 0;
    if (this.mode === 'sleep') {
      const breathe = Math.sin(t * 1.7);
      if (this.peg) { roll = 0.42 + breathe * 0.015; nod = 0.3; lean = 0.06; } else if (this.key === 'horse') { lean = 0.2 + breathe * 0.015; nod = 0.42; } else if (this.key === 'duck') { nod = 0.5 + breathe * 0.03; } else { lean = 0.16 + breathe * 0.006; nod = 0.34; roll = 0.05; }
      this.zs.forEach((z, i) => {
        const k = (t * 0.32 + i / 3) % 1;
        z.visible = true;
        z.position.set(0.5 + k * 0.9 + Math.sin(t * 1.3 + i * 2) * 0.12, this.g.headY + 1.0 + k * 1.7, 0.1);
        z.scale.setScalar((0.5 + k * 0.6) * Math.min(1, k * 6, (1 - k) * 5));
        z.rotation.set(0, Math.sin(t * 1.1 + i) * 0.25 - o.rotation.y * 0.8, Math.sin(t * 1.6 + i * 1.7) * 0.22);
      });
    } else if (this.mode === 'wake') {
      // startle, stretch tall, shake the head, settle
      const a = Math.min(1, m / 0.35), s = Math.max(0, 1 - Math.abs(m - 0.95) / 0.5);
      roll = this.peg ? 0.42 * (1 - a) : 0;
      lean = (this.key === 'horse' ? 0.2 : 0.1) * (1 - a);
      nod = 0.3 * (1 - a) - 0.28 * s;
      hop = m < 0.5 ? Math.sin((m / 0.5) * Math.PI) * 0.7 : m > 1.5 && m < 1.85 ? Math.sin(((m - 1.5) / 0.35) * Math.PI) * 0.35 : 0;
      tilt.scale.set(1 - 0.06 * s, 1 + 0.12 * s, 1 - 0.06 * s);
      arm = [2.7 * s + 0.1, 2.7 * s + 0.1];
      if (m > 1.35 && m < 2.1) look = Math.sin((m - 1.35) * 17) * 0.35 * (1 - (m - 1.35) / 0.75);
      this.zs.forEach((z, i) => { const k = Math.min(1, Math.max(0, m * 2.6 - i * 0.12)); z.position.y += dt * 5; z.scale.setScalar(0.7 * (1 - k)); z.visible = k < 1; });
      if (m > 2.1) { tilt.scale.set(1, 1, 1); this.set('idle'); }
    } else if (this.mode === 'wave') {
      const w = Math.sin(m * 9);
      arm = [0.1, 2.55 + w * 0.42];
      roll = Math.sin(m * 4.5) * 0.07;
      hop = this.arms ? 0 : Math.max(0, Math.sin(m * 7)) * 0.24;
      nod = this.arms ? 0 : w * 0.16;
      lean = this.key === 'horse' ? Math.sin(m * 5) * 0.2 : 0;
    }

    // walking toward a goal, each in its own way
    let moving = false;
    if (this.goal && this.mode !== 'sleep' && this.mode !== 'wake' && this.mode !== 'ride') {
      const p = o.position, dx = this.goal.x - p.x, dz = this.goal.z - p.z, dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        moving = true;
        const far = this.goal.speed * Math.min(1, dist / 1.6 + 0.25);
        this.speed += (far - this.speed) * (1 - Math.exp(-dt * 5));
        let v = this.speed;
        if (this.key === 'robot') v *= (this.phase % 1) < 0.55 ? 1.6 : 0.22;
        if (this.key === 'horse') v *= 0.55 + 0.9 * Math.max(0, Math.cos(this.phase * Math.PI * 2));
        const st = Math.min(dist, v * dt);
        p.x += (dx / dist) * st; p.z += (dz / dist) * st;
        const yaw = Math.atan2(dx, dz);
        o.rotation.y += wrap(yaw - o.rotation.y) * (1 - Math.exp(-dt * 9));
        this.phase += dt * (this.key === 'robot' ? 2.6 : this.key === 'horse' ? 1.5 : 1.1 + this.speed * 0.28);
        if (this.wheels) for (const w of this.wheels) w.rotation.x += st / 0.36;
      } else { this.goal = null; this.speed = 0; if (this.mode === 'go') this.set('idle'); }
    }
    moving ||= !!this.pushing;
    const ph = this.phase * Math.PI * 2;
    if (moving) {
      if (this.peg) { hop = Math.abs(Math.sin(ph)) * 0.34; roll = Math.sin(ph) * 0.13; lean = 0.08; arm = [0.5 + Math.sin(ph) * 0.4, 0.5 - Math.sin(ph) * 0.4]; } else if (this.key === 'horse') lean = Math.sin(ph) * 0.24;
      else if (this.key === 'duck') { nod = Math.sin(t * 11) * 0.22; hop = Math.abs(Math.sin(t * 11)) * 0.04; } else { roll = Math.sin(ph) * 0.07; hop = (this.phase % 1) < 0.55 ? 0.08 : 0; arm = [0.2, 0.2]; }
    } else if (this.mode === 'idle' || this.mode === 'ride') {
      if (this.key === 'horse') lean = Math.sin(t * 2.6) * 0.11;
      else if (this.key === 'duck') nod = Math.max(0, Math.sin(t * 2.2)) ** 4 * 0.25;
      else hop = Math.max(0, Math.sin(t * 2.4)) ** 6 * 0.06;
      if (this.faceYaw != null && this.mode === 'idle') o.rotation.y += wrap(this.faceYaw - o.rotation.y) * (1 - Math.exp(-dt * 4));
    }
    if (this.keyPart && this.mode !== 'sleep') this.keyPart.rotation.z -= dt * (moving ? 7 : 2.2);
    if (this.key === 'robot' && this.mode !== 'sleep') { roll = Math.round(roll * 14) / 14; }

    // head follows the wave (or whatever the game points at)
    if (this.look && this.mode !== 'sleep' && this.mode !== 'wake') {
      o.updateWorldMatrix(true, false);
      _v.copy(this.look); o.worldToLocal(_v);
      look = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -1.25, 1.25);
      if (Math.abs(Math.atan2(_v.x, _v.z)) > 2.4) look = 0;
    }
    this.headYaw += (look - this.headYaw) * (1 - Math.exp(-dt * 9));
    const k = 1 - Math.exp(-dt * 16);
    const hy = this.key === 'robot' ? Math.round(this.headYaw * 5) / 5 : this.headYaw;
    this.head.rotation.y += (hy - this.head.rotation.y) * k;
    this.head.rotation.x += (nod - this.head.rotation.x) * k;
    if (this.jump > 0) {
      this.jump -= dt;
      const u = 1 - this.jump / 0.5;
      hop += Math.sin(Math.min(1, u) * Math.PI) * 0.9;
      this.head.rotation.y += Math.sin(u * 16) * 0.5 * (1 - u) * k;
    }
    const pivotUp = this.key === 'horse' ? 0.12 : 0;
    tilt.rotation.x += (lean - tilt.rotation.x) * k;
    tilt.rotation.z += (-roll - tilt.rotation.z) * k;
    tilt.position.y += (hop + Math.abs(tilt.rotation.z) * (this.peg ? 0.6 : 0.3) * (moving ? 0.2 : 1) + Math.abs(tilt.rotation.x) * pivotUp - tilt.position.y) * (1 - Math.exp(-dt * 30));
    if (this.arms) this.arms.forEach((a, i) => { a.rotation.z += ((i ? -1 : 1) * arm[i] - a.rotation.z) * k; });
  }

  dispose() {
    this.object.removeFromParent();
    const g = this.g;
    if (!g || --g.users > 0) { this.g = null; return; }
    for (const k of ['body', 'head', 'open', 'shut', 'arm', 'wheel', 'key']) g[k]?.dispose();
    cache.delete(g.id);
    this.g = null;
  }
}
