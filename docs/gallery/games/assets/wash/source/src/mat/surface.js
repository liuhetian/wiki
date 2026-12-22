import * as THREE from 'three';
import { C, PALETTES, YARD, POOL, TILE } from '../config.js';
import { createNoiseTexture } from '../core/noise.js';
import { GLSL_TILES, GLSL_DIRT, GLSL_BUMP, v3 } from './glsl.js';

/** Uniforms shared by every washable material. */
export const shared = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uPal: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
  uPat: { value: new Int32Array([0, 1, 2]) },
  uDrain: { value: new THREE.Vector2(YARD.drain.x, YARD.drain.z) },
  uSweep: { value: new THREE.Vector4(-99, 2.5, 0, -1) },   // position along the sweep, half width, strength, region
  uBlink: { value: new THREE.Vector2(0, -1) },              // strength, region: what is still dirty glows
  uProbe: { value: null },                                   // cube map of the yard for the wet floor
  uProbeAt: { value: new THREE.Vector3(0.5, 1.7, 1.0) },
  uKick: { value: new THREE.Vector3(-0.25, 0.42, -0.87).normalize() },
  uPool: { value: new THREE.Vector4(POOL.x, POOL.z, POOL.inn, -10) },  // centre, apothem, water level (world y)
};

/** Pick colourways and pattern order for one round. */
export function setPalette(i) {
  const p = PALETTES[i % PALETTES.length], c = new THREE.Color();
  [p.ground, p.pool, p.steps].forEach((set, r) => set.forEach((hex, k) => { c.set(hex); shared.uPal.value[r * 4 + k].set(c.r, c.g, c.b); }));
  const order = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1]][i % 4];
  order.forEach((v, r) => { shared.uPat.value[r] = v; });
  return p.name;
}

