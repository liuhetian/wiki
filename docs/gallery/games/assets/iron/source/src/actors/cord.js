// Cloth-covered cord: a verlet rope from the heel of the iron to a point above the top edge.
import * as THREE from 'three';

const N = 58, SIDES = 8, RAD = 0.085;
const M = 170; // rings drawn, on a smooth curve through the simulated points
const _t = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class Cord {
  constructor(scene, ground = () => 0) {
    this.ground = ground; // cloth height under a point
    this.p = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 }));
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(M * (SIDES + 1) * 3);
    this.nor = new Float32Array(M * (SIDES + 1) * 3);
    const uv = new Float32Array(M * (SIDES + 1) * 2);
    const idx = [];
    for (let i = 0; i < M; i++) for (let j = 0; j <= SIDES; j++) { uv[(i * (SIDES + 1) + j) * 2] = (i / (M - 1)) * (N - 1); uv[(i * (SIDES + 1) + j) * 2 + 1] = j / SIDES; }
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.uLen = { value: 1 };
    const mat = this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uLen = this.uLen;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vC; uniform float uLen;')
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          { // braided cover: cream with a rose and an ink thread winding round
            float s = vC.x * uLen * 3.2;
            float a = fract(s + vC.y * 2.0), b = fract(-s + vC.y * 2.0);
            vec3 c = vec3(0.80, 0.70, 0.53);
            c = mix(c, vec3(0.50, 0.075, 0.13), smoothstep(0.30, 0.24, abs(a - 0.5)) * 0.9);
            c = mix(c, vec3(0.055, 0.04, 0.035), smoothstep(0.12, 0.07, abs(b - 0.5)) * 0.8);
            diffuseColor.rgb = c * (0.86 + 0.14 * sin((s + vC.y) * 50.0));
          }`);
    };
    mat.customProgramCacheKey = () => 'iron-cord';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.low = new Float32Array(N);
    this.rest = 12;
    this.ready = false;
  }

  anchorFor(head) { return _a.set(head.x * 0.5 + 5.6, 3.2, -45); }

  settle(head) {
    const a = this.anchorFor(head).clone();
    this.ax = a.x;
    this.rest = head.distanceTo(a) * 1.1;
    this.p.forEach((q, i) => { const k = i / (N - 1); q.x = q.ox = head.x + (a.x - head.x) * k; q.y = q.oy = head.y + (a.y - head.y) * k; q.z = q.oz = head.z + (a.z - head.z) * k; });
    this.ready = true;
  }

  /** head: world point on the iron; back: unit direction the plug points to */
  step(dt, head, back) {
    if (!this.ready) this.settle(head);
    const a = this.anchorFor(head);
    this.ax += (a.x - this.ax) * (1 - Math.exp(-dt * 2));
    const ax = this.ax, ay = a.y, az = a.z;
    const want = Math.hypot(head.x - ax, head.y - ay, head.z - az) * 1.13;
    this.rest += (want - this.rest) * (1 - Math.exp(-dt * 3));
    const seg = this.rest / (N - 1);
    const p = this.p;
    const damp = Math.exp(-dt * 3.4);
    for (let i = 3; i < N - 1; i++) {
      const q = p[i];
      const vx = (q.x - q.ox) * damp, vy = (q.y - q.oy) * damp, vz = (q.z - q.oz) * damp;
      q.ox = q.x; q.oy = q.y; q.oz = q.z;
      q.x += vx; q.y += vy - 13 * dt * dt; q.z += vz;
    }
    const pin = (i, x, y, z) => { const q = p[i]; q.ox = q.x; q.oy = q.y; q.oz = q.z; q.x = x; q.y = y; q.z = z; };
    for (let i = 3; i < N - 1; i++) this.low[i] = 0.13 + this.ground(p[i].x, p[i].z);
    for (let it = 0; it < 8; it++) {
      pin(0, head.x, head.y, head.z);
      pin(1, head.x + back.x * 0.34, head.y + 0.1, head.z + back.z * 0.34); // the strain relief holds it straight,
      pin(2, head.x + back.x * 0.82, head.y + 0.42, head.z + back.z * 0.82); // then lets it rise
      pin(N - 1, ax, ay, az);
      for (let i = 2; i < N - 1; i++) {
        const u = p[i], v = p[i + 1];
        const dx = v.x - u.x, dy = v.y - u.y, dz = v.z - u.z;
        const l = Math.hypot(dx, dy, dz) || 1e-4;
        const k = (l - seg) / l;
        const wu = i <= 2 ? 0 : 0.5, wv = i + 1 === N - 1 ? 0 : 0.5, w = wu + wv || 1;
        u.x += dx * k * (wu / w); u.y += dy * k * (wu / w); u.z += dz * k * (wu / w);
        v.x -= dx * k * (wv / w); v.y -= dy * k * (wv / w); v.z -= dz * k * (wv / w);
      }
      for (let i = 2; i < N - 1; i++) {
        const q = p[i];
        const lo = this.low[i];
        if (q.y < lo) { q.y = lo; q.ox += (q.x - q.ox) * 0.2; q.oz += (q.z - q.oz) * 0.2; }
      }
    }
  }

  draw() {
    const p = this.p;
    this.uLen.value = this.rest / (N - 1);
    for (let i = 0; i < M; i++) {
      // Catmull-Rom position and tangent
      const f = (i / (M - 1)) * (N - 1), k = Math.min(N - 2, Math.floor(f)), t1 = f - k;
      const a = p[Math.max(0, k - 1)], b = p[k], c1 = p[k + 1], d = p[Math.min(N - 1, k + 2)];
      const at = (n) => 0.5 * (2 * b[n] + (c1[n] - a[n]) * t1 + (2 * a[n] - 5 * b[n] + 4 * c1[n] - d[n]) * t1 * t1 + (3 * b[n] - a[n] - 3 * c1[n] + d[n]) * t1 ** 3);
      const dt = (n) => c1[n] - a[n] + 2 * (2 * a[n] - 5 * b[n] + 4 * c1[n] - d[n]) * t1 + 3 * (3 * b[n] - a[n] - 3 * c1[n] + d[n]) * t1 * t1;
      _c.set(at('x'), at('y'), at('z'));
      _t.set(dt('x'), dt('y'), dt('z')).normalize();
      _a.crossVectors(_t, _up).normalize();
      _b.crossVectors(_a, _t);
      for (let j = 0; j <= SIDES; j++) {
        const t = (j / SIDES) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        const o = (i * (SIDES + 1) + j) * 3;
        const nx = _a.x * cs + _b.x * sn, ny = _a.y * cs + _b.y * sn, nz = _a.z * cs + _b.z * sn;
        const r = RAD * (1 + 0.6 * Math.max(0, 1 - f / 1.3));
        this.pos[o] = _c.x + nx * r; this.pos[o + 1] = _c.y + ny * r; this.pos[o + 2] = _c.z + nz * r;
        this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}
