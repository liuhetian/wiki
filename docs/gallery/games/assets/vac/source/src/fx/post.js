import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { shared } from './light.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false }));
const target = (opts = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...opts });

// 13-tap downsample; the first one also drops the near-black floor so only light glows.
const DOWN = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
  varying vec2 vUv;
  vec3 s(float x, float y) {
    vec3 c = min(texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb, vec3(12.0));
    if (uFirst > 0.5) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(0.03, 0.4, m) / (1.0 + 0.12 * m); }
    return c;
  }
  void main() {
    vec3 c = s(0., 0.) * 0.125;
    c += (s(-2., -2.) + s(2., -2.) + s(-2., 2.) + s(2., 2.)) * 0.03125;
    c += (s(0., -2.) + s(-2., 0.) + s(2., 0.) + s(0., 2.)) * 0.0625;
    c += (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * 0.125;
    gl_FragColor = vec4(c, 1.0);
  }`;

const UP = /* glsl */ `
  uniform sampler2D tLow, tSame; uniform vec2 uTexel; uniform float uKeep;
  varying vec2 vUv;
  vec3 s(float x, float y) { return texture2D(tLow, vUv + vec2(x, y) * uTexel).rgb; }
  void main() {
    vec3 c = s(0., 0.) * 4.0 + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2.0 + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.);
    gl_FragColor = vec4(texture2D(tSame, vUv).rgb + c / 16.0 * uKeep, 1.0);
  }`;

const FINAL = /* glsl */ `
  uniform sampler2D tScene, tBloom; uniform float uBloom, uTime, uAberr, uVig, uFade; uniform vec2 uRes;
  varying vec2 vUv;
  float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  void main() {
    vec2 q = vUv - 0.5;
    vec2 o = q * dot(q, q) * uAberr;
    vec3 c = vec3(texture2D(tScene, vUv + o).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - o).b);
    vec3 b = vec3(texture2D(tBloom, vUv + o * 1.5).r, texture2D(tBloom, vUv).g, texture2D(tBloom, vUv - o * 1.5).b);
    c += b * uBloom;
    // compress by the brightest channel so the hue survives: a pile of cyan stays cyan
    float m = max(c.r, max(c.g, c.b));
    float a = 0.55;
    float k = m < a ? m : a + (1.0 - a) * (1.0 - exp(-(m - a) / (1.0 - a) * 0.8));
    c *= k / max(m, 1e-4);
    c = mix(c, vec3(k), 0.4 * smoothstep(2.5, 9.0, m));
    vec2 v = q * vec2(min(uRes.x / uRes.y, 1.4), 1.0);
    c *= 1.0 - uVig * smoothstep(0.3, 0.95, length(v));
    c *= uFade;
    c = srgb(c);
    c += (h(gl_FragCoord.xy + fract(uTime * 7.1) * 311.0) - 0.5) * (1.6 / 255.0); // dither, or the dark gradients band
    gl_FragColor = vec4(c, 1.0);
  }`;

/** HDR scene → wide bloom → hue-preserving tone curve, slight colour fringing, vignette. */
export class Post {
  constructor(renderer, scene, camera, { levels = 6, samples = 4 } = {}) {
    Object.assign(this, { renderer, scene, camera, levels });
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false }); // nobody reads the depth afterwards
    this.down = Array.from({ length: this.levels }, () => target());
    this.up = Array.from({ length: this.levels - 1 }, () => target());
    this.qDown = pass({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, DOWN);
    this.qUp = pass({ tLow: { value: null }, tSame: { value: null }, uTexel: { value: new THREE.Vector2() }, uKeep: { value: 0.75 } }, UP);
    this.final = pass({
      tScene: { value: this.main.texture }, tBloom: { value: null }, uBloom: { value: 0.31 }, uTime: shared.uTime,
      uAberr: { value: 0.0075 }, uVig: { value: 0.5 }, uFade: { value: 1 }, uRes: shared.uRes,
    }, FINAL);
    this.reflectors = [];
  }

  setSize(w, h) { // device pixels
    this.main.setSize(w, h);
    for (let i = 0; i < this.levels; i++) {
      w = Math.max(2, w >> 1); h = Math.max(2, h >> 1);
      this.down[i].setSize(w, h);
      this.up[i]?.setSize(w, h);
    }
  }

  blit(quad, dst) { this.renderer.setRenderTarget(dst); quad.render(this.renderer); }

  downsample(src, dst, first) {
    const u = this.qDown.material.uniforms;
    u.tSrc.value = src.texture;
    u.uTexel.value.set(1 / src.width, 1 / src.height);
    u.uFirst.value = first ? 1 : 0;
    this.blit(this.qDown, dst);
  }

  upsample(low, same, dst, keep) {
    const u = this.qUp.material.uniforms;
    u.tLow.value = low.texture;
    u.tSame.value = same.texture;
    u.uTexel.value.set(1 / low.width, 1 / low.height);
    u.uKeep.value = keep;
    this.blit(this.qUp, dst);
  }

  render() {
    const { renderer } = this;
    for (const r of this.reflectors) r.render(this);
    renderer.setRenderTarget(this.main);
    renderer.render(this.scene, this.camera);
    this.downsample(this.main, this.down[0], true);
    for (let i = 1; i < this.levels; i++) this.downsample(this.down[i - 1], this.down[i], false);
    let low = this.down[this.levels - 1];
    for (let i = this.levels - 2; i >= 0; i--) { this.upsample(low, this.down[i], this.up[i], 0.62); low = this.up[i]; }
    this.final.material.uniforms.tBloom.value = low.texture;
    this.blit(this.final, null);
  }
}
