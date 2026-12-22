import * as THREE from 'three';
import { mulberry32 } from './rand.js';

// ------------------------------------------------------------------ shared random data
/** 64³ white noise: rgb nudges the normal, a the brightness. Mipmaps fade it out with distance. */
function makeGrain() {
  const n = 64, rnd = mulberry32(5), d = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 256;
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** 64² random table read by both JS and GLSL, so a slice breaks up where its grains appear. */
const CELL_N = 64;
const cellData = new Uint8Array(CELL_N * CELL_N * 4);
{ const r = mulberry32(17); for (let i = 0; i < cellData.length; i++) cellData[i] = r() * 256; }
function makeCells() {
  const t = new THREE.DataTexture(cellData, CELL_N, CELL_N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

/** Random value 0..1 of the irregular cell containing (x, y); same maths as cellRand in GLSL. */
export function cellRand(x, y, sx, sy) {
  const px = x / sx, py = y / sy, ix = Math.floor(px), iy = Math.floor(py);
  let best = 9, val = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j;
    const k = ((((cy % CELL_N) + CELL_N) % CELL_N) * CELL_N + (((cx % CELL_N) + CELL_N) % CELL_N)) * 4;
    const dx = cx + cellData[k] / 255 - px, dy = cy + cellData[k + 1] / 255 - py, d = dx * dx + dy * dy;
    if (d < best) { best = d; val = cellData[k + 2] / 255; }
  }
  return val;
}

/** Break-up value of a spot inside a slice: irregular in x-y, and again along the thickness. */
export function chipRand(x, y, z, sx, sy) { const v = cellRand(x, y, sx, sy) + cellRand(z + 17, y + 5, 0.19, sy * 1.6); return v - Math.floor(v); }

export const OCC_HALF = 11; // the height map covers [-11, 11] around its centre
export const shared = {
  uTime: { value: 0 },
  uGrain: { value: makeGrain() },
  uCells: { value: makeCells() },
  uOcc: { value: null },
  uOccC: { value: new THREE.Vector2(0, 1) },
  uBg: { value: new THREE.Color(0xfbe9ee) },
  uKeyDir: { value: new THREE.Vector3(-0.42, 1, 0.34).normalize() },
  // a thing hovering over the sand (knife, plate): centre x, height, centre z, strength; half size x, z
  uHover: { value: new THREE.Vector4(0, 9, 0, 0) },
  uHoverHalf: { value: new THREE.Vector2(1, 1) },
};

/** Wavy knife: offset of the cut along z as a function of x. */
export const WAVE_A = 0.085, WAVE_K = (Math.PI * 2) / 0.44;
export const waveZ = (x) => WAVE_A * Math.sin(WAVE_K * x);
export const waveD = (x) => WAVE_A * WAVE_K * Math.cos(WAVE_K * x);

// ------------------------------------------------------------------ GLSL
export const GLSL_COMMON = /* glsl */ `
precision highp sampler3D;
uniform float uTime;
uniform sampler3D uGrain;
uniform sampler2D uCells;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float cellRand(vec2 p, vec2 s) {
  p /= s; vec2 ip = floor(p); float best = 9.0, v = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ivec2(ip) + ivec2(i, j);
    vec4 t = texelFetch(uCells, c & ivec2(${CELL_N - 1}), 0);
    vec2 d = vec2(c) + t.xy - p; float l = dot(d, d);
    if (l < best) { best = l; v = t.z; }
  }
  return v;
}
float chipRand(vec3 p, vec2 s) { return fract(cellRand(p.xy, s) + cellRand(vec2(p.z + 17.0, p.y + 5.0), vec2(0.19, s.y * 1.6))); }
`;

/**
 * Studio light for everything matte. One huge softbox overhead: a soft, offset shadow and ambient
 * occlusion, both read from a top-down height map of the scene (uOcc), so they are wide and free of
 * noise. No specular term anywhere in here.
 */
export const GLSL_STUDIO = /* glsl */ `
#ifndef SOFT
#define SOFT 0.06
#endif
uniform sampler2D uOcc;
uniform vec2 uOccC;
uniform vec3 uBg, uKeyDir;
uniform vec4 uHover;
uniform vec2 uHoverHalf;
float occH(vec2 xz, float lod) { return textureLod(uOcc, (xz - uOccC) / ${(OCC_HALF * 2).toFixed(1)} + 0.5, lod).r; }
#ifndef AO_DIRS
#define AO_DIRS 8
#define AO_RINGS 3
#define SH_STEPS 6
#endif
float softShadow(vec3 p) {
  vec2 sl = uKeyDir.xz / uKeyDir.y;
  float s = 1.0;
  for (int i = 0; i < SH_STEPS; i++) {
    float f = float(i) * 6.0 / float(SH_STEPS), t = 0.14 + 0.30 * f + 0.085 * f * f;  // height climbed along the ray
    float w = SOFT + t * 0.62;                                                        // penumbra grows with distance
    float h = occH(p.xz + sl * t, log2(1.0 + w * 9.0));
    s = min(s, 1.0 - smoothstep(-w, w * 1.1, h - p.y - t));
  }
  return s;
}
float skyAO(vec3 p, vec3 n) {
  float sum = 0.0, wsum = 0.0;
  for (int i = 0; i < AO_DIRS; i++) {
    float a = (float(i) + 0.35) * 6.2831853 / float(AO_DIRS);
    vec2 d = vec2(cos(a), sin(a));
    float w = clamp(dot(d, n.xz) + 0.8 * (1.0 - length(n.xz)), 0.0, 1.0);
    if (w < 0.05) continue;
    float hz = 0.0;
    for (int j = 0; j < AO_RINGS; j++) {
      float r = (0.22 + SOFT) * pow(2.6, float(j) * 3.0 / float(AO_RINGS));
      float k = max(occH(p.xz + d * r, log2(1.0 + (r + SOFT) * 5.5)) - p.y, 0.0);
      k = k * k / (k * k + r * r) * (1.0 - 0.045 * r);
      hz = AO_RINGS > 3 ? max(hz, k) * 0.5 + (hz + k - hz * k) * 0.5 : max(hz, k);
    }
    sum += w * hz; wsum += w;
  }
  return 1.0 - sum / max(wsum, 1e-3);
}
float hoverShade(vec3 p) {
  float h = uHover.y - p.y;
  if (uHover.w <= 0.0 || h < -0.05) return 1.0;
  float pen = 0.10 + max(h, 0.0) * (uHoverHalf.y < 0.2 ? 0.20 : 0.6); // the blade keeps a readable line: that is where it will cut
  vec2 q = p.xz - uHover.xz + uKeyDir.xz / uKeyDir.y * max(h, 0.0) * 0.5;
  vec2 a = (q + uHoverHalf) / pen, b = (q - uHoverHalf) / pen;
  vec2 c = 0.5 * (a / sqrt(1.0 + a * a) - b / sqrt(1.0 + b * b));
  return 1.0 - uHover.w * c.x * c.y;
}
vec3 studio(vec3 albedo, vec3 n, vec3 p, float ao, float sh) {
  float nl = dot(n, uKeyDir), key = max((nl + 0.12) / 1.12, 0.0);
  sh = mix(0.78, sh, smoothstep(0.02, 0.36, nl)); // faces turned from the light have no shadow edge to show
  float up = n.y * 0.5 + 0.5;
  float fill = max(dot(n, normalize(vec3(-0.30, 0.24, 1.0))), 0.0);
  vec3 sky = vec3(1.0, 0.995, 0.985), bounce = mix(vec3(1.0), uBg, 0.8);
  float occ = mix(0.58, 1.0, ao);
  vec3 e = sky * (key * 0.48 * mix(0.42, 1.0, sh) + (0.22 + 0.28 * up) * occ)
         + bounce * ((1.0 - up) * 0.24 + max(-n.y, 0.0) * 0.26) * occ
         + sky * (fill * 0.42 * mix(0.80, 1.0, sh)) * mix(0.6, 1.0, ao);
  e = mix(e, 0.85 + 0.17 * (1.0 - exp(-(e - 0.85) / 0.17)), step(0.85, e)); // soft shoulder: white sand keeps its shape
  // dark parts of pastel sand stay warm and coloured instead of going grey
  vec3 c = albedo * e;
  float l = clamp(1.0 - dot(e, vec3(0.333)), 0.0, 1.0);
  return c * mix(vec3(1.0), albedo / max(max(albedo.r, albedo.g), albedo.b), l * 0.34);
}
`;

/**
 * Turns smooth geometry into sand: grain in the normal and brightness, sparse tiny glints.
 * Grains are little balls, so on a face seen at an angle they must not look squashed like a printed
 * pattern: grainUV stretches the lookup along the foreshortened direction. It is worked out for the
 * default camera, not the live one, so the grain never swims.
 */
export const GLSL_SAND = /* glsl */ `
vec3 grainUV(vec3 q, vec3 n, float least) {
  const vec3 V = vec3(-0.3899, 0.3523, 0.8508);
  // snapped to the nearest axis: on round surfaces a smoothly turning stretch would draw swirls
  vec3 a = abs(n); n = a.x > max(a.y, a.z) ? vec3(sign(n.x), 0.0, 0.0) : a.y > a.z ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
  float c = dot(V, n); vec3 t = V - n * c; float l = length(t);
  if (l < 0.05) return q;
  t /= l;
  return q - t * dot(q, t) * (1.0 - clamp(abs(c), least, 1.0));
}
vec3 sandNormal(vec3 n, vec3 q, float amp, out float tone, out float glint) {
  vec4 a = texture(uGrain, q * 1.45), b = texture(uGrain, q * 0.71 + 0.37), c = texture(uGrain, q * 0.10 + 0.11);
  a = clamp((a - 0.5) * 1.75, -0.55, 0.55); b = clamp((b - 0.5) * 1.3, -0.5, 0.5); c -= 0.5; // harder edges: separate grains, not felt
  vec3 d = a.rgb * 1.05 + b.rgb * 0.55 + c.rgb * 0.10;
  tone = 1.0 + (a.a * 0.46 + b.a * 0.20 + c.a * 0.05) * amp;
  glint = smoothstep(0.50, 0.55, a.g) * smoothstep(0.12, 0.40, a.b);
  return normalize(n + d * amp);
}
`;

const NAMES = ['uTime', 'uGrain', 'uCells', 'uOcc', 'uOccC', 'uBg', 'uKeyDir', 'uHover', 'uHoverHalf'];
/**
 * ShaderMaterial with the shared uniforms plugged in (by reference) and a twin for the height map
 * pass: same vertex shader, writes world height. Occluders carry it in userData.heightMat.
 */
export function studioMaterial({ uniforms = {}, vertex, fragment, defines = {}, side = THREE.DoubleSide, transparent = false, height = true }) {
  const u = { ...uniforms };
  for (const n of NAMES) u[n] = shared[n];
  const make = (h) => {
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: fragment, defines: h ? { ...defines, HEIGHT: 1 } : { ...defines }, side: h ? THREE.DoubleSide : side, transparent: !h && transparent });
    m.toneMapped = false;
    return m;
  };
  const mat = make(false);
  mat.userData.heightMat = height ? make(true) : null;
  return mat;
}

