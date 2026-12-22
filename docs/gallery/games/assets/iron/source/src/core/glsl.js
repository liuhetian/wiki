// Shader building blocks shared by the cloth and the table.
import { CELL_D, CELL_W, ROLL, SOLE } from '../config.js';

const f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.0`; };

export const GLSL_NOISE = /* glsl */ `
float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

/** Height of the cloth above the table: wrinkles that are left, the press of the iron, the bow wave. */
export const GLSL_CLOTH = /* glsl */ `
uniform sampler2D uWr;      // R broad puffiness, G sharp creases
uniform sampler2D uMk;      // R residual wrinkle, G freshly pressed
uniform float uCellX;       // world x of this cell's centre
uniform float uWrinkle;     // 0..1 overall amplitude
uniform vec4 uIron;         // sole position x z, heading cos sin
uniform vec4 uWave;         // travel direction x z, crest height, press 0..1
uniform vec2 uDrag;         // sideways pull on the cloth around the sole
uniform vec2 uThump;        // ring running out from under the sole when it is set down: radius, height
const vec2 CELL = vec2(${f(CELL_W)}, ${f(CELL_D)});

vec3 soleDist(vec2 w) { // signed distance to the sole outline, outward normal (world xz)
  vec2 d = w - uIron.xy;
  vec2 l = vec2(d.x * uIron.z + d.y * uIron.w, -d.x * uIron.w + d.y * uIron.z) - vec2(${f(SOLE.back)}, 0.0);
  float b = ${f((SOLE.r1 - SOLE.r2) / SOLE.h)};
  float a = sqrt(1.0 - b * b);
  vec2 q = vec2(abs(l.y), l.x);
  float k = q.y * a - q.x * b;
  float dist;
  vec2 n;
  if (k < 0.0) { dist = length(q) - ${f(SOLE.r1)}; n = q; }
  else if (k > a * ${f(SOLE.h)}) { q.y -= ${f(SOLE.h)}; dist = length(q) - ${f(SOLE.r2)}; n = q; }
  else { dist = dot(q, vec2(a, b)) - ${f(SOLE.r1)}; n = vec2(a, b); }
  n = normalize(n + 1e-5);
  vec2 nl = vec2(n.y, l.y < 0.0 ? -n.x : n.x);
  return vec3(dist, nl.x * uIron.z - nl.y * uIron.w, nl.x * uIron.w + nl.y * uIron.z);
}

float rollAmt(float x) { return smoothstep(${f(ROLL.start - 0.6)}, ${f(ROLL.start + 1.2)}, abs(x)); }

// p: cloth coordinates inside the cell, centred. Explicit LOD: this runs inside branches and in the vertex stage.
float clothHeight(vec2 p) {
  vec2 w = vec2(p.x + uCellX, p.y);
  vec2 away = w - uIron.xy;
  bool close = dot(away, away) < 27.0; // beyond this the iron has no say: skip its share of the work
  vec3 s = vec3(9.0, 0.0, 0.0);
  float press = uWave.w;
  vec2 src = p;
  if (close) {
    s = soleDist(w);
    // wrinkles just ahead of the sole are shoved forward and bunch up
    float ahead = max(0.0, dot(s.yz, uWave.xy)) * exp(-max(s.x, 0.0) * 1.3) * press;
    src -= uWave.xy * ahead * uWave.z * 1.1;
  }
  float r = textureLod(uMk, p / CELL + 0.5, 0.0).r;
  vec2 wr = textureLod(uWr, src / CELL + 0.5, 0.0).rg;
  float env = smoothstep(0.0, 0.7, CELL.x * 0.5 - abs(p.x)); // the seam between cells stays flat
  env *= 1.0 - 0.65 * rollAmt(w.x);
  float h = wr.r * smoothstep(0.14, 1.0, r) + wr.g * smoothstep(0.2, 0.82, r);
  h *= env * uWrinkle;
  h = 0.5 * (h + sqrt(h * h + 0.0016)) - 0.02; // never below the table
  if (close) {
    float ring = (s.x - uThump.x) / 0.3;
    h += uThump.y * exp(-ring * ring) * smoothstep(0.0, 0.2, s.x);
    // pressed flat under the iron
    h *= mix(1.0, smoothstep(-0.05, 0.55, s.x), press);
    // the crest the sole pushes along, with a smaller ripple further out
    float face = smoothstep(-0.15, 0.95, dot(s.yz, uWave.xy));
    float lump = 0.74 + 0.52 * vnoise(w * 1.5);
    float c1 = (s.x - 0.46) / (s.x < 0.46 ? 0.24 : 0.34), c2 = (s.x - 1.28) / 0.30, c3 = (s.x - 1.95) / 0.30;
    h += uWave.z * face * lump * (exp(-c1 * c1) + 0.42 * exp(-c2 * c2) + 0.16 * exp(-c3 * c3)) * smoothstep(0.0, 0.16, s.x) * press;
  }
  return h;
}

// cloth coordinate along the strip → position (x, y) and slope angle, including the rollers
vec3 stripPath(float x) {
  float side = x < 0.0 ? -1.0 : 1.0;
  float s = abs(x) - ${f(ROLL.start)};
  if (s <= 0.0) return vec3(x, 0.0, 0.0);
  const float B = ${f(ROLL.beta)}, R2 = ${f(ROLL.r2)}, L = ${f(ROLL.L)}, R = ${f(ROLL.R)};
  float px = ${f(ROLL.start)}, py = 0.0, a;
  float a1 = B * R2;
  if (s < a1) { a = s / R2; px += R2 * sin(a); py += R2 * (1.0 - cos(a)); return vec3(side * px, py, side * a); }
  px += R2 * sin(B); py += R2 * (1.0 - cos(B)); s -= a1;
  if (s < L) return vec3(side * (px + s * cos(B)), py + s * sin(B), side * B);
  px += L * cos(B); py += L * sin(B); s -= L;
  a = max(B - s / R, -2.9);
  return vec3(side * (px + R * (sin(B) - sin(a))), py + R * (cos(a) - cos(B)), side * a);
}
`;
