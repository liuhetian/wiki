import * as THREE from 'three';
import { STRIDE } from './shapes.js';
import { studioMaterial, GLSL_COMMON, GLSL_STUDIO, GLSL_SAND, WAVE_A, waveZ, waveD } from './lib.js';
import { GLSL_FIELD } from './fields.js';

const VERT = /* glsl */ `
attribute vec3 aMisc;            // knife-cut surface 0/1, height of the column, 1 on the +z cap / -1 on the -z cap
uniform vec4 uDims;
uniform vec4 uSlitF, uSlitB;     // slit in front of / behind this piece: plane z, tip height, width, bulge
uniform float uPressY;
uniform vec2 uRange;             // z range of what is left of the block
uniform float uSlabH, uBend, uCrumble, uChip, uThick;
varying vec3 vO, vP, vN, vM, vNo;
varying float vShell;
void main() {
  vec3 p = position, n = normal;
  vO = position; vNo = normal;
  float sh = float(gl_InstanceID);
  // squashed by the plate: columns shorten to the plate height, the waist swells, the sides get lumpy
  float sy = min(1.0, uPressY / max(aMisc.y, 1e-3));
  float q = 1.0 - min(1.0, uPressY / uDims.y);
  p.y *= sy;
  if (q > 0.0) {
    float by = sin(3.14159 * clamp(p.y / max(uPressY, 0.1), 0.0, 1.0) * 0.85 + 0.35);
    p.x *= 1.0 + q * 0.55 * by;
    float zc = 0.5 * (uRange.x + uRange.y), zh = max(0.5 * (uRange.y - uRange.x), 0.05), t = (p.z - zc) / zh;
    p.z += q * 0.75 * by * t * abs(t);
    p.xz += q * 0.30 * vec2(sin(p.y * 4.3 + p.z * 3.7) * sign(p.x) * min(abs(p.x), 1.0), sin(p.y * 3.9 + p.x * 4.1) * clamp(t, -1.0, 1.0));
  }
  // the blade wedges the cut open: the thin side leans away, the block gives a little, both swell
  if (uSlitF.z > 0.0 || uSlitF.w > 0.0) {
    float d = uSlitF.x - p.z, o = smoothstep(-0.05, 0.9, p.y - uSlitF.y);
    p.z -= uSlitF.z * 0.30 * o * exp(-max(d, 0.0) * 2.2);
    float b = uSlitF.w * exp(-d * d * 22.0) * smoothstep(-0.5, 0.15, p.y - uSlitF.y);
    if (abs(aMisc.z) < 0.5) p += n * b; else p.xy *= 1.0 + b * 0.3 * vec2(abs(p.x) / uDims.x, 1.0);
  }
  if (uSlitB.z > 0.0 || uSlitB.w > 0.0) {
    float d = p.z - uSlitB.x, o = smoothstep(-0.05, 1.1, p.y - uSlitB.y);
    p.z += uSlitB.z * 0.70 * o * exp(-max(d, 0.0) * 0.5);
    float b = uSlitB.w * exp(-d * d * 22.0) * smoothstep(-0.5, 0.15, p.y - uSlitB.y);
    if (abs(aMisc.z) < 0.5) p += n * b; else p.xy *= 1.0 + b * 0.3 * vec2(abs(p.x) / uDims.x, 1.0);
  }
  #ifdef SLAB
  // while it breaks up, the outer layers of loose grains move inside instead: sheets of sand at a third
  // and two thirds of the thickness, so a hole shows sand behind it and not an empty shell
  float inner = step(0.001, uCrumble) * sh;
  p -= n * inner * uThick / 3.0; vO -= n * inner * uThick / 3.0;
  float yn = p.y / uSlabH;
  p.z += uBend * yn * yn;
  // the part about to let go sags before it turns into grains
  float lag = uCrumble - SPAN * (1.0 - yn);
  p.y -= smoothstep(-0.22, 0.10, lag) * 0.10 * uSlabH * yn;
  p.z += smoothstep(-0.22, 0.10, lag) * 0.12;
  #endif
  #ifdef SLAB
  if (inner > 0.5) sh = 0.0;
  #endif
  p += n * sh * 0.010;
  vShell = sh; vM = aMisc;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vP = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
${GLSL_COMMON}
${GLSL_STUDIO}
${GLSL_SAND}
${GLSL_FIELD}
uniform float uSlabH, uCrumble, uChip, uPressY, uCrack, uFall;
uniform vec3 uSeeds[64]; uniform int uSeedN;
uniform vec2 uUnder; // radius and axis height of a lying cylinder, or 0
uniform vec4 uSlitF, uSlitB;
varying vec3 vO, vP, vN, vM, vNo;
varying float vShell;
uniform int uDeco;
// shapes pressed into the outside by the mould: 1 inside the shape, 0 outside
float arch(vec2 w, float hw, float h) {
  float d = w.y < h ? max(abs(w.x) - hw, -w.y) : length(vec2(w.x, w.y - h)) - hw;
  return 1.0 - smoothstep(-0.012, 0.012, d);
}
float relief(vec3 q, vec3 no) {
  float g = 0.0;
  if (uDeco == 1) { // pyramid: courses of blocks
    float u = abs(no.z) > 0.8 ? q.x : q.z, row = floor(q.y / 0.46), fy = abs(q.y - (row + 0.5) * 0.46);
    float v = u / 0.86 + 0.5 * mod(row, 2.0) + 0.37 * fract(row * 0.618), fx = abs(fract(v) - 0.5) * 0.86;
    g = max(smoothstep(0.205, 0.222, fy) * step(0.3, q.y), smoothstep(0.405, 0.422, fx));
  }
  if (uDeco == 2 && abs(no.y) < 0.5) { // castle: gate, arrow slits, a string course under the battlements
    for (int i = 0; i < 5; i++) {
      vec4 t = uTower[i]; vec2 d = q.xz - t.xy;
      if (abs(length(d) - t.z) < 0.035) {
        float k = atan(d.x, d.y) / 1.570796, da = (k - floor(k + 0.5)) * 1.570796 * t.z;
        g = max(g, arch(vec2(da, q.y - t.w + 0.66), 0.062 + 0.03 * step(0.8, t.z), 0.24));
        g = max(g, 1.0 - smoothstep(0.016, 0.034, abs(q.y - t.w + 0.14)));
      }
    }
    if (abs(no.z) > 0.8 && abs(q.x) < 1.1 && abs(q.z) < 2.3) {
      float door = arch(vec2(q.x, q.y - 0.36), 0.34, 0.44);
      float bars = max(smoothstep(0.035, 0.018, abs(fract(q.x / 0.136) - 0.5) * 0.136), smoothstep(0.035, 0.018, abs(fract(q.y / 0.17) - 0.5) * 0.17));
      g = max(g, door * (1.0 - 0.75 * bars * arch(vec2(q.x, q.y - 0.36), 0.28, 0.44)));
      g = max(g, (arch(vec2(q.x, q.y - 0.34), 0.47, 0.44) - arch(vec2(q.x, q.y - 0.34), 0.43, 0.44)) * 0.7);
    }
  }
  return g;
}
void main() {
  #ifdef SLAB
  float left = 1.0;
  if (uCrumble > 0.0) {
    vec2 cs = uChip > 0.5 ? vec2(0.22, 0.50) : vec2(0.15, 0.12);
    float thr = SPAN * (1.0 - vO.y / uSlabH) + (1.0 - SPAN) * chipRand(vO + (texture(uGrain, vO * 0.30).rgb - 0.5) * 0.10, cs);
    left = thr - uCrumble + (texture(uGrain, vO * 1.3).a - 0.5) * 0.16 * smoothstep(0.0, 0.1, uCrumble); // grainy fringe
    if (left < 0.0) discard;
  }
  #endif
  #ifdef HEIGHT
  if (vShell > 0.5) discard;
  // a lying cylinder overhangs the table: give the map its thickness, so its shadow fades outwards
  float lift = uUnder.x > 0.0 ? max(0.0, uUnder.y - sqrt(max(0.0, uUnder.x * uUnder.x - vO.x * vO.x))) : 0.0;
  float tall = vP.y - lift; if (lift > 0.0) { float k = smoothstep(0.0, 3.4, tall); tall *= k * k; }
  #ifdef SLAB
  tall *= 0.55; // there is air under a leaning slice
  #endif
  gl_FragColor = vec4(tall, 0.0, 0.0, 1.0);
  #else
  vec3 q = vO;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  float inside = 0.0;
  if (dot(n, v) < -0.25) { n = -n; inside = 1.0; }
  float cut = vM.x;
  float tone, gl;
  vec3 gq = grainUV(q, vNo, 0.36);
  vec4 ga = texture(uGrain, gq * 1.2);
  if (vShell > 0.5) {
    // loose grains standing proud of the surface: what makes the outline fuzzy
    float keep = mix(0.63, 0.70, cut) + 0.07 * (vShell - 1.0);
    if (ga.a < keep) discard;
  }
  vec3 base = sandField(q); float pale = smoothstep(0.70, 0.92, min(base.r, min(base.g, base.b))); // white shows every speck: go easier
  vec3 m = sandNormal(n, gq, mix(0.44, 0.28, cut) * (1.0 - 0.45 * pale), tone, gl);
  vec3 c0 = q; float scr = 0.0;
  if (cut > 0.5) {
    // blade marks: fine vertical grooves of several widths, some fading out on the way down
    float sx = q.x + 0.012 * sin(q.y * 2.1 + q.x * 3.0);
    vec4 s1 = texture(uGrain, vec3(sx * 0.33, 0.21 + q.y * 0.004, q.z * 0.7));
    vec4 s2 = texture(uGrain, vec3(sx * 0.105, 0.63 + q.y * 0.007, q.z * 0.7));
    vec4 s3 = texture(uGrain, vec3(sx * 0.80, 0.87 + q.y * 0.010, q.z * 0.7));
    float gx = (s1.r - 0.5) * 1.1 + (s2.r - 0.5) * 0.7 + (s3.r - 0.5) * 0.6;
    scr = (s1.g - 0.5) * 0.55 + (s2.g - 0.5) * 0.45 + (s3.g - 0.5) * 0.30;
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 0.0));
    m = normalize(m + side * gx * 0.42);
    // the blade drags colour down a hair, so borders get tiny vertical teeth but stay sharp
    c0.y += 0.030 * (s1.b - 0.35) + 0.016 * (s3.b - 0.5);
  }
  c0.xy += (texture(uGrain, q * 0.9 + 0.5).rg - 0.5) * 0.022;
  vec3 albedo = sandField(c0) * tone * (1.0 + scr * 0.20);
  if (cut < 0.5) { // lips of a slit: shade runs a little way out onto the surface
    float lip = 0.0;
    if (uSlitF.z > 0.0) lip = max(lip, (1.0 - smoothstep(0.0, 0.05, uSlitF.x - q.z)) * smoothstep(-0.04, 0.10, q.y - uSlitF.y) * min(1.0, uSlitF.z * 8.0));
    if (uSlitB.z > 0.0) lip = max(lip, (1.0 - smoothstep(0.0, 0.05, q.z - uSlitB.x)) * smoothstep(-0.04, 0.10, q.y - uSlitB.y) * min(1.0, uSlitB.z * 8.0));
    #ifdef SLAB
    lip *= 1.0 - uFall; // the slit is gone once the slice has left
    #endif
    albedo *= 1.0 - 0.34 * lip;
  }
  if (uDeco > 0 && cut < 0.5) {
    vec3 no = normalize(vNo); float g = relief(q, no);
    if (g > 0.001 || uDeco == 2) { // light comes from the upper left: upper edges of a dent are in shade, lower ones catch light
      vec3 sd = abs(no.z) > 0.8 ? vec3(-0.03, 0.04, 0.0) : vec3(0.0, 0.04, 0.03);
      float g2 = relief(q + sd, no);
      albedo *= 1.0 - 0.17 * g - 0.20 * max(g - g2, 0.0) + 0.05 * max(g2 - g, 0.0);
    }
  }
  if (uCrack > 0.0 && uSeedN > 1) {
    // cracks open along the borders of the very lumps the block is about to break into (chunks.js)
    vec3 u = q + (texture(uGrain, q * 0.045).rgb - 0.5) * 0.16 + (ga.rgb - 0.5) * 0.02;
    float f1 = 1e4, f2 = 1e4; int i1 = 0, i2 = 0;
    for (int i = 0; i < uSeedN; i++) {
      vec3 e = u - uSeeds[i]; float d = dot(e, e);
      if (d < f1) { f2 = f1; i2 = i1; f1 = d; i1 = i; } else if (d < f2) { f2 = d; i2 = i; }
    }
    float b = (f2 - f1) / (2.0 * length(uSeeds[i1] - uSeeds[i2]));
    float when = fract(float(i1 * i2 + i1 + i2) * 0.618) * 0.55;            // some give way early, some late
    float w = smoothstep(when, when + 0.5, uCrack) * (0.030 + 0.075 * vnoise(q.xy * 1.7 + q.z * 1.3));
    float cr = w > 0.001 ? 1.0 - smoothstep(w * 0.55, w, b) : 0.0;
    vec3 deep = sandField(q - n * 0.30) * tone * 0.74;                         // the inside shows through
    albedo = mix(albedo, deep, cr); m = normalize(m - n * cr * 0.30 + (texture(uGrain, q * 0.2).rgb - 0.5) * cr);
  }
  vec3 pp = vP + n * (0.12 + 0.16 * (1.0 - abs(n.y))); // upright faces look from further out: a slight lean must not shade itself
  float ao = skyAO(pp, n), sh = softShadow(pp);
  // inside a slit it gets dark; also the last hair above the table
  if (uSlitF.z > 0.0 && vM.z > 0.5) ao *= mix(0.35, 1.0, smoothstep(0.5, -0.1, q.y - uSlitF.y));
  ao *= 0.80 + 0.20 * smoothstep(0.0, 0.35, vP.y);
  if (uUnder.x > 0.0) { // the map cannot see under the belly of a cylinder: fade to a plain falloff there
    float under = smoothstep(0.45, -0.05, n.y) * step(cut, 0.5);
    ao = mix(ao, 0.95 + 0.35 * min(n.y, 0.0), under); sh = mix(sh, 0.9, under);
  }
  #ifdef SLAB
  // from above a leaning slice hides its own face, which would draw a hard line across it
  ao = mix(ao, 0.92 - 0.30 * max(-n.y, 0.0), uFall); sh = mix(sh, 0.88, uFall);
  #endif
  #ifdef SLAB
  if (inside > 0.5) { ao = 0.85; sh = 0.75; } // seen through a hole: still solid sand, not a hollow shell
  #else
  if (inside > 0.5) { ao = 1.0; sh = 1.0; }   // a pinhole between two rows of vertices must not show
  #endif
  #ifdef SLAB
  if (uCrumble > 0.0) { albedo *= mix(0.88, 1.0, smoothstep(0.0, 0.07, left)); m = normalize(m + 0.5 * (ga.rgb - 0.5)); }
  #endif
  albedo *= 1.0 + 0.02 * vShell;
  float hv = hoverShade(vP);
  vec3 col = studio(albedo, m, vP, ao * mix(1.0, hv, 0.6), sh * hv);
  #ifdef SLAB
  // a slice is thin and loose: light leaks through it, so faces turned away never go muddy
  float lum = dot(col, vec3(0.333)) / max(dot(albedo, vec3(0.333)), 1e-3);
  col = mix(col, albedo * (0.50 * lum + 0.48), smoothstep(0.90, 0.55, lum));
  #endif
  col += gl * 0.34 * (0.35 + 0.65 * sh) * (1.0 - cut * 0.4);
  gl_FragColor = vec4(col, 1.0);
  #endif
}`;

