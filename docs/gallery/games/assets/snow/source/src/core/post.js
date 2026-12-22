import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// One NaN pixel is enough for the bloom blur to turn the whole screen black, so none may get in.
// The test reads the bits: drivers are free to optimise isnan() away. The cap is far above any real
// light here; it stops a bad value that was stored as a huge number instead.
const SAFE = /* glsl */ `
  vec3 safe(vec3 c) {
    uvec3 e = floatBitsToUint(c) & 0x7f800000u;
    return e.r == 0x7f800000u || e.g == 0x7f800000u || e.b == 0x7f800000u ? vec3(0.0) : clamp(c, 0.0, 16.0);
  }
`;

// Final pass: soft shoulder for the lights, linear → sRGB, a cold vignette. No grain, no blur.
const Finish = {
  uniforms: {
    tDiffuse: { value: null },
    uAspect: { value: 1 },
    uVignette: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAspect, uVignette;
    varying vec2 vUv;
    ${SAFE}
    void main() {
      vec3 c = safe(texture2D(tDiffuse, vUv).rgb);
      vec2 q = (vUv - 0.5) * vec2(min(uAspect, 1.4), 1.0);
      float v = smoothstep(0.42, 1.0, length(q));
      c *= mix(vec3(1.0), vec3(0.42, 0.5, 0.72), v * uVignette * 1.6);
      // keep hue while rolling off above 0.8, then let very bright cores go pale
      float m = max(c.r, max(c.g, c.b));
      if (m > 0.8) {
        float nm = 0.8 + 0.2 * (1.0 - exp(-(m - 0.8) / 0.45));
        c *= nm / m;
        c = mix(c, vec3(nm), smoothstep(1.6, 6.0, m) * 0.45);
      }
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.42, 0.55, 1.0);
    this.bloom.enabled = quality !== 'low';
    const high = this.bloom.materialHighPassFilter;
    high.fragmentShader = high.fragmentShader
      .replace('void main()', `${SAFE}\nvoid main()`)
      .replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = safe(texel.rgb);');
    this.composer.addPass(this.bloom);
    this.finish = new ShaderPass(Finish);
    this.composer.addPass(this.finish);
  }

  setSize(w, h) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.finish.uniforms.uAspect.value = w / h;
  }

  render() { this.composer.render(); }
}
