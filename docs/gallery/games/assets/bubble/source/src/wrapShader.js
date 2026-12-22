import { GLSL_NOISE } from './glsl.js';

// ------------------------------------------------------------------ shared by sheet and bubbles

/** Roll-up of the film while it is being peeled. Works in the wrap's local space (cm). */
const CURL = /* glsl */ `
uniform vec4 uCurl;   // peel direction xz, line position, outer radius of the roll
uniform vec2 uCurl2;  // film thickness for the spiral, height of the peel line
float gTheta;
vec3 curlPoint(vec3 p) {
  gTheta = 0.0;
  float s = dot(p.xz, uCurl.xy) - uCurl.z;
  float near = smoothstep(-7.0, 0.0, s);
  if (near <= 0.0) return p;
  p.y = mix(p.y, uCurl2.y, near * near);
  if (s <= 0.0) { gTheta = near * near * 0.25; return p; }
  float R = uCurl.w, th = uCurl2.x;
  float r = sqrt(max(R * R - s * th / 3.14159, 0.12));
  gTheta = 6.28318 / th * (R - r);
  vec2 q = p.xz - uCurl.xy * s;
  return vec3(q.x, uCurl2.y, q.y) + vec3(uCurl.x, 0.0, uCurl.y) * (r * sin(gTheta)) + vec3(0.0, R - r * cos(gTheta), 0.0);
}
vec3 curlDir(vec3 v) {
  if (gTheta == 0.0) return v;
  vec3 d = vec3(uCurl.x, 0.0, uCurl.y);
  float a = dot(v, d), b = v.y, c = cos(gTheta), s = sin(gTheta);
  return v - d * a - vec3(0.0, b, 0.0) + d * (a * c - b * s) + vec3(0.0, a * s + b * c, 0.0);
}
`;

const OPTICS = /* glsl */ `
uniform sampler2D tBg, tBlur, tCrumple;
uniform samplerCube tEnv;
uniform mat4 uVP;
uniform vec3 uLight, uVeil;
uniform float uDay;
vec2 toScreen(vec3 w) { vec4 c = uVP * vec4(w, 1.0); return clamp(c.xy / c.w * 0.5 + 0.5, 0.001, 0.999); }
vec3 env(vec3 d, float lod) { return min(textureLod(tEnv, d, lod).rgb, vec3(14.0)) * uDay; }
/** Mip level that matches how fast the mirrored direction turns across a pixel: no jagged highlights. */
float mirrorLod(vec3 R, float least) { return max(least, log2(max(length(fwidth(R)) * 150.0, 1.0))); }
float fres(float nv) { return 0.045 + 0.955 * pow(1.0 - nv, 5.0); }
`;

// ------------------------------------------------------------------ bubbles

