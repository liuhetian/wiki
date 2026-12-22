import * as THREE from 'three';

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
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float fbm3(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise3(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
`;

const ENV_DIFFUSE = 0.33;

/** Orthographic sun frustum, shared by the light set-up and the soft-shadow shader (cm). */
export const SUN = { width: 120, near: 40, far: 240 };

/**
 * Contact-hardening shadows: tight where things touch the mat, wide further away, like window light.
 * Replaces the body of three's "basic" shadow lookup; light.shadow.radius is the apparent light size.
 * A negative radius marks the lamp's spot light, which gets a plain soft filter and no window pattern.
 */
export function installSoftShadows({ blockers = 12, taps = 28 } = {}) {
  // sunflower disc as constants, turned per pixel: no trigonometry per tap
  const disc = (n) => `vec2[${n}](${Array.from({ length: n }, (_, i) => { const r = Math.sqrt((i + 0.5) / n), a = i * 2.3999632; return `vec2(${(Math.cos(a) * r).toFixed(4)}, ${(Math.sin(a) * r).toFixed(4)})`; }).join(', ')})`;
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const hard = 'float depth = texture2D( shadowMap, shadowCoord.xy ).r;';
  const a = src.indexOf(hard);
  if (a < 0) { console.warn('soft shadows: unexpected three shadow chunk, falling back to hard ones'); return; }
  const b = src.indexOf('#endif', a) + '#endif'.length;
  const body = /* glsl */ `
    float phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
    float cp = cos(phi), sp = sin(phi); mat2 turn = mat2(cp, sp, -sp, cp);
    const vec2 DB[${blockers}] = ${disc(blockers)};
    const vec2 DT[${taps}] = ${disc(taps)};
    float zr = shadowCoord.z;
    if (shadowRadius < 0.0) {
      float lit = 0.0, off = 2.0 * length(shadowCoord.xy - 0.5);
      for (int i = 0; i < ${taps}; i++) lit += step(zr, textureLod(shadowMap, shadowCoord.xy + turn * DT[i] * (0.005 + 0.016 * off), 0.0).r);
      return mix(1.0, lit / ${taps.toFixed(1)}, shadowIntensity);
    }
    float search = shadowRadius * 9.0 / ${SUN.width.toFixed(1)};
    float zb = 0.0, nb = 0.0;
    for (int i = 0; i < ${blockers}; i++) {
      float d = textureLod(shadowMap, shadowCoord.xy + turn * DB[i] * search, 0.0).r;
      if (d < zr - 0.0006) { zb += d; nb += 1.0; }
    }
    if (nb > 0.5) {
      float gap = (zr - zb / nb) * ${(SUN.far - SUN.near).toFixed(1)};
      float pen = clamp(gap * shadowRadius, 0.17, 8.0) / ${SUN.width.toFixed(1)};
      float lit = 0.0;
      for (int i = 0; i < ${taps}; i++) {
        vec2 o = turn * DT[i] * pen;
        lit += step(zr - length(o) * 0.35, textureLod(shadowMap, shadowCoord.xy + o, 0.0).r);
      }
      // few blockers found = outer rim of the penumbra: fade in instead of switching on, or it dithers
      shadow = mix(1.0, lit / ${taps.toFixed(1)}, smoothstep(0.0, ${(blockers * 0.35).toFixed(1)}, nb));
    }
    { // the light comes through a window: soft frame bars and a slow fall-off across the table
      vec2 w = (shadowCoord.xy - vec2(0.5)) * ${SUN.width.toFixed(1)} + vec2(9.0, -6.0);
      vec2 g = abs(fract(w / vec2(34.0, 30.0) + 0.5) - 0.5) * vec2(34.0, 30.0);
      float bar = max(1.0 - smoothstep(0.2, 4.6, g.x), 1.0 - smoothstep(0.2, 4.2, g.y));
      shadow *= (1.0 - 0.34 * bar) * mix(1.10, 0.80, smoothstep(-26.0, 34.0, w.x));
    }
  `;
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + body + src.slice(b);
  // The window is in both the sun and the environment map. Keep its reflections, but take most of its
  // unshadowed diffuse light away so cast shadows read.
  const maps = THREE.ShaderChunk.lights_fragment_maps, diff = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
  if (!maps.includes(diff)) console.warn('environment diffuse: unexpected three chunk');
  THREE.ShaderChunk.lights_fragment_maps = maps.replace(diff, `iblIrradiance += getIBLIrradiance( geometryNormal ) * ${ENV_DIFFUSE.toFixed(2)};`);
}

/**
 * Adds a world-position and object-position varying, the noise functions and caller code to a
 * standard/physical material.
 *   key            unique id per distinct shader
 *   uniforms       extra uniforms
 *   vertexDecl / vertexMain      before main() / after <begin_vertex> (edit `transformed`)
 *   fragmentDecl / color / rough / normal / emissive / end   code at the matching stage
 */
export function patch(mat, o) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vOPos; varying vec3 vONor; varying vec2 vLUv;\n${GLSL_NOISE}\n${o.vertexDecl ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOPos = position; vONor = normal; vLUv = uv;\n${o.vertexMain ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wp4 = instanceMatrix * wp4;\n#endif\n vWPos = (modelMatrix * wp4).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vOPos; varying vec3 vONor; varying vec2 vLUv;\n${GLSL_NOISE}\n${GLSL_BUMP}\n${o.fragmentDecl ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive ?? ''}`)
      .replace('#include <opaque_fragment>', `${o.end ?? ''}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => o.key;
  return mat;
}

/** Bump from a scalar height evaluated in the shader (cm): `normal = bumpN(normal, height);` */
export const GLSL_BUMP = /* glsl */ `
/** 1 where a pattern with coordinates q is well resolved, 0 where its cells shrink to a pixel or two. */
float fine(vec2 q) { return smoothstep(0.75, 0.22, length(fwidth(q))); }
vec3 bumpN(vec3 n, float h) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;