/** Matte studio material with a flat colour per vertex: tools, turntable, mould, balls. */
export function matteMaterial({ color = 0xffffff, vertexColors = false, grain = 0.1, opacity = 1, sheen = 0, instanced = false, height = true } = {}) {
  return studioMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uSheen: { value: sheen }, uGrainAmp: { value: grain } },
    defines: { ...(vertexColors ? { VCOL: 1 } : {}), ...(instanced ? { INST: 1 } : {}) },
    transparent: opacity < 1,
    height,
    vertex: /* glsl */ `
      ${vertexColors ? 'attribute vec3 color;' : ''}
      varying vec3 vP, vN, vO, vC;
      void main() {
        vC = vec3(1.0);
        #ifdef VCOL
        vC = color;
        #endif
        vec4 w = vec4(position, 1.0); vec3 n = normal;
        #ifdef INST
        w = instanceMatrix * w; n = mat3(instanceMatrix) * n; vC *= instanceColor;
        #endif
        vO = position; w = modelMatrix * w; vP = w.xyz; vN = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragment: /* glsl */ `
      ${GLSL_COMMON}${GLSL_STUDIO}${GLSL_SAND}
      uniform vec3 uColor; uniform float uOpacity, uSheen, uGrainAmp;
      varying vec3 vP, vN, vO, vC;
      void main() {
        #ifdef HEIGHT
        gl_FragColor = vec4(vP.y, 0.0, 0.0, 1.0);
        #else
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < -0.2) n = -n;
        float tone, gl; vec3 m = sandNormal(n, vO * 1.6, uGrainAmp, tone, gl);
        vec3 q = vP + n * 0.06;
        vec3 c = studio(vC * uColor * tone, m, vP, skyAO(q, n), softShadow(q));
        // satin plastic: one broad, faint lobe (handles only)
        vec3 h = normalize(v + normalize(vec3(-0.5, 1.0, 0.5)));
        c += uSheen * pow(max(dot(n, h), 0.0), 18.0);
        gl_FragColor = vec4(c, uOpacity);
        #endif
      }`,
  });
}
