import * as THREE from 'three';

const _v = new THREE.Vector3();

/**
 * Plastic laid over an object, as geometry: rasterise the object to a height map, stretch a taut skin
 * over it with a limited slope (so every bubble stays visible from above), then relax a cloth grid on
 * that skin so spacing along the surface stays even.
 */
export class Drape {
  /**
   * @param objects  Object3D[] in the wrap's local space (world matrices up to date, wrap at origin)
   * @param w,d      sheet size in cm
   * @param slope    steepest rise over run of the skin
   */
  constructor({ objects, w, d, slope = 0.95, gap = 0.46, cell = 0.25, rand }) {
    this.w = w; this.d = d; this.cell = cell;
    this.gw = w + 6; this.gd = d + 6;
    this.nx = Math.round(this.gw / cell) + 1; this.nz = Math.round(this.gd / cell) + 1;
    const n = this.nx * this.nz;
    const solid = new Float32Array(n);
    for (const o of objects) o.traverse((m) => { if (m.isMesh && !m.userData.noDrape) this._raster(m, solid); });
    // widen every peak by two cells so later smoothing cannot let a rim poke through
    const fat = new Float32Array(n);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      let v = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < this.nx && z < this.nz && a * a + b * b < 6) v = Math.max(v, solid[z * this.nx + x]); }
      fat[j * this.nx + i] = v;
    }
    const h = Float32Array.from(fat, (v) => v + gap);
    for (let pass = 0; pass < 3; pass++) {
      this._cone(h, slope);
      for (let i = 0; i < (pass < 2 ? 5 : 3); i++) this._blur(h);
      if (pass < 2) for (let i = 0; i < n; i++) h[i] = Math.max(h[i], fat[i] + gap);
    }
    // slack: soft radial tension folds where the film comes down from the object
    const seed = this.phase = rand.float(0, 50);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const k = j * this.nx + i, lift = h[k] - solid[k];
      if (lift < 0.3) continue;
      const x = i * cell - this.gw / 2, z = j * cell - this.gd / 2, a = Math.atan2(z, x);
      const f = Math.sin(a * 7 + seed) * 0.5 + Math.sin(a * 12 - seed * 1.7 + Math.hypot(x, z) * 0.25) * 0.35;
      h[k] += f * Math.min(lift, 2) * 0.12;
    }
    this._blur(h);
    this.h = h; this.solid = solid;
  }

  _raster(m, H) {
    const g = m.geometry, p = g.attributes.position, idx = g.index;
    const count = idx ? idx.count : p.count;
    const c = this.cell, ox = this.gw / 2, oz = this.gd / 2;
    const P = new Float32Array(p.count * 3);
    const inst = m.isInstancedMesh ? m.count : 1, im = new THREE.Matrix4(), full = new THREE.Matrix4();
    for (let q = 0; q < inst; q++) {
      full.copy(m.matrixWorld);
      if (m.isInstancedMesh) { m.getMatrixAt(q, im); full.multiply(im); }
      for (let i = 0; i < p.count; i++) {
        _v.fromBufferAttribute(p, i).applyMatrix4(full);
        P[i * 3] = (_v.x + ox) / c; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = (_v.z + oz) / c;
      }
      for (let t = 0; t < count; t += 3) {
        const a = (idx ? idx.getX(t) : t) * 3, b = (idx ? idx.getX(t + 1) : t + 1) * 3, d = (idx ? idx.getX(t + 2) : t + 2) * 3;
        const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], dx = P[d], dz = P[d + 2];
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, dx))), x1 = Math.min(this.nx - 1, Math.ceil(Math.max(ax, bx, dx)));
        const z0 = Math.max(0, Math.floor(Math.min(az, bz, dz))), z1 = Math.min(this.nz - 1, Math.ceil(Math.max(az, bz, dz)));
        const top = Math.max(P[a + 1], P[b + 1], P[d + 1]);
        if (top <= 0) continue;
        const den = (bz - dz) * (ax - dx) + (dx - bx) * (az - dz);
        const small = x1 - x0 <= 1 && z1 - z0 <= 1;
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          let y = top;
          if (!small) {
            if (Math.abs(den) < 1e-9) continue;
            const l1 = ((bz - dz) * (x - dx) + (dx - bx) * (z - dz)) / den, l2 = ((dz - az) * (x - dx) + (ax - dx) * (z - dz)) / den, l3 = 1 - l1 - l2;
            if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
            y = l1 * P[a + 1] + l2 * P[b + 1] + l3 * P[d + 1];
          }
          const k = z * this.nx + x;
          if (y > H[k]) H[k] = y;
        }
      }
    }
  }

  /** h = max over neighbours of h - slope * distance (two-sweep, 16 directions). */
  _cone(h, s) {
    const { nx, nz, cell } = this;
    const N = [[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-2, -1, Math.sqrt(5)], [2, -1, Math.sqrt(5)], [-1, -2, Math.sqrt(5)], [1, -2, Math.sqrt(5)]];
    for (let rep = 0; rep < 2; rep++) for (const dir of [1, -1]) {
      for (let jj = 0; jj < nz; jj++) for (let ii = 0; ii < nx; ii++) {
        const j = dir > 0 ? jj : nz - 1 - jj, i = dir > 0 ? ii : nx - 1 - ii, k = j * nx + i;
        let v = h[k];
        for (const [dx, dz, l] of N) {
          const x = i + dx * dir, z = j + dz * dir;
          if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
          const c = h[z * nx + x] - s * l * cell;
          if (c > v) v = c;
        }
        h[k] = v;
      }
    }
  }

  _blur(h) {
    const { nx, nz } = this, t = new Float32Array(h.length);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * nx;
      t[a + i] = (h[a + Math.max(0, i - 2)] + 2 * h[a + Math.max(0, i - 1)] + 2 * h[a + i] + 2 * h[a + Math.min(nx - 1, i + 1)] + h[a + Math.min(nx - 1, i + 2)]) / 8;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const f = (q) => t[Math.min(nz - 1, Math.max(0, q)) * nx + i];
      h[j * nx + i] = (f(j - 2) + 2 * f(j - 1) + 2 * f(j) + 2 * f(j + 1) + f(j + 2)) / 8;
    }
  }

  height(x, z) {
    const { nx, nz, cell } = this;
    const fx = Math.min(nx - 1.001, Math.max(0, (x + this.gw / 2) / cell)), fz = Math.min(nz - 1.001, Math.max(0, (z + this.gd / 2) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i, h = this.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + nx] * (1 - u) + h[k + nx + 1] * u) * v;
  }

  /** Cloth grid relaxed on the skin. Returns { nu, nv, pos, nor } with uv (0..1) implied by the grid. */
  relax(nu, nv, iterations = 90) {
    const { w, d } = this, n = nu * nv, P = new Float32Array(n * 3);
    const rx = w / (nu - 1), rz = d / (nv - 1), rd = Math.hypot(rx, rz);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = (j * nu + i) * 3;
      P[k] = i * rx - w / 2; P[k + 2] = j * rz - d / 2; P[k + 1] = this.height(P[k], P[k + 2]);
    }
    const solve = (a, b, rest, k) => {
      a *= 3; b *= 3;
      const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = k * (l - rest) / l;
      P[a] += dx * f; P[a + 2] += dz * f; P[b] -= dx * f; P[b + 2] -= dz * f;
    };
    for (let it = 0; it < iterations; it++) {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const k = j * nu + i;
        if (i + 1 < nu) solve(k, k + 1, rx, 0.45);
        if (j + 1 < nv) solve(k, k + nu, rz, 0.45);
        if (i + 1 < nu && j + 1 < nv) { solve(k, k + nu + 1, rd, 0.2); solve(k + 1, k + nu, rd, 0.2); }
      }
      for (let k = 0; k < n; k++) P[k * 3 + 1] = this.height(P[k * 3], P[k * 3 + 2]);
    }
    // a cut sheet never lies quite flat: corners lift, long edges ripple
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = (j * nu + i) * 3, u = i / (nu - 1), v = j / (nv - 1), x = u * w, z = v * d;
      const ex = Math.min(x, w - x), ez = Math.min(z, d - z), c = Math.max(0, 1 - Math.hypot(ex, ez) / 5.2), s = (u > 0.5 ? 1.7 : 0.4) + (v > 0.5 ? 0.9 : 2.3);
      const edge = Math.max(0, 1 - Math.min(ex, ez) / 1.7);
      P[k + 1] += c * c * (0.75 + 0.55 * Math.sin(s * 3.1 + this.phase)) + edge * edge * 0.16 * (1 + Math.sin((ex < ez ? z : x) * 0.9 + s + this.phase));
    }
    const N = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3();
    const at = (i, j, o) => { const k = (Math.min(nv - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))) * 3; return o.set(P[k], P[k + 1], P[k + 2]); };
    const t = new THREE.Vector3();
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      at(i + 1, j, a).sub(at(i - 1, j, t)); at(i, j + 1, b).sub(at(i, j - 1, t));
      b.cross(a).normalize().toArray(N, (j * nu + i) * 3);
    }
    return { nu, nv, pos: P, nor: N };
  }
}
