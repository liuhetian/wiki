import * as THREE from 'three';
import { shared, GLSL_LIGHT, GLSL_SEEN, ALWAYS_SEEN } from './light.js';
import { P } from '../palette.js';
import { TIER } from '../quality.js';

const pick = (...keys) => Object.fromEntries(keys.map((k) => [k, shared[k]]));
// Optional rigid parts: every vertex follows one or two of `parts` (mat4 uniforms).
const SKIN = (parts) => (parts ? `
      attribute vec3 aPart; uniform mat4 uParts[${parts.value.length}];
      mat4 skin() { return uParts[int(aPart.x + 0.5)] * (1.0 - aPart.z) + uParts[int(aPart.y + 0.5)] * aPart.z; }` : 'mat4 skin() { return mat4(1.0); }');

const LIT = ['uTime', 'uLampPos', 'uLampDir', 'uLampCol', 'uVis', 'uSweepPos', 'uSweepDir', 'uSweep'];

/**
 * The near-black body of everything. Vertex colours carry the silhouette colour; the surface only
 * shows when a headlight or the passing car touches it, plus a whisper of rim in the room colour.
 */
export function bodyMaterial({ seen = ALWAYS_SEEN, accent, transparent = false, opacity = 1, self = 0.5, rim = 0.12, parts = null } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...pick(...LIT), ...seen,
      uAccent: accent ?? { value: new THREE.Color(P.white) },
      uOpacity: { value: opacity }, uSelf: { value: self }, uRim: { value: rim },
      ...(parts && { uParts: parts }),
    },
    vertexColors: true,
    transparent,
    depthWrite: !transparent,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: /* glsl */ `
      varying vec3 vP, vN, vC;
      ${SKIN(parts)}
      void main() {
        mat4 k = modelMatrix * skin();
        vec4 w = k * vec4(position, 1.0);
        vP = w.xyz;
        vN = normalize(mat3(k) * normal);
        vC = color;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_LIGHT}
      ${GLSL_SEEN}
      uniform vec3 uAccent;
      uniform float uOpacity, uSelf, uRim;
      varying vec3 vP, vN, vC;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vP);
        if (dot(n, v) < 0.0) n = -n;
        float s = seenAt(vP.xz);
        vec3 c = vC * uSelf * (0.55 + 0.45 * n.y);
        c += (vC * 4.0 + vec3(0.03, 0.026, 0.02)) * lamps(vP, n, 0.6);
        c += (vC * 18.0 + 0.06) * vec3(1.0, 0.97, 0.9) * sweepAt(vP, n);
        float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
        c += uAccent * f * uRim * s;
        gl_FragColor = vec4(c, uOpacity);
      }`,
  });
}

/** Inverted hull: the same geometry pushed out along its normals, back faces only. */
export function hullMaterial({ seen = ALWAYS_SEEN, width = 0.05, gain = { value: 1 }, dark = { value: 0.03 }, parts = null, tint = { value: new THREE.Color(1, 1, 1) } } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...pick('uTime', 'uRes'), ...seen, uWidth: { value: width }, uGain: gain, uDark: dark, uTint: tint, ...(parts && { uParts: parts }) },
    side: THREE.BackSide,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4, // well behind the body, or it speckles where parts meet
    vertexShader: /* glsl */ `
      attribute vec3 aLine;
      uniform float uWidth;
      uniform vec2 uRes;
      varying vec3 vC, vP;
      ${SKIN(parts)}
      void main() {
        mat4 k = modelMatrix * skin();
        vec4 w = k * vec4(position, 1.0);
        vP = w.xyz;
        vec3 n = normalize(mat3(k) * normal);
        vec4 c = projectionMatrix * viewMatrix * w;
        // never thinner than about a pixel and a half
        float px = projectionMatrix[1][1] * 0.5 * uRes.y / c.w;
        w.xyz += n * max(uWidth, 1.5 / px);
        vC = aLine;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_SEEN}
      uniform float uTime, uGain, uDark; uniform vec3 uTint;
      varying vec3 vC, vP;
      void main() {
        float s = seenAt(vP.xz);
        gl_FragColor = vec4(vC * uTint * uGain * (uDark + (1.0 - uDark) * s * s), 1.0);
      }`,
  });
}

/** Self-lit flat colour, for eyes, lamps, screens. */
export function glowMaterial(color, gain = 1, opts = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uGain: { value: gain } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uGain; void main() { gl_FragColor = vec4(uColor * uGain, 1.0); }',
    ...opts,
  });
  return m;
}

