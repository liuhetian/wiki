// Everything in this toy is painted with ink, so no material outputs a colour. A fragment writes
//   r = ink amount 0..1 (0 bare bright sand … 1 dense black)
//   g = red pigment 0..1 (maple leaves and the seal only)
//   b = wetness 0..1 (how much the ink creeps into the paper in post)
// and the final pass turns ink into the palette of the handoff document. Nothing but `g` can ever
// produce a coloured pixel.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHT } from './config.js';

export const shared = {
  uLight: { value: new THREE.Vector3(...LIGHT).normalize() },
  uTime: { value: 0 },
  // the two ends of the rake head; whatever stands in front of it turns to a thin wash there
  uSeeA: { value: new THREE.Vector3(0, -99, 0) },
  uSeeB: { value: new THREE.Vector3(0, -99, 0) },
};

export const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3) { p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3. - 2. * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= .5; } return s / .9375; }
float fbm3(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 3; i++) { s += a * vnoise3(p); p = p * 2.07 + 5.3; a *= .5; } return s / .875; }
// smoothstep whose edge is never narrower than a pixel
float ss(float e0, float e1, float x) { float w = max(fwidth(x), 1e-5); float m = .5 * (e0 + e1), h = max(.5 * (e1 - e0), .5 * w); return smoothstep(m - h, m + h, x); }
`;

const VERT = /* glsl */ `
varying vec3 vP;   // object space
varying vec3 vW;   // world space
varying vec3 vN;   // world normal
varying vec2 vUv;
varying float vSeed;
uniform float uTime;
//DECL
void main() {
  vec3 p = position;
  vec3 n = normal;
  mat4 m = modelMatrix;
  vSeed = 0.;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    vSeed = fract(float(gl_InstanceID) * .61803);
  #endif
  //MAIN
  vP = p;
  vUv = uv;
  vec4 w = m * vec4(p, 1.);
  vW = w.xyz;
  vN = normalize(mat3(m) * n);
  //POST
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying float vSeed;
uniform vec3 uLight;
uniform float uTime;
uniform vec3 uSeeA, uSeeB;
${GLSL_NOISE}
// 1 where this fragment hides the rake head, 0 elsewhere; the rim is a dry brush
float hides() {
  vec4 p = viewMatrix * vec4(vW, 1.), a = viewMatrix * vec4(uSeeA, 1.), b = viewMatrix * vec4(uSeeB, 1.);
  vec2 P = p.xy / -p.z, A = a.xy / -a.z, AB = b.xy / -b.z - A;
  float t = clamp(dot(P - A, AB) / max(dot(AB, AB), 1e-9), 0., 1.), z = mix(a.z, b.z, t);
  if (p.z < z + .12) return 0.;
  float d = length(P - A - AB * t) * -z;
  if (d > 1.2) return 0.;
  return 1. - smoothstep(.22, .56, d + (vnoise(vec2(P.x * -z * 3., P.y * -z * 14.)) - .5) * .30);
}
//DECL
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  float nl = dot(N, uLight);
  float ink = 0., red = 0., wet = 0., a = 1.;
  //MAIN
  gl_FragColor = vec4(clamp(ink, 0., 1.), clamp(red, 0., 1.), clamp(wet, 0., 1.), a);
}
`;

/**
 * @param {object} o
 *   main      GLSL: set ink / red / wet / a from N, nl, vP, vW, vUv
 *   decl      GLSL before main() of the fragment shader
 *   vDecl, vMain, vPost   same for the vertex shader (vMain may edit p and n in object space,
 *             vPost may edit w in world space)
 *   uniforms  extra uniforms
 *   the rest goes to ShaderMaterial
 */
export function inkMaterial({ main, decl = '', vDecl = '', vMain = '', vPost = '', uniforms = {}, ...rest }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...uniforms },
    vertexShader: VERT.replace('//DECL', vDecl).replace('//MAIN', vMain).replace('//POST', vPost),
    fragmentShader: FRAG.replace('//DECL', decl).replace('//MAIN', main),
    ...rest,
  });
}

/** Copy for an outline: hard edges share one normal, so the inflated hull does not tear open. */
export function hull(g) {
  const c = g.clone();
  for (const k of Object.keys(c.attributes)) if (k !== 'position') c.deleteAttribute(k);
  const w = mergeVertices(c, 1e-3);
  w.computeVertexNormals();
  return w;
}

/** Brush contour: the back faces of a slightly inflated copy, thickness wandering like a brush. */
export function outlineMaterial({ width = 0.05, ink = 0.95, wobble = 0.7, uniforms = {}, decl = '', cut = '', vDecl = '', ...rest } = {}) {
  return inkMaterial({
    side: THREE.BackSide, ...rest,
    uniforms: { uWidth: { value: width }, uInk: { value: ink }, uWobble: { value: wobble }, ...uniforms },
    vDecl: `uniform float uWidth, uWobble; ${GLSL_NOISE.split('float fbm(')[0]} ${vDecl}`,
    vPost: /* glsl */ `
      float k = vnoise3(vP * 1.7 + vSeed * 40.) ;
      w.xyz += vN * uWidth * (1. - uWobble + uWobble * 1.8 * k * k + .12);
      vW = w.xyz;`,
    decl: `uniform float uInk; ${decl}`,
    main: `${cut} ink = uInk; wet = .7; a = 1. - .92 * hides();`,
  });
}

/**
 * Flat shadow: the object squashed onto y = 0 along the light. Blended with MAX, so overlapping
 * parts never add up and grooves under it stay readable.
 */
export function shadowMaterial({ ink = 0.2, vDecl = '', vMain = '', uniforms = {} } = {}) {
  const mat = inkMaterial({
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uInk: { value: ink }, uGround: { value: 0.012 }, ...uniforms },
    vDecl: `uniform vec3 uLight; uniform float uGround; varying float vH; ${vDecl}`,
    vMain,
    vPost: 'vH = max(w.y, 0.); w.xyz -= uLight * (max(w.y - uGround, 0.) / uLight.y); w.y = uGround; vW = w.xyz;',
    decl: 'uniform float uInk; varying float vH;',
    // paler the further the caster is from the ground
    main: 'ink = uInk / (1. + vH * .45) * (.86 + .28 * vnoise(vW.xz * 9.)); wet = 0.;',
  });
  return mat;
}
