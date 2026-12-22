import * as THREE from 'three';
import { GLSL_NOISE } from '../glsl.js';

/** Steam on a camera-facing card, folded by warped noise. */
export class SteamColumn {
  constructor({ y, w, h }) {
    this.uniforms = { uT: { value: 0 }, uK: { value: 0 }, uSize: { value: new THREE.Vector2(w, h) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */ `
        uniform vec2 uSize; varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), 0.45));
          vec3 w = c + right * (uv.x - 0.5) * uSize.x + up * uv.y * uSize.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uK; varying vec2 vUv;
        ${GLSL_NOISE}
        void main() {
          float x = (vUv.x - 0.5) * 2.0, y = vUv.y;
          // rises straight, then loses its way: the noise bends the column more the higher it gets
          vec2 p = vec2(x * 1.5, y * 2.1 - uT * 0.42);
          float bend = (vnoise(vec2(y * 1.7 - uT * 0.33, 3.0)) - 0.5) * 1.5 * y + (vnoise(vec2(y * 4.0 - uT * 0.6, 9.0)) - 0.5) * 0.45 * y;
          vec2 q = vec2(p.x - bend * 1.5, p.y);
          vec2 w = vec2(fbm(q * 1.6 + 3.0), fbm(q * 1.6 + vec2(7.3, 1.1) - vec2(0.0, uT * 0.1))) - 0.5;
          float n = fbm(vec2(q.x * 2.6, q.y * 1.15) + w * 2.2);
          // strands: the steep slopes of the warped noise read as thin folded sheets
          float strand = smoothstep(0.40, 0.56, n) * smoothstep(0.80, 0.58, n);
          float width = 0.20 + 0.42 * y;
          float body = exp(-pow(abs((x - bend) / width), 2.0) * 1.7);
          float a = body * (0.22 + 1.05 * strand) * smoothstep(0.0, 0.22, y) * pow(max(1.0 - y, 0.0), 1.25) * smoothstep(1.0, 0.7, abs(x)) * 1.5;
          gl_FragColor = vec4(vec3(0.86, 0.88, 0.90), clamp(a * 0.42 * uK, 0.0, 0.5));
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.mesh.position.y = y; this.mesh.frustumCulled = false; this.mesh.layers.set(2);
    this.mesh.userData.noDrape = true; this.mesh.visible = false;
  }
  update(dt, k) { this.uniforms.uT.value += dt; this.uniforms.uK.value = k; this.mesh.visible = k > 0.001; }
}
