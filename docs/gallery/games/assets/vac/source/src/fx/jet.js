import * as THREE from 'three';
import { shared } from './light.js';

const LANES = 9, SEGS = 30, COLORS = 48;
const DUR = 1.15;

/**
 * The puff out of the back when the ring is full: a band of coloured streamers that shoots out,
 * fans open, curls and fades. Everything happens in the vertex shader; a jet only stores where and
 * when it started and the colours of the ring at that moment.
 */
export class Jets {
  constructor(scene, count = 3) {
    const pos = [], idx = [];
    for (let l = 0; l < LANES; l++) for (let s = 0; s <= SEGS; s++) for (const e of [-1, 1]) pos.push(l / (LANES - 1), s / SEGS, e);
    for (let l = 0; l < LANES; l++) for (let s = 0; s < SEGS; s++) {
      const a = (l * (SEGS + 1) + s) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.list = Array.from({ length: count }, () => {
      const data = new Float32Array(COLORS * 4);
      const tex = new THREE.DataTexture(data, COLORS, 1, THREE.RGBAFormat, THREE.HalfFloatType);
      tex.image.data = new Uint16Array(COLORS * 4);
      tex.magFilter = tex.minFilter = THREE.LinearFilter;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, tCol: { value: tex }, uTime: shared.uTime, uSeed: { value: 0 }, uLen: { value: 7.6 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform float uT, uSeed, uLen; uniform sampler2D tCol; varying vec3 vC; varying float vE, vA;
          vec3 at(float l, float s) {
            float o = l * 2.0 - 1.0;
            float L = uLen * (1.0 - 0.16 * o * o) * (1.0 - exp(-uT * 4.6));
            float d = s * L;
            float open = o * (0.5 + 0.34 * pow(d, 0.95));
            float wave = sin(d * 1.35 - uT * 7.0 + l * 4.0 + uSeed) * 0.085 * d;
            float y = 0.32 + sin(s * 3.14159) * (0.55 + 0.3 * sin(l * 9.0 + uSeed)) * uT + 0.05;
            return vec3(open + wave, y, -1.15 - d);
          }
          void main() {
            float l = position.x, s = position.y;
            vec3 p = at(l, s), q = at(l, s + 0.02);
            vec4 a = modelViewMatrix * vec4(p, 1.0), b = modelViewMatrix * vec4(q, 1.0);
            vec2 t = normalize(b.xy - a.xy + 1e-5);
            float w = (0.2 + 0.16 * sin(l * 13.0 + uSeed)) * (0.35 + s) * (1.0 - 0.55 * uT);
            a.xy += vec2(-t.y, t.x) * position.z * w;
            float tail = smoothstep(0.18, 1.0, uT) * 1.15;
            vA = smoothstep(tail - 0.3, tail + 0.12, s) * smoothstep(1.0, 0.7, s) * (1.0 - smoothstep(0.55, 1.0, uT));
            vE = position.z;
            vC = texture2D(tCol, vec2(fract(l * 0.92 + s * 0.12 + 0.03), 0.5)).rgb;
            gl_Position = projectionMatrix * a;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vC; varying float vE, vA;
          void main() { float d = abs(vE); float k = exp(-d * d * 4.0) - 0.018; float c = exp(-d * d * 60.0); gl_FragColor = vec4(vC * (max(k, 0.0) * 0.6 + c * 0.9) * vA * 1.25, 1.0); }`,
      }));
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 6;
      scene.add(m);
      return { m, tex, t: DUR };
    });
    this.i = 0;
  }

  /** `room`: free distance behind the robot; near a wall the band is shorter and stays inside. */
  fire(robot, colors, room = 9) {
    const j = this.list[this.i++ % this.list.length];
    j.t = 0;
    j.robot = robot;
    j.m.visible = true;
    j.m.position.set(robot.x, 0, robot.z);
    j.m.rotation.y = robot.heading;
    j.m.material.uniforms.uSeed.value = (this.i * 2.399) % 6.28;
    j.m.material.uniforms.uLen.value = Math.min(7.6, Math.max(1.6, room - 0.4));
    const d = j.tex.image.data;
    colors.forEach((c, i) => { for (let k = 0; k < 3; k++) d[i * 4 + k] = THREE.DataUtils.toHalfFloat(c[k]); });
    j.tex.needsUpdate = true;
  }

  update(dt) {
    for (const j of this.list) {
      if (j.t >= DUR) continue;
      j.t += dt;
      // stays attached to the tail for the first moments, then hangs in the air
      if (j.t < 0.22) { j.m.position.set(j.robot.x, 0, j.robot.z); j.m.rotation.y = j.robot.heading; }
      j.m.material.uniforms.uT.value = j.t / DUR;
      if (j.t >= DUR) j.m.visible = false;
    }
  }

  clear() { for (const j of this.list) { j.t = DUR; j.m.visible = false; } }
}

/** Small additive glints: exhaust sparkle, bump dust, bubbles. One draw call. */
export class Sparks {
  constructor(scene, count = 260) {
    this.n = count; this.i = 0; this.live = 0;
    this.p = Array.from({ length: count }, () => ({ life: 0 }));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.a); g.setAttribute('iCol', this.c);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 iPos, iCol; varying vec2 vQ; varying vec4 vC; void main() { vQ = position.xy; vC = iCol; vec4 p = viewMatrix * vec4(iPos.xyz, 1.0); p.xy += position.xy * iPos.w; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 vQ; varying vec4 vC; void main() { float d = length(vQ); float ring = smoothstep(0.62, 0.78, d) * smoothstep(1.0, 0.86, d); float dot_ = exp(-d * d * 7.0) - 0.001; gl_FragColor = vec4(vC.rgb * max(mix(dot_, ring, vC.a), 0.0), 1.0); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }

  emit(x, y, z, vx, vy, vz, rgb, { size = 0.12, life = 0.7, g = 6, drag = 2, ring = 0, gain = 1.4 } = {}) {
    Object.assign(this.p[this.i++ % this.n], { x, y, z, vx, vy, vz, rgb, size, life, max: life, g, drag, ring, gain });
  }

  update(dt) {
    let n = 0;
    for (const o of this.p) {
      if (o.life <= 0) continue;
      o.life -= dt;
      if (o.life <= 0) continue;
      const e = Math.exp(-o.drag * dt);
      o.vx *= e; o.vz *= e; o.vy = o.vy * e - o.g * dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.y < 0.06 && o.g > 0) { o.y = 0.06; o.vy *= -0.4; }
      const k = o.life / o.max;
      const a = this.a.array, c = this.c.array, i = n * 4;
      a[i] = o.x; a[i + 1] = o.y; a[i + 2] = o.z; a[i + 3] = o.size * (0.4 + 0.6 * k) * 1.6;
      c[i] = o.rgb[0] * k * o.gain; c[i + 1] = o.rgb[1] * k * o.gain; c[i + 2] = o.rgb[2] * k * o.gain; c[i + 3] = o.ring;
      n++;
    }
    this.live = n;
  }

  upload() {
    this.mesh.geometry.instanceCount = this.live;
    if (!this.live) return;
    for (const a of [this.a, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.live * 4); a.needsUpdate = true; }
  }

  clear() { for (const o of this.p) o.life = 0; this.live = 0; }
}