/** Height of one bubble over its unit disc, in units of its radius. */
const SHAPE = /* glsl */ `
float crum(vec2 p, vec3 sd, float f) {
  float c = cos(sd.x * 6.283), s = sin(sd.x * 6.283);
  return textureLod(tCrumple, mat2(c, -s, s, c) * p * f + sd.yz, 0.0).b;
}
float bubbleH(vec2 p, float squash, float pop, vec3 sd, float tall) {
  float r = length(p), r2 = min(r * r, 1.0);
  float q = clamp(squash, 0.0, 1.0);
  // blown: plump shoulders, never quite symmetric
  float e = mix(2.7, 5.5, q);
  float dome = pow(max(1.0 - pow(min(r, 1.0), e), 0.0), mix(0.56, 0.42, q));
  float lop = 1.0 + 0.10 * dot(p, sd.yz * 2.0 - 1.0) + 0.05 * crum(p, sd, 0.06);
  float h = dome * tall * lop * (1.0 - squash);
  // moulded film, not glass: faint puckers where the dome was drawn up from the sheet, one soft dimple on top
  float an = atan(p.y, p.x), tens = smoothstep(0.70, 0.92, r) * smoothstep(1.0, 0.96, r);
  h += tens * 0.0105 * (sin(an * 17.0 + sd.x * 40.0) + 0.7 * sin(an * 29.0 + sd.y * 40.0)) * (0.35 + 0.65 * sin(an * 2.0 + sd.z * 9.0)) * (1.0 - squash);
  h -= 0.020 * exp(-dot(p - (sd.xy - 0.5) * 0.9, p - (sd.xy - 0.5) * 0.9) * 9.0) * (1.0 - squash);
  // finger dent while it is being pressed
  h -= q * (1.0 - pop) * 0.62 * tall * exp(-r2 * 3.4) * dome;
  if (pop <= 0.0) return h;
  // burst: the cap lies down in folds; the weld ring, two curved creases and some pleats stay proud
  float ang = an, w = crum(p, sd, 0.05);
  vec2 c1 = vec2(cos(sd.y * 6.283), sin(sd.y * 6.283));
  float lip = exp(-pow(abs((r - 0.90) / 0.06), 2.0));
  float w2 = crum(p, sd.yzx, 0.085), bend = 0.16 * w + 0.07 * w2; // creases wander and fade in and out
  float a1 = abs(length(p - c1 * 0.42) - 0.60 + bend), a2 = abs(length(p + vec2(c1.y, -c1.x) * 0.55 + c1 * 0.1) - 0.56 - bend);
  float pleat = sin(ang * floor(5.0 + sd.z * 5.0) + sd.x * 6.28 + w * 7.0 + r * 3.0) * exp(-pow(abs((r - 0.72) / 0.17), 2.0)) * (0.5 + 0.5 * sin(ang + sd.y * 6.28));
  float flat_ = 0.045 * (1.0 - r2) + lip * (0.075 + 0.03 * sin(ang * 3.0 + sd.x * 20.0))
    + (1.0 - r2 * r2) * (0.12 * exp(-a1 * 12.0) * smoothstep(-0.35, 0.45, w2) + 0.10 * exp(-a2 * 15.0) * smoothstep(0.35, -0.45, w2) + 0.04 * pleat + 0.12 * w + 0.06 * w2 + 0.05);
  return mix(h, max(flat_, 0.0), pop);
}
`;

export const BUBBLE_VERT = /* glsl */ `
attribute vec4 iState; // squash, pop, seed, tallness
attribute vec3 iUvR;   // sheet uv, radius
uniform sampler2D tField;
uniform vec2 uFieldPx;
uniform sampler2D tCrumple;
varying vec2 vP; varying vec3 vC, vT, vB, vN, vW; varying vec4 vS; varying vec2 vF; varying float vR;
${CURL}
${SHAPE}
void main() {
  vec3 sd = vec3(fract(iState.z * 7.13), fract(iState.z * 31.7), fract(iState.z * 113.3));
  vec2 f = texture2D(tField, iUvR.xy).rg;
  vec3 T = instanceMatrix[0].xyz, N = instanceMatrix[1].xyz, B = instanceMatrix[2].xyz, C = instanceMatrix[3].xyz;
  // neighbours of a pressed bubble sink and lean towards it
  float px = texture2D(tField, iUvR.xy + vec2(uFieldPx.x, 0.0)).r - texture2D(tField, iUvR.xy - vec2(uFieldPx.x, 0.0)).r;
  float pz = texture2D(tField, iUvR.xy + vec2(0.0, uFieldPx.y)).r - texture2D(tField, iUvR.xy - vec2(0.0, uFieldPx.y)).r;
  vec2 lean = vec2(px, pz) * 4.2; lean *= min(1.0, 0.36 / max(length(lean), 1e-4));
  N = normalize(N + T * lean.x + B * lean.y);
  C += (instanceMatrix[0].xyz * lean.x + instanceMatrix[2].xyz * lean.y) * 0.42; // and the film draws them in
  T = normalize(T - N * dot(T, N)); B = cross(T, N);
  C -= N * (f.r + f.g * 0.20);
  vec2 p = position.xz;
  float wide = 1.0 + 0.14 * clamp(iState.x, 0.0, 1.0) * (1.0 - iState.y) - 0.02 * iState.y + 0.32 * max(0.0, -iState.x);
  float h = bubbleH(p, iState.x, iState.y, sd, iState.w * (1.0 - 0.9 * max(f.r, 0.0) * step(iState.x, 0.001)));
  vec3 c2 = curlPoint(C);
  vec3 off = curlDir((T * p.x + B * p.y) * iUvR.z * wide + N * (h * iUvR.z + 0.012));
  vT = normalize(mat3(modelMatrix) * curlDir(T)); vB = normalize(mat3(modelMatrix) * curlDir(B)); vN = normalize(mat3(modelMatrix) * curlDir(N));
  vC = (modelMatrix * vec4(c2, 1.0)).xyz;
  vec4 w = modelMatrix * vec4(c2 + off, 1.0);
  vW = w.xyz; vP = p; vS = vec4(iState.xy, iState.z, iState.w); vF = f; vR = iUvR.z * wide * length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.z -= 0.0014 * gl_Position.w; // film always wins against what it touches
}
`;

