import * as THREE from 'three';
import { C } from '../config.js';

const _c = new THREE.Color();
/** sRGB hex → GLSL vec3 in linear working space. */
export function v3(hex) { _c.set(hex); return `vec3(${_c.r.toFixed(5)}, ${_c.g.toFixed(5)}, ${_c.b.toFixed(5)})`; }

/** Procedural glazed tiles. q is the position inside one tile, -0.5..0.5; returns linear colour. */
export const GLSL_TILES = /* glsl */ `
float inside(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
float sdDiamond(vec2 p, float r) { return (abs(p.x) + abs(p.y) - r) * 0.70711; }
float sdSquare(vec2 p, float r) { vec2 a = abs(p) - r; return max(a.x, a.y); }

// eight petals, quarter roundels in the corners
vec3 tileFlower(vec2 q, vec3 c0, vec3 c1, vec3 c2, vec3 c3, float w) {
  vec3 c = c0;
  float r = length(q), th = atan(q.y, q.x);
  vec2 k = abs(q) - 0.5; float rc = length(k);
  c = mix(c, c1, inside(rc - 0.275, w));
  c = mix(c, c0, inside(rc - 0.215, w));
  c = mix(c, c3, inside(rc - 0.185, w));
  c = mix(c, c1, inside(rc - 0.11, w));
  c = mix(c, c2, inside(rc - 0.062, w));
  float pet = pow(abs(cos(4.0 * th)), 0.62);
  c = mix(c, c1, inside(r - (0.1 + 0.29 * pet), w));
  c = mix(c, c3, inside(r - (0.06 + 0.235 * pow(abs(cos(4.0 * th)), 1.5)), w));
  c = mix(c, c1, inside(r - (0.03 + 0.15 * pow(abs(cos(4.0 * th)), 2.4)), w));
  c = mix(c, c0, inside(r - 0.108, w));
  c = mix(c, c2, inside(r - 0.083, w));
  vec2 e = abs(q); e = e.x > e.y ? vec2(e.x - 0.5, e.y) : vec2(e.y - 0.5, e.x);
  c = mix(c, c2, inside(sdDiamond(e, 0.085), w));
  return c;
}

// eight-pointed star and the pointed crosses between
vec3 tileStar(vec2 q, vec3 c0, vec3 c1, vec3 c2, vec3 c3, float w) {
  float st = min(sdSquare(q, 0.262), sdDiamond(q, 0.371));
  vec2 k = abs(q) - 0.5;
  float sc = min(sdSquare(k, 0.148), sdDiamond(k, 0.209));
  vec3 c = c3;
  vec2 e = abs(q); e = e.x > e.y ? vec2(e.x - 0.5, e.y) : vec2(e.y - 0.5, e.x);
  c = mix(c, c0, inside(min(st, sc) - 0.052, w));
  c = mix(c, c1, inside(st, w));
  c = mix(c, c0, inside(st + 0.036, w));
  c = mix(c, c1, inside(st + 0.06, w));
  float r = length(q), th = atan(q.y, q.x);
  c = mix(c, c2, inside(r - (0.1 + 0.07 * cos(8.0 * th)), w));
  c = mix(c, c0, inside(r - 0.05, w));
  c = mix(c, c1, inside(sc, w));
  c = mix(c, c2, inside(sc + 0.05, w));
  c = mix(c, c1, inside(sdDiamond(e, 0.05), w));
  return c;
}

// interlaced quarter arcs
vec3 tileArcs(vec2 q, vec3 c0, vec3 c1, vec3 c2, vec3 c3, float w) {
  vec3 c = c0;
  vec2 a = abs(q) - 0.5;                       // nearest corner
  vec2 far = vec2(0.5) + abs(q);
  float d1 = abs(length(a) - 0.4) - 0.082;
  float d2 = abs(length(vec2(far.x, a.y)) - 0.4) - 0.082;
  float d3 = abs(length(vec2(a.x, far.y)) - 0.4) - 0.082;
  float dd = min(d1, min(d2, d3));
  float ctr = sdDiamond(q, 0.16);
  c = mix(c, c3, inside(length(a) - 0.27, w));
  c = mix(c, c1, inside(dd, w));
  float cross2 = min(max(d1, d2), max(d1, d3));
  c = mix(c, c0, inside(abs(dd + 0.042) - 0.011, w));
  c = mix(c, c2, inside(cross2 + 0.006, w));
  c = mix(c, c1, inside(ctr, w));
  c = mix(c, c2, inside(ctr + 0.045, w));
  float rc = length(a), th = atan(a.y, a.x);
  c = mix(c, c1, inside(rc - (0.12 + 0.05 * cos(8.0 * th)), w));
  c = mix(c, c0, inside(rc - 0.055, w));
  return c;
}

// plain frame tile for borders
vec3 tileBorder(vec2 q, vec3 c0, vec3 c1, vec3 c2, float w) {
  vec3 c = c1;
  float d = sdDiamond(q, 0.5);
  c = mix(c, c0, inside(abs(d + 0.05) - 0.03, w));
  c = mix(c, c2, inside(sdDiamond(q, 0.2), w));
  c = mix(c, c0, inside(sdDiamond(q, 0.09), w));
  return c;
}

vec3 tilePattern(int id, vec2 q, vec3 c0, vec3 c1, vec3 c2, vec3 c3, float w) {
  if (id == 0) return tileFlower(q, c0, c1, c2, c3, w);
  if (id == 1) return tileStar(q, c0, c1, c2, c3, w);
  return tileArcs(q, c0, c1, c2, c3, w);
}
`;

