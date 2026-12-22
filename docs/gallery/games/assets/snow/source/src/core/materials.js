import * as THREE from 'three';
import { C } from './palette.js';

/** Lamps a surface can see. Lower on weak devices; must be set before any material is created. */
let MAX_LAMPS = 16;
export const setMaxLamps = (n) => { MAX_LAMPS = n; };

/** Uniforms every patched material shares. */
export const shared = {
  uTime: { value: 0 },
  uBlink: { value: 0 }, // 0/1, hazard lights
  // headlight cone, for falling snow and powder
  uHeadPos: { value: new THREE.Vector3() },
  uHeadDir: { value: new THREE.Vector3(0, 0, 1) },
  uWarm: { value: new THREE.Color(C.warm) },
  uSkyLow: { value: new THREE.Color(C.skyLow) },
  uSkyTop: { value: new THREE.Color(C.skyTop) },
  uMoonDir: { value: new THREE.Vector3(0.78, 0.4, -0.3).normalize() },
};

const DARK = new THREE.Vector4(0, -999, 0, 0);

/**
 * A fixed-size list of warm lamps (windows, street lamps). A lamp is a Vector4: xyz + strength.
 * The same Vector4 may sit in several lists, so switching it on lights every chunk it reaches.
 */
export class LampSet {
  constructor() {
    this.uniforms = { uLamps: { value: new Array(MAX_LAMPS).fill(DARK) }, uLampN: { value: 0 } };
    this.n = 0;
  }
  add(v) {
    if (this.n >= MAX_LAMPS) return false;
    this.uniforms.uLamps.value[this.n++] = v;
    this.uniforms.uLampN.value = this.n;
    return true;
  }
  set(list) {
    const a = this.uniforms.uLamps.value;
    this.n = Math.min(list.length, MAX_LAMPS);
    for (let i = 0; i < MAX_LAMPS; i++) a[i] = i < this.n ? list[i] : DARK;
    this.uniforms.uLampN.value = this.n;
  }
}

const glslLamps = () => /* glsl */ `
uniform vec4 uLamps[${MAX_LAMPS}];
uniform int uLampN;
uniform vec3 uWarm, uHeadPos, uHeadDir;
// Sum of warm lamp light at a world point with world normal n. Soft wrap so low-poly faces that
// look slightly away still pick up a little of it.
float lampLight(vec3 p, vec3 n) {
  float s = 0.0;
  for (int i = 0; i < ${MAX_LAMPS}; i++) {
    if (i >= uLampN) break;
    vec4 L = uLamps[i];
    if (L.w <= 0.001) continue;
    vec3 d = L.xyz - p;
    float r2 = dot(d, d);
    if (r2 > 170.0) continue;
    float win = 1.0 - r2 / 170.0;
    float nl = max(dot(n, d) / sqrt(r2 + 0.01) * 0.8 + 0.2, 0.0);
    s += L.w * nl * win * win / (1.0 + r2 * 0.11);
  }
  return s;
}
`;

/**
 * Patches a Lambert/Standard material: world position varying, lamp light, optional extra code.
 *   o.key        program cache key (required, unique per distinct shader)
 *   o.lamps      LampSet uniforms, or null for none
 *   o.uniforms, o.vertexDecl, o.vertexMain, o.fragmentDecl, o.fragmentColor, o.fragmentEnd
 */
