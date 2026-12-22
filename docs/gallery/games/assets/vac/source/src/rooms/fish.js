import * as THREE from 'three';
import { shared } from '../fx/light.js';
import { seg } from '../quality.js';

const N = 7;
let geo = null, mat = null;

function fishGeometry() {
  // plump body, two eyes, a split veil tail, back and belly fins; nose toward +Z. Attribute `aKind`:
  // 0 body, 1 fin, 2 eye white, 3 pupil
  const pos = [], kind = [];
  const put = (arr, k) => { for (const v of arr) pos.push(v); for (let i = 0; i < arr.length / 3; i++) kind.push(k); };
  const ball = (r, x, y, z, sx, sy, sz, k) => { const g = new THREE.SphereGeometry(r, seg(r < 0.1 ? 8 : 14), seg(r < 0.1 ? 6 : 10, 5)).scale(sx, sy, sz).translate(x, y, z).toNonIndexed(); put(g.attributes.position.array, k); g.dispose(); };
  ball(0.22, 0, 0, 0, 0.72, 0.98, 1.2, 0);
  for (const s of [1, -1]) { ball(0.062, s * 0.125, 0.045, 0.16, 1, 1, 1, 2); ball(0.036, s * 0.165, 0.05, 0.185, 1, 1, 1, 3); }
  const fan = (pts, k) => { for (let i = 1; i + 1 < pts.length; i++) put([...pts[0], ...pts[i], ...pts[i + 1]], k); };
  fan([[0, 0, -0.2], [0, 0.3, -0.42], [0, 0.36, -0.66], [0, 0.17, -0.6], [0, 0.02, -0.46]], 1);
  fan([[0, 0, -0.2], [0, -0.02, -0.46], [0, -0.19, -0.6], [0, -0.34, -0.62], [0, -0.26, -0.4]], 1);
  fan([[0, 0.16, 0.1], [0, 0.37, -0.04], [0, 0.32, -0.16], [0, 0.17, -0.14]], 1);
  for (const s of [1, -1]) fan([[s * 0.12, -0.06, 0.06], [s * 0.3, -0.16, -0.04], [s * 0.24, -0.2, -0.12], [s * 0.12, -0.12, -0.04]], 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(N * 3).map((_, i) => (i * 0.618034 + 0.2) % 1), 3));
  return g;
}

