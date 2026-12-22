import * as THREE from 'three';
import { SAND, DEPTH } from '../config.js';
import { inkMaterial } from '../ink.js';

// Sand height at a world point: the map (B-spline filtered, so it stays smooth when magnified) plus
// the moving waves that are not baked into it: in front of the rake, in front of the board, around
// the stone-ring front and the ripple of the seal.
const GLSL_HEIGHT = /* glsl */ `
uniform sampler2D uSand;
uniform vec4 uSandRect;
uniform vec2 uSandSize;
uniform vec4 uRake;    // x, z, travel direction
uniform vec4 uRakeW;   // half width, tooth spacing, amount
uniform vec4 uBoard;   // x, direction, amount, time
uniform vec4 uRipple;  // x, z, radius, amount
uniform sampler2D uSdf;
uniform vec4 uSdfRect;
uniform vec2 uFront;   // distance of the ring front from the stones, amount
uniform vec3 uFence;   // circle around the pine: no rings there

vec2 sandTex(vec2 xz) {
  vec2 uv = (xz - uSandRect.xy) * uSandRect.zw;
  #ifdef SMOOTH_SAND
    vec2 st = uv * uSandSize - .5;
    vec2 i = floor(st), f = st - i;
    vec2 f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6.;
    vec2 w1 = (4. - 6. * f2 + 3. * f3) / 6.;
    vec2 w2 = (1. + 3. * f + 3. * f2 - 3. * f3) / 6.;
    vec2 w3 = f3 / 6.;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 p0 = (i - .5 + w1 / g0) / uSandSize, p1 = (i + 1.5 + w3 / g1) / uSandSize;
    return (texture2D(uSand, p0).rg * g0.x + texture2D(uSand, vec2(p1.x, p0.y)).rg * g1.x) * g0.y
         + (texture2D(uSand, vec2(p0.x, p1.y)).rg * g0.x + texture2D(uSand, p1).rg * g1.x) * g1.y;
  #else
    return texture2D(uSand, uv).rg;
  #endif
}

// Sand rolling in front of the board. x: how much of the old surface is buried, y: height.
float waveReach(float z) {
  float t = uBoard.w;
  return .78 + .30 * sin(z * .9 + t * 1.3 + sin(z * .37) * 2.) + .16 * sin(z * 2.7 - t * 2.1) + .08 * sin(z * 6.1 + t * 3.4);
}
vec2 boardWave(vec2 p) {
  float a = (p.x - uBoard.x) * uBoard.y;
  if (uBoard.z <= 0. || a < -.4 || a > 2.2) return vec2(0.);
  float w = waveReach(p.y) * uBoard.z, u = a / w;
  // steep behind, rounded on top, a lobed foot
  float h = smoothstep(-.2, .05, a) * sqrt(clamp(1. - u * u * .98, 0., 1.)) * (1. - smoothstep(.86, 1.06, u));
  // clods tumbling down the face
  float face = smoothstep(.05, .5, u) * (1. - smoothstep(.8, 1.05, u));
  float clod = sin(a * 17. + sin(p.y * 5.3) * 2.2 - uBoard.w * 9.) * sin(p.y * 13. + sin(a * 6.) * 2. + uBoard.w * 2.);
  return vec2(smoothstep(1.12, .9, u) * smoothstep(-.3, -.05, a), (h * 4.2 + clod * .42 * face) * uBoard.z);
}

float sandH(vec2 p) {
  float h = sandTex(p).r;
  if (uRakeW.z > .001) {
    vec2 d = p - uRake.xy;
    float a = dot(d, uRake.zw), l = dot(d, vec2(-uRake.w, uRake.z));
    if (a > -.2 && a < .6) {
      float w = 1. - smoothstep(uRakeW.x + uRakeW.y * .35, uRakeW.x + uRakeW.y, abs(l));
      float flow = (uRake.x + uRake.y) * 2.3; // same wobble as SandField.wave()
      float c = .17 + .016 * sin(l * 2.9 + flow) + .004 * sin(l * 9.3 - flow * 1.7);
      float v = w * ((1.08 + .05 * sin(l * 4.3 + flow * 1.3)) * exp(-pow(abs((a - c) / .12), 2.)) - .56 * exp(-pow(abs((a - c + .2) / .07), 2.)) - .4 * exp(-pow(abs((a - c - .21) / .06), 2.))) * uRakeW.z;
      float m = w * smoothstep(-.2, -.04, a) * (1. - smoothstep(.4, .58, a)) * min(uRakeW.z * 1.8, 1.);
      h += (v * 1.15 - h) * m;
    }
  }
  if (uFront.y > .001) {
    vec2 q = (p - uSdfRect.xy) * uSdfRect.zw;
    float d = texture2D(uSdf, q).r - uFront.x;
    float k = uFront.y * smoothstep(0., .6, length(p - uFence.xy) - uFence.z);
    h += (1.15 * exp(-pow(abs((d - .10) / .15), 2.)) - h) * smoothstep(-.16, .04, d) * (1. - smoothstep(.16, .44, d)) * k;
  }
  if (uRipple.w > .001) {
    float r = length(p - uRipple.xy) - uRipple.z;
    h += uRipple.w * exp(-r * r * 1.4) * sin(r * 5.);
  }
  vec2 b = boardWave(p);
  return h * (1. - b.x) + b.y;
}
`;

