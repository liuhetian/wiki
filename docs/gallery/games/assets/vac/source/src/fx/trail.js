import * as THREE from 'three';
import { shared } from './light.js';
import { NO_REFLECT } from './reflect.js';

const N = 900; // points kept; at one per 0.24 units that is more than LIFE seconds of driving
const STEP = 0.24;
const LIFE = 17;

/** Light painting: the path of the robot glows on the floor and fades after a quarter minute. */
export class Trail {
  constructor(scene, width = 0.8) {
    this.width = width;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.inf = new THREE.BufferAttribute(new Float32Array(N * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage); // side, birth
    this.col = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aInf', this.inf); g.setAttribute('aCol', this.col);
    const idx = [];
    for (let i = 0; i < N; i++) { const a = i * 2, b = ((i + 1) % N) * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uGain: { value: 1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aInf; attribute vec3 aCol; uniform float uTime; varying float vS, vA; varying vec3 vC;
        void main() {
          float age = (uTime - aInf.y) / ${LIFE.toFixed(1)};
          vA = aInf.y < 0.0 ? 0.0 : max(0.0, 1.0 - age);
          vS = aInf.x; vC = aCol;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGain; varying float vS, vA; varying vec3 vC;
        void main() {
          float d = abs(vS);
          float soft = exp(-d * d * 5.5) - 0.004;
          float core = exp(-d * d * 70.0);
          float a = pow(max(vA, 0.0), 1.25) * 0.72 + 0.28 * pow(max(vA, 0.0), 8.0);
          gl_FragColor = vec4(vC * max(soft * 0.17 + core * 0.4, 0.0) * a * uGain, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.position.y = 0.015;
    this.mesh.layers.set(NO_REFLECT);
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.clear();
  }

  clear() {
    this.head = 0; this.last = null; this.px = this.pz = null;
    this.inf.array.fill(-1);
    this.pos.array.fill(0);
    for (const a of [this.pos, this.inf, this.col]) { a.clearUpdateRanges(); a.needsUpdate = true; }
    this.lo = 0; this.hi = -1;
  }

  put(i, x, z, nx, nz, birth, c) {
    const w = this.width;
    this.pos.array.set([x + nx * w, 0, z + nz * w, x - nx * w, 0, z - nz * w], i * 6);
    this.inf.array.set([1, birth, -1, birth], i * 4);
    this.col.array.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    this.touched = (this.touched ?? new Set()).add(i);
  }

  /**
   * Feed the current position every step. The light follows a little behind (hidden under the
   * robot), which rounds off the corners of bounces and turns on the spot.
   */
  update(rx, rz, c, dt) {
    const t = shared.uTime.value, k = 1 - Math.exp(-dt * 10);
    this.px = this.px === null ? rx : this.px + (rx - this.px) * k;
    this.pz = this.pz === null ? rz : this.pz + (rz - this.pz) * k;
    const x = this.px, z = this.pz;
    if (!this.last) { this.last = { x, z, nx: 1, nz: 0 }; this.put(this.head, x, z, 1, 0, -1, c); return; }
    const dx = x - this.last.x, dz = z - this.last.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) return;
    let nx = -dz / d, nz = dx / d;
    if (d < STEP * 0.6) { nx = this.last.nx; nz = this.last.nz; } // too short to have a direction yet
    // ease the cross direction along, so sharp turns fold softly instead of fanning out
    if (nx * this.last.nx + nz * this.last.nz < 0) { nx = -nx; nz = -nz; }
    nx = nx * 0.45 + this.last.nx * 0.55; nz = nz * 0.45 + this.last.nz * 0.55;
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    this.put((this.head + 1) % N, x, z, nx, nz, t, c);
    this.put((this.head + 2) % N, x, z, nx, nz, -1, c);
    if (d >= STEP) { this.head = (this.head + 1) % N; this.last = { x, z, nx, nz }; }
  }

  upload() {
    if (!this.touched?.size) return;
    let lo = Infinity, hi = -1;
    for (const i of this.touched) { lo = Math.min(lo, i); hi = Math.max(hi, i); }
    for (const [a, k] of [[this.pos, 6], [this.inf, 4], [this.col, 6]]) {
      a.clearUpdateRanges();
      a.addUpdateRange(lo * k, (hi - lo + 1) * k); // one piece, also when the ring buffer wraps
      a.needsUpdate = true;
    }
    this.touched.clear();
  }
}