export function patch(mat, o) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, o.lamps ?? {}, o.uniforms ?? {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vWPos;\n${o.vertexDecl ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertexMain ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wp4 = instanceMatrix * wp4;\n#endif\n vWPos = (modelMatrix * wp4).xyz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vWPos;\n${o.lamps ? glslLamps() : ''}\n${o.fragmentDecl ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.fragmentColor ?? ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${o.lamps ? `{
        // inside the headlight cone the night's blue gives way, so lit snow comes out cream, not grey
        vec3 hv = vWPos - uHeadPos;
        float hl = length(hv);
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        float cone = smoothstep(0.87, 0.95, dot(hv / hl, uHeadDir)) * (1.0 - smoothstep(16.0, 46.0, hl));
        // only where the warm beam really lands: shadows and faces turned away keep their blue
        cone *= smoothstep(0.0, 0.1, reflectedLight.directDiffuse.r - reflectedLight.directDiffuse.b);
        reflectedLight.indirectDiffuse *= 1.0 - 0.62 * cone;

        float lamp = lampLight(vWPos, wn) * 1.5;
        // where a lamp is strong it replaces the blue instead of mixing with it into mauve
        float over = lamp / (lamp + 0.55);
        reflectedLight.indirectDiffuse *= 1.0 - 0.62 * over;
        reflectedLight.directDiffuse *= 1.0 - 0.4 * over;
        reflectedLight.directDiffuse += diffuseColor.rgb * uWarm * lamp;
      }` : ''}\n${o.fragmentEnd ?? ''}\n${o.lamps ? `{
        // lit surfaces stay just under the bloom threshold: only lamps and windows glow
        vec3 sum = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float top = max(sum.r, max(sum.g, sum.b));
        float fit = top > 0.72 ? (0.72 + 0.25 * (1.0 - exp(-(top - 0.72) / 0.6))) / top : 1.0;
        reflectedLight.directDiffuse *= fit;
        reflectedLight.indirectDiffuse *= fit;
      }` : ''}`);
    if (o.fog) shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', o.fog);
  };
  mat.customProgramCacheKey = () => o.key;
  return mat;
}

/** Matte faceted surface: snow, terrain, props. Vertex colours, flat shading, lamps. */
export function createFacetMaterial(lamps, key = 'facet') {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { key, lamps: lamps.uniforms });
}

/**
 * Snow: facets plus tiny glints that only show where light falls on them, so the snow reads as
 * snow up close instead of as painted plaster.
 */
export function createSnowMaterial(lamps, lift = 0) {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), {
    key: `snow${lift}`,
    lamps: lamps.uniforms,
    fragmentDecl: /* glsl */ `
      float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    `,
    fragmentEnd: /* glsl */ `
      {
        float dist = length(vViewPosition);
        vec2 cell = floor(vWPos.xz * 9.0);
        vec2 f = fract(vWPos.xz * 9.0) - 0.5;
        float h = hash12(cell);
        vec3 vd = normalize(vViewPosition);
        float tw = 0.5 + 0.5 * sin(h * 900.0 + dot(vd, vec3(31.0, 17.0, 23.0)) * 2.2);
        float g = step(0.972, h) * smoothstep(0.22, 0.05, length(f)) * tw * tw * smoothstep(46.0, 14.0, dist);
        reflectedLight.directDiffuse *= 1.0 + g * 2.4;
        // light scattered inside loose snow: the moving snow must never look like stone
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.8, 0.92, 1.0) * ${lift.toFixed(3)};
      }
    `,
  });
}

/**
 * The scraped road: dark asphalt with a wet sheen, packed snow left in the seams, tyre tracks and
 * a pale centre line. `vRoad` = (s, d). Lamps leave long soft reflections on the wet parts.
 */
