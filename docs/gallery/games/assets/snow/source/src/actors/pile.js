import * as THREE from 'three';
import { clamp, hash2, lerp, smoothstep, vnoise } from '../core/util.js';
import { bladeSweep } from '../world/terrain.js';
import { C } from '../core/palette.js';

const NX = 17, HALF = 3.5;
const V = [0, 0.09, 0.2, 0.33, 0.47, 0.61, 0.75, 0.88, 1]; // rows from the blade face forward
const PROF = [0.9, 1.0, 1.02, 0.97, 0.86, 0.7, 0.49, 0.25, 0]; // one full round belly
const BACK = 3; // rows that spill back over the blade's top edge, lip first
const NR = V.length + BACK;
export const EMPTY = 0.03; // what is left on the blade after a throw
const FOOT = 0.72; // where the belly meets the fresh snow
const CRUMBS = 22;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3();

/**
 * The heap in front of the blade, the one thing the player watches. A single swelling body: a
 * faceted height field in truck space, rebuilt every frame from fill 0..1 (a ripple of powder → a
 * belly taller than the cab), sag (slumps while standing still) and burst (tips over the two ends
 * of the blade). Broad folds travel from the blade forward, so the mass looks like it is rolling;
 * the crumbs at its foot are only garnish.
 */
export class Pile {
  constructor(parent, tipZ, bladeTop, material, crumbGeo, crumbMat) {
    this.tipZ = tipZ;
    this.bladeTop = bladeTop;
    const n = NX * NR;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new THREE.Color(C.snow);
    for (let i = 0; i < n; i++) { nor[i * 3 + 1] = 1; col.set([c.r, c.g, c.b], i * 3); }
    const idx = [];
    for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, e = a + NX, f = e + 1;
      if ((i + j) % 2) idx.push(a, e, b, b, e, f); else idx.push(a, e, f, a, f, b);
    }
    const g = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr);
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.crumbs = new THREE.InstancedMesh(crumbGeo, crumbMat, CRUMBS);
    for (const m of [this.mesh, this.crumbs]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; parent.add(m); }
    this.reset();
  }

  reset() { this.fill = 0; this.sag = 0; this.burst = 1; this.roll = 0; this.lean = this.leanV = 0; this.update(0, 0); }

  /** Start tipping over the ends: the body keeps its size for a moment and slides off sideways. */
  tip() { this.fill = EMPTY; this.burst = 0; }

  /** The mass lags behind the truck: leans back on the blade when it pulls away, surges on when it stops. */
  push(dt, accel) {
    this.leanV += (-accel * 1.1 - this.lean * 60 - this.leanV * 7) * dt;
    this.lean += this.leanV * dt;
  }

  /** What you see: during a throw the old body is still on its way out. */
  get body() { const u = clamp(1 - this.burst / 0.72); return lerp(this.fill, 1, u ** 2.1); } // gone almost at once: the lumps carry it now

  heightAt(x) {
    const k = this.body, ax = Math.abs(x) / HALF, b = this.burst;
    let h = lerp(1.12, 4.05, k ** 0.9) * (1 - this.sag * 0.24 * k);
    h *= 1 - lerp(0.05, 0.3, k) * ax * ax;
    if (b < 1) h *= 1 + Math.sin(b * Math.PI) * lerp(-0.42, 0.22, smoothstep(0.1, 0.8, ax)); // middle first
    return h;
  }
  get length() { const k = this.body; return lerp(0.85, 4.3, k ** 0.85) * (1 + this.sag * 0.14 * k); }

  update(dt, travelled) {
    this.roll += travelled;
    const k = this.body, L = this.length, P = this.attr.array;
    const widen = 1 + Math.sin(this.burst * Math.PI) * 0.34 + k * 0.06;
    const amp = 0.13 + 0.4 * k;
    for (let i = 0; i < NX; i++) {
      const x0 = -HALF + (2 * HALF * i) / (NX - 1);
      const ax = Math.abs(x0);
      const end = smoothstep(HALF + 0.01, HALF - 1.3, ax); // round shoulders
      const face = this.tipZ - bladeSweep(Math.min(ax, 3.05)) + 0.12;
      const H = lerp(0.9, this.heightAt(x0), 0.35 + 0.65 * end);
      const len = L * (0.45 + 0.55 * end) * (1 - 0.22 * (ax / HALF) ** 2);
      for (let r = 0; r < NR; r++) {
        const o = (r * NX + i) * 3;
        if (r < BACK) {
          // the back: hidden inside while the heap is low, slumps over the blade in broken slabs once it is taller
          const over = smoothstep(this.bladeTop * 0.95, this.bladeTop * 1.35, H), u = r / BACK;
          const a = hash2(i * 5 + r, 17) - 0.5, c = vnoise(x0 * 1.5 + r * 3.1, this.roll * 0.45 + 70) - 0.5;
          const lip = this.bladeTop - 0.15 + (H - this.bladeTop) * 0.22;
          P[o] = (x0 + a * 0.3) * widen;
          P[o + 1] = lerp(0.2, lerp(lip, FOOT + (H - FOOT) * PROF[0], u ** 0.8) + (a * 0.34 + c * 0.62) * (0.4 + u), over);
          P[o + 2] = face - lerp(-0.1, lerp(0.72, 0.1, u ** 1.5) + (a * 0.3 + c * 0.5), over);
          continue;
        }
        const v = V[r - BACK];
        // broad folds rolling forward, and a little unevenness per vertex
        const fold = vnoise(x0 * 0.62 + 20, v * 2.4 - this.roll * 0.62 + 900) - 0.5;
        const crust = vnoise(x0 * 1.7 + 60, v * 4.6 - this.roll * 1.05 + 400) - 0.5;
        const grit = hash2(i * 7 + r, 5) - 0.5;
        const loose = Math.sin(Math.min(1, v + 0.2) * Math.PI);
        P[o] = (x0 + (grit * 0.2 + crust * 0.25) * (ax < HALF ? 1 : 0.4)) * widen;
        P[o + 1] = FOOT + (H - FOOT) * PROF[r - BACK] + (fold * amp * 1.7 + crust * amp * 1.15 + grit * amp * 0.45) * (0.45 + 0.55 * loose) * (r === NR - 1 ? 0.2 : 1);
        P[o + 2] = face + v * len + (fold * 0.6 + crust * 0.5) * v * k + this.lean * Math.max(0, P[o + 1] - FOOT) * (0.35 + 0.65 * v);
      }
    }
    this.attr.needsUpdate = true;

    for (let i = 0; i < CRUMBS; i++) { // tumble down the front half and gather at the foot
      const x = (hash2(i, 3) * 2 - 1) * HALF * 0.92, ax = Math.abs(x);
      const u = (hash2(i, 8) + this.roll * (0.16 + 0.1 * hash2(i, 11))) % 1, v = 0.45 + 0.6 * u;
      const fr = clamp(v) * (V.length - 1);
      let j = 0; while (j < V.length - 2 && V[j + 1] < v) j++;
      const f = clamp((v - V[j]) / (V[j + 1] - V[j]));
      const end = smoothstep(HALF + 0.01, HALF - 1.3, ax);
      const H = lerp(0.9, this.heightAt(x), 0.35 + 0.65 * end);
      const s = (0.07 + 0.1 * k) * (0.6 + 0.8 * hash2(i, 21)) * smoothstep(0, 0.2, u) * smoothstep(1, 0.92, u) * (fr >= 0 ? 1 : 0);
      _p.set(x * widen, FOOT + (H - FOOT) * lerp(PROF[j], PROF[j + 1], f) + s * 0.6 + 0.05,
        this.tipZ - bladeSweep(Math.min(ax, 3.05)) + 0.12 + v * L * (0.45 + 0.55 * end) * (1 - 0.22 * (ax / HALF) ** 2));
      _a.set(1, hash2(i, 31) - 0.5, hash2(i, 41) - 0.5).normalize();
      this.crumbs.setMatrixAt(i, _m.compose(_p, _q.setFromAxisAngle(_a, this.roll * 2 + i), _s.setScalar(Math.max(0.001, s))));
    }
    this.crumbs.instanceMatrix.needsUpdate = true;
  }
}