export const BUBBLE_FRAG = /* glsl */ `
/** Signed distance to the tear the film burst along (negative inside), in radii: an arc that follows the dome's shoulder. */
float slitAt(vec2 p, vec3 sd) {
  float a = sd.z * 6.283, c = cos(a), s = sin(a);
  p = mat2(c, -s, s, c) * p; // the tear is centred on +x
  float r = length(p), th = atan(p.y, p.x), half_ = 0.28 + 0.62 * sd.y * sd.y;
  float rho = 0.56 + 0.20 * sd.x + 0.10 * sin(th * 2.3 + sd.x * 9.0) + 0.03 * sin(th * 11.0 + sd.y * 20.0);
  float open_ = (0.022 + 0.055 * fract(sd.x * 7.7)) * sqrt(max(0.0, 1.0 - th * th / (half_ * half_)));
  return max(abs(r - rho) - open_, (abs(th) - half_) * rho);
}
varying vec2 vP; varying vec3 vC, vT, vB, vN, vW; varying vec4 vS; varying vec2 vF; varying float vR;
${GLSL_NOISE}
${OPTICS}
${SHAPE}
void main() {
  vec3 sd = vec3(fract(vS.z * 7.13), fract(vS.z * 31.7), fract(vS.z * 113.3));
  float pop = vS.y, sq = vS.x;
  float r = length(vP);
  const float E = 0.014;
  float h0 = bubbleH(vP, sq, pop, sd, vS.w);
  vec2 g = vec2(bubbleH(vP + vec2(E, 0.0), sq, pop, sd, vS.w) - h0, bubbleH(vP + vec2(0.0, E), sq, pop, sd, vS.w) - h0) / E;
  g = clamp(g, -7.0, 7.0);
  vec3 V = normalize(cameraPosition - vW);
  bool back = dot(V, vN) < -0.15 && gl_FrontFacing == false;
  vec3 n = normalize(vN - vT * g.x - vB * g.y);
  if (back) n = -n;
  float nv = clamp(dot(n, V), 0.02, 1.0);

  // ---- what is underneath, bent by the bubble
  float k = mix(0.56, 1.22, smoothstep(0.25, 1.0, r)) ;
  vec2 q = vP * mix(k, 1.0, pop) + clamp(g, -1.6, 1.6) * mix(0.02, -0.085, pop);
  vec3 under = vC + (vT * q.x + vB * q.y) * vR - vN * 0.2;
  vec2 uv = toScreen(under);
  vec2 ca = (uv - toScreen(vC)) * mix(0.035, 0.012, pop) * r; // a hint of colour splitting at the wall
  vec3 sharp = vec3(texture2D(tBg, uv + ca).r, texture2D(tBg, uv).g, texture2D(tBg, uv - ca).b);
  vec3 soft = texture2D(tBlur, uv).rgb;
  float frost = mix(0.80, 0.0, smoothstep(0.1, 0.9, pop));
  vec3 bg = mix(sharp, soft, frost);

  // ---- light through the dome: shaded on the far side, a caustic crescent opposite the window
  vec2 l2 = normalize(vec2(dot(uLight, vT), dot(uLight, vB)) + 1e-4);
  float along = dot(vP, l2);
  float inside = 1.0 - smoothstep(0.86, 1.0, r);
  float blown = 1.0 - pop;
  float crescent = smoothstep(0.25, 0.8, -along) * smoothstep(1.0, 0.72, r) * blown * (1.0 - 0.6 * clamp(sq, 0.0, 1.0));
  float shade = 1.0 - blown * (0.20 * smoothstep(-0.2, 0.9, along) * smoothstep(0.2, 0.9, r) + 0.34 * smoothstep(0.90, 1.0, r));
  shade *= 1.0 - pop * 0.16 * smoothstep(0.80, 0.97, r) * smoothstep(1.02, 0.97, r);
  // a steep wall looks sideways into the dim room, so the glassy edge reads dark even over something white
  shade *= 1.0 - blown * 0.34 * smoothstep(0.55, 0.90, r) * (1.0 - 0.45 * crescent);
  shade *= 1.0 - 0.9 * max(vF.x, 0.0); // the hollow round a pressed bubble
  shade *= 1.0 - 0.30 * clamp(sq, 0.0, 1.0) * blown * exp(-r * r * 2.2);
  bg *= shade * (1.0 + 0.55 * crescent);

  // ---- film: milky where it is seen edge on
  float wall = pow(1.0 - nv, 2.2);
  float veil = mix(0.06 + 0.24 * wall, 0.035 + 0.16 * wall, pop);
  float rim = exp(-pow(abs((r - 0.925) / 0.035), 2.0)) * blown;
  float lit = 0.35 + 0.65 * abs(along) / max(r, 0.2);
  veil += rim * 0.34 * lit;
  float puff = max(0.0, -sq - 0.13) * 4.6; // swelling to be noticed (a rebound stays below this)
  veil += puff * (0.06 + 0.34 * smoothstep(0.45, 0.95, r));
  vec3 col = mix(bg, uVeil, clamp(veil, 0.0, 0.8));

  // ---- reflections: the window on the outside, again dimmer on the far inner wall
  vec3 R = reflect(-V, n);
  float F = fres(nv);
  vec3 refl = min(env(R, mirrorLod(R, mix(1.2, 2.9, pop))) * F * mix(1.5, 1.8, pop), vec3(mix(10.0, 1.5, pop)));
  vec3 ni = normalize(vN + vT * g.x * 0.8 + vB * g.y * 0.8);
  vec3 Ri = reflect(-V, ni);
  refl += env(Ri, mirrorLod(Ri, 2.2)) * fres(clamp(dot(ni, V), 0.02, 1.0)) * 0.55 * blown * inside * (1.0 - 0.95 * smoothstep(0.1, 0.45, sq));
  float hot = pow(max(dot(R, uLight), 0.0), mix(520.0, 160.0, pop));
  refl += vec3(1.0, 0.98, 0.94) * hot * mix(9.0, 1.6, pop);
  // stress-whitened folds in the burst film
  if (pop > 0.0) {
    float c = cos(sd.x * 6.283), s = sin(sd.x * 6.283);
    float crease = texture2D(tCrumple, mat2(c, -s, s, c) * vP * 0.05 + sd.yz).a;
    col = mix(col, uVeil * 1.2, (0.30 * crease + 0.16 * smoothstep(0.7, 2.0, length(g))) * pop * (1.0 - smoothstep(0.92, 1.0, r)));
  }
  if (pop > 0.3) { // the slit: nothing in the way inside it, a bright curled lip around it
    float s = slitAt(vP, sd), open_ = smoothstep(0.3, 0.8, pop);
    float hole = smoothstep(0.012, -0.012, s) * open_, lips = exp(-pow(abs((s - 0.012) / 0.026), 2.0)) * open_;
    vec3 clean = texture2D(tBg, toScreen(vC + (vT * vP.x + vB * vP.y) * vR - vN * 0.2)).rgb;
    col = mix(col, uVeil * 1.15, lips * 0.42);
    col = mix(col, clean * 0.90, hole * 0.85); refl *= 1.0 - 0.9 * hole; refl += lips * vec3(0.10) * uDay;
  }
  col += refl * (1.0 + puff);
  gl_FragColor = vec4(min(col, vec3(10.0)), 1.0);
}
`;

