import * as THREE from 'three';
import { shared } from '../core/materials.js';
import { C } from '../core/palette.js';
import { Rand } from '../core/rand.js';
import { vnoise, smoothstep, TAU } from '../core/util.js';

/** Night dome with stars and a moon, and two rings of faceted mountains. Follows the camera. */
export class Sky {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const moonDir = shared.uMoonDir.value;

    const dome = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color(C.skyTop) }, uLow: { value: new THREE.Color(C.skyLow) }, uMoon: { value: moonDir }, uTime: shared.uTime },
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uLow, uMoon; uniform float uTime; varying vec3 vD;
        void main() {
          vec3 d = normalize(vD);
          vec3 c = mix(uLow, uTop, smoothstep(0.0, 0.42, d.y));
          float m = dot(d, normalize(uMoon));
          c += vec3(0.10, 0.15, 0.30) * pow(max(m, 0.0), 24.0) * 0.6;          // halo
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // a faceted moon disc, pale and cold
    const moon = new THREE.Mesh(new THREE.CircleGeometry(38, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.82, 1.0), fog: false, depthWrite: false }));
    moon.position.copy(moonDir).multiplyScalar(1000);
    moon.lookAt(0, 0, 0);
    moon.renderOrder = -9;
    this.group.add(moon);

    this.buildStars();
    this.ring({ radius: 760, n: 34, h0: 56, h1: 118, seed: 3, dark: 0x1d2952, lit: 0x4a5f9e, haze: 0.42 });
    this.ring({ radius: 560, n: 36, h0: 18, h1: 56, seed: 9, dark: 0x1a2550, lit: 0x566cae, haze: 0.22 });
  }

  buildStars() {
    const r = new Rand(5);
    const n = 420;
    const p = new Float32Array(n * 3), a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const th = r.float(0, TAU), y = r.float(0.08, 0.95);
      const k = Math.sqrt(1 - y * y);
      p.set([Math.cos(th) * k * 1100, y * 1100, Math.sin(th) * k * 1100], i * 3);
      a[i] = r.float(0, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(a, 1));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { uTime: shared.uTime },
      vertexShader: /* glsl */ `attribute float aR; varying float vA; uniform float uTime;
        void main() { vA = (0.35 + 0.65 * aR) * (0.75 + 0.25 * sin(uTime * (1.0 + aR * 2.0) + aR * 40.0));
          gl_PointSize = 1.4 + 1.8 * aR * aR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.62, 0.75, 1.0), vA * 0.8); }',
    }));
    pts.renderOrder = -9;
    pts.frustumCulled = false;
    this.group.add(pts);
  }

  /**
   * A chain of separate faceted peaks around the horizon. Each face is shaded once by the moon:
   * a lit flank and a dark one, sinking into the haze toward the foot.
   */
  ring({ radius, n, h0, h1, seed, dark, lit, haze }) {
    const r = new Rand(seed);
    const D = new THREE.Color(dark), L = new THREE.Color(lit), F = new THREE.Color(C.skyLow), c = new THREE.Color();
    const moon = new THREE.Vector3(0.75, 0.45, 0.5).normalize(); // painted light: flattering from the road and from above
    const pos = [], col = [];
    const nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const tri = (a, b, d, H) => {
      nrm.crossVectors(e1.subVectors(b, a), e2.subVectors(d, a)).normalize();
      const k = smoothstep(-0.05, 0.75, nrm.dot(moon));
      for (const v of [a, b, d]) { // one shade per face, but the haze climbs smoothly per corner
        c.copy(D).lerp(L, k).lerp(F, haze + (1 - haze) * smoothstep(H * 0.62, -4, v.y) ** 0.8);
        pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b);
      }
    };
    for (let i = 0; i < n; i++) {
      const a = ((i + r.float(-0.3, 0.3)) / n) * TAU;
      const H = r.float(h0, h1) * (0.75 + 0.5 * vnoise(i * 0.4, seed)), W = H * r.float(1.25, 1.7);
      const cx = Math.cos(a) * radius, cz = Math.sin(a) * radius;
      const N = r.int(7, 9), T = 4, turn = r.float(0, 6);
      const rows = [];
      for (let j = 0; j <= T; j++) {
        const k = j / T, row = [];
        for (let m = 0; m < N; m++) {
          const b = turn + ((m + (j % 2) * 0.5) / N) * TAU;
          const rr = W * (1 - k) ** 1.15 * r.float(0.8, 1.2);
          row.push(new THREE.Vector3(cx + Math.cos(b) * rr, -14 + (H + 14) * k ** 0.92 + (j === 0 || j === T ? 0 : r.float(-0.07, 0.07) * H), cz + Math.sin(b) * rr));
        }
        rows.push(row);
      }
      const top = new THREE.Vector3(cx + r.float(-0.05, 0.05) * W, H, cz + r.float(-0.05, 0.05) * W);
      for (let j = 0; j < T; j++) for (let m = 0; m < N; m++) {
        const m1 = (m + 1) % N, p = rows[j], q = rows[j + 1];
        if (j === T - 1) { tri(p[m], top, p[m1], H); continue; }
        if (j % 2) { tri(p[m], q[m1], p[m1], H); tri(p[m], q[m], q[m1], H); } else { tri(p[m], q[m], p[m1], H); tri(p[m1], q[m], q[m1], H); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    m.renderOrder = -8;
    m.frustumCulled = false;
    this.group.add(m);
  }

  update(camera) {
    this.group.position.set(camera.position.x, camera.position.y - 14, camera.position.z);
  }
}