export function createRoadMaterial(lamps) {
  return patch(new THREE.MeshStandardMaterial({ color: C.road, roughness: 0.42, metalness: 0 }), {
    key: 'road',
    lamps: lamps.uniforms,
    uniforms: {},
    vertexDecl: 'attribute vec2 aRoad; varying vec2 vRoad;',
    vertexMain: 'vRoad = aRoad;',
    fragmentDecl: /* glsl */ `
      varying vec2 vRoad;
      uniform vec3 uSkyLow;
      float wet = 0.0;
      float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
        return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
      }
    `,
    fragmentColor: /* glsl */ `
      {
        float s = vRoad.x, d = vRoad.y;
        float big = vn(vec2(s * 0.2, d * 0.42));
        float mid = vn(vec2(s * 1.5, d * 1.9) + 7.0);
        wet = smoothstep(0.3, 0.66, big * 0.86 + mid * 0.14);
        // two wheel tracks pressed wet and dark, with the chains' herringbone in them
        float tr = 1.0 - smoothstep(0.13, 0.25, abs(abs(d) - 1.08));
        float chev = step(0.55, fract(s * 2.4 + abs(abs(d) - 1.08) * 3.0));
        wet = max(wet, tr * 0.75);
        diffuseColor.rgb *= (1.25 + 0.4 * mid - 0.3 * wet) * (1.0 - tr * (0.16 + 0.14 * chev));
        // pale centre dashes and edge lines, worn by the blade
        float dash = step(fract(s / 5.0), 0.46) * (1.0 - smoothstep(0.07, 0.1, abs(d)));
        float edge = 1.0 - smoothstep(0.05, 0.08, abs(abs(d) - 2.72));
        float worn = smoothstep(0.2, 0.5, vn(vec2(s * 3.0, d * 9.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.42, 0.62), max(dash, edge * 0.6) * worn * 0.75);
        // streaks of snow the blade missed: along the edges and in thin scrape lines
        float scrape = smoothstep(0.8, 0.95, vn(vec2(s * 0.22, d * 13.0))) * 0.32;
        float rim = smoothstep(2.15, 3.0, abs(d) + (vn(vec2(s * 1.1, sign(d) * 4.0)) - 0.5) * 0.9 + (mid - 0.5) * 0.5);
        float sn = clamp(scrape * (1.0 - tr * 0.7) + rim, 0.0, 1.0);
        wet *= 1.0 - sn;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.74, 0.93), sn * 0.86);
      }
    `,
    fragmentEnd: /* glsl */ `
      {
        // wet sheen: sky glow at grazing angles, and lamps mirrored as vertical streaks
        vec3 V = normalize(cameraPosition - vWPos);
        float fr = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
        float ripple = vn(vRoad * vec2(1.6, 5.0)) - 0.5;
        reflectedLight.directSpecular *= 0.1 + 0.3 * wet; // keep the moon from turning it into ice
        reflectedLight.indirectSpecular += uSkyLow * (0.35 + 2.4 * fr) * (0.25 + 0.75 * wet);
        vec3 R = reflect(-V, normalize(vec3(ripple * 0.035, 1.0, ripple * 0.03)));
        float sp = 0.0;
        for (int i = 0; i < ${MAX_LAMPS}; i++) {
          if (i >= uLampN) break;
          vec4 L = uLamps[i];
          if (L.w <= 0.001) continue;
          vec3 q = L.xyz + vec3(0.0, 1.2, 0.0) - vWPos;
          float r2 = dot(q, q);
          if (r2 > 190.0) continue;
          float al = max(dot(R, normalize(q)), 0.0);
          float rw = 1.0 - r2 / 190.0;
          sp += L.w * pow(al, 30.0) * rw * rw;
        }
        reflectedLight.indirectSpecular += uWarm * sp * (0.1 + 0.62 * wet);
      }
    `,
  });
}

/**
 * Windows and lamp heads. `aOn` is the game time each vertex turns on; before that it is a dark
 * pane that only catches the moon. Fog barely touches lit panes, so a far village stays visible.
 */
export function createGlowMaterial() {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), {
    key: 'glow',
    uniforms: { uFogKeep: { value: 0.4 } },
    vertexDecl: 'attribute float aOn; varying float vOn; varying vec3 vLit;',
    vertexMain: /* glsl */ `
      {
        float t = uTime - aOn;
        // a quick stutter, then steady
        vOn = t < 0.0 ? 0.0 : (t < 0.07 ? 0.9 : (t < 0.15 ? 0.12 : mix(0.45, 1.0, smoothstep(0.15, 0.6, t))));
        vLit = color;
      }
    `,
    fragmentDecl: 'varying float vOn; varying vec3 vLit;',
    fragmentColor: 'diffuseColor.rgb = mix(vec3(0.028, 0.042, 0.115), vec3(0.0), vOn);',
    fragmentEnd: 'totalEmissiveRadiance += vLit * vOn * 2.1;',
    fog: /* glsl */ `
      #ifdef USE_FOG
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * (1.0 - 0.6 * vOn));
      #endif
    `,
  });
}

/**
 * Trucks and characters. `aGlow` > 0 makes a part emit its own colour, < 0 makes it blink with the
 * hazard lights. One draw call per body, lights included.
 */
export function createActorMaterial(lamps, { roughness = 0.62, fill = 0.2 } = {}) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness, metalness: 0.05 }), {
    key: `actor${fill}`,
    lamps: lamps.uniforms,
    vertexDecl: 'attribute float aGlow; varying float vGlow;',
    vertexMain: 'vGlow = aGlow;',
    fragmentDecl: 'varying float vGlow; uniform float uBlink;',
    // a touch of neutral fill so paint keeps its colour in blue light
    // (strongly coloured paint gets most of it; snow and steel on the same model stay in the night)
    fragmentEnd: `float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
      reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(0.1, ${fill.toFixed(3)}, (hi - lo) / max(hi, 0.001)); totalEmissiveRadiance += vColor.rgb * (vGlow > 0.0 ? vGlow : -vGlow * uBlink);`,
  });
}