// ------------------------------------------------------------------ the sheet the bubbles sit on

export const SHEET_VERT = /* glsl */ `
uniform sampler2D tField;
varying vec2 vUv; varying vec3 vN, vW, vT, vB; varying vec2 vF;
attribute vec3 tangentU;
${CURL}
void main() {
  vUv = uv;
  vec2 f = texture2D(tField, uv).rg;
  vF = f;
  vec3 p = position - normal * (f.r + f.g * 0.20);
  p = curlPoint(p);
  vN = normalize(mat3(modelMatrix) * curlDir(normal));
  vT = normalize(mat3(modelMatrix) * curlDir(tangentU));
  vB = normalize(cross(vT, vN));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.z -= 0.0010 * gl_Position.w;
}
`;

export const SHEET_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vN, vW, vT, vB; varying vec2 vF;
uniform sampler2D tField, tCell;
uniform vec2 uSheet, uCellPx;
${GLSL_NOISE}
${OPTICS}
void main() {
  vec2 cm = vUv * uSheet;
  vec2 f = texture2D(tField, vUv).rg;
  float clear = smoothstep(0.05, 0.85, f.g);
  vec4 cell = texture2D(tCell, vUv);            // r: distance to nearest bubble centre / its radius
  float d = cell.r * 2.0;
  float dx = texture2D(tCell, vUv + vec2(uCellPx.x, 0.0)).r - texture2D(tCell, vUv - vec2(uCellPx.x, 0.0)).r;
  float dz = texture2D(tCell, vUv + vec2(0.0, uCellPx.y)).r - texture2D(tCell, vUv - vec2(0.0, uCellPx.y)).r;
  vec2 gd = vec2(dx, dz);
  gd /= max(length(gd), 1e-4);
  // film pulled up into every weld, plus handling creases
  float weld = exp(-pow(abs((d - 1.04) / 0.09), 2.0));
  vec2 cr = 0.55 * texture2D(tCrumple, cm * 0.017).rg + 0.5 * texture2D(tCrumple, cm.yx * 0.043 + 0.3).rg;
  vec2 g = gd * weld * -0.40 * (1.0 - 0.5 * clear) + cr * mix(0.40, 0.75, clear);
  bool back = !gl_FrontFacing;
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = back ? -vN : vN;
  vec3 n = normalize(N - (vT * g.x + vB * g.y) * (back ? -1.0 : 1.0));
  float nv = clamp(dot(n, V), 0.02, 1.0);

  vec3 under = vW - vN * 0.15 - (vT * g.x + vB * g.y) * 0.14;
  vec2 uv = toScreen(under);
  vec3 bg = mix(texture2D(tBg, uv).rgb, texture2D(tBlur, uv).rgb, mix(0.86, 0.0, clear));

  // soft shade each bubble throws down-light of itself
  vec2 l2 = vec2(dot(uLight, vT), dot(uLight, vB));
  vec2 suv = vUv + l2 * 0.42 / uSheet;
  float sh = (1.0 - smoothstep(0.75, 1.25, texture2D(tCell, suv).r * 2.0)) * (1.0 - smoothstep(0.1, 0.7, texture2D(tField, suv).g));
  float contact = (1.0 - smoothstep(1.0, 1.28, d));
  bg *= (1.0 - 0.20 * sh - 0.16 * contact * (1.0 - clear)) * (1.0 - 0.9 * max(vF.x, 0.0));

  float wall = pow(1.0 - nv, 2.2);
  float veil = mix(0.085, 0.022, clear) + 0.22 * wall;
  veil += texture2D(tCrumple, cm * 0.017).a * 0.09;
  // cut edge of the film
  vec2 e = min(vUv, 1.0 - vUv) * uSheet;
  float edge = min(e.x, e.y);
  veil += 0.35 * (1.0 - smoothstep(0.03, 0.09, edge)) + 0.07 * (1.0 - smoothstep(0.0, 0.5, edge));
  if (back) { // bubbles seen through the film from behind while it rolls up
    float ring = exp(-pow(abs((d - 0.94) / 0.06), 2.0));
    veil += 0.30 * ring + 0.05;
  }
  vec3 col = mix(bg, uVeil, clamp(veil, 0.0, 0.85));
  vec3 R = reflect(-V, n);
  col += min(env(R, 4.8) * fres(nv) * mix(1.1, 1.5, clear), vec3(0.40)) * (0.12 + 1.05 * smoothstep(0.15, 0.95, vnoise(cm * 2.1 + 7.0)));
  col += vec3(1.0, 0.98, 0.94) * pow(max(dot(R, uLight), 0.0), 200.0) * 1.2;
  gl_FragColor = vec4(min(col, vec3(10.0)), 1.0);
}
`;
