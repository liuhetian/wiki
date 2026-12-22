import * as THREE from 'three';
import { C, D } from './palette.js';

/** Uniforms every material shares: sun direction and the light patch of an unseen window. */
export const shared = {
  uSunDir: { value: new THREE.Vector3(-0.62, 0.66, -0.5).normalize() },
  uTime: { value: 0 },
  uShade: { value: 0.28 }, // how much direct light is left outside the window patch
  uFillDir: { value: new THREE.Vector3(0, 0.1, 1) }, // soft bounce from behind the viewer, world space, almost level
  uFill: { value: new THREE.Color(0.43, 0.415, 0.385) },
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
`;

// Sunlight through a tall window with two glazing bars, one window per stretch of floor. The point
// is traced along the sun ray down to the floor, so toys and floor agree on where the light ends.
const GLSL_WINDOW = /* glsl */ `
uniform vec3 uSunDir;
uniform float uShade;
uniform vec3 uFillDir;
uniform vec3 uFill;
float sstep(float a, float b, float x) { return smoothstep(a, b, x); }
float windowLight(vec3 wp) {
  vec2 p = wp.xz - uSunDir.xz / uSunDir.y * wp.y;
  p.x += p.y * -0.42;                         // the patch leans with the sun
  float u = mod(p.x - 1.5, ${D.L.toFixed(1)}) - ${(D.L / 2).toFixed(1)};
  float v = p.y + 0.5;
  float hw = 20.0, hh = 10.4, s = 1.5;
  float inside = sstep(-hw - s, -hw + s, u) * (1.0 - sstep(hw - s, hw + s, u)) * sstep(-hh - s, -hh + s, v) * (1.0 - sstep(hh - s, hh + s, v));
  float b1 = abs(abs(u) - 6.8), b2 = abs(v - 1.0);
  float bars = max(1.0 - sstep(0.25, 1.35, b1), 1.0 - sstep(0.2, 1.25, b2));
  return mix(uShade, 1.0, inside * (1.0 - 0.8 * bars));
}
`;

// Wood: p runs along the grain in y. Returns tint multiplier in x, fine fibre in y.
const GLSL_WOOD = /* glsl */ `
// Pigment lifted a little and softened, so paint under this light comes out at its swatch colour.
vec3 paintTone(vec3 c) { return mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.07) * 1.22 + 0.012; }
vec2 woodAt(vec3 p) {
  float px = length(fwidth(p));
  float warp = vnoise3(vec3(p.x * 0.9, p.y * 0.3, p.z * 0.9));
  float r = (p.x * 0.8 + p.z * 0.55 + warp * 1.5) * 5.5;
  float f = fract(r);
  // each ring darkens slowly and ends in a crisp edge
  float ring = 1.0 - smoothstep(0.0, 0.82, f) * (1.0 - smoothstep(0.86, 1.0, f));
  ring = mix(ring, 0.6, smoothstep(0.05, 0.16, px));
  float fibre = vnoise3(vec3(p.x * 24.0, p.y * 1.3, p.z * 24.0));
  float pore = smoothstep(0.7, 0.86, vnoise3(vec3(p.x * 46.0, p.y * 3.2, p.z * 46.0) + 5.0));
  fibre = mix(fibre - pore * 0.55, 0.45, smoothstep(0.03, 0.1, px));
  return vec2(ring, fibre);
}
`;

/**
 * Adds world position (vWPos, instancing-aware), noise, wood helpers and the window light to a
 * standard material. Same hooks as the starter kit: key, uniforms, vertexDecl, vertexMain,
 * fragmentDecl, fragmentColor, fragmentRough.
 */
export function patchStandard(mat, o) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, o.uniforms ?? {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${o.vertexDecl ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertexMain ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wp4 = instanceMatrix * wp4;\n#endif\n vWPos = (modelMatrix * wp4).xyz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${GLSL_NOISE}\n${GLSL_WINDOW}\n${GLSL_WOOD}\n${o.fragmentDecl ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat mRough = roughness;\n${o.fragmentColor ?? ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mRough;')
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          float wl = windowLight(vWPos);
          reflectedLight.directDiffuse *= wl; reflectedLight.directSpecular *= wl;
          #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= wl;
          #endif
          // upright faces turned to the viewer would sit in their own shadow; lift them without washing out the floor
          float up = max(0.0, dot(normal, normalize((viewMatrix * vec4(uFillDir, 0.0)).xyz)));
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * up;
        }`,
      );
  };
  mat.customProgramCacheKey = () => o.key;
  return mat;
}

/** Thin clear varnish over the wood on the best quality setting, plain satin otherwise. */
const lacquered = (on, o, coat = 0.5, rough = 0.3) => (on ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: coat, clearcoatRoughness: rough }) : new THREE.MeshStandardMaterial((({ specularIntensity, ...rest }) => rest)(o)));

