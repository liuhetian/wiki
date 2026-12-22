import * as THREE from 'three';
import { PALETTE, INK } from './config.js';
import { GLSL_NOISE } from './ink.js';
import { paperTexture } from './paper.js';

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(5)).join(', ')})`; };

/**
 * The scene is drawn as ink into one multisampled target; this pass lays it on paper:
 * wet dark ink creeps a little along the fibres, the paper's tooth breaks it up, and the result is
 * looked up in the palette. No bloom, no depth of field, no vignette.
 */
export class InkPost {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.target = new THREE.WebGLRenderTarget(4, 4, { samples: quality === 'low' ? 2 : 4, type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false });
    this.target.texture.colorSpace = THREE.NoColorSpace;
    const taps = quality === 'low' ? 0 : quality === 'mid' ? 8 : 14;
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tInk: { value: this.target.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uPaper: { value: 1 }, uVeil: { value: 0 }, uSheet: { value: paperTexture() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tInk, uSheet; uniform vec2 uRes; uniform float uPx, uPaper, uVeil;
        ${GLSL_NOISE}
        vec3 ramp(float t) {
          vec3 c = mix(${rgb(PALETTE.sandLit)}, ${rgb(PALETTE.paper)}, clamp(t / ${INK.paper}, 0., 1.));
          c = mix(c, ${rgb(PALETTE.groove)}, clamp((t - ${INK.paper}) / ${(INK.groove - INK.paper).toFixed(4)}, 0., 1.));
          c = mix(c, ${rgb(PALETTE.pale)}, clamp((t - ${INK.groove}) / ${(INK.pale - INK.groove).toFixed(4)}, 0., 1.));
          c = mix(c, ${rgb(PALETTE.mid)}, clamp((t - ${INK.pale}) / ${(INK.mid - INK.pale).toFixed(4)}, 0., 1.));
          return mix(c, ${rgb(PALETTE.dense)}, clamp((t - ${INK.mid}) / ${(1 - INK.mid).toFixed(4)}, 0., 1.));
        }
        void main() {
          vec2 px = gl_FragCoord.xy / uPx;            // css pixels
          vec4 s = texture2D(tInk, vUv);
          float ink = s.r, red = s.g;

          // xuan paper: felted fibres over a fine tooth
          vec2 sheet = texture2D(uSheet, px / 512.).rg;
          float fibre = sheet.r, cloud = sheet.g;
          float tooth = vnoise(px * .9) * .55 + hash12(floor(px * 1.5)) * .45;

          #if TAPS > 0
            // creep: only wet, dark ink spreads, further where the fibres lead it
            float sum = 0., w = 0.;
            float a0 = hash12(floor(px * .5)) * 6.283;
            float R = uPx * (1.5 + 7. * fibre * fibre);
            for (int i = 0; i < TAPS; i++) {
              float f = (float(i) + .5) / float(TAPS);
              float a = a0 + float(i) * 2.39996, r = sqrt(f) * R;
              vec4 q = texture2D(tInk, vUv + vec2(cos(a), sin(a)) * r / uRes);
              sum += max(q.r - .12, 0.) * q.b * (1. - q.g); w += 1.;
            }
            float creep = sum / w * 1.12;
            ink = max(ink, mix(ink, creep, .72 * step(ink, creep)));
          #endif

          // between two gardens the picture sinks into the paper and another one comes up
          if (uVeil > 0.) {
            float n = cloud * .7 + fibre * .3, k = smoothstep(n - .12, n + .22, uVeil * 1.2);
            ink = mix(ink, ${INK.paper}, k); red *= 1. - k;
          }

          // tooth of the paper shows in the half tones, not in bare paper or solid black
          float half_ = smoothstep(.04, .30, ink) * (1. - smoothstep(.80, 1., ink));
          ink += (tooth - .5) * .13 * half_ * uPaper;
          ink += ((fibre - .38) * .050 + (cloud - .5) * .012 + (tooth - .5) * .014) * uPaper;
          ink = clamp(ink, 0., 1.);

          vec3 c = ramp(ink);
          vec3 pig = ${rgb(PALETTE.red)} * (1. - .62 * clamp(ink - .05, 0., 1.)) + vec3(.06, .04, .035) * (tooth - .5);
          c = mix(c, pig, clamp(red, 0., 1.));
          gl_FragColor = vec4(c, 1.);
        }`,
      defines: { TAPS: taps },
    });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad.frustumCulled = false;
    this.flat = new THREE.Scene(); this.flat.add(this.quad);
    this.clear = new THREE.Color().setRGB(INK.paper, 0, 0, THREE.LinearSRGBColorSpace);
  }

  setSize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target.setSize(s.x, s.y);
    this.mat.uniforms.uRes.value.copy(s);
    this.mat.uniforms.uPx.value = this.renderer.getPixelRatio();
  }

  /** Build every shader now, also of things still hidden, so nothing stutters when it first shows. */
  warm() {
    const r = this.renderer;
    r.setRenderTarget(this.target); r.compile(this.scene, this.camera); r.setRenderTarget(null); r.compile(this.flat, this.camera);
  }

  render() {
    const r = this.renderer;
    r.info.reset();
    r.setRenderTarget(this.target);
    r.setClearColor(this.clear, 1);
    r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    r.render(this.flat, this.camera);
  }
}
