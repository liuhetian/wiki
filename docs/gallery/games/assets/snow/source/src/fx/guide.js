import * as THREE from 'three';
import { shared } from '../core/materials.js';
import { ROAD } from '../world/roadPath.js';

/** Three pale chevrons breathing on the snow ahead of the blade until the first push forward. */
export class Guide {
  constructor(scene) {
    const pos = [], k = [];
    for (let i = 0; i < 3; i++) for (const sd of [1, -1]) {
      const z = i * 2.1, p = (x, zz) => [sd * x, 0, z + zz];
      const a = p(0, 0.95), b = p(1.5, 0), c = p(1.5, -0.62), d = p(0, 0.33);
      const tri = sd > 0 ? [a, b, c, a, c, d] : [b, a, c, c, a, d];
      for (const q of tri) { pos.push(...q); k.push(i); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: shared.uTime, uA: { value: 1 } },
      vertexShader: 'attribute float aK; varying float vK; void main() { vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime, uA; varying float vK; void main() { float p = fract(uTime * 0.75 - vK * 0.2); gl_FragColor = vec4(0.62, 0.8, 1.0, uA * (0.22 + 0.6 * pow(1.0 - p, 2.0))); }',
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  place(path, s) {
    path.toWorld(s + 3.6, 0, ROAD.snow + 0.22, this.mesh.position);
    this.mesh.rotation.set(-Math.atan(path.slope(s + 5)), path.heading(s + 5), 0, 'YXZ');
    this.mat.uniforms.uA.value = 1;
    this.mesh.visible = true;
  }
  update(dt, done) {
    if (!done || !this.mesh.visible) return;
    const a = this.mat.uniforms.uA;
    a.value -= dt * 2.5;
    if (a.value <= 0) this.mesh.visible = false;
  }
}
