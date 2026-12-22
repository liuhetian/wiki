import * as THREE from 'three';
import { FIELD } from './config.js';

/**
 * What colour is the sand at a point inside a block? Written twice with the same formulas: GLSL for
 * the cut faces, JS for the grains a slice turns into, so every grain keeps the colour of the spot
 * it came from. No hash noise in here: sines only, so both versions agree.
 *
 * Block space: x across (centre 0), y up from the table, z along the block (+z faces the camera).
 */
export const SKIN = 0.17;

export const GLSL_FIELD = /* glsl */ `
uniform int uField;
uniform vec3 uOuter;
uniform vec3 uPal[8];
uniform vec4 uDims;      // half width, height, zBack, zFront
uniform vec4 uTower[5];  // castle: x, z, radius, height
const float SKIN = ${SKIN.toFixed(3)};

float sdStar(vec2 p, float r, float rf) {
  const vec2 k1 = vec2(0.809016994375, -0.587785252292);
  const vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
// crisp but anti-aliased step
float edge(float d) { float w = fwidth(d) * 0.75 + 1e-4; return smoothstep(-w, w, d); }
// smooth step between neighbours of a stacked palette; t counts bands
vec3 bands(float t, int n) {
  float i = floor(t), f = fract(t), w = min(fwidth(t), 0.5);
  int a = clamp(int(i), 0, n - 1), b = clamp(int(i) + 1, 0, n - 1);
  return mix(uPal[a], uPal[b], smoothstep(1.0 - w, 1.0, f));
}
float marbleV(vec3 p) {
  float a = p.x * 1.15 + 0.75 * sin(p.y * 1.7 + p.z * 0.9 + 0.6) + 0.42 * sin(p.z * 2.3 - p.x * 1.4 + p.y * 0.7);
  float b = p.y * 1.05 + 0.65 * sin(p.x * 1.9 - p.z * 1.1) + 0.3 * sin(p.y * 3.1 + p.x * 2.2 + 1.7);
  return 0.5 + 0.5 * sin(a * 1.9 + 1.5 * sin(b * 1.5) + p.z * 0.6);
}
vec3 sandField(vec3 p) {
  float hw = uDims.x, H = uDims.y;
  float ends = min(uDims.w - p.z, p.z - uDims.z);
  if (uField == ${FIELD.solid}) return uOuter;
  if (uField == ${FIELD.rainbow}) {
    float d = min(min(hw - abs(p.x), min(H - p.y, p.y)), ends) - SKIN;
    float t = (p.y - SKIN) / (H - 2.0 * SKIN) * 7.0 + 0.10 * sin(p.x * 1.7 + p.z * 0.8) + 0.05 * sin(p.x * 4.1 - p.z);
    return mix(uOuter, bands(t, 7), edge(d));
  }
  if (uField == ${FIELD.roll}) {
    vec2 q = vec2(p.x, p.y - hw * 0.95);
    float r = length(q);
    float s = r / 0.50 - atan(q.y, q.x) / 6.28318530718 + 0.35;
    float f = fract(s);
    vec3 c = mix(uPal[1], uPal[0], edge(f - 0.50) * (1.0 - edge(f - 0.985)));
    c = mix(c, uPal[2], edge(f - 0.50) * (1.0 - edge(f - 0.60)));
    return mix(uOuter, c, edge(min(hw - r, ends) - SKIN * 1.1));
  }
  if (uField == ${FIELD.star}) {
    float s = sdStar(vec2(p.x, p.y - H * 0.485), 1.20, 0.47);
    vec3 c = mix(uPal[1], uOuter, edge(s - 0.0));
    c = mix(uPal[0], c, edge(s + 0.11));
    return mix(uOuter, c, edge(ends - SKIN));
  }
  if (uField == ${FIELD.pyramid}) {
    float g = 1.0 - 0.93 * (uDims.w - p.z) / (uDims.w - uDims.z);
    float n = inversesqrt(H * H + hw * hw);
    float d = min((H * hw * g - abs(p.x) * H - p.y * hw) * n, p.y);
    vec3 c = mix(uPal[0], uPal[1], edge(d - 0.42));
    c = mix(c, uPal[2], edge(d - 0.66));
    return mix(uOuter, c, edge(min(d, uDims.w - p.z) - SKIN));
  }
  if (uField == ${FIELD.marble}) {
    float d = min(min(hw - abs(p.x), min(H - p.y, p.y)), ends) - SKIN * 0.7;
    float v = marbleV(p);
    vec3 c = mix(uPal[0], uPal[1], edge(v - 0.30));
    c = mix(c, uPal[2], edge(v - 0.62));
    c = mix(c, uPal[0], edge(v - 0.70));
    c = mix(c, uPal[3], edge(v - 0.86));
    return mix(uOuter, c, edge(d));
  }
  if (uField == ${FIELD.castle}) {
    vec3 c = uOuter;
    for (int i = 0; i < 5; i++) {
      vec4 t = uTower[i];
      float d = min(min(t.z - length(p.xz - t.xy), t.w - p.y), p.y) - SKIN * 0.8;
      c = mix(c, uPal[i], edge(d));
    }
    return c;
  }
  if (uField == ${FIELD.layers8}) return bands(p.y / H * 8.0 + 0.05 * sin(p.x * 2.3 + p.z), 8);
  return uOuter;
}
`;

