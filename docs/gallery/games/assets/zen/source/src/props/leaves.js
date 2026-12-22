import * as THREE from 'three';
import { SAND } from '../config.js';
import { inkMaterial, shadowMaterial } from '../ink.js';
import { Rand } from '../rand.js';

const KEEP = 5, GUST = 30, N = KEEP + 1 + GUST;

function mapleGeometry() {
  // seven lobes: [angle, length, half width]; notches between them
  const tips = [[-2.35, 0.42], [-1.62, 0.72], [-0.8, 0.93], [0, 1.08], [0.8, 0.93], [1.62, 0.72], [2.35, 0.42]];
  const s = new THREE.Shape();
  const P = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
  s.moveTo(...P(Math.PI, 0.1));
  tips.forEach(([a, r], i) => {
    const w = 0.21 + 0.05 * r;
    s.lineTo(...P(a - w * 1.15, r * 0.62)); s.lineTo(...P(a - w * 0.62, r * 0.66));
    s.lineTo(...P(a, r));
    s.lineTo(...P(a + w * 0.62, r * 0.66)); s.lineTo(...P(a + w * 1.15, r * 0.62));
    if (i < tips.length - 1) { const b = tips[i + 1]; s.lineTo(...P((a + b[0]) / 2, 0.27 * Math.min(r, b[1]) + 0.08)); }
  });
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  const pos = Array.from(g.attributes.position.array), idx = Array.from(g.index.array), k = pos.length / 3;
  pos.push(-0.02, -0.05, 0, 0.02, -0.05, 0, 0.10, -0.72, 0, 0.065, -0.73, 0);
  idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  const out = new THREE.BufferGeometry();
  const flat = new Float32Array(pos.length), uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], r = Math.hypot(x, y);
    flat[i * 3] = x; flat[i * 3 + 1] = 0.16 * r * r - 0.03; flat[i * 3 + 2] = -y; // cupped, lying on XZ
    uv[i * 2] = x; uv[i * 2 + 1] = y;
  }
  out.setAttribute('position', new THREE.BufferAttribute(flat, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(idx); out.computeVertexNormals();
  return out;
}

/** Maple leaves: the only red in the garden. One falls now and then; the rake carries them along. */
export class Leaves {
  constructor(scene, obstacles) {
    this.obs = obstacles;
    this.R = new Rand(77);
    const g = mapleGeometry();
    const mat = inkMaterial({
      side: THREE.DoubleSide,
      main: /* glsl */ `
        float ang = atan(vUv.x, vUv.y), r = length(vUv);
        // veins run from the stem to each tip
        float k = abs(fract(ang / .805 + .5) - .5) * .805 * r;
        float vein = 1. - smoothstep(.008, .03 + fwidth(k), k);
        red = 1.;
        ink = .02 + .18 * vein + .11 * fbm(vUv * 3.5 + vSeed * 9.) + .10 * clamp(.6 - abs(nl), 0., 1.);
        if (vUv.y < -.12 && abs(vUv.x) < .13) ink = .5;
        wet = .3;`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, N);
    this.shade = new THREE.InstancedMesh(g, shadowMaterial({ ink: 0.19 }), N);
    this.shade.renderOrder = -4;
    for (const m of [this.mesh, this.shade]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.list = []; // oldest first
    this.gust = [];
    this.next = 9;
    this.write();
  }

  _new(x, z, y) {
    const R = this.R;
    return { x, z, y, x0: x, z0: z, t: R.float(0, 9), rx: R.float(-1, 1), rz: R.float(-1, 1), ry: R.float(0, 6.28), spin: R.float(-2.4, 2.4), s: R.float(0.34, 0.44), down: false, fade: 1, carry: 0, skip: false, vy: R.float(0.95, 1.25), tx: R.float(-0.1, 0.1), tz: R.float(-0.1, 0.1) };
  }

  /** Let one go above a free spot in the garden. */
  drop(x, z) {
    const R = this.R;
    if (x == null) {
      for (let i = 0; i < 20; i++) { x = R.float(-SAND.w / 2 + 3, SAND.w / 2 - 3); z = R.float(-SAND.d / 2 + 2.5, SAND.d / 2 - 2); if (this.obs.at(x, z) > 0.7) break; }
    }
    const l = this._new(x, z, 8.5);
    this.list.push(l);
    return l;
  }

  /** The breeze at the end: a handful blow across and are gone. dir = screen right on the ground. */
  blow(dir, up) {
    const R = this.R;
    this.gust = Array.from({ length: GUST }, (_, i) => {
      const l = this._new(0, 0, R.float(2, 8));
      l.a = -R.float(14, 19) - (i / GUST) * 9; l.b = R.float(-9, 7); l.v = R.float(6, 8.6); l.dir = dir; l.up = up; l.w = R.float(0.5, 1.6); l.s *= 0.95;
      return l;
    });
  }

  update(dt, rake, idle, board) {
    if (!idle) { this.next -= dt; if (this.next <= 0) { this.next = this.R.float(20, 32); this.drop(); } }
    const c = Math.cos(rake.th), s = Math.sin(rake.th);
    const live = this.list.filter((l) => l.fade >= 1).length;
    if (live > KEEP) this.list.find((l) => l.fade >= 1).fade = 0.999;
    for (const l of this.list) {
      if (l.fade < 1) { l.fade -= dt * 0.8; continue; }
      if (!l.down) {
        // rocks from side to side, sliding the way it tips, and turns as it goes
        l.t += dt;
        l.y -= l.vy * dt * (1 + 0.35 * Math.cos(l.t * 3.2));
        const near = Math.min(1, l.y / 2.5);
        l.x = l.x0 + Math.sin(l.t * 1.6) * 0.9 * near; l.z = l.z0 + Math.cos(l.t * 1.15) * 0.5 * near;
        l.ry += l.spin * dt; l.tx = Math.cos(l.t * 1.6) * 0.75 * near; l.tz = Math.sin(l.t * 1.9) * 0.45 * near;
        const g = this.obs.at(l.x, l.z) < 0.15 ? 0.35 : 0.035;
        if (l.y <= g) { l.y = g; l.down = true; l.tx = l.rx * 0.1; l.tz = l.rz * 0.1; }
        continue;
      }
      // the board rolls them along in its wave for a while, then they slip over it
      if (!board.busy) l.roll = null;
      else if (l.roll !== 0) {
        const a = l.x - board.x;
        if (l.roll == null && a < 0.9 && a > -0.5) l.roll = this.R.float(1.5, 7);
        if (l.roll > 0) {
          const x = board.x + 0.75, d = Math.max(0, x - l.x);
          l.roll -= d;
          if (this.obs.at(x, l.z) > 0.3) l.x = x; else l.roll = 0;
          l.ry += d * 1.4; l.tx = Math.sin(l.ry * 2.1) * 0.8; l.tz = 0.5; l.y = 0.34;
          if (l.roll <= 0) { l.roll = 0; l.y = 0.035; l.tx = l.rx * 0.1; l.tz = l.rz * 0.1; }
          continue;
        }
      }
      if (rake.speed > 0.1 && rake.lift < 0.2) {
        const dx = l.x - rake.x, dz = l.z - rake.z, a = dx * c + dz * s, b = -dx * s + dz * c;
        const hit = Math.abs(b) < rake.half + 0.25 && a > -0.15 && a < 0.42;
        if (hit && !l.skip && l.carry <= 0) { l.carry = this.R.float(1.6, 3.8); l.b = b; l.slip = this.R.float(-0.12, 0.12); }
        if (l.carry > 0) {
          const d = rake.speed * dt;
          l.carry -= d; l.b += l.slip * d;
          const x = rake.x + c * 0.36 - s * l.b, z = rake.z + s * 0.36 + c * l.b;
          if (this.obs.at(x, z) > 0.25) { l.x = x; l.z = z; }
          l.ry += l.slip * 6 * d; l.y = 0.1; l.tz = Math.sin(l.ry * 5) * 0.16; l.tx = 0.34;
          if (l.carry <= 0) { l.skip = true; l.y = 0.03; l.tx = l.rx * 0.2; l.tz = l.rz * 0.2; } // slips under the teeth
        } else if (l.skip && Math.hypot(dx, dz) > 1.8) l.skip = false;
      } else if (l.carry > 0) { l.carry = 0; l.y = 0.05; l.tx = 0.12; }
    }
    this.list = this.list.filter((l) => l.fade > 0);

    for (const l of this.gust) {
      l.t += dt; l.a += l.v * dt * (1 + 0.25 * Math.sin(l.t * 1.3));
      const b = l.b + Math.sin(l.t * 1.7) * l.w + l.a * 0.06;
      l.x = l.dir.x * l.a - l.up.x * b; l.z = l.dir.z * l.a - l.up.z * b;
      l.y += Math.cos(l.t * 2.1) * dt * 0.8; l.ry += l.spin * dt * 1.6; l.tx = Math.sin(l.t * 2.3) * 0.9; l.tz = Math.cos(l.t * 1.9) * 0.9;
    }
    if (this.gust.length && this.gust.every((l) => l.a > 24)) this.gust = [];
    this.write();
  }

  write() {
    let i = 0;
    for (const l of [...this.list, ...this.gust]) {
      if (i >= N) break;
      this.Q.setFromEuler(this.E.set(l.tx, l.ry, l.tz, 'YXZ'));
      this.M.compose(this.P.set(l.x, l.y, l.z), this.Q, this.S.setScalar(l.s * Math.max(0.001, l.fade)));
      this.mesh.setMatrixAt(i, this.M); this.shade.setMatrixAt(i, this.M); i++;
    }
    this.mesh.count = this.shade.count = i;
    this.mesh.visible = this.shade.visible = i > 0;
    this.mesh.instanceMatrix.needsUpdate = this.shade.instanceMatrix.needsUpdate = true;
  }

  /** Make the resting leaves jump when the seal comes down. */
  hop() { for (const l of this.list) if (l.down) { l.ry += this.R.float(-0.3, 0.3); l.y = 0.06; } }
}
