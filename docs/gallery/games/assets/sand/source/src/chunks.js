import * as THREE from 'three';
import { studioMaterial, GLSL_COMMON, GLSL_STUDIO, GLSL_SAND } from './lib.js';
import { GLSL_FIELD } from './fields.js';
import { mulberry32 } from './rand.js';

const MAX = 96;
export const BREAK = 0.74; // the block gives way when squashed to this share of its height
const EPS = 1e-6;

// ------------------------------------------------------------------ convex pieces
/** Keep the part of a convex polyhedron (list of polygons) with n·p <= d. */
function clip(poly, nx, ny, nz, d) {
  const out = [], rim = [];
  for (const f of poly) {
    const g = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      const da = nx * a[0] + ny * a[1] + nz * a[2] - d, db = nx * b[0] + ny * b[1] + nz * b[2] - d;
      if (da <= EPS) g.push(a);
      if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) {
        const t = da / (da - db), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        g.push(p); rim.push(p);
      } else if (Math.abs(da) <= EPS) rim.push(a);
    }
    if (g.length > 2) out.push(g);
  }
  if (!out.length) return null;
  if (rim.length > 2) {
    // order the new corners around the plane's normal
    const c = [0, 0, 0]; for (const p of rim) for (let k = 0; k < 3; k++) c[k] += p[k] / rim.length;
    const u = Math.abs(nx) > 0.6 ? [0, 1, 0] : [1, 0, 0];
    const t1 = [u[1] * nz - u[2] * ny, u[2] * nx - u[0] * nz, u[0] * ny - u[1] * nx], l = Math.hypot(...t1); t1[0] /= l; t1[1] /= l; t1[2] /= l;
    const t2 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
    const ang = (p) => Math.atan2((p[0] - c[0]) * t2[0] + (p[1] - c[1]) * t2[1] + (p[2] - c[2]) * t2[2], (p[0] - c[0]) * t1[0] + (p[1] - c[1]) * t1[1] + (p[2] - c[2]) * t1[2]);
    const s = rim.map((p) => [ang(p), p]).sort((a, b) => a[0] - b[0]);
    const face = [];
    for (const [, p] of s) { const q = face[face.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-4) face.push(p); }
    if (face.length > 2) out.push(face);
  }
  return out;
}
function cube(r) {
  const p = (x, y, z) => [x * r, y * r, z * r];
  return [
    [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)], [p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), p(-1, -1, -1)],
    [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)],
    [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], [p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)],
  ];
}

/** Sand does not break along straight lines: shift every point by a smooth function of where it is. */
const { sin } = Math;
function rough([x, y, z]) {
  return [0.060 * sin(y * 6.1 + z * 4.3) + 0.028 * sin(y * 15.0 + z * 11.0 + 1.0), y < 0.02 ? 0 : 0.050 * sin(x * 5.7 + z * 5.1 + 2.0) + 0.024 * sin(x * 14.0 - z * 12.0), 0.060 * sin(x * 6.3 - y * 4.7 + 4.0) + 0.028 * sin(x * 13.0 + y * 16.0)];
}
/** Cut long triangles in half until their edges are short enough to bend. */
function split(a, b, c, put, depth) {
  const d = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  const ab = d(a, b), bc = d(b, c), ca = d(c, a), m = Math.max(ab, bc, ca);
  if (m < 0.13 || depth > 6) { put(a, b, c); return; }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  if (m === ab) { const k = mid(a, b); split(a, k, c, put, depth + 1); split(k, b, c, put, depth + 1); }
  else if (m === bc) { const k = mid(b, c); split(a, b, k, put, depth + 1); split(a, k, c, put, depth + 1); }
  else { const k = mid(c, a); split(a, b, k, put, depth + 1); split(k, b, c, put, depth + 1); }
}