/** Everything built with Builder: raw wood, or flat paint that shows the wood along worn edges. */
export function createWoodMaterial(lacquer = false) {
  const m = lacquered(lacquer, { vertexColors: true, roughness: 0.46, shadowSide: THREE.DoubleSide });
  return patchStandard(m, {
    key: lacquer ? 'wood+' : 'wood',
    vertexDecl: 'attribute vec3 aLoc; attribute vec2 aInfo; varying vec3 vLoc; varying vec2 vInfo;',
    vertexMain: 'vLoc = aLoc; vInfo = aInfo;',
    fragmentDecl: 'varying vec3 vLoc; varying vec2 vInfo;',
    fragmentColor: /* glsl */ `
      {
        vec2 w = woodAt(vLoc);
        vec3 base = diffuseColor.rgb;
        vec3 bare = mix(base, vec3(0.685, 0.485, 0.254), step(0.5, vInfo.x));
        vec3 wood = bare * mix(vec3(0.83, 0.79, 0.72), vec3(1.03), w.x) * (0.92 + 0.15 * w.y);
        vec3 paint = paintTone(base) * (0.965 + 0.05 * w.y);
        float wear = vnoise3(vLoc * vec3(2.6, 1.5, 2.6) + 7.0) * 0.75 + vnoise3(vLoc * 11.0) * 0.25;
        float chip = smoothstep(0.71, 0.76, wear * 0.6 + vInfo.y * 0.36);
        diffuseColor.rgb = mix(wood, paint, vInfo.x * (1.0 - chip * 0.85));
        mRough = mix(0.56, 0.36, vInfo.x * (1.0 - chip)) + 0.06 * w.y;
      }
    `,
  });
}

/** Dominoes: instanced block, front and back painted per instance, bare wood around the sides. */
export function createDominoMaterial(lacquer = false) {
  const m = lacquered(lacquer, { color: 0xffffff, roughness: 0.4, shadowSide: THREE.DoubleSide, specularIntensity: 0.6 }, 0.1, 0.5); // thin and satin: a whole fallen line can face straight into the glare
  return patchStandard(m, {
    key: lacquer ? 'domino+' : 'domino',
    vertexDecl: `attribute vec3 aFront; attribute vec3 aBack; attribute vec2 aState;
      varying vec3 vFront; varying vec3 vBack; varying vec2 vState; varying vec3 vObj; varying vec3 vObjN;`,
    vertexMain: 'vFront = aFront; vBack = aBack; vState = aState; vObj = position; vObjN = normal;',
    fragmentDecl: 'varying vec3 vFront; varying vec3 vBack; varying vec2 vState; varying vec3 vObj; varying vec3 vObjN;',
    fragmentColor: /* glsl */ `
      {
        float seed = vState.y * 61.0;
        vec3 lp = vObj + vec3(seed, seed * 1.7, seed * 0.6);
        vec2 w = woodAt(lp);
        vec3 wood = vec3(0.70, 0.505, 0.275) * mix(vec3(0.84, 0.80, 0.73), vec3(1.04), w.x) * (0.92 + 0.15 * w.y);
        // painted panel on both big faces, stopping just short of the bevel
        vec2 q = abs(vObj.xy) - vec2(${(D.W / 2 - 0.075).toFixed(3)}, ${(D.H / 2 - 0.075).toFixed(3)});
        float edge = max(q.x, q.y);
        // brushed edge: nearly straight, with a chip here and there
        float ragged = (vnoise3(lp * 13.0) - 0.5) * 0.016 + (vnoise3(lp * 2.1) - 0.5) * 0.02 + smoothstep(0.76, 0.9, vnoise3(lp * 4.3 + 9.0)) * 0.055;
        float panel = (1.0 - smoothstep(-0.012, 0.012, edge + ragged)) * smoothstep(0.75, 0.9, abs(vObjN.z));
        // standing, both faces read as the front colour; tipping over wipes the back one in from the top
        float wipe = smoothstep(-0.07, 0.07, vObj.y / 2.0 + 0.5 - (1.1 - vState.x * 1.24));
        vec3 paint = vObjN.z > 0.0 ? vFront : mix(vFront, vBack, wipe);
        paint = paintTone(paint) * (0.955 + 0.06 * w.y + 0.02 * w.x);
        diffuseColor.rgb = mix(wood, paint, panel);
        mRough = mix(0.6, 0.56, panel) + 0.05 * w.y;
      }
    `,
  });
}

