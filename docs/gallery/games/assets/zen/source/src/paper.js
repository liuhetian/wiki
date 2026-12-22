import * as THREE from 'three';
import { Rand } from './rand.js';

const N = 512;

/**
 * A repeating sheet of xuan paper, made once on the CPU.
 *   r  fibres: long soft hairs lying every way, felted together, a few dark ones among them
 *   g  clouds: how thick the pulp settled
 * Ink creeps along the first and pools a little by the second.
 */
export function paperTexture(seed = 9) {
  const R = new Rand(seed);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2100; i++) {
    const x = R.float(0, N), y = R.float(0, N), a = R.float(0, Math.PI * 2), rare = i % 60 === 0;
    const len = rare ? R.float(50, 110) : R.float(10, 46), bend = R.float(-0.45, 0.45) * len;
    const dx = Math.cos(a) * len * 0.5, dy = Math.sin(a) * len * 0.5, mx = -Math.sin(a) * bend, my = Math.cos(a) * bend;
    g.strokeStyle = `rgba(255,255,255,${rare ? R.float(0.25, 0.4) : R.float(0.05, 0.17)})`;
    g.lineWidth = rare ? R.float(0.8, 1.2) : R.float(0.7, 2.4);
    // drawn again across the seams, so the sheet repeats without one
    for (const ox of [0, x < 110 ? N : x > N - 110 ? -N : null]) for (const oy of [0, y < 110 ? N : y > N - 110 ? -N : null]) {
      if (ox === null || oy === null) continue;
      g.beginPath(); g.moveTo(x - dx + ox, y - dy + oy); g.quadraticCurveTo(x + mx + ox, y + my + oy, x + dx + ox, y + dy + oy); g.stroke();
    }
  }
  const px = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4);
  // pulp: periodic value noise
  const cloud = new Float32Array(N * N);
  for (const [cells, k] of [[5, 0.5], [11, 0.3], [27, 0.2]]) {
    const v = Array.from({ length: cells * cells }, () => R.next());
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / N) * cells, y = (j / N) * cells, a = Math.floor(x), b = Math.floor(y), s = x - a, t = y - b;
      const u = s * s * (3 - 2 * s), w = t * t * (3 - 2 * t), a1 = (a + 1) % cells, b1 = (b + 1) % cells;
      cloud[j * N + i] += k * ((v[b * cells + a] * (1 - u) + v[b * cells + a1] * u) * (1 - w) + (v[b1 * cells + a] * (1 - u) + v[b1 * cells + a1] * u) * w);
    }
  }
  let mean = 0;
  const fibre = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) mean += fibre[k] = px[k * 4] * 0.85 + cloud[k] * 60;
  mean /= N * N;
  for (let k = 0; k < N * N; k++) {
    out[k * 4] = Math.max(0, Math.min(255, fibre[k] - mean + 97)); // averages 0.38: the sheet keeps its colour
    out[k * 4 + 1] = cloud[k] * 255;
    out[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
