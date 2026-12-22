import * as THREE from 'three';
import { shared, GLSL_SEEN, ALWAYS_SEEN } from './light.js';

/**
 * Neon tubes. Every segment is one instance of a quad that the vertex shader turns toward the
 * camera. Only edges that were asked for get drawn, so no triangle soup. Three kinds of segment:
 *   PLAIN   two points
 *   SIDE    the left or right contour of an upright cylinder, found per view
 *   CIRCLE  a piece of the outline circle of a sphere, always facing the camera
 * Overlapping tubes are combined with MAX, so corners do not turn into bright dots.
 */
const PLAIN = 0, SIDE = 1, CIRCLE = 2;

export class LineSet {
  constructor() { this.a = []; this.b = []; this.c = []; this.col = []; }

  get empty() { return this.col.length === 0; }

  push(mode, a, b, c, rgb, gain, width) {
    this.a.push(a[0], a[1], a[2], mode);
    this.b.push(b[0], b[1], b[2], width);
    this.c.push(c[0], c[1], c[2]);
    const g = gain < 1 ? gain ** 0.72 : gain; // lift the faint detail lines, they carry the recognition
    this.col.push(rgb[0] * g, rgb[1] * g, rgb[2] * g);
  }

  seg(a, b, rgb, gain = 1, width = 0.082) { this.push(PLAIN, a, b, a, rgb, gain, width); }

  /** Contour of an upright (possibly tapered) cylinder; c is its foot. */
  side(c, r0, r1, h, rgb, gain = 1, width = 0.082) {
    for (const s of [1, -1]) this.push(SIDE, [s * r0, 0, 0], [s * r1, h, 0], c, rgb, gain, width);
  }

  ball(c, r, rgb, gain = 1, width = 0.082, n = 28) {
    for (let i = 0; i < n; i++) {
      const p = (i / n) * Math.PI * 2, q = ((i + 1) / n) * Math.PI * 2;
      this.push(CIRCLE, [Math.cos(p) * r, Math.sin(p) * r, 0], [Math.cos(q) * r, Math.sin(q) * r, 0], c, rgb, gain, width);
    }
  }

  build() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(this.a), 4));
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(this.b), 4));
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(this.col), 3));
    g.instanceCount = this.col.length / 3;
    return g;
  }

  mesh(material) {
    const m = new THREE.Mesh(this.build(), material);
    m.frustumCulled = false;
    m.renderOrder = 3;
    return m;
  }
}

export function lineMaterial({ seen = ALWAYS_SEEN, gain = { value: 1 }, dark = { value: 0.02 }, halo = 0.22, tint = new THREE.Color(1, 1, 1) } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uRes: shared.uRes, uKnock: shared.uKnock, ...seen, uGain: gain, uDark: dark, uHalo: { value: halo }, uTint: { value: tint } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 iA, iB;
      attribute vec3 iC, iCol;
      uniform vec2 uRes;
      uniform vec4 uKnock[2];
      ${GLSL_SEEN}
      varying vec3 vCol;
      varying vec4 vQ; // along, across, length, core half width, all in pixels
      varying float vHalo, vSeen, vPh;
      vec3 place(vec3 p, float mode) {
        if (mode < 0.5) return (modelMatrix * vec4(p, 1.0)).xyz;
        if (mode < 1.5) {
          vec3 b = (modelMatrix * vec4(iC.x, iC.y + p.y, iC.z, 1.0)).xyz;
          vec2 v = cameraPosition.xz - b.xz;
          float D = length(v); v /= D;
          float r = abs(p.x), k = min(r / D, 0.95);
          b.xz += (vec2(-v.y, v.x) * sign(p.x) * sqrt(1.0 - k * k) + v * k) * r;
          return b;
        }
        vec3 c = (modelMatrix * vec4(iC, 1.0)).xyz;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        return c + right * p.x + up * p.y;
      }
      void main() {
        vec3 wa = place(iA.xyz, iA.w), wb = place(iB.xyz, iA.w);
        float mw = length(vec3(modelMatrix[0]));
        vec4 ca = projectionMatrix * viewMatrix * vec4(wa, 1.0);
        vec4 cb = projectionMatrix * viewMatrix * vec4(wb, 1.0);
        vec2 sa = ca.xy / ca.w * 0.5 * uRes, sb = cb.xy / cb.w * 0.5 * uRes;
        vec2 d = sb - sa;
        float len = length(d);
        vec2 t = len > 1e-4 ? d / len : vec2(1.0, 0.0);
        vec2 n = vec2(-t.y, t.x);
        vec4 c = position.x < 0.5 ? ca : cb;
        float ppu = projectionMatrix[1][1] * 0.5 * uRes.y / c.w;
        float want = iB.w * mw * ppu * 0.5;
        float half_ = max(want, 0.75);
        float reach = half_ + max(0.32 * ppu, 3.0);
        float cap = half_ + min(reach - half_, 2.5); // past the ends only the round cap, the glow there comes from the bloom
        float ex = position.x < 0.5 ? -cap : cap;
        vec2 o = t * ex + n * position.y * reach;
        c.xy += o / (0.5 * uRes) * c.w;
        // the round caps reach past the end points, so continue the depth past them as well (depth is
        // linear on screen); otherwise the near end of a steep edge sinks into the body behind it
        float za = ca.z / ca.w, zb = cb.z / cb.w;
        float over = len > 1e-3 ? min(cap / len, 1.0) : 0.0;
        c.z = (position.x < 0.5 ? za - (zb - za) * over : zb + (zb - za) * over) * c.w;
        c.z -= 0.14 / c.w; // about 0.07 units nearer (the near plane is at 1): just in front of the body it outlines
        vQ = vec4(position.x < 0.5 ? ex : len + ex, position.y * reach, len, half_);
        vHalo = reach;
        vec3 wm = position.x < 0.5 ? wa : wb;
        vSeen = seenAt(wm.xz);
        vPh = fract(sin(dot(iC.xz, vec2(12.9898, 78.233))) * 43758.5);
        float kn = 0.0;
        for (int i = 0; i < 2; i++) { vec4 q = uKnock[i]; float w = distance(wm.xz, q.xy) - q.z * 15.0; kn += q.w * exp(-w * w * 0.22 - q.z * 2.2); }
        vCol = iCol * mix(0.55, 1.0, clamp(want / 0.75, 0.0, 1.0)) * (1.0 + kn);
        gl_Position = c;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uGain, uHalo, uDark;
      uniform vec3 uTint;
      varying vec3 vCol;
      varying vec4 vQ;
      varying float vHalo, vSeen, vPh;
      void main() {
        float ax = max(max(-vQ.x, vQ.x - vQ.z), 0.0);
        float d = length(vec2(ax, vQ.y));
        float core = 1.0 - smoothstep(vQ.w - 0.6, vQ.w + 0.6, d);
        float h = max(0.0, 1.0 - d / vHalo);
        float s = vSeen;
        // tubes stutter for a moment when they come on
        float fl = step(0.35, fract(sin(floor(uTime * 22.0 + vPh * 50.0) * 91.7) * 4375.5));
        s *= mix(1.0, fl, smoothstep(0.12, 0.3, s) * (1.0 - smoothstep(0.45, 0.7, s)));
        vec3 c = vCol * uTint * (core * 0.84 + h * h * h * uHalo) * (uDark + (1.0 - uDark) * s) * uGain;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