/** World position varying plus caller GLSL in a MeshStandardMaterial. `key` must be unique per distinct shader. */
export function patch(mat, o) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, o.uniforms ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nuniform float uTime;\n${o.vertexDecl ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertexMain ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wp4 = instanceMatrix * wp4;\n#endif\n vWPos = (modelMatrix * wp4).xyz; }`);
    if (o.beginNormal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.beginNormal}`);
    let f = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nuniform float uTime;\nuniform sampler2D uNoise;\n${o.fragmentDecl ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.fragmentColor ?? ''}`);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${o.rough};`);
    if (o.metal) f = f.replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${o.metal};`);
    if (o.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal}`);
    if (o.lights) f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${o.lights}`);
    if (o.emissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive}`);
    sh.fragmentShader = f;
    o.after?.(sh);
  };
  mat.customProgramCacheKey = () => o.key;
  return mat;
}

const DIRT_COMMON = /* glsl */ `
uniform vec4 uSweep;
uniform vec2 uBlink;
uniform vec3 uKick;
uniform vec4 uPool;
Surf gS;
vec3 gTilt;
float gRegion;
float gFilm;
float sweepBand() {
  if (abs(gRegion - uSweep.w) > 0.5) return 0.0;
  float d = vWPos.x + vWPos.z * 0.45 - vWPos.y * 0.5 - uSweep.x;
  return exp(-d * d / (uSweep.y * uSweep.y)) * uSweep.z;
}
`;

// glossy water film: sky from the environment, boosted, plus glints of a sun mirrored toward the viewer
const WET_LIGHTS = /* glsl */ `
{
  float w = gS.wet;
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.2)) * (1.0 - 0.85 * gS.dirt);
  w *= 1.0 - 0.7 * gS.dirt;
  vec3 V = normalize(vViewPosition);
  float fr = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 4.0);
  reflectedLight.indirectSpecular *= 1.0 + w * (0.5 + 1.9 * fr);
  // glints ride on a smooth film, not on the grit below it
  vec2 rp = vWPos.xz * 0.23 + vWPos.y * 0.31;
  vec2 rr = texture2D(uNoise, rp + uTime * 0.012).rg - 0.5 + (texture2D(uNoise, rp * 3.1 - uTime * 0.03).gr - 0.5) * 0.4 * gFilm;
  vec3 R = reflect(-V, normalize(normalize(vNormal) * faceDirection + (viewMatrix * vec4(rr.x, 0.0, rr.y, 0.0)).xyz * 0.34 + (viewMatrix * vec4(gTilt, 0.0)).xyz * 2.0));
  vec3 K = normalize((viewMatrix * vec4(uKick, 0.0)).xyz);
  float g = max(dot(R, K), 0.0);
  reflectedLight.directSpecular += w * vec3(1.0, 0.98, 0.94) * (pow(g, 700.0) * 1.7 + pow(g, 90.0) * 0.05);
}
`;

const GLOW = /* glsl */ `
{
  float b = sweepBand();
  totalEmissiveRadiance += diffuseColor.rgb * b * 0.6 + vec3(1.0, 0.96, 0.84) * b * b * b * 0.75;
  if (abs(gRegion - uBlink.y) < 0.5) totalEmissiveRadiance += vec3(1.0, 0.86, 0.35) * gS.dirt * uBlink.x * 0.55;
}
`;

// the floor also mirrors the yard itself, box-projected from the probe
const MIRROR = /* glsl */ `
if (gS.wet > 0.01) {
  vec3 V = normalize(cameraPosition - vWPos);
  vec2 rp = vWPos.xz * 0.19;
  vec2 rr = (texture2D(uNoise, rp + uTime * 0.01).rg - 0.5) * 0.05 + (texture2D(uNoise, rp * 3.7 - uTime * 0.035).gr - 0.5) * (0.03 + 0.11 * gFilm);
  vec3 N = normalize(vec3(rr.x, 1.0, rr.y) + gTilt * 1.2);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 lim = vec3(R.x > 0.0 ? ${YARD.x1.toFixed(1)} : ${YARD.x0.toFixed(1)}, 60.0, R.z > 0.0 ? 60.0 : ${YARD.z0.toFixed(1)});
  vec3 tt = (lim - vWPos) / (R + vec3(1e-5));
  float t = min(tt.x, tt.z);
  vec3 hp = vWPos + R * t;
  vec3 dir = mix(hp - uProbeAt, R * 40.0, smoothstep(${(YARD.wallH + 0.4).toFixed(1)}, ${(YARD.wallH + 2.6).toFixed(1)}, hp.y));
  vec3 refl = textureLod(uProbe, dir, 1.2 + 2.0 * gS.dirt).rgb;
  float f = 0.035 + 0.8 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.3);
  reflectedLight.indirectSpecular *= 1.0 - 0.85 * gS.wet;
  reflectedLight.indirectSpecular += min(refl, vec3(1.6)) * f * gS.wet * (1.0 - 0.6 * gS.dirt);
}
`;

export const SURF = { tile: 0, stone: 1, terra: 2, stucco: 3, wood: 4, plaster: 5 };

/** Material for everything that has a chart in a DirtField. */
export function createSurfaceMaterial(field, { ground = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
  return patch(m, {
    key: ground ? 'wash-ground' : 'wash-surface',
    uniforms: { uDirt: { value: field.texture } },
    vertexDecl: 'attribute vec2 aDirt; attribute vec2 aTile; attribute vec2 aKind; varying vec2 vDirt; varying vec2 vTile; flat varying vec2 vKind;',
    vertexMain: 'vDirt = aDirt; vTile = aTile; vKind = aKind;',
    fragmentDecl: `
      ${GLSL_TILES}
      ${GLSL_DIRT}
      ${GLSL_BUMP}
      ${DIRT_COMMON}
      uniform sampler2D uDirt;
      uniform vec3 uPal[12];
      uniform int uPat[3];
      uniform vec2 uDrain;
      uniform samplerCube uProbe;
      uniform vec3 uProbeAt;
      varying vec2 vDirt; varying vec2 vTile; flat varying vec2 vKind;
      float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    `,
    fragmentColor: /* glsl */ `
    {
      int kind = int(vKind.x + 0.5); int reg = int(vKind.y + 0.5);
      gRegion = vKind.y;
      vec2 p = vTile * ${TILE.toFixed(2)};
      vec4 n1 = texture2D(uNoise, p * 0.055), n2 = texture2D(uNoise, p * 0.17 + 0.37), n3 = texture2D(uNoise, p * 0.41 + 0.11);
      float nl = n1.r, nm = n2.g, nf = n3.b * 0.6 + n3.g * 0.4;
      gTilt = vec3(0.0);
      gS.h = 0.0; gS.metal = 0.0; gS.wet = 0.0; gS.dirt = 0.0; gS.moss = 0.0;
      float porous = 0.0, grout0 = 0.0;
      if (kind == 0) {
        vec2 id = floor(vTile), q = vTile - id - 0.5;
        q += (vec2(n3.g, n2.b) - 0.5) * 0.022 + (vec2(h21(id + 2.7), h21(id + 8.1)) - 0.5) * 0.008;   // drawn by hand, laid by hand
        float w = max(fwidth(vTile.x), fwidth(vTile.y)) * 0.75 + 0.0005;
        vec3 c0 = uPal[reg * 4], c1 = uPal[reg * 4 + 1], c2 = uPal[reg * 4 + 2], c3 = uPal[reg * 4 + 3];
        bool border = reg == 0 && (id.x < 0.5 || id.y < 0.5 || id.x > 18.5 || id.y > 12.5);
        vec3 c = border ? tileBorder(q, c0, c1, c2, w) : tilePattern(uPat[reg], q, c0, c1, c2, c3, w);
        float hh = h21(id + 17.0 * vKind.y);
        c *= vec3(1.035, 1.0, 0.95) * (0.83 + 0.08 * hh);
        c = mix(c, c * (0.86 + 0.28 * nf), 0.6);             // hand-painted glaze pools unevenly
        float e = max(abs(q.x), abs(q.y));
        float grout = smoothstep(0.482 - w, 0.482 + w, e);
        c = mix(c, ${v3(0xcfc7b6)} * (0.8 + 0.3 * nf), grout);
        gS.col = c;
        gS.rough = mix(0.3, 0.9, grout);
        gS.h = -0.22 * smoothstep(0.455, 0.495, e);
        gTilt = (vec3(hh, h21(id + 5.3), h21(id + 9.1)) - 0.5) * 0.022 * (1.0 - grout);
        porous = grout0 = grout;
      } else if (kind == 1) {
        float vein = smoothstep(0.06, 0.0, abs(n1.g - 0.5 + (nm - 0.5) * 0.3)) * 0.5;
        gS.col = ${v3(0xf0ebe0)} * (0.8 + 0.1 * nf + 0.05 * nl) * (1.0 - 0.1 * vein);
        gS.rough = 0.55; gS.h = nf * 0.1; porous = 0.6;
      } else if (kind == 2) {
        vec2 id = floor(vTile), q = vTile - id - 0.5;
        float e = max(abs(q.x), abs(q.y)), w = fwidth(vTile.x) + fwidth(vTile.y);
        float grout = smoothstep(0.478 - w, 0.478 + w, e);
        gS.col = ${v3(C.terracotta)} * (0.85 + 0.35 * h21(id + 3.0)) * (0.86 + 0.28 * nf);
        gS.col = mix(gS.col, ${v3(0xd8cdb8)}, grout);
        gS.rough = 0.62; gS.h = -0.2 * smoothstep(0.45, 0.49, e) + nf * 0.08; porous = 0.7;
      } else if (kind == 4) {
        float pl = vTile.x * 4.2; float gr = smoothstep(0.43, 0.49, abs(fract(pl) - 0.5));
        float grain = texture2D(uNoise, vec2(p.x * 1.7, p.y * 0.06)).g;
        gS.col = ${v3(C.doorBlue)} * (0.85 + 0.3 * grain) * (1.0 - 0.62 * gr);
        gS.rough = 0.48; gS.h = -0.4 * gr + grain * 0.1; porous = 0.4;
      } else {
        gS.col = ${v3(C.wall)} * (0.965 + 0.05 * nl);
        gS.rough = 0.92; gS.h = (nm * 0.35 + nf * 0.2) * 0.55; porous = 0.9;
      }
      ${ground ? '' : `
      // on upright faces the dirt has run: stretch its breakup downward
      float upright = 1.0 - smoothstep(0.3, 0.7, abs(normalize(cross(dFdx(vWPos), dFdy(vWPos))).y));
      float run = texture2D(uNoise, vec2(p.x * 0.62 + 0.2, p.y * 0.055)).g;
      nm = mix(nm, run, 0.3 * upright); nl = mix(nl, run, 0.3 * upright);`}
      vec4 D = texture2D(uDirt, vDirt);
      applyDirt(gS, D, nl, nm, nf, n3.a, porous, kind == 3 || kind == 5 ? 0.93 : kind == 1 ? 0.74 : kind == 0 ? mix(0.45, 0.32, grout0) : 0.56);

      // muddy run-off heading for the drain
      float silt = smoothstep(0.03, 0.75, D.a);
      ${ground ? `
        vec2 dr = vWPos.xz - uDrain; float rd = length(dr);
        float flow = texture2D(uNoise, vec2(atan(dr.y, dr.x) * 1.4 + nl * 0.25, rd * 0.06 + uTime * 0.11)).g;` : `
        float flow = texture2D(uNoise, vec2(p.x * 0.9, p.y * 0.1 + uTime * 0.16)).g;`}
      float sl = silt * (0.5 + 0.6 * smoothstep(0.3, 0.7, flow)) * (1.0 - 0.65 * gS.moss);
      float lip = smoothstep(0.02, 0.2, D.a) * smoothstep(0.5, 0.2, D.a);
      vec3 sc = ${v3(0xa98552)} * (0.6 + 0.75 * flow);
      gS.col = mix(gS.col, sc, min(0.68, sl * 0.8));
      gS.col *= 1.0 - 0.1 * lip;
      gFilm = smoothstep(0.6, 1.0, D.b);
      gS.h += gFilm * 0.05 * texture2D(uNoise, p * 0.5 + vec2(uTime * 0.21, uTime * 0.13)).g;
      ${ground ? '' : `
      // caustics below the pool's waterline
      vec2 pd = vWPos.xz - uPool.xy;
      if (vWPos.y < uPool.w && dot(pd, pd) < uPool.z * uPool.z * 1.18) {
        vec2 cp = vWPos.xz * 0.16 + vWPos.y * 0.11;
        float c1 = texture2D(uNoise, cp + vec2(uTime * 0.021, uTime * 0.013)).a, c2 = texture2D(uNoise, cp * 1.31 + vec2(-uTime * 0.017, uTime * 0.02)).a;
        float ca = pow(1.0 - min(c1, c2 * 1.1), 7.0);
        gS.col = gS.col * mix(vec3(1.0), vec3(0.55, 0.9, 0.98), 0.75) + vec3(0.75, 0.95, 1.0) * ca * 0.6;
        gS.wet = 0.2;
      }`}
      diffuseColor.rgb = gS.col;
    }`,
    rough: 'gS.rough', metal: 'gS.metal',
    normal: 'normal = normalize(bumpFrom(-vViewPosition, normal, gS.h * 0.055 * (1.0 - 0.78 * gS.soak), faceDirection) + (viewMatrix * vec4(gTilt, 0.0)).xyz * (1.0 - gS.dirt));',
    lights: WET_LIGHTS + (ground ? MIRROR : ''),
    emissive: GLOW,
  });
}

/** Material for props with a slot in DirtVolumes. aMat: 0 paint, 1 clay, 2 iron, 3 stone, 4 coir, 5 glazed. */
export function createPropMaterial(vol) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  return patch(m, {
    key: 'wash-prop',
    uniforms: { uVol: { value: vol.texture } },
    vertexDecl: 'attribute vec3 aVol; attribute vec2 aMat; varying vec3 vVol; varying vec3 vObj; varying vec3 vObjN; flat varying vec2 vMat;',
    vertexMain: 'vVol = aVol; vObj = position; vObjN = normal; vMat = aMat;',
    fragmentDecl: `
      ${GLSL_DIRT}
      ${GLSL_BUMP}
      ${DIRT_COMMON}
      uniform highp sampler3D uVol;
      varying vec3 vVol; varying vec3 vObj; varying vec3 vObjN; flat varying vec2 vMat;
      vec4 tri(float f, vec3 w) {
        return texture2D(uNoise, vObj.zy * f) * w.x + texture2D(uNoise, vObj.xz * f + 0.3) * w.y + texture2D(uNoise, vObj.xy * f + 0.6) * w.z;
      }
    `,
    fragmentColor: /* glsl */ `
    {
      gRegion = vMat.y; gTilt = vec3(0.0); gFilm = 0.0;
      vec3 bw = pow(abs(normalize(vObjN)), vec3(3.0)); bw /= bw.x + bw.y + bw.z;
      vec4 n2 = tri(0.2, bw), n3 = tri(0.55, bw);
      float nl = n2.r, nm = n2.g, nf = n3.b * 0.6 + n3.g * 0.4;
      int kind = int(vMat.x + 0.5);
      gS.col = diffuseColor.rgb; gS.h = 0.0; gS.metal = 0.0; gS.rough = 0.5; gS.wet = 0.0; gS.dirt = 0.0;
      float porous = 0.0;
      if (kind == 1) { gS.col *= (0.84 + 0.3 * nf) * (0.94 + 0.1 * sin(vObj.y * 46.0 + nm * 5.0)); gS.rough = 0.82; gS.h = nf * 0.12 + 0.05 * sin(vObj.y * 46.0); porous = 0.9; }
      else if (kind == 2) { gS.col *= 0.94 + 0.12 * nf; gS.rough = 0.34; gS.metal = 0.1; gS.h = nf * 0.05; }
      else if (kind == 3) { gS.col *= 0.84 + 0.26 * nf; gS.rough = 0.78; gS.h = nf * 0.35 + nm * 0.2; porous = 0.8; }
      else if (kind == 4) { gS.col *= 0.7 + 0.5 * nf; gS.rough = 1.0; gS.h = nf * 0.9; porous = 1.0; }
      else if (kind == 5) { gS.col *= 0.95 + 0.1 * nf; gS.rough = 0.16; gS.h = nm * 0.05; }
      vec4 D = texture(uVol, vVol);
      applyDirt(gS, D, nl, nm, nf, n3.a, porous, mix(0.8, 0.54, porous));
      diffuseColor.rgb = gS.col;
    }`,
    rough: 'gS.rough', metal: 'gS.metal',
    normal: 'normal = bumpFrom(-vViewPosition, normal, gS.h * 0.045 * (1.0 - 0.7 * gS.soak), faceDirection);',
    lights: WET_LIGHTS,
    emissive: GLOW,
  });
}

/**
 * Plain vertex-coloured material for things that never get dirty.
 *   sway  instances rock in the breeze      glow  light coming through thin leaves and petals, 0..1
 *   life  uniform 0..1: parched and dusty → as new
 * The program key only names features, so every plain material shares a handful of shaders.
 */
export function createPlainMaterial({ rough = 0.6, metal = 0, sway = false, glow = 0, side, life = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: side ?? THREE.FrontSide });
  m.userData.plain = sway || glow || life || side ? 'special' : 'static';
  return patch(m, {
    key: `wash-plain${sway ? '-sway' : ''}${glow ? '-glow' : ''}${life ? '-life' : ''}`,
    uniforms: { uGlow: { value: glow }, uLife: life ?? { value: 1 } },
    // aRM adds a finish per vertex in merged meshes; where it is missing it reads as zero
    vertexDecl: 'uniform float uLife; attribute vec2 aRM; varying vec2 vRM;', rough: 'roughness + vRM.x', metal: 'metalness + vRM.y',
    vertexMain: 'vRM = aRM;' + (sway ? /* glsl */ `
      #ifdef USE_INSTANCING
        vec3 wo = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        transformed.xz += 0.05 * vec2(sin(uTime * 1.7 + wo.x * 1.3 + wo.y), cos(uTime * 1.3 + wo.z * 1.7 + wo.y * 0.6)) * length(transformed);
        ${life ? 'transformed *= 0.5 + 0.5 * uLife;' : ''}
      #endif` : ''),
    fragmentDecl: 'uniform float uLife; uniform float uGlow; varying vec2 vRM;',
    fragmentColor: life ? `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(${v3(0x9a8258)} * (0.35 + 1.1 * l), diffuseColor.rgb, uLife); }` : '',
    lights: glow ? 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.97, 0.85) * uGlow;' : undefined,
  });
}

export function initShared() { shared.uNoise.value ??= createNoiseTexture(); }
