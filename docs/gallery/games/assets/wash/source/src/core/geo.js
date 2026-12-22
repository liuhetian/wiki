import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** How finely round things are cut, 0..1. Set once, before anything is built. */
export const detail = { q: 1 };

// which constructor arguments are segment counts, and how low each may go
const ROUND = { CylinderGeometry: { 3: 6 }, ConeGeometry: { 2: 6 }, SphereGeometry: { 1: 7, 2: 5 }, TorusGeometry: { 2: 4, 3: 10 }, TubeGeometry: { 1: 8, 3: 5 }, LatheGeometry: { 1: 12 }, CapsuleGeometry: { 2: 3, 3: 8 }, CircleGeometry: { 1: 8 }, RoundedBoxGeometry: { 3: 1 } };
const _b0 = new THREE.Vector3(), _b1 = new THREE.Vector3();

/** The same primitive with fewer segments, or the original if it is already coarse or was reshaped after it was made. */
function coarser(geo) {
  const rule = ROUND[geo.type];
  if (!rule || detail.q >= 1 || !geo.parameters) return geo;
  const args = Object.values(geo.parameters); let less = false;
  for (const [i, min] of Object.entries(rule)) { const n = args[i], m = Math.min(n, Math.max(min, Math.round(n * detail.q))); if (m < n) { args[i] = m; less = true; } }
  if (!less) return geo;
  const g = new (geo.type === 'RoundedBoxGeometry' ? RoundedBoxGeometry : THREE[geo.type])(...args);
  geo.computeBoundingBox(); g.computeBoundingBox();
  const size = geo.boundingBox.getSize(_b0), tol = Math.max(size.x, size.y, size.z) * 0.09;
  if (_b0.copy(geo.boundingBox.min).distanceTo(g.boundingBox.min) > tol || _b1.copy(geo.boundingBox.max).distanceTo(g.boundingBox.max) > tol) { g.dispose(); return geo; }
  geo.dispose();
  return g;
}

const KEEP = new Set(['position', 'normal', 'color', 'aMat']);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();

/** Mirrored parts come out inside-out: swap two corners of every triangle. */
function flip(g) {
  for (const a of Object.values(g.attributes)) { const d = a.array, k = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < k; j++) { const p = (i + 1) * k + j, q = (i + 2) * k + j, t = d[p]; d[p] = d[q]; d[q] = t; } }
}

/** Merges primitives with one colour (and one material id) per part into a single geometry. */
export class Builder {
  constructor({ region = -1, mats = false } = {}) { this.parts = []; this.region = region; this.mats = mats; }

  /** o: pos, rot, scale, order, mat (aMat id), flat, matrix */
  add(geo, color, o = {}) {
    geo = coarser(geo);
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (o.flat) g.computeVertexNormals();
    const s = o.scale ?? 1;
    _e.set(...(o.rot ?? [0, 0, 0]), o.order ?? 'XYZ');
    _m.compose(new THREE.Vector3(...(o.pos ?? [0, 0, 0])), _q.setFromEuler(_e), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    g.applyMatrix4(_m);
    if (_m.determinant() < 0) flip(g);
    if (o.matrix) g.applyMatrix4(o.matrix);
    const n = g.attributes.position.count;
    if (color != null) { // null keeps colours the geometry already has
      const col = new Float32Array(n * 3);
      _c.set(color);
      for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (this.mats) {
      const a = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { a[i * 2] = o.mat ?? 0; a[i * 2 + 1] = this.region; }
      g.setAttribute('aMat', new THREE.BufferAttribute(a, 2));
    }
    for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
    this.parts.push(g);
    return this;
  }

  /** Round bar between two points. */
  bar(a, b, r, color, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, L, Math.max(Math.min(o.seg ?? 10, 5), Math.round((o.seg ?? 10) * detail.q)));
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return this.add(g, color, o);
  }

  /** Tube through a list of points. */
  tube(pts, r, color, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), o.closed ?? false, 'catmullrom', 0.5);
    return this.add(new THREE.TubeGeometry(c, o.steps ?? 24, r, o.seg ?? 8, o.closed ?? false), color, o);
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}
