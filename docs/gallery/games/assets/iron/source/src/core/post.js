// Post chain: render (MSAA, half float) → soft focus around the iron → tone map → light vignette.
// No bloom, no grain: it should look like a clear overhead photo.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const Focus = {
  uniforms: {
    tDiffuse: { value: null }, uFocus: { value: new THREE.Vector2(0.5, 0.5) }, uRes: { value: new THREE.Vector2(1, 1) },
    uInner: { value: 0.35 }, uOuter: { value: 1.0 }, uMax: { value: 3 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uFocus, uRes; uniform float uInner, uOuter, uMax; varying vec2 vUv;
    void main() {
      vec2 d = vUv - uFocus; d.x *= uRes.x / uRes.y;
      float r = smoothstep(uInner, uOuter, length(d)) * uMax;
      vec4 acc = texture2D(tDiffuse, vUv); float n = 1.0;
      if (r > 0.25) {
        for (int i = 1; i < 20; i++) {
          float fi = float(i), a = fi * 2.39996323, rr = sqrt(fi / 20.0) * r;
          acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * rr / uRes); n += 1.0;
        }
      }
      gl_FragColor = acc / n;
    }`,
};

const Grade = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = vUv - 0.5; q.x *= min(uRes.x / uRes.y, 1.5); if (uRes.y > uRes.x) q.y *= 0.8;
      c *= 1.0 - 0.17 * smoothstep(0.42, 1.0, length(q));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.focus = new ShaderPass(Focus);
    this.focus.enabled = quality !== 'low';
    this.composer.addPass(this.focus);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(Grade);
    this.composer.addPass(this.grade);
  }

  setSize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); // whole pixels, also at odd ratios
    this.composer.setPixelRatio(1);
    this.composer.setSize(s.x, s.y);
    this.focus.uniforms.uRes.value.copy(s);
    this.grade.uniforms.uRes.value.copy(s);
    this.height = s.y;
  }

  /** @param at focus point in 0..1 screen space; @param blur 0..1 */
  render(at, blur) {
    this.focus.uniforms.uFocus.value.copy(at);
    this.focus.uniforms.uMax.value = (Math.max(this.height, 700) / 240) * blur;
    this.composer.render();
  }
}