// the smear covers the same distance and adds up to the same light whatever the number of taps
const SMEAR = 5 * 0.088 * (1 - 3 * 0.15), SUM = Array.from({ length: TIER.smear }, (_, i) => 1 - (i + 1) * (5.5 / (TIER.smear + 0.5)) * 0.15).reduce((a, b) => a + b);

/** Glossy black floor: blurred mirror image, headlight cone, car light, faint joints. */
export function floorMaterial({ seen, accent, refl }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...pick(...LIT), ...seen, ...refl,
      uAccent: accent, uBase: { value: new THREE.Color(P.bg) },
      uStyle: { value: 0 }, // 0 planks, 1 tiles, 2 small tiles
      uDoor: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, half width, light 0..1
    },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      ${GLSL_LIGHT}
      ${GLSL_SEEN}
      uniform sampler2D uRefl, uReflMid, uReflSoft;
      uniform mat4 uReflMat;
      uniform float uReflOn, uStyle;
      uniform vec3 uAccent, uBase;
      uniform vec4 uDoor;
      varying vec3 vP;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float joint(float x, float w) { float d = abs(fract(x) - 0.5); float a = fwidth(x); return smoothstep(0.5 - w - a, 0.5 - w * 0.3, d) * clamp(0.12 / (a + 1e-4), 0.0, 1.0); }
      void main() {
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec2 q = vP.xz;
        float tone = 1.0, line = 0.0;
        vec2 piece; // which plank or tile, so each can lie at a hair's different angle
        if (uStyle < 0.5) {
          float row = floor(q.y / 1.25);
          float off = hash(vec2(row, 3.0)) * 7.0;
          piece = vec2(row, floor((q.x + off) / 6.0));
          tone = 0.9 + 0.2 * hash(piece);
          tone *= 0.93 + 0.14 * noise(vec2(q.x * 0.7, q.y * 9.0));
          line = max(joint(q.y / 1.25 + 0.5, 0.02), joint((q.x + off) / 6.0 + 0.5, 0.004));
        } else {
          float s = uStyle < 1.5 ? 2.5 : 1.25;
          vec2 c = floor(q / s);
          piece = c;
          tone = 0.9 + 0.2 * hash(c);
          line = max(joint(q.x / s + 0.5, 0.014), joint(q.y / s + 0.5, 0.014));
        }
        float seen = seenAt(q);
        vec3 c = uBase * 0.78 * mix(1.0, tone, 0.55);
        vec3 lit = lamps(vP, up, 0.0);
        vec3 alb = vec3(0.052, 0.056, 0.085) * tone * (1.0 - 0.55 * line);
        c += vec3(0.062, 0.056, 0.05) * tone * (1.0 - 0.5 * line) * lit * 5.2;
        c += alb * vec3(1.15, 1.02, 0.8) * sweepAt(vP, up) * 6.0;
        c -= uBase * 0.35 * line;
        // light falling through the open door
        if (uDoor.w > 0.0) {
          vec2 d = q - uDoor.xy;
          float spread = uDoor.z + max(d.y, 0.0) * 0.55;
          float fan = smoothstep(spread + 0.7, spread - 0.7, abs(d.x)) * exp(-max(d.y, 0.0) / 3.2) * step(-1.6, d.y);
          c += uAccent * fan * uDoor.w * 0.16;
        }
        if (uReflOn > 0.5) {
          vec4 rp = uReflMat * vec4(vP, 1.0);
          vec2 ruv = rp.xy / rp.w;
          vec2 skew = (vec2(hash(piece + 3.0), hash(piece + 17.0)) - 0.5) * 0.0055;
          skew += (vec2(noise(q * 2.2), noise(q * 2.2 + 31.7)) - 0.5) * 0.0018;
          // a little of the sharp image for the shine, then copies of a blurred one smeared down the
          // screen the way a polished floor draws out lights, over a wide glow
          vec3 r = texture2D(uRefl, ruv + skew).rgb * 0.2 + texture2D(uReflMid, ruv + skew).rgb * 0.16;
          for (int i = 1; i <= ${TIER.smear}; i++) {
            float f = float(i) * ${(5.5 / (TIER.smear + 0.5)).toFixed(4)};
            vec2 o = vec2(0.0, f * 0.0052);
            r += (texture2D(uReflMid, ruv + skew + o).rgb + texture2D(uReflMid, ruv + skew - o).rgb) * ${(SMEAR / SUM).toFixed(5)} * (1.0 - f * 0.15);
          }
          r += texture2D(uReflSoft, ruv + skew).rgb * 0.5;
          float fres = 0.46 + 0.54 * pow(1.0 - clamp(normalize(cameraPosition - vP).y, 0.0, 1.0), 2.2);
          c += r * fres * (1.0 - 0.6 * line) * (0.7 + 0.3 * tone);
        }
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
  });
}
