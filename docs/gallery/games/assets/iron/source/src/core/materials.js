// Materials for everything that is not cloth. Vertex colours carry the palette; the `aPattern`
// attribute from geo.js picks a surface treatment in the shader.
import * as THREE from 'three';
import { GLSL_NOISE } from './glsl.js';

/** A tiny photo studio to reflect: big soft window upper left, warm table below. */
export function createEnvironment(renderer) {
  const s = new THREE.Scene();
  const add = (w, h, color, i, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  const room = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0xb8b2a6, side: THREE.BackSide }));
  s.add(room);
  // the window: four panes with dark bars between, so that it reads as a window in the enamel
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 3.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(22), side: THREE.DoubleSide }));
    const g = new THREE.Group(); g.add(m); m.position.set(a * 2.8, b * 2.2, 0);
    g.position.set(-8, 19, -7); g.lookAt(0, 0, 0); s.add(g);
  }
  add(5, 12, 0xfff4e4, 2.4, [16, 10, 4]);
  add(30, 30, 0xbfa987, 0.75, [0, -12, 0]);
  add(18, 2.2, 0x4a443e, 1, [6, 17, 4]); // dark shapes give metal something to show
  add(2.4, 14, 0x4a443e, 1, [9, 14, -8]);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.008, 0.1, 100).texture;
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  pm.dispose();
  return tex;
}

const PATTERN = /* glsl */ `
varying vec3 vLoc; varying float vPat;
vec3 surface(vec3 col, inout float rough, inout vec3 bump) {
  if (vPat < 0.5) return col;
  if (vPat < 1.5) { // wood: long grain along local x
    float g = fbm(vec2(vLoc.x * 1.1, (vLoc.z + vLoc.y * 0.6) * 13.0));
    float fine = vnoise(vec2(vLoc.x * 3.0, (vLoc.z - vLoc.y * 0.4) * 70.0));
    float ring = 0.5 + 0.5 * sin((vLoc.z * 9.0 + vLoc.y * 5.0 + g * 4.0 + sin(vLoc.x * 1.7) * 0.5) * 3.0);
    rough = 0.30 + 0.16 * g;
    col = mix(col, col * vec3(0.56, 0.46, 0.38), smoothstep(0.35, 0.85, ring * 0.55 + g * 0.6) * 0.75);
    return col * (0.88 + 0.26 * fine);
  }
  if (vPat < 2.5 || (vPat > 4.5 && vPat < 5.5)) { // wound thread: fine ridges round the axis (local y, or z when lying), slightly slanted
    vec3 q = vPat > 4.5 ? vLoc.xzy : vLoc;
    float t = (q.y + sin(atan(q.z, q.x)) * 0.02) * 92.0;
    float r = abs(sin(t));
    float n = vnoise(vec2(floor(t / 3.14159) * 3.1, atan(q.z, q.x) * 1.5));
    float tilt = cos(t) * sign(sin(t)) * 0.4;
    rough = 0.72; bump = vPat > 4.5 ? vec3(0.0, 0.0, tilt) : vec3(0.0, tilt, 0.0);
    return col * (0.64 + 0.38 * r) * (0.90 + 0.2 * n);
  }
  if (vPat < 3.5) { // felt / woven
    float n = vnoise(vLoc.xz * 46.0) * 0.6 + vnoise(vLoc.xz * 110.0 + vLoc.y * 60.0) * 0.4;
    rough = 1.0;
    return col * (0.82 + 0.34 * n);
  }
  if (vPat < 4.5) { // wood with the grain along local z
    float g = fbm(vec2(vLoc.z * 1.2, (vLoc.x + vLoc.y * 0.7) * 10.0));
    rough = 0.55;
    return col * (0.76 + 0.44 * g);
  }
  // printed cottons: stripes, dots, checks, sprigs
  float weave = 0.9 + 0.2 * vnoise(vLoc.xz * vec2(95.0, 40.0)) * vnoise(vLoc.zx * vec2(95.0, 40.0)) + 0.08 * vnoise(vLoc.xz * 14.0);
  rough = 1.0;
  vec3 cream = vec3(0.86, 0.79, 0.66);
  vec2 p = vLoc.xz;
  if (vPat < 6.5) { float a = abs(fract(p.x * 2.6) - 0.5); col = mix(col, cream, smoothstep(0.33, 0.35, a) * 0.9); }
  else if (vPat < 7.5) { vec2 q = p * 2.9; q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5; float d = length(fract(q) - 0.5); col = mix(cream, col, smoothstep(0.17, 0.20, d)); }
  else if (vPat < 8.5) { vec2 q = step(0.5, fract(p * 2.2)); col = mix(cream, col, 0.12 + 0.44 * (q.x + q.y)); }
  else { vec2 q = p * 2.1; q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5; vec2 f = fract(q) - 0.5; float a = atan(f.y, f.x); float d = length(f) - 0.2 * (0.6 + 0.4 * abs(cos(a * 2.5))); col = mix(cream, col, smoothstep(-0.01, 0.02, d)); col = mix(vec3(0.72, 0.42, 0.06), col, smoothstep(0.045, 0.06, length(f))); }
  return col * weave;
}
`;

