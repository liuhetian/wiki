import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const quadMat = (uniforms, fragmentShader, extra = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

const LINZ = /* glsl */ `
uniform vec2 uNearFar;
float linZ(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
`;

/**
 * Frame: opaque scene -> ambient occlusion multiplied in -> copies of the result (sharp and blurred)
 * for the plastic to look through -> plastic and steam on top -> depth of field, tone map, light grade.
 * Layer 0 is opaque, layer 1 is the bubble wrap, layer 2 is steam and other soft sprites.
 */
export class Post {
  constructor(renderer, scene, camera, quality) {
    Object.assign(this, { renderer, scene, camera, quality });
    const high = quality === 'high';
    this.useAO = high;
    this.useDof = quality !== 'low';
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rtScene = rt({ depthBuffer: true, samples: quality === 'low' ? 0 : renderer.getPixelRatio() >= 1.5 ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.rtBg = rt();
    this.rtBlurA = rt(); this.rtBlurB = rt();
    this.rtAO = rt({ type: THREE.UnsignedByteType }); this.rtAO2 = rt({ type: THREE.UnsignedByteType });
    this.rtPack = rt();
    this.uNearFar = { value: new THREE.Vector2() };
    this.focus = { dist: 50, band: 5, range: 26, max: 1 };

    this.copy = quadMat({ t: { value: null } }, `uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(16.0)), 1.0); }`);
    this.down = quadMat({ t: { value: null }, px: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main() {
        vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) c += min(texture2D(t, vUv + (vec2(float(i), float(j)) - 1.5) * px).rgb, vec3(6.0));
        gl_FragColor = vec4(c / 16.0, 1.0);
      }`);
    this.gauss = quadMat({ t: { value: null }, dir: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main() {
        vec3 c = vec3(0.0); float w = 0.0;
        for (int i = -8; i <= 8; i++) { float x = float(i) / 8.0; float k = exp(-x * x * 2.6); c += textureLod(t, vUv + dir * x, 0.0).rgb * k; w += k; }
        gl_FragColor = vec4(c / w, 1.0);
      }`);

    this.ao = quadMat({ tDepth: { value: null }, uNearFar: this.uNearFar, uProj: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uRadius: { value: 2.3 } }, /* glsl */ `
      uniform sampler2D tDepth; uniform vec2 uProj, uPx; uniform float uRadius; varying vec2 vUv;
      ${LINZ}
      vec3 vp(vec2 uv) { float z = linZ(textureLod(tDepth, uv, 0.0).r); return vec3((uv * 2.0 - 1.0) * uProj * z, -z); }
      void main() {
        vec3 p = vp(vUv);
        // smallest of the two differences per axis: keeps edges from leaking
        vec3 r = vp(vUv + vec2(uPx.x, 0.0)) - p, l = p - vp(vUv - vec2(uPx.x, 0.0));
        vec3 u = vp(vUv + vec2(0.0, uPx.y)) - p, d = p - vp(vUv - vec2(0.0, uPx.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float phi = (mod(gl_FragCoord.x, 4.0) + mod(gl_FragCoord.y, 4.0) * 4.0) / 16.0 * 6.2831853;
        float rr = uRadius / (-p.z) / uProj.y * 0.5;
        float occ = 0.0;
        for (int i = 0; i < 16; i++) {
          float fi = float(i);
          float a = fi * 2.3999632 + phi, s = (fi + 0.6) / 16.0;
          vec2 o = vec2(cos(a) * uPx.x / uPx.y, sin(a)) * s * rr;
          vec3 v = vp(vUv + o) - p;
          float dd = dot(v, v);
          occ += max(0.0, dot(v, n) - 0.04) / (dd + 0.06) * smoothstep(uRadius * uRadius * 2.2, 0.0, dd) * 0.9;
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - occ / 16.0 * 1.5, 0.0, 1.0)), 1.0);
      }`);
    this.aoBlur = quadMat({ t: { value: null }, tDepth: { value: null }, uNearFar: this.uNearFar, uPx: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform sampler2D t, tDepth; uniform vec2 uPx; varying vec2 vUv;
      ${LINZ}
      void main() {
        float z = linZ(texture2D(tDepth, vUv).r), s = 0.0, w = 0.0;
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
          vec2 uv = vUv + (vec2(float(i), float(j)) - 1.5) * uPx;
          float k = exp(-abs(linZ(textureLod(tDepth, uv, 0.0).r) - z) * 2.0) + 1e-3;
          s += textureLod(t, uv, 0.0).r * k; w += k;
        }
        gl_FragColor = vec4(vec3(s / w), 1.0);
      }`);
    this.aoMix = quadMat({ t: { value: null }, uAmt: { value: 0.95 } }, /* glsl */ `
      uniform sampler2D t; uniform float uAmt; varying vec2 vUv;
      void main() { float a = mix(1.0, texture2D(t, vUv).r, uAmt); gl_FragColor = vec4(a, mix(a, 1.0, 0.04), mix(a, 1.0, 0.06), 1.0); }`,
    { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendEquation: THREE.AddEquation, transparent: true });

    this.pack = quadMat({ t: { value: null }, tDepth: { value: null }, uNearFar: this.uNearFar, uFocus: { value: new THREE.Vector4() } }, /* glsl */ `
      uniform sampler2D t, tDepth; uniform vec4 uFocus; varying vec2 vUv;
      ${LINZ}
      void main() {
        float z = linZ(texture2D(tDepth, vUv).r);
        float dz = z - uFocus.x;
        float c = smoothstep(0.0, 1.0, (abs(dz) - uFocus.y) / uFocus.z) * uFocus.w;
        gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(12.0)), dz < 0.0 ? -c : c);
      }`);
    this.final = quadMat({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uMax: { value: 8 }, uFade: { value: 0 } }, /* glsl */ `
      uniform sampler2D t; uniform vec2 uPx; uniform float uMax, uFade; varying vec2 vUv;
      float h(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main() {
        vec4 c0 = texture2D(t, vUv);
        vec3 col = c0.rgb;
        #ifdef DOF
        {
          float cc = abs(c0.a) * uMax, tot = 1.0;
          for (int i = 1; i < TAPS; i++) {
            float fi = float(i);
            float r = sqrt(fi / float(TAPS)) * uMax;
            float a = fi * 2.3999632;
            vec4 s = textureLod(t, vUv + vec2(cos(a), sin(a)) * r * uPx, 0.0);
            float sc = abs(s.a) * uMax;
            if (s.a > c0.a) sc = min(sc, cc * 2.0); // things behind must not bleed over sharp ones
            float m = smoothstep(r - 1.0, r + 1.0, sc);
            col += mix(col / tot, s.rgb, m);
            tot += 1.0;
          }
          col /= tot;
        }
        #endif
        // gentle print-like grade: a touch of contrast, warm highlights, cool shadows
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, 1.06);
        col *= mix(vec3(0.97, 1.0, 1.035), vec3(1.025, 1.0, 0.965), smoothstep(0.05, 0.9, l));
        vec2 q = vUv - 0.5;
        col *= 1.0 - 0.32 * smoothstep(0.28, 0.85, length(q * vec2(1.05, 0.95)));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, smoothstep(0.0, 1.0, gl_FragColor.rgb), 0.22);
        gl_FragColor.rgb += (h(gl_FragCoord.xy) - 0.5) / 255.0; // hides banding, below visibility
      }`, { toneMapped: true, defines: { TAPS: high ? 52 : 30, ...(this.useDof ? { DOF: 1 } : {}) } });
    this.quad = new FullScreenQuad();
  }

  setSize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const { x: w, y: h } = s;
    this.w = w; this.h = h;
    this.rtScene.setSize(w, h); this.rtBg.setSize(w, h); this.rtPack.setSize(w, h);
    const q = (v) => Math.max(2, Math.ceil(v / 4));
    this.rtBlurA.setSize(q(w), q(h)); this.rtBlurB.setSize(q(w), q(h));
    this.rtAO.setSize(w >> 1, h >> 1); this.rtAO2.setSize(w >> 1, h >> 1);
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  render(pxPerCm) {
    const { renderer: r, scene, camera, w, h } = this;
    this.uNearFar.value.set(camera.near, camera.far);
    const ac = r.autoClear;
    r.autoClear = false;

    camera.layers.set(0);
    r.setRenderTarget(this.rtScene);
    r.clear();
    r.render(scene, camera);

    if (this.useAO) {
      const t = Math.tan(camera.fov * Math.PI / 360);
      this.ao.uniforms.tDepth.value = this.rtScene.depthTexture;
      this.ao.uniforms.uProj.value.set(t * camera.aspect, t);
      this.ao.uniforms.uPx.value.set(2 / w, 2 / h);
      this._pass(this.ao, this.rtAO);
      this.aoBlur.uniforms.t.value = this.rtAO.texture;
      this.aoBlur.uniforms.tDepth.value = this.rtScene.depthTexture;
      this.aoBlur.uniforms.uPx.value.set(2 / w, 2 / h);
      this._pass(this.aoBlur, this.rtAO2);
      this.aoMix.uniforms.t.value = this.rtAO2.texture;
      this._pass(this.aoMix, this.rtScene);
    }

    this.copy.uniforms.t.value = this.rtScene.texture;
    this._pass(this.copy, this.rtBg);
    this.down.uniforms.t.value = this.rtBg.texture;
    this.down.uniforms.px.value.set(1 / w, 1 / h);
    this._pass(this.down, this.rtBlurA);
    const g = this.gauss.uniforms;
    const rad = pxPerCm * 1.5; // blur reach in cm stays the same at any zoom
    g.t.value = this.rtBlurA.texture; g.dir.value.set(rad / w, 0); this._pass(this.gauss, this.rtBlurB);
    g.t.value = this.rtBlurB.texture; g.dir.value.set(0, rad / h); this._pass(this.gauss, this.rtBlurA);

    const bg = scene.background;
    scene.background = null;
    r.setRenderTarget(this.rtScene);
    camera.layers.set(1);
    r.render(scene, camera);
    camera.layers.set(2);
    r.render(scene, camera);
    scene.background = bg;
    camera.layers.set(0);

    const f = this.focus;
    this.pack.uniforms.t.value = this.rtScene.texture;
    this.pack.uniforms.tDepth.value = this.rtScene.depthTexture;
    this.pack.uniforms.uFocus.value.set(f.dist, f.band, f.range, f.max);
    this._pass(this.pack, this.rtPack);
    this.final.uniforms.t.value = this.rtPack.texture;
    this.final.uniforms.uPx.value.set(1 / w, 1 / h);
    this.final.uniforms.uMax.value = Math.min(h, w * 1.15) / 85;
    this._pass(this.final, null);
    r.autoClear = ac;
  }
}