/** What dirt, water and run-off do to a clean surface. Everything is driven by D = (moss, mud, wet, silt). */
export const GLSL_DIRT = /* glsl */ `
struct Surf { vec3 col; float rough; float metal; float h; float wet; float dirt; float moss; float soak; };   // soak: how much water stands on it, wet: how much it mirrors

float crisp(float amount, float n, float s) {     // amount 1 covers everything, 0 nothing; in between n decides
  float e = amount * (1.0 + 2.0 * s + 0.1) - s - 0.05 - n;
  s = max(s, min(0.5, fwidth(e) * 0.8));            // one pixel wide at least, or the rim crawls with dots
  return smoothstep(-s, s, e) * smoothstep(0.0, 0.03, amount);
}

void applyDirt(inout Surf s, vec4 D, float nl, float nm, float nf, float crack, float porous, float dark) {
  float nn = clamp((nm * 0.5 + nf * 0.5 - 0.5) * 1.9 + 0.5, 0.0, 1.0);
  float moss = crisp(D.r, nn, 0.09);
  float mud = crisp(D.g, clamp((nm * 0.6 + nf * 0.25 + nl * 0.15 - 0.5) * 1.9 + 0.5, 0.0, 1.0), 0.07);

  float wet = smoothstep(0.0, 0.5, D.b * 1.15 - nm * 0.42);

  // dried silt: grey-brown, cracked where thick, paler along its broken edge
  float cw = fwidth(crack);                       // fade hairlines that are thinner than a pixel
  float ck = (1.0 - smoothstep(0.02, 0.11 + cw, crack)) * (1.0 - smoothstep(0.06, 0.3, cw));
  vec3 mudCol = ${v3(C.mud)} * vec3(1.08, 0.99, 0.86) * (0.66 + 0.48 * nm) * (0.84 + 0.24 * nf);
  mudCol = mix(mudCol, ${v3(0x8f826c)}, smoothstep(0.55, 0.95, nl) * 0.4);
  mudCol *= 1.0 - 0.36 * ck * smoothstep(0.55, 0.9, D.g);
  float mEdge = mud * (1.0 - mud) * 4.0;
  mudCol = mix(mudCol, ${v3(0x5b5246)}, mEdge * 0.55);
  float mudA = mud * mix(0.82, 0.95, smoothstep(0.3, 0.9, D.g));
  s.col = mix(s.col, mudCol, mudA);
  s.rough = mix(s.rough, 0.96, mud);
  s.metal *= 1.0 - mud;

  // moss: dark olive, downy
  float tuft = nf * 0.6 + nm * 0.4;
  vec3 mossCol = mix(${v3(0x2b3518)}, ${v3(C.moss)}, smoothstep(0.2, 0.62, tuft));
  mossCol = mix(mossCol, ${v3(0x7a8236)}, smoothstep(0.6, 0.95, tuft) * 0.75);
  mossCol *= vec3(1.22, 1.1, 1.25) * (0.84 + 0.5 * nl);
  mossCol = mix(vec3(dot(mossCol, vec3(0.3, 0.59, 0.11))) * vec3(1.06, 1.0, 0.8), mossCol, 0.8);
  float oEdge = moss * (1.0 - moss) * 4.0;
  mossCol *= 1.0 - 0.5 * oEdge;
  // contact shade the moss throws on the mud right beside it
  s.col *= 1.0 - 0.35 * crisp(min(1.0, D.r * 1.35), nn, 0.22) * (1.0 - moss);
  s.col = mix(s.col, mossCol, moss);
  s.rough = mix(s.rough, 1.0, moss);
  s.metal *= 1.0 - moss;

  s.h += mud * (0.35 + 0.2 * nm - 0.22 * ck * (1.0 - moss)) + moss * (0.6 + 0.75 * tuft);
  s.dirt = max(mud, moss);

  // wet: darker, richer, mirror-like
  float soak = mix(dark, 0.52, s.dirt);
  float l = dot(s.col, vec3(0.3, 0.55, 0.15));
  s.col = mix(s.col, max(vec3(0.0), mix(vec3(l), s.col, 1.28)) * soak, wet);
  s.rough = mix(s.rough, mix(0.07, 0.42, max(moss, max(mud, porous * 0.35))), wet);
  s.rough = max(s.rough, 0.8 * max(oEdge, mEdge));    // ragged rims stay dull, or they sparkle
  s.moss = moss; s.soak = wet;
  s.wet = wet * (1.0 - 0.93 * moss) * (1.0 - 0.62 * mud);
}
`;

/** Screen-space bump from a height value. */
export const GLSL_BUMP = /* glsl */ `
vec3 bumpFrom(vec3 vp, vec3 n, float h, float fd) {
  vec3 sx = dFdx(vp), sy = dFdy(vp);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  vec3 o = abs(det) * n - g;
  float L = dot(o, o);
  return L > 1e-20 ? o * inversesqrt(L) : n;
}
`;
