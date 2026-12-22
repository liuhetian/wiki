import * as THREE from 'three';
import { mulberry32 } from './rand.js';

/** Periodic value-noise lattice, so everything built on it tiles. */
function lattice(period, rnd) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y) => { // x, y in lattice units
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = ((xi % period) + period) % period, b = ((yi % period) + period) % period;
    const a1 = (a + 1) % period, b1 = ((b + 1) % period) * period, b0 = b * period;
    return (g[b0 + a] * (1 - fx) + g[b0 + a1] * fx) * (1 - fy) + (g[b1 + a] * (1 - fx) + g[b1 + a1] * fx) * fy;
  };
}

function fbmLayer(size, base, octaves, rnd) {
  const out = new Float32Array(size * size);
  let amp = 0.5;
  for (let o = 0, p = base; o < octaves; o++, p *= 2, amp *= 0.5) {
    const n = lattice(p, rnd);
    for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k++) out[k] += amp * n((x / size) * p, (y / size) * p);
  }
  // stretch to 0..1 so thresholds behave the same for every layer
  let lo = 1e9, hi = -1e9;
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

/** Distance to the nearest cell border of a tiling Voronoi: dried-mud cracks. */
function crackLayer(size, cells, rnd) {
  const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) { px[i] = rnd(); py[i] = rnd(); }
  const out = new Float32Array(size * size);
  for (let y = 0, k = 0; y < size; y++) {
    for (let x = 0; x < size; x++, k++) {
      const u = (x / size) * cells, v = (y / size) * cells;
      const cu = Math.floor(u), cv = Math.floor(v);
      let d1 = 9, d2 = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const a = (cu + i + cells) % cells, b = (cv + j + cells) % cells, q = b * cells + a;
        const d = Math.hypot(cu + i + px[q] - u, cv + j + py[q] - v);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      out[k] = Math.min(1, (d2 - d1) * 1.8);
    }
  }
  return out;
}

export const NOISE_SIZE = 512;
let cache = null;
/** Float layers (0..1) shared by the CPU dirt simulation and the shaders. */
export function noiseLayers() {
  if (cache) return cache;
  const rnd = mulberry32(90210), n = NOISE_SIZE;
  cache = { size: n, low: fbmLayer(n, 4, 5, rnd), mid: fbmLayer(n, 16, 4, rnd), fine: fbmLayer(n, 64, 3, rnd), crack: crackLayer(n, 13, rnd) };
  return cache;
}

/** One tiling RGBA texture: R soft blobs, G mid detail, B grain, A crack distance. */
export function createNoiseTexture() {
  const l = noiseLayers(), n = l.size, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    d[i * 4] = l.low[i] * 255; d[i * 4 + 1] = l.mid[i] * 255; d[i * 4 + 2] = l.fine[i] * 255; d[i * 4 + 3] = l.crack[i] * 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}

/** Nearest sample of a layer at lattice coordinates u, v in texture repeats. */
export function sampleLayer(layer, u, v) {
  const n = NOISE_SIZE;
  const x = Math.floor((u - Math.floor(u)) * n) & (n - 1), y = Math.floor((v - Math.floor(v)) * n) & (n - 1);
  return layer[y * n + x];
}
