import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Soft-knee threshold while shrinking to a quarter, then one separable blur: a faint glow on what is nearly blown out. */
const GLOW = {
  uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() }, uFirst: { value: 0 } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tMap; uniform vec2 uDir; uniform float uFirst; varying vec2 vUv;
    vec3 tap(vec2 o) { vec3 c = min(texture2D(tMap, vUv + o).rgb, vec3(6.0)); float l = max(c.r, max(c.g, c.b)); return uFirst > 0.5 ? c * smoothstep(1.1, 1.9, l) : c; }
    void main() {
      vec3 s = tap(vec2(0.0)) * 0.2042;
      s += (tap(uDir * 1.407) + tap(-uDir * 1.407)) * 0.1946 + (tap(uDir * 3.294) + tap(-uDir * 3.294)) * 0.13 + (tap(uDir * 5.6) + tap(-uDir * 5.6)) * 0.0732;
      gl_FragColor = vec4(s, 1.0);
    }`,
};

/** Everything that happens once per pixel, in one shader: contact shade, glow, tone curve, crisp noon grade. */
const FINISH = {
  uniforms: { tScene: { value: null }, tAO: { value: null }, tGlow: { value: null }, uMix: { value: new THREE.Vector3(0, 0, 0.94) } }, // AO strength, glow strength, exposure
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene, tAO, tGlow; uniform vec3 uMix; varying vec2 vUv;
    vec3 neutral(vec3 c) {                              // Khronos PBR Neutral
      const float S = 0.76, D = 0.15;
      float x = min(c.r, min(c.g, c.b));
      c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
      float p = max(c.r, max(c.g, c.b));
      if (p < S) return c;
      float d = 1.0 - S, n = 1.0 - d * d / (p + d - S);
      c *= n / p;
      return mix(c, vec3(n), 1.0 - 1.0 / (D * (p - n) + 1.0));
    }
    void main() {
      vec3 c = texture2D(tScene, vUv).rgb;
      if (uMix.x > 0.0) c *= mix(1.0, texture2D(tAO, vUv).r, uMix.x);
      if (uMix.y > 0.0) c += texture2D(tGlow, vUv).rgb * uMix.y;
      c = neutral(max(c, 0.0) * uMix.z);
      c = mix(1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308)));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = clamp(mix(vec3(l), c, 1.03), 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const quad = (d) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(d.uniforms), vertexShader: d.vertexShader, fragmentShader: d.fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }));

/** Scene → (contact shade) → (glow) → screen. No ping-pong between multisampled buffers, as few passes as the look needs. */
export class Post {
  constructor(renderer, scene, camera, quality) {
    Object.assign(this, { renderer, scene, camera });
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    this.finish = quad(FINISH);
    if (quality === 'high') {
      const ao = (this.ao = new GTAOPass(scene, camera, 4, 4));
      ao.output = GTAOPass.OUTPUT.Off;              // only compute it; FINISH applies it
      ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.5, thickness: 0.6, scale: 1.1, samples: 16 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 7, rings: 2.5, samples: 16 });
      // water, mist, far scenery and tufts sized in their vertex shader stay out of it
      ao._overrideVisibility = function () {
        this.scene.traverseVisible((o) => { if (o.isPoints || o.isLine || o.userData.noAO || o.material?.transparent) this._visibilityCache.push(o); });
        for (const o of this._visibilityCache) o.visible = false;
      };
      this.finish.material.uniforms.uMix.value.x = 0.85;
    }
    if (quality !== 'low') {
      const opt = { type: THREE.HalfFloatType, depthBuffer: false };
      this.glow = quad(GLOW); this.a = new THREE.WebGLRenderTarget(4, 4, opt); this.b = new THREE.WebGLRenderTarget(4, 4, opt);
      this.finish.material.uniforms.uMix.value.y = 0.12;
    }
  }

  setSize(w, h) { // in device pixels
    this.main.setSize(w, h);
    this.ao?.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    if (this.glow) { this.gw = Math.ceil(w / 4); this.gh = Math.ceil(h / 4); this.a.setSize(this.gw, this.gh); this.b.setSize(this.gw, this.gh); }
  }

  render() {
    const r = this.renderer, f = this.finish.material.uniforms;
    r.setRenderTarget(this.main); r.render(this.scene, this.camera);
    if (this.ao) { this.ao.render(r, null, this.main); f.tAO.value = this.ao.pdRenderTarget.texture; }
    if (this.glow) {
      const g = this.glow.material.uniforms, blur = (src, dst, x, y, first) => { g.tMap.value = src.texture; g.uDir.value.set(x / this.gw, y / this.gh); g.uFirst.value = first; r.setRenderTarget(dst); this.glow.render(r); };
      blur(this.main, this.a, 1.4, 0, 1); blur(this.a, this.b, 0, 1.4, 0);
      f.tGlow.value = this.b.texture;
    }
    f.tScene.value = this.main.texture;
    r.setRenderTarget(null); this.finish.render(r);
  }
}
