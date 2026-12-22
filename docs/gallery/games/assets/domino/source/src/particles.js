import * as THREE from 'three';
import { block } from './geo.js';
import { createWoodMaterial } from './materials.js';
import { PRIMARIES } from './palette.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Little wooden confetti and expanding chalk rings: the only effects in the toy. */
export class Effects {
  constructor(scene) {
    this.count = 160;
    const g = block(1, 1, 0.5, 0.12, 1);
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    g.setAttribute('aLoc', new THREE.BufferAttribute(new Float32Array(g.attributes.position.array), 3));
    const info = new Float32Array(n * 2); for (let i = 0; i < n; i++) info[i * 2] = 1;
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
    this.mesh = new THREE.InstancedMesh(g, createWoodMaterial(), this.count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.p = Array.from({ length: this.count }, () => ({ life: 0 }));
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < this.count; i++) { this.mesh.setMatrixAt(i, _m); this.mesh.setColorAt(i, _c.set(0xffffff)); }
    this.i = 0;
    scene.add(this.mesh);

    this.rings = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false;
      scene.add(m);
      return { m, t: 1, dur: 1, size: 1 };
    });
    this.r = 0;
  }

  emit(pos, vel, color, size, life) {
    const i = this.i++ % this.count, o = this.p[i];
    Object.assign(o, { x: pos[0], y: pos[1], z: pos[2], vx: vel[0], vy: vel[1], vz: vel[2], size, life, max: life, rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 16 });
    this.mesh.setColorAt(i, _c.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }
  burst(pos, n = 14, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (1.2 + Math.random() * 2.6) * power;
      this.emit(pos, [Math.cos(a) * v, (4 + Math.random() * 4) * power, Math.sin(a) * v], PRIMARIES[i % 4], 0.14 + Math.random() * 0.12, 1.1 + Math.random() * 0.6);
    }
  }
  /** Chalk ring: flat on the floor, or upright (facing +z) for sounds in the air. */
  ring(pos, size = 2, { flat = false, dur = 0.7 } = {}) {
    const r = this.rings[this.r++ % this.rings.length];
    r.m.position.set(...pos);
    r.m.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
    Object.assign(r, { t: 0, dur, size });
    r.m.visible = true;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.count; i++) {
      const o = this.p[i];
      if (o.life <= 0) continue;
      dirty = true;
      o.life -= dt;
      if (o.life <= 0) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); continue; }
      o.vy -= 17 * dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const lo = o.size * 0.4;
      if (o.y < lo) { o.y = lo; o.vy *= -0.35; o.vx *= 0.6; o.vz *= 0.6; o.spin *= 0.5; }
      o.rx += o.spin * dt; o.ry += o.spin * 0.7 * dt;
      const s = o.size * Math.min(1, (o.life / o.max) * 3);
      _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.rx, o.ry, 0)), _s.set(s, s, s));
      this.mesh.setMatrixAt(i, _m);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = dirty;
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt / r.dur;
      if (r.t >= 1) { r.m.visible = false; continue; }
      const k = 1 - (1 - r.t) * (1 - r.t);
      r.m.scale.setScalar(0.2 + k * r.size);
      r.m.material.opacity = 0.75 * (1 - r.t) * (1 - r.t);
    }
  }
  clear() {
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < this.count; i++) { this.p[i].life = 0; this.mesh.setMatrixAt(i, _m); }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) r.m.visible = false;
  }
}
const RING = new THREE.RingGeometry(0.46, 0.5, 48);