function sdStar(x, y, r, rf) {
  const k1x = 0.809016994375, k1y = -0.587785252292, k2x = -k1x, k2y = k1y;
  x = Math.abs(x);
  let m = 2 * Math.max(k1x * x + k1y * y, 0); x -= m * k1x; y -= m * k1y;
  m = 2 * Math.max(k2x * x + k2y * y, 0); x -= m * k2x; y -= m * k2y;
  x = Math.abs(x); y -= r;
  const bx = rf * -k1y, by = rf * k1x - 1;
  const h = Math.min(Math.max((x * bx + y * by) / (bx * bx + by * by), 0), r);
  return Math.hypot(x - bx * h, y - by * h) * Math.sign(y * bx - x * by);
}
const fract = (v) => v - Math.floor(v);
const { sin, abs, min, floor, hypot, atan2 } = Math;

export function marbleV(x, y, z) {
  const a = x * 1.15 + 0.75 * sin(y * 1.7 + z * 0.9 + 0.6) + 0.42 * sin(z * 2.3 - x * 1.4 + y * 0.7);
  const b = y * 1.05 + 0.65 * sin(x * 1.9 - z * 1.1) + 0.3 * sin(y * 3.1 + x * 2.2 + 1.7);
  return 0.5 + 0.5 * sin(a * 1.9 + 1.5 * sin(b * 1.5) + z * 0.6);
}

/** JS twin of sandField: returns an index, -1 for the outer colour, 0..7 for the palette. */
export function fieldIndex(def, dims, towers, x, y, z) {
  const { hw, H, z0, z1 } = dims;
  const ends = min(z1 - z, z - z0);
  switch (def.field) {
    case FIELD.rainbow: {
      if (min(hw - abs(x), H - y, y, ends) < SKIN) return -1;
      const t = (y - SKIN) / (H - 2 * SKIN) * 7 + 0.10 * sin(x * 1.7 + z * 0.8) + 0.05 * sin(x * 4.1 - z);
      return Math.max(0, min(6, floor(t)));
    }
    case FIELD.roll: {
      const qy = y - hw * 0.95, r = hypot(x, qy);
      if (min(hw - r, ends) < SKIN * 1.1) return -1;
      const f = fract(r / 0.50 - atan2(qy, x) / (Math.PI * 2) + 0.35);
      return f < 0.50 || f > 0.985 ? 1 : f < 0.60 ? 2 : 0;
    }
    case FIELD.star: {
      if (ends < SKIN) return -1;
      const s = sdStar(x, y - H * 0.485, 1.20, 0.47);
      return s > 0 ? -1 : s > -0.11 ? 1 : 0;
    }
    case FIELD.pyramid: {
      const g = 1 - 0.93 * (z1 - z) / (z1 - z0);
      const d = min((H * hw * g - abs(x) * H - y * hw) / hypot(H, hw), y);
      if (min(d, z1 - z) < SKIN) return -1;
      return d < 0.42 ? 0 : d < 0.66 ? 1 : 2;
    }
    case FIELD.marble: {
      if (min(hw - abs(x), H - y, y, ends) < SKIN * 0.7) return -1;
      const v = marbleV(x, y, z);
      return v < 0.30 ? 0 : v < 0.62 ? 1 : v < 0.70 ? 2 : v < 0.86 ? 0 : 3;
    }
    case FIELD.castle:
      for (let i = towers.length - 1; i >= 0; i--) {
        const t = towers[i];
        if (min(t.r - hypot(x - t.x, z - t.z), t.h - y, y) > SKIN * 0.8) return i;
      }
      return -1;
    case FIELD.layers8:
      return Math.max(0, min(7, floor(y / H * 8 + 0.05 * sin(x * 2.3 + z))));
    default: return -1;
  }
}

/** Linear-space colours of a block: `.at(x,y,z)` returns a THREE.Color from the same field. */
export class FieldColors {
  constructor(def, dims, towers) {
    this.def = def; this.dims = dims; this.towers = towers;
    this.outer = new THREE.Color(def.outer);
    this.pal = Array.from({ length: 8 }, (_, i) => new THREE.Color(def.pal[i] ?? def.outer));
  }
  at(x, y, z) {
    const i = fieldIndex(this.def, this.dims, this.towers, x, y, z);
    return i < 0 ? this.outer : this.pal[i];
  }
  uniforms() {
    const d = this.dims;
    return {
      uField: { value: this.def.field },
      uOuter: { value: this.outer },
      uPal: { value: this.pal },
      uDims: { value: new THREE.Vector4(d.hw, d.H, d.z0, d.z1) },
      uTower: { value: Array.from({ length: 5 }, (_, i) => {
        const t = this.towers[i];
        return t ? new THREE.Vector4(t.x, t.z, t.r, t.h) : new THREE.Vector4(0, 0, 0, 0);
      }) },
    };
  }
}
