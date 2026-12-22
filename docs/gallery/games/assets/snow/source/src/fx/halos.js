import * as THREE from 'three';
import { shared } from '../core/materials.js';

const MAX = 220;

/**
 * A faint breath of light in the snowy air around every lit home and street lamp. One Points cloud
 * refreshed a few times a second; stronger from above, where the whole road becomes a string of
 * lights.
 */
export class Halos {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.w = new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aW', this.w);
    g.setDrawRange(0, 0);
    this.uniforms = { uScale: { value: 500 }, uK: { value: 0.2 }, uWarm: shared.uWarm };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `attribute float aW; uniform float uScale; varying float vA;
        void main() { vec4 mv = viewMatrix * vec4(position, 1.0); float d = -mv.z;
          vA = aW * smoothstep(3.0, 14.0, d) * smoothstep(380.0, 150.0, d);
          gl_PointSize = clamp(uScale * 8.5 / max(d, 1.0), 0.0, 300.0);
          mv.xyz *= 1.0 - 1.6 / max(d, 2.0); gl_Position = projectionMatrix * mv; } // a step toward the eye, clear of the wall it hangs on`,
      fragmentShader: `uniform float uK; uniform vec3 uWarm; varying float vA;
        void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(uWarm * a * a * a * vA * uK, 1.0); }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
  }

  /** Collect the lamps that are on. */
  gather(world) {
    let n = 0;
    for (const c of world.chunks.values()) for (const list of [c.houses, c.posts]) for (const o of list) {
      if (o.lamp.w < 0.01 || n >= MAX) continue;
      this.pos.setXYZ(n, o.lamp.x, o.lamp.y, o.lamp.z);
      this.w.setX(n++, Math.min(1.2, o.lamp.w));
    }
    this.points.geometry.setDrawRange(0, n);
    this.pos.needsUpdate = this.w.needsUpdate = true;
  }

  flush(scale, o) { this.uniforms.uScale.value = scale; this.uniforms.uK.value = 0.16 + 0.34 * o; }
}