const VERT = /* glsl */ `
attribute float aId; attribute vec3 aRest;
uniform sampler2D uXf;
varying vec3 vO, vP, vN; varying float vD, vShell;
vec3 rot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int i = int(aId + 0.5);
  vec4 a = texelFetch(uXf, ivec2(0, i), 0), q = texelFetch(uXf, ivec2(1, i), 0), c = texelFetch(uXf, ivec2(2, i), 0);
  vShell = float(gl_InstanceID);
  vec3 p = (position - c.xyz) * vec3(1.0, a.w, 1.0) + normal * vShell * 0.016;
  p = rot(q, p) + a.xyz;
  vO = aRest; vD = c.w;
  vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * rot(q, normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
${GLSL_COMMON}${GLSL_STUDIO}${GLSL_SAND}${GLSL_FIELD}
varying vec3 vO, vP, vN; varying float vD, vShell;
void main() {
  if (uHoverHalf.y > 0.2 && uHover.w > 0.1 && vP.y > uHover.y + 0.03 && all(lessThan(abs(vP.xz - uHover.xz), uHoverHalf + 0.02))) discard; // nothing pokes through the plate
  vec4 g = texture(uGrain, vO * 0.62), g2 = texture(uGrain, vO * 0.10);
  if (vD > 0.0 && g2.a * 0.7 + g.a * 0.3 < vD * 0.8 + 0.1) discard;
  if (vShell > 0.5 && g.a < 0.60) discard;
  #ifdef HEIGHT
  gl_FragColor = vec4(vP.y, 0.0, 0.0, 1.0);
  #else
  float tone, gl; vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < -0.2) n = -n;
  vec3 m = sandNormal(n, vO, 0.80, tone, gl);
  m = normalize(m + (texture(uGrain, vO * 0.028).rgb - 0.5) * 0.55); // broken faces are lumpy
  vec3 q = vP + n * 0.07;
  float sh = softShadow(q), hv = hoverShade(vP);
  vec3 alb = sandField(vO + (g.rgb - 0.5) * 0.03) * tone, c = studio(alb, m, vP, skyAO(q, n) * mix(1.0, hv, 0.6), sh * hv);
  float lum = dot(c, vec3(0.333)) / max(dot(alb, vec3(0.333)), 1e-3); c = mix(c, alb * (0.55 * lum + 0.32), smoothstep(0.72, 0.40, lum)); // gaps between lumps stay coloured
  gl_FragColor = vec4(c + gl * 0.14, 1.0);
  #endif
}`;

const rnd = mulberry32(77);
const _q = new THREE.Quaternion(), _a = new THREE.Vector3();

/**
 * The block broken into lumps by the press plate. Every lump is a Voronoi cell cut out of the
 * block's convex parts. One mesh; lumps move through a small transform texture.
 */
export class Chunks {
  constructor(body) {
    this.body = body;
    this.xf = new Float32Array(MAX * 3 * 4);
    this.tex = new THREE.DataTexture(this.xf, 3, MAX, THREE.RGBAFormat, THREE.FloatType);
    this.mat = studioMaterial({ uniforms: { ...body.uniforms, uXf: { value: this.tex } }, vertex: VERT, fragment: FRAG });
    this.mesh = null; this.list = []; this.active = false;
  }

