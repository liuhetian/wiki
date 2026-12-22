import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Very light depth of field around a focus distance, then tone mapping. No bloom, no grain.
const FINAL = /* glsl */ `
#include <common>
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform float uAO;
uniform vec2 uRes;
uniform float uNear, uFar, uFocus, uRange, uMax, uOn;
varying vec2 vUv;
float viewZ(vec2 uv) { float d = texture2D(tDepth, uv).x; return -perspectiveDepthToViewZ(d, uNear, uFar); }
float coc(float z) { float k = (z - uFocus) / (z > uFocus ? uRange * 1.5 : uRange); return clamp(abs(k) - 0.22, 0.0, 1.0); }
// the AO map is half size: weigh its texels by depth so nothing dark or light leaks over an outline
float aoAt(vec2 uv, float z) {
  vec2 px = 1.0 / uRes; float a = 0.0, w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0) * px;
    float k = 1.0 / (0.02 + abs(viewZ(uv + o) - z));
    a += texture2D(tAO, uv + o).r * k; w += k;
  }
  return a / w;
}
void main() {
  vec4 c = texture2D(tColor, vUv);
  // warm contact shadow instead of plain grey
  float ao = uAO > 0.0 ? mix(1.0, aoAt(vUv, viewZ(vUv)), uAO) : 1.0;
  vec3 tint = mix(vec3(0.30, 0.19, 0.11), vec3(1.0), ao);
  if (uOn > 0.5) {
    float z0 = viewZ(vUv), c0 = coc(z0);
    vec3 acc = c.rgb; float w = 1.0;
    const float GA = 2.39996323;
    for (int i = 1; i < 23; i++) {
      float fi = float(i);
      float r = sqrt(fi / 23.0) * uMax;
      vec2 uv = vUv + vec2(cos(fi * GA), sin(fi * GA)) * r / uRes;
      float zi = viewZ(uv), ci = coc(zi);
      // a sample counts if its own blur reaches here; sharp things in front never bleed outwards
      float reach = zi > z0 ? min(ci, c0) : ci;
      float k = smoothstep(0.0, 1.0, reach * uMax - r + 1.0);
      acc += texture2D(tColor, uv).rgb * k; w += k;
    }
    c.rgb = acc / w;
  }
  gl_FragColor = vec4(c.rgb * tint, 1.0);
  #include <tonemapping_fragment>
  vec2 q = vUv - 0.5;
  gl_FragColor.rgb *= 1.0 - 0.16 * smoothstep(0.35, 0.95, length(q * vec2(1.15, 1.0)));
  #include <colorspace_fragment>
}`;

/** Scene → ambient occlusion → light depth of field and tone mapping. */
export class Post {
  constructor(renderer, scene, camera, quality) {
    Object.assign(this, { renderer, scene, camera, quality });
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    const make = (samples, depth) => new THREE.WebGLRenderTarget(s.x, s.y, {
      type: THREE.HalfFloatType, samples,
      depthTexture: depth ? new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType) : null,
    });
    this.main = make(quality === 'low' ? 2 : 4, true);
    this.ao = quality === 'high';
    if (this.ao) {
      this.gtao = new GTAOPass(scene, camera, s.x >> 1, s.y >> 1);
      this.gtao.setGBuffer(this.main.depthTexture, undefined);
      this.gtao.output = GTAOPass.OUTPUT.Off;
      this.gtao.updateGtaoMaterial({ radius: 1.3, distanceExponent: 1.5, thickness: 1.4, scale: 1.1, samples: 12 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    }
    this.final = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: this.main.depthTexture }, tAO: { value: this.ao ? this.gtao.gtaoMap : null }, uAO: { value: this.ao ? 0.95 : 0 }, uRes: { value: s.clone() },
        uNear: { value: 1 }, uFar: { value: 100 }, uFocus: { value: 30 }, uRange: { value: 30 }, uMax: { value: 5 }, uOn: { value: quality === 'low' ? 0 : 1 },
      },
    });
    this.quad = new FullScreenQuad(this.final);
  }

  setSize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.main.setSize(s.x, s.y);
    if (this.ao) this.gtao.setSize(s.x >> 1, s.y >> 1);
    this.final.uniforms.uRes.value.copy(s);
  }

  /** focus: distance kept sharp; range: how far from it the blur saturates; amount 0..1 */
  render(focus, range, amount = 1) {
    const { renderer, final, camera } = this;
    const u = final.uniforms;
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    u.uFocus.value = focus; u.uRange.value = range;
    u.uMax.value = (u.uRes.value.y / 150) * amount;
    const tm = renderer.toneMapping;
    renderer.setRenderTarget(this.main);
    renderer.render(this.scene, camera);
    if (this.ao) this.gtao.render(renderer, null, this.main);
    u.tColor.value = this.main.texture;
    renderer.setRenderTarget(null);
    renderer.toneMapping = tm;
    this.quad.render(renderer);
  }
}