export function createSandSurface(field, { quality = 'high', sdf }) {
  const uniforms = {
    ...field.uniforms,
    ...sdf,
    uRake: { value: new THREE.Vector4(0, 0, 1, 0) },
    uRakeW: { value: new THREE.Vector4(1, 0.34, 0, 0) },
    uBoard: { value: new THREE.Vector4(0, 1, 0, 0) },
    uRipple: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFront: { value: new THREE.Vector2(0, 0) },
    uFence: { value: new THREE.Vector3(0, 0, 0) },
    uHalf: { value: new THREE.Vector3(SAND.w / 2, SAND.d / 2, SAND.round) },
    /** 0..1: how strongly untouched sand asks for attention near the end. */
    uHint: { value: 0 },
  };
  const defines = quality === 'low' ? {} : { SMOOTH_SAND: 1 };
  // no frame: the sand dissolves into the paper, the lines run dry first
  const FADE = /* glsl */ `
      vec2 q = abs(vW.xz) - uHalf.xy + uHalf.z;
      float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uHalf.z;
      edge += (fbm(vW.xz * .28 + 9.) - .5) * 1.5;
      float fade = 1. - smoothstep(-1.5, .55, edge);
      float bristle = vnoise(vec2(vW.x * 1.1, vW.z * 7.)) * .65 + vnoise(vW.xz * 11.) * .35;
      float body = smoothstep(bristle * .75, bristle * .75 + .3, fade * 1.08);`;
  // Two layers with the flat shadows between them: the bare sand, then the ink of the grooves laid
  // over it like a second wash (screen blend), so lines stay readable inside a shadow.
  const base = inkMaterial({ transparent: true, depthWrite: false, uniforms, decl: 'uniform vec3 uHalf;', main: `${FADE}\n ink = .003; a = body;` });
  const mat = inkMaterial({
    transparent: true, defines, uniforms,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    vDecl: GLSL_HEIGHT,
    vPost: `w.y += boardWave(w.xz).y * ${DEPTH.toFixed(3)}; vW = w.xyz;`,
    decl: `${GLSL_HEIGHT}\nuniform vec3 uHalf; uniform float uHint;`,
    main: /* glsl */ `
      vec2 p = vW.xz;
      vec2 tex = sandTex(p);
      // slope as a difference of heights over at least the pixel footprint: this is also the filter
      // that keeps far-away grooves from shimmering
      float foot = max(length(dFdx(p)), length(dFdy(p)));
      float e = max(.8 / (uSandSize.x * uSandRect.z), foot * .5);
      vec2 g = vec2(sandH(p + vec2(e, 0.)) - sandH(p - vec2(e, 0.)), sandH(p + vec2(0., e)) - sandH(p - vec2(0., e))) / (2. * e) * ${DEPTH.toFixed(3)};
      float h = sandH(p);

      // grain of the gravel: tiny slopes, only where a grain is larger than a pixel
      float gk = smoothstep(.05, .015, foot);
      vec2 gr = vec2(vnoise(p * 41.), vnoise(p * 41. + 51.)) + .6 * vec2(vnoise(p * 93.), vnoise(p * 93. + 17.)) - .8;
      g += gr * .085 * gk;

      vec3 n = normalize(vec3(-g.x, 1., -g.y));
      float lit = dot(n, uLight) / uLight.y;       // 1 on level sand
      float dark = clamp(1. - lit, 0., 1.);
      float bright = clamp(lit - 1., 0., 1.);

      // the line of a groove is pale ink laid on by hand: it swells and thins along its way
      float hand = .80 + .42 * fbm(p * vec2(.9, 1.1) + 3.);
      ink = 0.;
      ink += smoothstep(.06, .95, dark) * .31 * hand;
      ink += smoothstep(-.10, -.62, h) * .125 * hand;
      ink -= smoothstep(.02, .30, bright) * .05;

      // the rolling sand gets a broken contour where its foot meets the ground
      vec2 bw = boardWave(p);
      if (bw.x > 0.) {
        float u = (p.x - uBoard.x) * uBoard.y / (waveReach(p.y) * uBoard.z);
        float foot_ = exp(-pow(abs((u - 1.0) / .055), 2.)) * smoothstep(.30, .52, vnoise(p * vec2(5., 3.)));
        ink = mix(ink, min(ink, .34), bw.x) + foot_ * .42 * uBoard.z;
        ink += smoothstep(.55, .9, vnoise(p * vec2(26., 19.) + uBoard.w * 2.)) * .20 * bw.x * smoothstep(.1, .5, u);
      }

      // specks: loose grit on sand nobody has touched yet; raked sand is clean
      float fresh = 1. - clamp(tex.g, 0., 1.);
      vec2 c = p * 7.; vec2 ci = floor(c); vec2 cf = fract(c) - .5;
      vec2 off = vec2(hash12(ci), hash12(ci + 17.)) - .5;
      float sz = .045 + .075 * hash12(ci + 63.);
      float r = length((cf - off * .84) * vec2(1., 1.25));
      float dotS = 1. - smoothstep(sz, sz + max(.04, foot * 7.), r);
      float keep = step(.80 - .35 * uHint, hash12(ci + 31.));
      ink += dotS * keep * fresh * (.10 + .30 * uHint) * (1. - bw.x);

      // ink gathers softly at the foot of the stones
      float sd = texture2D(uSdf, (p - uSdfRect.xy) * uSdfRect.zw).r;
      ink += .10 * exp(-max(sd, 0.) * 5.);

      ${FADE}
      // a brush running out of ink: paler and paler, with only a hint of split bristles
      ink = max(ink, 0.) * pow(max(fade, 0.), 1.25) * mix(1., smoothstep(bristle * .5 - .1, bristle * .5 + .5, fade), .55);
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(field.width, field.depth, 190, 110).rotateX(-Math.PI / 2), mat);
  mesh.renderOrder = -3.5;
  mesh.frustumCulled = false;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(field.width, field.depth).rotateX(-Math.PI / 2), base);
  floor.position.y = -0.01; floor.renderOrder = -5; floor.frustumCulled = false;
  const group = new THREE.Group(); group.add(floor, mesh);
  return { mesh: group, uniforms };
}