  /**
   * Decide where the block will crack and start cutting the lumps. Called when the plate touches the
   * sand, so the cracks show first; work() then spreads the geometry over the frames until it breaks.
   * `top`: highest sand that is left; the block gives way at BREAK of that.
   */
  plan(top) {
    const { body } = this, sh = body.shape, z0 = sh.z0, z1 = body.front, len = z1 - z0, u = body.uniforms;
    if (u.uSeedN.value && this.planned === z1) return;
    this.planned = z1; this.Y = top * BREAK;
    const nx = 3, ny = 3, nz = Math.max(1, Math.min(7, Math.round(len / 1.15)));
    this.seeds = [];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      this.seeds.push([((i + 0.1 + rnd() * 0.8) / nx * 2 - 1) * sh.hw, (j + 0.15 + rnd() * 0.7) / ny * sh.H, z0 + (k + 0.1 + rnd() * 0.8) / nz * len]);
    }
    this.seeds.forEach((s, i) => u.uSeeds.value[i].set(...s));
    u.uSeedN.value = this.seeds.length;
    this.job = this._cut();
  }
  /** Spend up to `ms` on the prepared lumps. */
  work(ms) {
    if (!this.job) return;
    const t = performance.now();
    while (!this.job.next().done) if (performance.now() - t > ms) return;
    this.job = null;
  }

  /** Break what is left of the block. `f` in update() is measured against this moment's height. */
  build() {
    this.work(Infinity);
    const g = this.geo;
    this.drop();
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.geo = null;
    this.body.group.add(this.mesh);
    this.h0 = this.Y; this.active = true;
    this._write();
  }

  *_cut() {
    const { body, seeds } = this, sh = body.shape, z0 = sh.z0, z1 = body.front, len = z1 - z0;
    const parts = sh.parts().map((planes) => {
      let p = cube(20);
      for (const [a, b, c, d] of planes) { p = clip(p, a, b, c, d); if (!p) return null; }
      return clip(p, 0, 0, 1, z1);
    }).filter(Boolean);

    const pos = [], nor = [], rest = [], ids = [];
    this.list = [];
    this.zc = (z0 + z1) / 2;
    for (let si = 0; si < seeds.length; si++) {
      yield;
      const s = seeds[si], polys = [];
      for (const part of parts) {
        let p = part;
        for (let k = 0; k < seeds.length && p; k++) {
          if (k === si) continue;
          const o = seeds[k], ax = o[0] - s[0], ay = o[1] - s[1], az = o[2] - s[2], l = Math.hypot(ax, ay, az);
          p = clip(p, ax / l, ay / l, az / l, ((o[0] + s[0]) * ax + (o[1] + s[1]) * ay + (o[2] + s[2]) * az) / 2 / l - 0.012);
        }
        if (p && p.length > 3) polys.push(p);
      }
      if (!polys.length || this.list.length >= MAX) continue;
      const id = this.list.length, c = [0, 0, 0]; let n = 0, y0 = 99, y1 = -99;
      for (const p of polys) for (const f of p) {
        const w = f.map((v) => this.deform(v));
        const a = w[0], b = w[1], d = w[2];
        let mx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), my = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), mz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
        const l = Math.hypot(mx, my, mz) || 1; mx /= l; my /= l; mz /= l;
        // outward as seen from the seed
        const ds = this.deform(s), sg = mx * (a[0] - ds[0]) + my * (a[1] - ds[1]) + mz * (a[2] - ds[2]) < 0 ? -1 : 1;
        const put = (a, b, d) => { for (const v of [a, b, d]) { const q = this.deform(v), u = rough(v); pos.push(q[0] + u[0], q[1] + u[1], q[2] + u[2]); rest.push(...v); nor.push(mx * sg, my * sg, mz * sg); ids.push(id); } };
        for (let k = 1; k < f.length - 1; k++) split(f[0], f[k], f[k + 1], put, 0);
        for (const v of w) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; n++; y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); }
      }
      c[0] /= n; c[1] /= n; c[2] /= n;
      const rx = Math.abs(c[0]) / sh.hw, rz = Math.abs(c[2] - (z0 + z1) / 2) / (len / 2 + 0.01), rim = Math.min(1, Math.max(rx, rz));
      this.list.push({
        id, c, hh: (y1 - y0) / 2, x: c[0], y: c[1], z: c[2], vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), sy: 1, state: 0, fade: 0, samples: [],
        axis: new THREE.Vector3(c[2] - (z0 + z1) / 2, 0, -c[0]).normalize(), tilt: (0.25 + rnd() * 0.5) * rim, w: 2 + rnd() * 4,
        // outer lumps high up fall away early; low ones are squeezed out late; the core packs down in place
        out: rim < 0.45 ? 0 : 0.18 + 0.66 * Math.min(1, (rim - 0.45) * 2.2) * Math.min(1, 0.25 + c[1] / this.Y) + rnd() * 0.08,
        die: 0.30 + rnd() * 0.28, seed: s,
      });
    }
    // grains: spots spread evenly through the sand, each owned by the nearest lump
    const n = Math.min(1500, Math.round(len * sh.hw * 2 * sh.H * 34));
    let guard = n * 12, got = 0, sv = 0;
    while (got < n && guard-- > 0) {
      if ((guard & 63) === 0) yield;
      const x = (rnd() * 2 - 1) * sh.hw, y = rnd() * sh.H, z = z0 + rnd() * len;
      if (y > sh.top(x, z) || (sh.under && y < sh.bottom(x, z))) continue;
      let best = 1e9, own = null;
      for (const ch of this.list) { const s = ch.seed, d = (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2; if (d < best) { best = d; own = ch; } }
      const u = rnd(), size = u < 0.06 ? 0.22 + rnd() * 0.14 : u < 0.30 ? 0.11 + rnd() * 0.09 : 0.05 + rnd() * 0.055;
      const p = this.deform([x, y, z]);
      own?.samples.push({ x: p[0] - own.c[0], y: p[1] - own.c[1], z: p[2] - own.c[2], size, c: body.colors.at(x, y, z) });
      sv += size ** 3; got++;
    }
    let vol = 0; for (let i = 0; i < 24; i++) for (let k = 0; k < 24; k++) { const x = ((i + 0.5) / 12 - 1) * sh.hw, z = z0 + (k + 0.5) / 24 * len; vol += Math.max(0, sh.top(x, z) - sh.bottom(x, z)); }
    this.volK = vol * (sh.hw * 2 / 24) * (len / 24) / Math.max(sv, 1e-6);

    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3)); g.setAttribute('aId', new THREE.Float32BufferAttribute(ids, 1));
    g.instanceCount = 2;
    this.geo?.dispose(); this.geo = g;
  }

  /** Same squash as the segment shader, so the swap from block to lumps does not jump. */
  deform([x, y, z]) {
    const b = this.body, sh = b.shape, Y = this.Y, H = sh.H;
    const top = Math.max(sh.top(x * 0.995, z - Math.sign(z) * 0.005), y);
    const q = 1 - Math.min(1, Y / H);
    y *= Math.min(1, Y / Math.max(top, 1e-3));
    if (q > 0) {
      const by = Math.sin(3.14159 * Math.min(1, Math.max(0, y / Math.max(Y, 0.1))) * 0.85 + 0.35);
      x *= 1 + q * 0.55 * by;
      const zc = 0.5 * (sh.z0 + b.front), zh = Math.max(0.5 * (b.front - sh.z0), 0.05), t = (z - zc) / zh;
      z += q * 0.75 * by * t * Math.abs(t);
      const sx = Math.sin(y * 4.3 + z * 3.7) * Math.sign(x) * Math.min(Math.abs(x), 1), sz = Math.sin(y * 3.9 + x * 4.1) * Math.min(1, Math.max(-1, t));
      x += q * 0.30 * sx; z += q * 0.30 * sz;
    }
    return [x, y, z];
  }

  /** plateY: underside of the plate, or the sinking height when the sand collapses by itself. */
  update(dt, plateY, grains, pile, keep, onCrumble, plate) {
    if (!this.active) return;
    const f = Math.min(1, plateY / this.h0), spread = (1 / Math.sqrt(Math.max(f, 0.12)) - 1) * 0.62;
    let alive = 0;
    for (const c of this.list) {
      if (c.state === 3) continue;
      alive++;
      if (c.state === 2) { c.fade += dt * 7; if (c.fade >= 1) c.state = 3; continue; }
      if (c.state === 0) {
        const dx = c.c[0], dz = c.c[2] - this.zc;
        c.x = c.c[0] + dx * spread; c.z = c.c[2] + dz * spread; c.y = c.c[1] * f; c.sy = 0.45 + 0.55 * f;
        _q.setFromAxisAngle(_a.copy(c.axis), c.tilt * (1 - f) * 1.3); c.q.copy(_q);
        if (f < c.out && c.hh > 0) {
          const l = Math.hypot(dx, dz) || 1, s = 0.7 + rnd() * 1.2;
          c.state = 1; c.vx = dx / l * s; c.vz = dz / l * s; c.vy = 0.5 + rnd() * 0.8;
        } else if (f < c.die) this._crumble(c, grains, keep, 0.35, onCrumble);
      } else {
        c.vy -= 15 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (plate && Math.abs(c.x) < plate.hx && Math.abs(c.z - plate.z) < plate.hz && c.y + c.hh * 0.8 > plateY) { // still under the plate: squeezed out sideways
          c.y = Math.max(0.1, plateY - c.hh * 0.8); c.vy = Math.min(c.vy, 0);
          const l = Math.hypot(c.x, c.z - this.zc) || 1; c.vx += c.x / l * 9 * dt; c.vz += (c.z - this.zc) / l * 9 * dt;
        }
        _q.setFromAxisAngle(c.axis, c.w * dt); c.q.premultiply(_q);
        if (c.y - c.hh * 0.55 < pile.heightAt(c.x, c.z)) this._crumble(c, grains, keep, 1.1, onCrumble);
      }
    }
    this._write();
    if (!alive) this.drop();
  }

  _crumble(c, grains, keep, kick, cb) {
    c.state = 2; c.fade = 0.12;
    for (const s of c.samples) {
      _a.set(s.x, s.y * c.sy, s.z).applyQuaternion(c.q);
      const x = c.x + _a.x, y = Math.max(0.04, c.y + _a.y), z = c.z + _a.z, l = Math.hypot(x, z - this.zc) || 1;
      grains.emit(x, y, z, c.vx * 0.5 + (x / l) * kick * rnd() + (rnd() - 0.5) * kick, Math.min(0, c.vy) * 0.15 + rnd() * 0.9, c.vz * 0.5 + ((z - this.zc) / l) * kick * rnd() + (rnd() - 0.5) * kick, s.size, s.c, s.size ** 3 * this.volK * keep);
    }
    cb?.(c);
  }

  _write() {
    const d = this.xf;
    for (const c of this.list) {
      const o = c.id * 12, dead = c.state === 3;
      d[o] = c.x; d[o + 1] = dead ? -50 : c.y; d[o + 2] = c.z; d[o + 3] = c.sy;
      d[o + 4] = c.q.x; d[o + 5] = c.q.y; d[o + 6] = c.q.z; d[o + 7] = c.q.w;
      d[o + 8] = c.c[0]; d[o + 9] = c.c[1]; d[o + 10] = c.c[2]; d[o + 11] = c.state >= 2 ? Math.min(1, c.fade) : 0;
    }
    this.tex.needsUpdate = true;
  }

  drop() {
    if (this.mesh) { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    this.active = false;
  }
  /** New block: forget everything prepared for the old one. */
  reset() { this.drop(); this.job = null; this.planned = null; this.geo?.dispose(); this.geo = null; }
}