/** How far the break-up of a slice is a front moving down (1) and how far it is scattered (0). */
export const BREAK_SPAN = 0.80;

/** Shell count by quality: 1 bare surface, 3 the surface plus two layers of loose grains. */
export const segmentQuality = { shells: 3 };

/**
 * One piece of a block between two cut planes. Pooled: geometry arrays grow once and are reused, so
 * cutting never allocates GPU buffers after the first block.
 */
export class Segment {
  constructor(body) {
    this.body = body;
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.instanceCount = segmentQuality.shells;
    this.vcap = 0; this.icap = 0;
    this.u = {
      uSlitF: { value: new THREE.Vector4(0, 0, 0, 0) }, uSlitB: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSlabH: { value: 1 }, uBend: { value: 0 }, uCrumble: { value: 0 }, uChip: { value: 0 }, uFall: { value: 0 }, uThick: { value: 0 },
    };
    this.solid = this._mat(false);
    this.slab = this._mat(true);
    this.mesh = new THREE.Mesh(this.geo, this.solid);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.a = 0; this.b = 0; this.wa = 0; this.wb = 0;
  }
  _mat(slab) {
    return studioMaterial({ uniforms: { ...this.body.uniforms, ...this.u }, vertex: VERT, fragment: FRAG, defines: slab ? { SLAB: 1, SPAN: BREAK_SPAN.toFixed(2) } : {} });
  }

