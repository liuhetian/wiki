import * as THREE from 'three';
import { inkMaterial } from '../ink.js';

const N = 260;

/** Loose grains thrown up by the teeth: dots of pale and middle ink, one draw call. */
export class Grit {
  constructor(scene) {
    const g = new THREE.TetrahedronGeometry(1, 1);
    this.mesh = new THREE.InstancedMesh(g, inkMaterial({ main: 'ink = mix(.22, .72, fract(vSeed * 3.7)) - .12 * nl; wet = 0.;' }), N);
    this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.p = Array.from({ length: N }, () => ({ life: 0 }));
    this.i = 0; this.debt = 0; this.live = 0;
    this.M = new THREE.Matrix4();
    this.clear();
  }

  clear() { for (const o of this.p) o.life = 0; this.M.makeScale(0, 0, 0); for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, this.M); this.mesh.instanceMatrix.needsUpdate = true; this.live = 0; }

  emit(x, y, z, vx, vy, vz, s, life) { Object.assign(this.p[this.i++ % N], { x, y, z, vx, vy, vz, s, life, max: life }); }

  /** A row of grains along the head, when it comes down or goes up. */
  puff(rake, n, k) {
    const c = Math.cos(rake.th), s = Math.sin(rake.th);
    for (let i = 0; i < n; i++) {
      const l = (Math.random() * 2 - 1) * (rake.half + 0.1), f = 0.1 + Math.random() * 0.2;
      this.emit(rake.x + c * f - s * l, 0.05, rake.z + s * f + c * l, c * k * Math.random() - s * (Math.random() - 0.5), 1 + Math.random() * 1.5 * k, s * k * Math.random() + c * (Math.random() - 0.5), 0.014 + Math.random() * 0.022, 0.5 + Math.random() * 0.4);
    }
  }

  /** Grains thrown ahead by the levelling board. */
  board(x, v, dt) {
    for (let n = Math.random() < dt * 60 * v ? 5 : 0; n > 0; n--) {
      const z = (Math.random() - 0.5) * 17;
      this.emit(x + 0.8 + Math.random() * 0.5, 0.15, z, 8 + Math.random() * 6 * v, 0.8 + Math.random() * 1.8, (Math.random() - 0.5) * 1.5, 0.012 + Math.random() ** 2 * 0.034, 0.3 + Math.random() * 0.45);
    }
  }

  update(dt, rake, pull) {
    if (pull > 0.03) {
      const c = Math.cos(rake.th), s = Math.sin(rake.th);
      this.debt += dt * 85 * pull;
      while (this.debt > 1) {
        this.debt -= 1;
        // rolls off the front of the wave, mostly beside the teeth
        const l = (Math.random() * 2 - 1) * (rake.half + 0.15), f = 0.22 + Math.random() * 0.16, v = pull * 3.2;
        this.emit(rake.x + c * f - s * l, 0.08, rake.z + s * f + c * l, c * v * (0.5 + Math.random() * 0.6) - s * (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 1.5 * pull, s * v * (0.5 + Math.random() * 0.6) + c * (Math.random() - 0.5) * 1.4, 0.010 + Math.random() ** 2 * 0.026, 0.35 + Math.random() * 0.45);
      }
    }
    let live = 0;
    for (let i = 0; i < N; i++) {
      const o = this.p[i];
      if (o.life <= 0) continue;
      o.life -= dt; live++;
      o.vy -= 9 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.y < 0.02) { o.y = 0.02; o.vy *= -0.25; o.vx *= 0.5; o.vz *= 0.5; }
      const k = o.life <= 0 ? 0 : o.s * Math.min(1, (o.life / o.max) * 2.5);
      this.M.makeScale(k, k * 0.8, k).setPosition(o.x, o.y, o.z);
      this.mesh.setMatrixAt(i, this.M);
    }
    if (live || this.live) this.mesh.instanceMatrix.needsUpdate = true;
    this.live = live;
    this.mesh.visible = live > 0;
  }
}
