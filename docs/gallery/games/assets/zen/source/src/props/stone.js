import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rand } from '../rand.js';
import { inkMaterial, outlineMaterial, shadowMaterial } from '../ink.js';

// welding a sphere is slow, so every stone starts from the same one
const balls = {};
function ball(detail) {
  if (!balls[detail]) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    balls[detail] = mergeVertices(g, 1e-4);
    g.dispose();
  }
  return balls[detail];
}

/**
 * A standing stone: the intersection of a few random half spaces, edges rounded, then roughened.
 * size = [half width, height above ground, half depth]. Origin on the ground.
 */
export function stoneGeometry(seed, size, { lean = 0, detail = 26, top = 0.75 } = {}) {
  const R = new Rand(seed);
  const g = ball(detail).clone();
  const planes = [];
  // a ring of steep faces, a slanted top, a few random chips
  const n = R.int(5, 7), a0 = R.float(0, 6.28);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + R.float(-0.28, 0.28)) / n) * Math.PI * 2;
    const up = R.float(-0.05, 0.42);
    planes.push([new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize(), R.float(0.66, 0.86)]);
  }
  const ta = R.float(0, 6.28);
  planes.push([new THREE.Vector3(Math.cos(ta) * 0.45, 1, Math.sin(ta) * 0.45).normalize(), top]);
  for (let i = 0; i < 6; i++) {
    planes.push([new THREE.Vector3(R.float(-1, 1), R.float(-0.1, 0.9), R.float(-1, 1)).normalize(), R.float(0.78, 0.96)]);
  }
  const nz = noise3(seed);
  const pos = g.attributes.position;
  const d = new THREE.Vector3();
  const K = 26; // rounding of the edges: larger is sharper
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    let s = Math.exp(-K);
    for (const [nrm, h] of planes) {
      const c = nrm.dot(d);
      if (c > 0.08) s += Math.exp(-K * Math.min(h / c, 1.4));
    }
    let r = -Math.log(s) / K;
    // ledges and cracks running across the faces
    const q = nz(d.x * 2.2 + 3, d.y * 4.6, d.z * 2.2);
    const q2 = nz(d.x * 6 + 9, d.y * 9, d.z * 6);
    r *= 1 + (q - 0.5) * 0.16 + (q2 - 0.5) * 0.06 - Math.max(0, 0.09 - Math.abs(q - 0.5)) * 0.5;
    d.multiplyScalar(r);
    const y = d.y;
    pos.setXYZ(i, d.x * size[0] * (1 - y * 0.12) + y * lean, y < 0 ? y * 0.6 : y * size[1] * 1.25, d.z * size[2] * (1 - y * 0.12));
  }
  g.translate(0, -0.05, 0);
  g.computeVertexNormals();
  return g;
}

function noise3(seed) {
  const h = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ (seed * 97)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const u = (t) => t * t * (3 - 2 * t), l = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = u(x - i), b = u(y - j), c = u(z - k);
    return l(l(l(h(i, j, k), h(i + 1, j, k), a), l(h(i, j + 1, k), h(i + 1, j + 1, k), a), b),
      l(l(h(i, j, k + 1), h(i + 1, j, k + 1), a), l(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), a), b), c);
  };
}

/**
 * Three tones and a dry brush. The light face is bare paper, the shadow face dense ink, a band of
 * middle ink between; where they meet, the bristles split and leave flecks of white.
 */
export const stoneMaterial = () => inkMaterial({
  transparent: true, // only where it would hide the rake
  main: /* glsl */ `
    // brush strokes run down the faces and lean a little with them
    vec3 q = vW; q.xz += vec2(q.y * .35, -q.y * .18);
    // the flecks of the dry brush keep a size of two or three pixels at any distance: finer ones would
    // only sparkle, so the noise drops to a coarser octave
    float lod = max(log2(length(fwidth(vW)) * 34. / .75), 0.), li = floor(lod);
    vec3 hair = vec3(q.x * 34., q.y * 4.5, q.z * 34.) * exp2(-li);
    float fine = mix(vnoise3(hair), vnoise3(hair * .5 + 3.7), lod - li);
    float streak = vnoise3(vec3(q.x * 5.5, q.y * 1.1, q.z * 5.5)) * .6 + vnoise3(vec3(q.x * 15., q.y * 2.2, q.z * 15.)) * .4;
    float body = fbm3(q * .9 + 4.);
    float v = nl * .5 + .5 + (streak - .5) * .20 + (body - .5) * .22;
    float dry = (fine * .65 + streak * .35 - .5);

    float white = ss(-.03, .03, v - .66 - dry * .34);
    float dense = 1. - ss(-.03, .03, v - .40 - dry * .22);
    ink = mix(.65, .0, white);
    ink = mix(ink, .985, dense);
    // the texture strokes: a few thin dark lines on the light face, following the cracks
    float crack = 1. - ss(.015, .05, abs(fbm3(vec3(q.x * 1.5, q.y * .75, q.z * 1.5) + 11.) - .5));
    ink = max(ink, crack * step(.38, fine) * .72 * step(.5, v));
    // the foot thins out into the sand
    ink *= mix(.82, 1., smoothstep(0., .35, vW.y + dry * .3));
    wet = .75 * step(.3, ink);
    a = 1. - .88 * hides();
  `,
});

// shared by every stone of every garden: a reset must not build shaders again
let paint = null;

export class Stone {
  constructor({ seed, x, z, rot = 0, size, lean = 0, top, detail }) {
    this.x = x; this.z = z; this.size = size;
    const g = stoneGeometry(seed, size, { lean, top, detail });
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    this.group.rotation.y = rot;
    paint ??= [stoneMaterial(), outlineMaterial({ width: 0.055, ink: 0.97, wobble: 0.75, transparent: true }), shadowMaterial({ ink: 0.2 })];
    const body = new THREE.Mesh(g, paint[0]);
    const line = new THREE.Mesh(g, paint[1]);
    const shade = new THREE.Mesh(g, paint[2]);
    shade.renderOrder = -4; body.renderOrder = 1; line.renderOrder = 2; // after the rake, so it can show through
    shade.frustumCulled = false;
    this.group.add(body, line, shade);
    this.geometry = g;
    this.contour = this._contour();
  }

  /** Footprint radius at ground level as a function of the world angle. */
  _contour() {
    const N = 96, r = new Float32Array(N), v = new THREE.Vector3(), p = this.geometry.attributes.position;
    this.group.updateMatrixWorld(true);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y < -0.02 || v.y > 0.5) continue;
      v.applyMatrix4(this.group.matrixWorld);
      const dx = v.x - this.x, dz = v.z - this.z;
      const k = Math.round((Math.atan2(dz, dx) / (Math.PI * 2)) * N + N) % N;
      r[k] = Math.max(r[k], Math.hypot(dx, dz));
    }
    // fill gaps and round it off a little
    for (let pass = 0; pass < 4; pass++) {
      const c = r.slice();
      for (let k = 0; k < N; k++) {
        const a = c[(k + N - 1) % N], b = c[k], d = c[(k + 1) % N];
        r[k] = b === 0 ? Math.max(a, d) : Math.max(b * 0.985, a * 0.25 + b * 0.5 + d * 0.25);
      }
    }
    return r;
  }

  dispose() { this.geometry.dispose(); }
}
