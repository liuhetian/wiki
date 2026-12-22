import * as THREE from 'three';
import { C } from '../core/palette.js';
import { patch } from '../core/materials.js';
import { clamp, hash2, lerp, smoothstep, vnoise } from '../core/util.js';
import { Builder } from '../core/geo.js';
import { hillside } from './terrain.js';

const CELL = 19;
const NX = 33, NZ = 37;
const TREES = 900, LIGHTS = 46;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

/**
 * The land beyond the chunks: the mountain going on up one side, the valley with its frozen river
 * and the opposite slope on the other. One coarse world-space grid that snaps along with the
 * truck, so its vertices never swim. Near the road it dives under the detailed terrain.
 */
export class FarLand {
  constructor(scene, detail = 1) {
    this.detail = detail;
    const n = NX * NZ;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) nor[i * 3 + 1] = 1;
    const idx = [];
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, e = a + NX, f = e + 1; if ((i + j) % 2) idx.push(a, e, b, b, e, f); else idx.push(a, e, f, a, f, b); }
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', this.col);
    g.setIndex(idx);
    const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { key: 'far' });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // clumps of three plain firs, instanced
    const b = new Builder({ vary: 0.1 });
    for (const [x, z, h] of [[0, 0, 5.4], [2.6, 1.3, 4.2], [-1.5, 2.5, 4.7]]) {
      for (const [k, y] of [[1, 0.2], [0.72, 0.5]]) {
        b.cone(h * 0.3 * k, h * 0.42, 5, C.pineLight, { pos: [x, h * (y + 0.1), z], open: true });
        b.cone(h * 0.15 * k, h * 0.26, 5, C.snow, { pos: [x + h * 0.045 * k, h * (y + 0.175), z - h * 0.03 * k], open: true }); // windward side only
      }
    }
    this.trees = new THREE.InstancedMesh(b.build(), mat, TREES);
    this.trees.frustumCulled = false;
    scene.add(this.trees);

    // a few lit windows across the valley
    const lg = new THREE.BufferGeometry();
    this.lp = new THREE.BufferAttribute(new Float32Array(LIGHTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    lg.setAttribute('position', this.lp);
    this.lights = new THREE.Points(lg, new THREE.PointsMaterial({ color: new THREE.Color(1.5, 0.86, 0.22), size: 2.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
    this.lights.frustumCulled = false;
    scene.add(this.lights);
    this.key = null;
  }

  /** Height above the road for land at lateral distance D (signed, + uphill). */
  profile(s, d, x, z) {
    const ad = Math.abs(d);
    const rough = (vnoise(x * 0.021 + 40, z * 0.021 + 9) - 0.5) * 2;
    let h = hillside(s, Math.sign(d) * Math.min(ad, 78));
    if (d > 0) h += Math.max(0, ad - 78) * 0.34 + rough * clamp((ad - 50) / 60) * 13;
    else {
      const floor = -34;
      h = lerp(h - Math.max(0, ad - 78) * 0.3, floor + rough * 2.5, smoothstep(78, 150, ad));
      h += Math.max(0, ad - 205) * 0.42 + rough * smoothstep(190, 260, ad) * 16; // the other side
      if (ad > 160 && ad < 192) h = floor - 2.2; // river bed
    }
    return h;
  }

  update(world, s) {
    const { path } = world;
    const f = path.frame(s);
    const gx = Math.round(f.x / CELL), gz = Math.round(f.z / CELL);
    const key = `${gx}:${gz}`;
    if (key === this.key) return;
    this.key = key;
    // coarse samples of the road to measure distance against
    const S = [], step = 8;
    for (let a = Math.max(path.minS, s - 250); a < Math.min(path.maxS - 1, s + 300); a += step) { const q = path.frame(a, {}); S.push([a, q.x, q.z, q.nx, q.nz, q.y, q.tx, q.tz]); }
    const P = this.pos.array, K = this.col.array;
    const snow = new THREE.Color(C.snow), shade = new THREE.Color(C.snowShade), ice = new THREE.Color(0x7fa6dc);
    let tn = 0, ln = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const ix = gx + i - (NX >> 1), iz = gz + j - (NZ >> 1);
      const x = (ix + (hash2(ix, iz) - 0.5) * 0.6) * CELL, z = (iz + (hash2(iz + 91, ix) - 0.5) * 0.6) * CELL;
      let best = S[0], bd = Infinity;
      for (const q of S) { const dd = (q[1] - x) ** 2 + (q[2] - z) ** 2; if (dd < bd) { bd = dd; best = q; } }
      const dist = Math.sqrt(bd), side = (x - best[1]) * best[3] + (z - best[2]) * best[4] >= 0 ? 1 : -1;
      const sunk = lerp(7, 0.9, smoothstep(34, 50, dist)); // hide under the detailed terrain
      const y = best[5] + this.profile(best[0], side * dist, x, z) - sunk;
      const v = (j * NX + i) * 3;
      P[v] = x; P[v + 1] = y; P[v + 2] = z;
      const river = side < 0 && dist > 158 && dist < 194;
      const c = river ? ice : hash2(ix, iz + 7) > 0.5 ? snow : shade;
      K[v] = c.r; K[v + 1] = c.g; K[v + 2] = c.b;
      if (river) continue;
      const wood = vnoise(x * 0.013 + 7, z * 0.013 + 3);
      for (let k = 0; k < 3; k++) {
        if (tn >= TREES || dist < 66 || hash2(ix * 3 + k, iz * 5) > (wood * 1.25 - 0.18) * this.detail) continue;
        const a = hash2(ix + k, iz + 31) * 6.28, r = hash2(ix + 17, iz + k) * CELL * 0.5;
        const sc = 0.95 + hash2(ix, iz + k * 9) * 0.6;
        this.trees.setMatrixAt(tn++, _m.compose(_p.set(x + Math.cos(a) * r, y - 1.3, z + Math.sin(a) * r), _q.setFromAxisAngle(_up, a), _s.set(sc, sc, sc)));
      }
      if (side < 0 && dist > 196 && dist < 300 && ln < LIGHTS && hash2(ix + 5, iz * 3) > 0.8) this.lp.setXYZ(ln++, x, y + 2, z);
    }
    this.trees.count = tn;
    this.trees.instanceMatrix.needsUpdate = true;
    this.lights.geometry.setDrawRange(0, ln);
    this.pos.needsUpdate = this.col.needsUpdate = this.lp.needsUpdate = true;
  }
}
