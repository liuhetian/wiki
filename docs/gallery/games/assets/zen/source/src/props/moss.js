import * as THREE from 'three';
import { Rand } from '../rand.js';
import { inkMaterial } from '../ink.js';

// shared by all moss, see stone.js
let paint = null;
function paints() {
  const mat = inkMaterial({
    transparent: true, depthWrite: false,
    main: /* glsl */ `
      float t = vUv.x;
      float n = fbm(vW.xz * 1.6 + 2.), m = fbm(vW.xz * 5.);
      float rimAt = t + (n - .5) * .34;
      a = 1. - smoothstep(.90, 1.0, rimAt);
      float rim = smoothstep(.62, .92, rimAt);
      ink = .25 + .16 * n + .13 * rim - .10 * smoothstep(.4, .75, m);
      ink += (.5 - nl * .5) * .14;
      wet = 1.;`,
  });
  // flat dabs of wet ink, no modelling: shading would turn them into pebbles
  const dm = inkMaterial({ main: 'float k = fract(vSeed * 7.3); ink = mix(.40, .96, k * k) - .10 * vnoise(vW.xz * 40.); wet = 1.;' });
  const tm = inkMaterial({ side: THREE.DoubleSide, vMain: 'p.xz += vec2(sin(uTime * 1.1 + p.x * 5.), cos(uTime * .8 + p.z * 5.)) * .03 * p.y;', main: 'ink = .92 - .5 * clamp(vP.y * 1.6, 0., 1.) * vnoise(vP.xz * 9.); wet = .6;' });
  return { mat, dm, tm };
}

/**
 * Moss around a foot: a low mound painted as one wet wash — darker rim where the water stopped,
 * mottled inside — with brush-tip dots scattered over it.
 *   inner(a), outer radii by angle come from the stone's contour (Float32Array, same indexing).
 */
export class Moss {
  constructor({ x, z, contour, width = 0.7, seed = 1, height = 0.22, dots = 760 }) {
    const { mat, dm, tm } = paint ??= paints();
    const R = new Rand(seed), N = contour.length;
    const p1 = R.float(0, 6), p2 = R.float(0, 6), p3 = R.float(0, 6);
    this.contour = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      this.contour[i] = contour[i] + width * (0.9 + 0.38 * Math.sin(a * 2 + p1) + 0.2 * Math.sin(a * 3 + p2) + 0.1 * Math.sin(a * 5 + p3));
    }
    const rings = 14, pos = [], uv = [], idx = [];
    for (let k = 0; k <= rings; k++) for (let i = 0; i < N; i++) {
      const t = k / rings, a = (i / N) * Math.PI * 2, r = this.contour[i] * t;
      const h = height * (1 - t ** 3) + 0.012;
      pos.push(Math.cos(a) * r, h, Math.sin(a) * r); uv.push(t, i / N);
      if (k < rings) { const j = (i + 1) % N, A = k * N + i, B = k * N + j, C = A + N, D = B + N; idx.push(A, B, C, B, D, C); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    const mound = new THREE.Mesh(g, mat);
    mound.renderOrder = -3;
    this.group.add(mound);

    // moss dots: one press of the brush tip each, crowded where the stone meets the moss and at the rim
    const dg = new THREE.IcosahedronGeometry(1, 1);
    const inst = new THREE.InstancedMesh(dg, dm, dots);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
    // clumps, not an even sprinkle
    const clumps = Array.from({ length: 15 }, (_, i) => [R.float(0, N), i % 3 ? R.float(0.5, 1) : R.float(0, 0.25), R.float(2, 8)]);
    for (let i = 0; i < dots; i++) {
      const c = R.pick(clumps);
      const ia = (Math.round(c[0] + (R.float(-1, 1) + R.float(-1, 1)) * 0.6 * c[2]) + N * 3) % N;
      const inner = contour[ia] * 0.94, outer = this.contour[ia] * 0.98;
      const r = inner + (outer - inner) * Math.min(1, Math.max(0, c[1] + R.float(-0.3, 0.3)));
      const a = (ia / N) * Math.PI * 2 + R.float(-0.035, 0.035), t = r / this.contour[ia];
      const s = 0.016 + 0.034 * R.next() ** 2;
      P.set(Math.cos(a) * r, height * (1 - t ** 3) + s * 0.3, Math.sin(a) * r);
      Q.setFromEuler(E.set(R.float(-0.2, 0.2), R.float(0, 6.28), R.float(-0.2, 0.2)));
      S.set(s * R.float(1.2, 2.6), s * 0.45, s * R.float(0.7, 1.1));
      inst.setMatrixAt(i, M.compose(P, Q, S));
    }
    inst.frustumCulled = false;
    this.group.add(inst);
    this.inst = inst;

    // a few tufts of sedge leaning out of the rim
    const blades = [], bi = [];
    const tufts = R.int(4, 6);
    for (let k = 0; k < tufts; k++) {
      const ia = Math.floor(R.float(0, N)), a = (ia / N) * Math.PI * 2, r = this.contour[ia] * R.float(0.82, 0.96);
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, n = R.int(5, 9);
      for (let b = 0; b < n; b++) {
        const d = a + R.float(-1.3, 1.3), L = R.float(0.22, 0.5), H = R.float(0.22, 0.5), w = 0.013, sx = -Math.sin(d) * w, sz = Math.cos(d) * w, o = blades.length / 3;
        for (let s = 0; s <= 4; s++) {
          const t = s / 4, f = L * t * t * 0.8 + L * 0.2 * t, y = 0.03 + H * (t * 1.5 - t * t * 0.8), q = 1 - t * 0.92;
          blades.push(cx + Math.cos(d) * f + sx * q, y, cz + Math.sin(d) * f + sz * q, cx + Math.cos(d) * f - sx * q, y, cz + Math.sin(d) * f - sz * q);
          if (s < 4) bi.push(o + s * 2, o + s * 2 + 1, o + s * 2 + 2, o + s * 2 + 1, o + s * 2 + 3, o + s * 2 + 2);
        }
      }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3)); tg.setIndex(bi); tg.computeVertexNormals();
    tg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((blades.length / 3) * 2), 2));
    const grass = new THREE.Mesh(tg, tm);
    grass.frustumCulled = false;
    this.group.add(grass);
    this.own = [g, dg, tg];
  }

  dispose() { this.inst.dispose(); for (const o of this.own) o.dispose(); }
}