/** The shoal in the aquarium: wanders, and crowds against the glass when a robot comes near. */
export class Swim {
  constructor(room, o) {
    Object.assign(this, o, { room });
    geo ??= fishGeometry();
    mat ??= new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 instanceTint; attribute float aKind; varying vec3 vC, vV; varying float vK; uniform float uTime;
        void main() {
          vec3 p = position;
          float ph = instanceTint.z * 20.0;
          p.x += sin(uTime * 9.0 + ph + p.z * 5.0) * 0.1 * smoothstep(0.25, -0.6, p.z);
          vK = aKind;
          vC = mix(vec3(1.0, 0.24, 0.02), vec3(1.0, 0.55, 0.08), instanceTint.x);
          vec4 v = viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
          vV = v.xyz;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC, vV; varying float vK;
        void main() {
          vec3 n = normalize(cross(dFdx(vV), dFdy(vV)));
          float f = abs(n.z);
          vec3 c = vK < 0.5 ? vC * (0.35 + 1.0 * f * f) : vK < 1.5 ? vC * vec3(0.75, 0.5, 0.6) * 0.75 : vK < 2.5 ? vec3(1.0, 0.95, 0.85) * 1.1 : vec3(0.01);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.frustumCulled = false;
    this.group = new THREE.Group();
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.ry;
    this.group.add(this.mesh);
    room.group.add(this.group);
    const r = room.r;
    this.fish = Array.from({ length: N }, (_, i) => ({
      p: new THREE.Vector3(r.float(-2, 2), this.Y + r.float(0.5, 2), r.float(-0.6, 0.6)), v: new THREE.Vector3(r.float(-1, 1), 0, 0),
      goal: new THREE.Vector3(), wait: 0, yaw: r.float(0, 6), i, s: r.float(0.85, 1.3),
    }));
    this.near = 0; this.bub = 1; this.gathered = false;
  }

  update(dt, game) {
    const { W, D, H, Y, room } = this;
    // nearest robot in tank space
    const c = Math.cos(this.ry), s = Math.sin(this.ry);
    let best = Infinity, lx = 0, lz = 1;
    for (const b of game.robots) {
      const dx = b.x - room.ox - this.x, dz = b.z - room.oz - this.z;
      const d = Math.hypot(dx, dz);
      if (d < best) { best = d; lx = dx * c - dz * s; lz = dx * s + dz * c; }
    }
    const look = best < 6.6;
    this.near += ((look ? 1 : 0) - this.near) * Math.min(1, dt * 3);
    if (look && !this.gathered) { this.gathered = true; game.sfx.bubbles?.(); game.onTank?.(this); }
    if (!look && best > 8) this.gathered = false;
    // the point on the glass closest to the visitor
    const gx = THREE.MathUtils.clamp(lx, -W / 2 + 0.5, W / 2 - 0.5), gz = THREE.MathUtils.clamp(lz, -D / 2 + 0.22, D / 2 - 0.22);
    for (const f of this.fish) {
      f.wait -= dt;
      if (look) {
        const a = f.i * 2.4, q = 0.28 + (f.i % 3) * 0.2;
        const along = Math.abs(lz) / D > Math.abs(lx) / W; // which pane they press against
        f.goal.set(gx + (along ? Math.cos(a) * q * 1.7 : Math.sign(-lx) * 0.1 * (f.i % 3)), Y + H * 0.42 + Math.sin(a) * q * 0.95, gz + (along ? Math.sign(-lz) * 0.12 * (f.i % 3) : Math.cos(a) * q));
        f.goal.x = THREE.MathUtils.clamp(f.goal.x, -W / 2 + 0.3, W / 2 - 0.3);
      } else if (f.wait <= 0) {
        f.wait = room.r.float(1.5, 4);
        f.goal.set(room.r.float(-W / 2 + 0.5, W / 2 - 0.5), Y + room.r.float(0.4, H - 0.6), room.r.float(-D / 2 + 0.35, D / 2 - 0.35));
      }
      _d.subVectors(f.goal, f.p);
      const d = _d.length();
      _d.multiplyScalar(Math.min(look ? 3.4 : 0.9, d * 2.2) / (d + 1e-4));
      f.v.lerp(_d, Math.min(1, dt * 3.2));
      f.p.addScaledVector(f.v, dt);
      const want = look && d < 0.6 ? Math.atan2(lx - f.p.x, lz - f.p.z) : Math.atan2(f.v.x, f.v.z);
      f.yaw += Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)) * Math.min(1, dt * 5);
      _q.setFromEuler(_e.set(0, f.yaw, 0));
      const wob = look ? Math.sin(shared.uTime.value * 3 + f.i) * 0.03 : 0;
      _m.compose(_p.set(f.p.x, f.p.y + wob, f.p.z), _q, _s.setScalar(f.s));
      this.mesh.setMatrixAt(f.i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.bub -= dt * (1 + this.near * 3);
    if (this.bub <= 0) {
      this.bub = room.r.float(0.3, 0.8);
      const bx = room.r.float(-0.2, 0.2) + (room.r.chance(0.5) ? 1.4 : -0.9), bz = room.r.float(-0.2, 0.2);
      game.sparks.emit(room.ox + this.x + bx * c + bz * s, Y + 0.2, room.oz + this.z - bx * s + bz * c, 0, 0.5, 0, [0.3, 0.8, 1], { size: 0.08, life: 1.9, g: -0.8, drag: 0.4, ring: 1, gain: 0.8 });
    }
  }

  dispose() { this.mesh.dispose(); }
}

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