  reset() {
    this.u.uSlitF.value.set(0, 0, 0, 0); this.u.uSlitB.value.set(0, 0, 0, 0);
    this.u.uBend.value = 0; this.u.uCrumble.value = 0; this.u.uChip.value = 0; this.u.uFall.value = 0;
    this.mesh.material = this.solid; this.geo.instanceCount = segmentQuality.shells;
    this.mesh.position.set(0, 0, 0); this.mesh.rotation.set(0, 0, 0);
    this.mesh.visible = true;
  }

  _alloc(v, i) {
    if (v > this.vcap) {
      this.vcap = Math.ceil(v * 1.25);
      this.geo.dispose();
      const at = (n) => new THREE.BufferAttribute(new Float32Array(this.vcap * n), n).setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute('position', at(3)); this.geo.setAttribute('normal', at(3)); this.geo.setAttribute('aMisc', at(3));
    }
    if (i > this.icap) {
      this.icap = Math.ceil(i * 1.25);
      this.geo.dispose();
      this.geo.setIndex(new THREE.BufferAttribute(new Uint32Array(this.icap), 1).setUsage(THREE.DynamicDrawUsage));
    }
  }

  /**
   * Rebuild for the piece between z = a and z = b. wa / wb: 1 when that end was cut with the wavy
   * knife; ca / cb: 1 when the end is a cut face, 0 when it is the block's own outside.
   */
  build(shape, a, b, { wa = 0, wb = 0, ca = 1, cb = 1 } = {}) {
    this.a = a; this.b = b; this.wa = wa; this.wb = wb;
    const N = shape.N, caps = shape.caps, CK = 13;
    const pad = 1e-4;
    const rows = shape.rows.filter((r) => r.z > a - (wa ? WAVE_A : -pad) && r.z < b + (wb ? WAVE_A : -pad));
    const nr = rows.length + 2;
    const under = shape.under ? nr * 2 : 0;
    const uN = shape.under ? N : 0;
    const vCount = nr * N + caps.length * CK * 2 + nr * uN;
    const iCount = ((nr - 1) * (N - 1) + (caps.length - 1) * (CK - 1) * 2 + (under ? (nr - 1) * (N - 1) : 0)) * 6;
    this._alloc(vCount, iCount);
    const P = this.geo.attributes.position.array, Q = this.geo.attributes.normal.array, M = this.geo.attributes.aMisc.array, I = this.geo.index.array;
    const A = endProfile(shape, a, wa, 1), B = endProfile(shape, b, wb, -1);
    const R = new Float32Array(N * STRIDE), R2 = new Float32Array(N * STRIDE);
    let v = 0, ix = 0;
    const put = (x, y, z, nx, ny, nz, cut, top, cap) => {
      const k = v * 3;
      P[k] = x; P[k + 1] = y; P[k + 2] = z; Q[k] = nx; Q[k + 1] = ny; Q[k + 2] = nz; M[k] = cut; M[k + 1] = top; M[k + 2] = cap; v++;
    };
    // outer surface
    for (let j = 0; j < nr; j++) {
      const r = j === 0 || j === nr - 1 ? null : rows[j - 1];
      if (r) { shape.profile(r.z, R, r.s); if (r.wall) shape.profile(r.z, R2, -r.s); }
      for (let i = 0; i < N; i++) {
        const o = i * STRIDE;
        let S = j === 0 ? A.p : j === nr - 1 ? B.p : R, z = j === 0 ? A.z[i] : j === nr - 1 ? B.z[i] : r.z;
        if (r) { if (z <= A.z[i]) { S = A.p; z = A.z[i]; } else if (z >= B.z[i]) { S = B.p; z = B.z[i]; } }
        let nx = S[o + 2], ny = S[o + 3], nz = S[o + 4];
        if (r && r.wall && S === R) { // a wall facing z exists only where the height jumps
          const d = (R[o + 1] - R2[o + 1]) * -r.s;
          if (Math.abs(d) > 1e-4) { nx = 0; ny = 0; nz = d > 0 ? 1 : -1; }
        }
        put(S[o], S[o + 1], z, nx, ny, nz, 0, S[o + 5], 0);
      }
      if (j) for (let i = 0; i < N - 1; i++) {
        const c = j * N + i, d = c - N;
        I[ix++] = d; I[ix++] = c; I[ix++] = d + 1; I[ix++] = d + 1; I[ix++] = c; I[ix++] = c + 1;
      }
    }
    // the two ends, filled column by column
    for (const E of [A, B]) {
      const s = E === A ? -1 : 1, cut = E === A ? ca : cb, start = v, n = caps.length;
      for (let c = 0; c < n; c++) {
        const i = caps[c], o = i * STRIDE, x = E.p[o], y1 = E.p[o + 1], z = E.z[i], y0 = Math.min(y1, shape.bottom(x, z));
        const dz = E.wave ? waveD(x) : 0, l = Math.hypot(1, dz);
        for (let k = 0; k < CK; k++) put(x, y0 + (y1 - y0) * k / (CK - 1), z, -s * dz / l, 0, s / l, cut, E.p[o + 5], s);
      }
      for (let c = 0; c < n - 1; c++) for (let k = 0; k < CK - 1; k++) {
        const g = start + c * CK + k;
        I[ix++] = g; I[ix++] = g + CK; I[ix++] = g + 1; I[ix++] = g + 1; I[ix++] = g + CK; I[ix++] = g + CK + 1;
      }
    }
    if (under) {
      const start = v;
      for (let j = 0; j < nr; j++) for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 3, x = P[k], z = P[k + 2], y = Math.min(P[k + 1], shape.bottom(x, z));
        put(x, y, z, Q[k] * 0.8, -Math.max(0.2, Math.abs(Q[k + 1])), Q[k + 2], 0, P[k + 1], 0);
      }
      for (let j = 1; j < nr; j++) for (let i = 0; i < N - 1; i++) {
        const c = start + j * N + i, d = c - N;
        I[ix++] = d; I[ix++] = d + 1; I[ix++] = c; I[ix++] = d + 1; I[ix++] = c + 1; I[ix++] = c;
      }
    }
    for (const n of ['position', 'normal', 'aMisc']) { const at = this.geo.attributes[n]; at.clearUpdateRanges(); at.addUpdateRange(0, v * 3); at.needsUpdate = true; }
    this.geo.index.clearUpdateRanges(); this.geo.index.addUpdateRange(0, ix); this.geo.index.needsUpdate = true;
    this.geo.setDrawRange(0, ix);
    this.tris = ix / 3;
  }

  dispose() {
    this.geo.dispose();
    for (const m of [this.solid, this.slab]) { m.userData.heightMat.dispose(); m.dispose(); }
  }
}

/** Outline at one end of a piece. A wavy cut meets every column at its own z. */
function endProfile(shape, z, wave, side) {
  const N = shape.N, p = new Float32Array(N * STRIDE), zz = new Float32Array(N);
  shape.profile(z, p, side);
  zz.fill(z);
  if (wave) {
    const safe = shape.prism && z - WAVE_A > shape.z0 + shape.prismR && z + WAVE_A < shape.z1 - shape.prismR;
    const t = safe ? null : new Float32Array(N * STRIDE);
    for (let i = 0; i < N; i++) {
      zz[i] = Math.min(shape.z1, Math.max(shape.z0, z + waveZ(p[i * STRIDE])));
      if (t) { shape.profile(zz[i], t, side); for (let k = 0; k < STRIDE; k++) p[i * STRIDE + k] = t[i * STRIDE + k]; }
    }
  }
  return { p, z: zz, wave };
}
