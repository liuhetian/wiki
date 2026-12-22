// Steam: soft camera-facing puffs, pooled in one instanced draw.
import * as THREE from 'three';
import { GLSL_NOISE } from '../core/glsl.js';

export class Steam {
  constructor(scene, count = 110) {
    this.count = count;
    const g = this.geo = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); // xyz size
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); // alpha age rot seed
    g.setAttribute('aA', this.a);
    g.setAttribute('aB', this.b);
    g.instanceCount = count;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; varying vec2 vUv; varying vec4 vB;
        void main() {
          vUv = uv - 0.5; vB = aB;
          vec4 mv = viewMatrix * vec4(aA.xyz, 1.0);
          mv.xy += position.xy * aA.w;
          mv.z += 1.1; // toward the camera, clear of the creases, so the quad is never sliced by the cloth
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec4 vB; ${GLSL_NOISE}
        void main() {
          if (vB.x < 0.004) discard;
          vec2 p = mat2(cos(vB.z), -sin(vB.z), sin(vB.z), cos(vB.z)) * vUv;
          float r = length(p) * 2.0;
          // two layers of curling noise; the puff thins out from the edge inwards as it ages
          vec2 q = p * 3.4 + vB.w * 31.0;
          float w = fbm(q + vec2(vB.y * 0.9, -vB.y * 0.5));
          float n = fbm(q * 1.9 + w * 2.2);
          float d = smoothstep(1.0, 0.0, r) * 1.5 - (1.0 - n) * (0.55 + 0.75 * vB.y);
          d = smoothstep(0.0, 0.62, d);
          // lit from the upper left: bright where it faces the light, a little grey in its own shade
          float side = dot(vUv, vec2(-0.62, 0.62)) * 1.5 + (n - 0.5) * 0.9;
          vec3 c = mix(vec3(0.76, 0.755, 0.75), vec3(1.16, 1.15, 1.13), smoothstep(-0.45, 0.4, side));
          gl_FragColor = vec4(c, d * vB.x);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);
    this.p = Array.from({ length: count }, () => ({ life: 0 }));
    this.i = 0;
  }

  puff(x, y, z, vx, vy, vz, size, life, alpha = 0.5) {
    const o = this.p[this.i++ % this.count];
    Object.assign(o, { x, y, z, vx, vy, vz, size, life, max: life, alpha, rot: Math.random() * 6.28, w: (Math.random() - 0.5) * 1.4, seed: Math.random() });
  }

  step(dt) {
    const k = Math.exp(-dt * 3.5);
    for (const o of this.p) {
      if (o.life <= 0) continue;
      o.life -= dt;
      o.vx *= k; o.vz *= k; o.vy *= Math.exp(-dt * 0.8);
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      o.rot += o.w * dt;
    }
  }

  draw() {
    const a = this.a.array, b = this.b.array;
    this.p.forEach((o, i) => {
      const alive = o.life > 0;
      const t = alive ? 1 - o.life / o.max : 1;
      a[i * 4] = o.x ?? 0; a[i * 4 + 1] = o.y ?? 0; a[i * 4 + 2] = o.z ?? 0; a[i * 4 + 3] = alive ? o.size * (0.3 + 1.2 * Math.sqrt(t)) : 0;
      b[i * 4] = alive ? o.alpha * Math.min(1, t * 12) * (1 - t) ** 1.1 : 0; b[i * 4 + 1] = t; b[i * 4 + 2] = o.rot ?? 0; b[i * 4 + 3] = o.seed ?? 0;
    });
    this.a.needsUpdate = true;
    this.b.needsUpdate = true;
  }

  clear() { for (const o of this.p) o.life = 0; }
  get alive() { return this.p.filter((o) => o.life > 0).length; }
}
