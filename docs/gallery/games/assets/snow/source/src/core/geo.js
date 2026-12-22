import * as THREE from 'three';
import { hash2 } from './util.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();

/** Matrix from pos / Euler rot / scale, the way Builder.add takes them. */
export function matrix(o = {}, out = new THREE.Matrix4()) {
  const s = o.scale ?? 1;
  if (Array.isArray(s)) _s.set(...s); else _s.set(s, s, s);
  _e.set(...(o.rot ?? [0, 0, 0]), o.order ?? 'XYZ');
  return out.compose(_p.set(...(o.pos ?? [0, 0, 0])), _q.setFromEuler(_e), _s);
}

/**
 * Collects flat-shaded parts into plain arrays: position, per-face normal, colour and a glow
 * channel. Every face gets a slightly different brightness so facets read as cut faces.
 * `build()` makes a BufferGeometry, `template()` keeps the arrays for cheap repeated stamping.
 */
export class Builder {
  constructor({ vary = 0.07 } = {}) {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.glow = [];
    this.vary = vary;
    this.seed = 1;
  }

  /** @param {THREE.BufferGeometry} geo consumed; o: pos, rot, scale, matrix, glow, vary, jitter */
  add(geo, color, o = {}) {
    const p = geo.attributes.position;
    const ix = geo.index;
    const n = ix ? ix.count : p.count;
    matrix(o, _m);
    if (o.matrix) _m.premultiply(o.matrix);
    const flip = _m.determinant() < 0;
    _c.set(color);
    const vary = o.glow ? 0 : o.vary ?? this.vary;
    const jit = o.jitter ?? 0;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k);
        if (jit) { // same offset for coincident corners, so the mesh stays closed
          const h = Math.round(v[k].x * 97) * 31 + Math.round(v[k].y * 89) * 17 + Math.round(v[k].z * 83);
          v[k].x += (hash2(h, this.seed) - 0.5) * jit;
          v[k].y += (hash2(h, this.seed + 7) - 0.5) * jit;
          v[k].z += (hash2(h, this.seed + 13) - 0.5) * jit;
        }
        v[k].applyMatrix4(_m);
      }
      if (flip) { _a.copy(v[1]); v[1].copy(v[2]); v[2].copy(_a); }
      _n.crossVectors(_a.subVectors(v[1], v[0]), _b.subVectors(v[2], v[0]));
      const area = _n.length();
      if (area < 1e-9) continue;
      _n.multiplyScalar(1 / area);
      // quads come as two triangles with the same normal: key the shade on the normal and height
      const f = 1 + (hash2(Math.round(_n.x * 40 + _n.z * 900), Math.round(_n.y * 40) + this.seed * 13) - 0.5) * 2 * vary;
      for (let k = 0; k < 3; k++) {
        this.pos.push(v[k].x, v[k].y, v[k].z);
        this.nor.push(_n.x, _n.y, _n.z);
        this.col.push(_c.r * f, _c.g * f, _c.b * f);
        this.glow.push(o.glow ?? 0);
      }
    }
    this.seed++;
    geo.dispose();
    return this;
  }

  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(r0, r1, h, n, color, o) { return this.add(new THREE.CylinderGeometry(r0, r1, h, n, 1), color, o); }
  /** o.open leaves the base off: for trees, which are never seen from below. */
  cone(r, h, n, color, o) { return this.add(new THREE.ConeGeometry(r, h, n, 1, !!o?.open), color, o); }
  rock(r, color, o) { return this.add(new THREE.IcosahedronGeometry(r, o?.detail ?? 0), color, o); }

  /** A thin bar between two points. */
  bar(a, b, w, color, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    if (o.matrix) m.premultiply(o.matrix);
    return this.add(o.round ? new THREE.CylinderGeometry(w / 2, w / 2, len, o.round) : new THREE.BoxGeometry(w, len, o.depth ?? w), color, { ...o, matrix: m });
  }

  /** Convex prism extruded along X; pts = [[z, y], …] in either winding, faces point outward. */
  prism(pts, x0, x1, color, o = {}) {
    const g = new THREE.BufferGeometry();
    const out = [];
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % n]; area += z0 * y1 - z1 * y0; }
    const P = area > 0 ? pts : [...pts].reverse();
    for (let i = 1; i < n - 1; i++) {
      for (const k of [0, i + 1, i]) out.push(x1, P[k][1], P[k][0]);
      for (const k of [0, i, i + 1]) out.push(x0, P[k][1], P[k][0]);
    }
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      out.push(x0, a[1], a[0], x1, a[1], a[0], x1, b[1], b[0]);
      out.push(x0, a[1], a[0], x1, b[1], b[0], x0, b[1], b[0]);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    return this.add(g, color, o);
  }

  template() {
    const t = {
      n: this.pos.length / 3,
      pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), col: new Float32Array(this.col), glow: new Float32Array(this.glow),
    };
    this.pos = []; this.nor = []; this.col = []; this.glow = [];
    return t;
  }

  build() { return toGeometry(this.template()); }
}

export function toGeometry(t) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(t.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(t.col, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(t.glow, 1));
  g.computeBoundingSphere();
  return g;
}

/**
 * Stamps templates (with a matrix) into one growing buffer: everything standing beside one chunk
 * of road becomes a single draw call, and stamping is only a memory copy.
 */
export class Bag {
  constructor() { this.items = []; this.n = 0; }

  /** Returns the vertex offset of the stamped copy. */
  add(tpl, m, shade = 1) {
    const at = this.n;
    this.items.push(tpl, m.clone(), shade);
    this.n += tpl.n;
    return at;
  }

  /** extra: name of an additional float attribute, filled with `fill`. */
  build({ extra, fill = 0 } = {}) {
    const pos = new Float32Array(this.n * 3), nor = new Float32Array(this.n * 3), col = new Float32Array(this.n * 3);
    let o = 0;
    for (let i = 0; i < this.items.length; i += 3) {
      const t = this.items[i], e = this.items[i + 1].elements, sh = this.items[i + 2];
      // normals: rotation part with the scale divided out (scales here are near-uniform)
      const k = 1 / Math.max(1e-6, Math.hypot(e[0], e[1], e[2]));
      const P = t.pos, N = t.nor, K = t.col;
      for (let j = 0; j < P.length; j += 3, o += 3) {
        const x = P[j], y = P[j + 1], z = P[j + 2];
        pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const nx = N[j], ny = N[j + 1], nz = N[j + 2];
        nor[o] = (e[0] * nx + e[4] * ny + e[8] * nz) * k;
        nor[o + 1] = (e[1] * nx + e[5] * ny + e[9] * nz) * k;
        nor[o + 2] = (e[2] * nx + e[6] * ny + e[10] * nz) * k;
        col[o] = K[j] * sh; col[o + 1] = K[j + 1] * sh; col[o + 2] = K[j + 2] * sh;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (extra) g.setAttribute(extra, new THREE.BufferAttribute(new Float32Array(this.n).fill(fill), 1));
    if (this.n) g.computeBoundingSphere();
    this.items.length = 0;
    return g;
  }
}