export function patchPattern(mat, key) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPattern; varying vec3 vLoc; varying float vPat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position; vPat = aPattern;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${PATTERN}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 pBump = vec3(0.0); diffuseColor.rgb = surface(diffuseColor.rgb, roughnessFactor, pBump);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(pBump, 0.0)).xyz);');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Enamel of the iron: a painted spray of flowers on each side, a gold line, the odd speck. */
function paintShell(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vLoc;
        ${GLSL_NOISE}
        float petals(vec2 p, float n, float r) { float a = atan(p.y, p.x); return length(p) - r * (0.62 + 0.38 * abs(cos(a * n * 0.5))); }
        float leafD(vec2 p, vec2 c, float a, float l) { p -= c; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; return length(vec2(p.x, abs(p.y) + l * 0.55)) - l * 0.80; }
        float segD(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
        void ink(inout vec3 c, vec3 k, float d) { float w = fwidth(d) + 0.002; c = mix(c, k, 1.0 - smoothstep(-w, w, d)); }
        vec3 paint(vec3 c, vec3 l) {
          if (l.y < 0.52) return c;
          vec2 p = vec2(l.x + 0.62, abs(l.z) - 0.74);
          vec3 green = vec3(0.12, 0.27, 0.10), rose = vec3(0.60, 0.085, 0.16), pale = vec3(0.88, 0.42, 0.42), gold = vec3(0.74, 0.44, 0.06);
          ink(c, green, segD(p, vec2(-0.46, 0.10), vec2(0.02, 0.0)) - 0.011);
          ink(c, green, segD(p, vec2(0.02, 0.0), vec2(0.56, -0.02)) - 0.011);
          ink(c, green, leafD(p, vec2(-0.20, 0.13), 0.7, 0.14)); ink(c, green, leafD(p, vec2(-0.27, -0.01), -0.5, 0.13));
          ink(c, green, leafD(p, vec2(0.30, 0.09), -0.6, 0.13)); ink(c, green, leafD(p, vec2(0.36, -0.10), 0.6, 0.12));
          ink(c, rose, petals(p - vec2(0.03, 0.0), 5.0, 0.155)); ink(c, pale, petals(p - vec2(0.03, 0.0), 5.0, 0.085)); ink(c, gold, length(p - vec2(0.03, 0.0)) - 0.034);
          ink(c, pale, petals(p - vec2(-0.47, 0.10), 5.0, 0.085)); ink(c, gold, length(p - vec2(-0.47, 0.10)) - 0.022);
          ink(c, pale, petals(p - vec2(0.57, -0.02), 5.0, 0.075)); ink(c, gold, length(p - vec2(0.57, -0.02)) - 0.020);
          return c;
        }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = paint(diffuseColor.rgb, vLoc);\ndiffuseColor.rgb *= 0.985 + 0.03 * vnoise(vLoc.xz * 60.0);');
  };
  mat.customProgramCacheKey = () => 'iron-shell';
  return mat;
}

export function createMaterials(envMap) {
  return {
    shell: paintShell(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.1, ior: 2.1, clearcoat: 1, clearcoatRoughness: 0.02, envMap, envMapIntensity: 0.5 })),
    matte: patchPattern(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMap, envMapIntensity: 0.4 }), 'iron-matte'),
    enamel: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, ior: 1.8, clearcoat: 1, clearcoatRoughness: 0.05, envMap, envMapIntensity: 0.45 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 1, envMap, envMapIntensity: 0.95 }),
  };
}