/** Endless board floor in world space. */
export function createFloorMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: C.floor, roughness: 0.5 });
  return patchStandard(m, {
    key: 'floor',
    uniforms: { uSeam: { value: new THREE.Color(C.seam) } }, // neutralised like the boards themselves
    fragmentDecl: 'uniform vec3 uSeam;',
    fragmentColor: /* glsl */ `
      {
        vec2 q = vWPos.xz;
        float row = floor(q.y / 1.9);
        float h = hash12(vec2(row, 3.0));
        float len = 13.0;
        float sx = q.x + h * len * 3.0;
        float col = floor(sx / len);
        float id = hash12(vec2(row, col));
        vec2 f = vec2(fract(sx / len) * len, fract(q.y / 1.9) * 1.9);
        float px = length(fwidth(q));
        float e = min(min(f.x, len - f.x), min(f.y, 1.9 - f.y));
        float seam = 1.0 - smoothstep(0.018, 0.05 + px, e);
        seam *= 0.9 / (1.0 + px * 6.0);
        // grain: long fibres plus cathedral rings, different in every board
        float warp = vnoise(vec2(q.x * 0.13 + id * 40.0, f.y * 1.1 + id * 9.0));
        float r = (f.y + warp * 1.7 + id * 3.0) * 3.4;
        float ring = abs(fract(r) - 0.5) * 2.0;
        ring = mix(ring, 0.5, smoothstep(0.06, 0.3, px));
        float fibre = vnoise(vec2(q.x * 1.1 + id * 13.0, q.y * 17.0)) * 0.6 + vnoise(vec2(q.x * 2.3 + id * 31.0, q.y * 44.0)) * 0.4;
        fibre = mix(fibre, 0.5, smoothstep(0.03, 0.16, px));
        float pore = smoothstep(0.72, 0.9, vnoise(vec2(q.x * 3.4 + id * 7.0, q.y * 62.0))) * (1.0 - smoothstep(0.012, 0.05, px));
        // one board in five has a knot that the grain flows around
        vec2 kp = vec2((0.2 + 0.6 * hash12(vec2(id * 91.0, 2.0))) * len, 0.55 + 0.8 * hash12(vec2(id * 57.0, 5.0)));
        float kd = length((f - kp) * vec2(0.55, 1.5));
        float knot = step(0.8, hash12(vec2(id * 23.0, 8.0))) * (1.0 - smoothstep(0.05, 0.3, kd));
        vec3 c = diffuseColor.rgb;
        c *= 0.93 + 0.13 * id;
        c = mix(c, c * vec3(0.91, 0.86, 0.78), ring * 0.38);
        c *= 0.945 + 0.1 * fibre;
        c *= 1.0 - 0.1 * pore;
        c = mix(c, c * vec3(0.66, 0.53, 0.4), knot * (0.55 + 0.45 * sin(kd * 60.0)));
        c *= 1.0 + 0.07 * (smoothstep(0.04, 0.07, f.y) - smoothstep(0.07, 0.16, f.y)); // light catching the bevel
        c = mix(c, uSeam * 1.02, seam);
        diffuseColor.rgb = c;
        mRough = 0.5 + 0.12 * fibre + 0.2 * seam;
      }
    `,
  });
}

/** Far wall with a painted skirting board; only ever seen soft in the background. */
export function createWallMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.9 });
  return patchStandard(m, {
    key: 'wall',
    fragmentColor: /* glsl */ `
      {
        float y = vWPos.y;
        float k = 1.0 - smoothstep(2.95, 3.0, y);
        float groove = (1.0 - smoothstep(0.0, 0.12, abs(y - 2.5))) * 0.16 + (1.0 - smoothstep(0.0, 0.3, y)) * 0.4;
        vec3 w = diffuseColor.rgb * (0.97 + 0.05 * vnoise(vWPos.xy * 0.6));
        float stripe = smoothstep(0.46, 0.5, abs(fract(vWPos.x / 4.6) - 0.5)) * 0.06;
        diffuseColor.rgb = mix(w * (1.0 - stripe), vec3(0.89, 0.85, 0.76) * (1.0 - groove), k);
        mRough = mix(0.95, 0.5, k);
      }
    `,
  });
}

/** Chalk dashes on the floor; alpha comes from grainy noise, `uFade` hides them while running. */
export function createChalkMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true });
  const u = { uFade: { value: 1 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aDash; varying vec2 vDash; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDash = aDash; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uFade; varying vec2 vDash; varying vec3 vW;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec2 q = abs(vDash);
          float soft = (1.0 - smoothstep(0.55, 1.0, q.y)) * (1.0 - smoothstep(0.8, 1.0, q.x));
          float g = vnoise(vW.xz * 16.0) * 0.55 + vnoise(vW.xz * 5.0) * 0.45;
          diffuseColor.a = soft * smoothstep(0.18, 0.55, g + 0.12) * 0.86 * uFade;
        }`);
  };
  m.customProgramCacheKey = () => 'chalk';
  return m;
}
