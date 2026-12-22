import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Share of the modelled segment counts actually built; set once per quality tier before any model is made. */
let detail = 1;
export const setDetail = (k) => { detail = k; };
const cut = (n, least) => Math.max(Math.min(n, least), Math.round(n * detail));

/**
 * Surface of revolution from [r, y] points; `smooth` runs a centripetal spline through them.
 * Outside is to the right of the path, so outlines run bottom to top; `down` takes them top to bottom.
 */
export function lathe(pts, seg = 72, { smooth = true, samples = 6, down = false } = {}) {
  if (down) pts = pts.slice().reverse();
  seg = cut(seg, 20); samples = cut(samples, 2);
  let p = pts.map(([x, y]) => new THREE.Vector2(x, y));
  if (smooth) {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
    p = c.getPoints((pts.length - 1) * samples).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  }
  return new THREE.LatheGeometry(p, seg);
}

/** Lathe with crisp machined edges: every corner gets a small bevel, normals split at the flats. */
export function turned(pts, seg = 64, bevel = 0.06) {
  seg = cut(seg, 18);
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector2(...pts[i]);
    if (i === 0 || i === n - 1) { out.push(p); continue; }
    const a = new THREE.Vector2(...pts[i - 1]), b = new THREE.Vector2(...pts[i + 1]);
    const da = a.sub(p), db = b.sub(p);
    const k = Math.min(bevel, da.length() * 0.45, db.length() * 0.45);
    const p1 = p.clone().addScaledVector(da.normalize(), k), p2 = p.clone().addScaledVector(db.normalize(), k);
    const mid = p.clone().lerp(p1.clone().add(p2).multiplyScalar(0.5), 0.5);
    out.push(p1, mid, p2);
  }
  const g = new THREE.LatheGeometry(out, seg);
  return creaseNormals(g, out.length, seg);
}

// Lathe normals average across a whole segment; recompute them so flats stay flat and only bevels are round.
function creaseNormals(g) {
  const ng = g.toNonIndexed(); g.dispose();
  return smoothByAngle(ng, 0.62);
}

/** Vertex normals averaged only over faces within `angle` radians of each other. Non-indexed in, non-indexed out. */
export function smoothByAngle(geo, angle = 0.6) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, n = p.count, map = new Map(), fn = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const keys = new Array(n);
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const f = b.clone().sub(a).cross(c.clone().sub(a)); // area weighted
    fn.push(f);
    for (let k = 0; k < 3; k++) {
      const key = ((Math.round(p.getX(i + k) * 1500) + 1e5) * 2e5 + Math.round(p.getY(i + k) * 1500) + 1e5) * 2e5 + Math.round(p.getZ(i + k) * 1500) + 1e5; // exact below 2^53
      keys[i + k] = key;
      (map.get(key) ?? map.set(key, []).get(key)).push(i / 3);
    }
  }
  const unit = fn.map((f) => f.clone().normalize()), cos = Math.cos(angle), N = new Float32Array(n * 3), s = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const me = unit[Math.floor(i / 3)];
    s.set(0, 0, 0);
    for (const f of map.get(keys[i])) if (unit[f].dot(me) > cos) s.add(fn[f]);
    if (s.lengthSq() < 1e-20) s.copy(me);
    s.normalize().toArray(N, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
}

/** Closed outline with rounded corners in the XY plane. */
export function roundRect(w, h, r, cx = 0, cy = 0) {
  const s = new THREE.Shape(), x = cx - w / 2, y = cy - h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/** Shape (seen from above, XZ) pulled up from y0 to y1 with rounded edges of radius `b`. */
export function slab(shape, y0, y1, b = 0.12, { seg = 4, curve = 20 } = {}) {
  seg = cut(seg, 1); curve = cut(curve, 4);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, y1 - y0 - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: curve });
  g.translate(0, 0, b);
  g.rotateX(-Math.PI / 2); // shape y becomes -z
  g.translate(0, y0, 0);
  return smoothByAngle(g, 0.6);
}

/** Outline moved along a planar path in XY with a super-elliptic section: mug handles, levers, wire. */
export function sweep(points, { seg = 48, ring = 20, size, power = 2.4, closed = false }) {
  seg = cut(seg, 14); ring = cut(ring, 10);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const pos = [], uv = [], idx = [];
  const T = new THREE.Vector3(), U = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t);
    curve.getTangentAt(t, T);
    U.crossVectors(Z, T).normalize();
    const [a, b] = size(t); // half thickness in plane, half width out of plane
    for (let j = 0; j <= ring; j++) {
      const q = (j / ring) * Math.PI * 2, cq = Math.cos(q), sq = Math.sin(q);
      const x = Math.sign(cq) * Math.abs(cq) ** (2 / power) * a, z = Math.sign(sq) * Math.abs(sq) ** (2 / power) * b;
      pos.push(c.x + U.x * x, c.y + U.y * x, c.z + z); uv.push(t, j / ring);
      if (i < seg && j < ring) { const k = i * (ring + 1) + j; idx.push(k, k + 1, k + ring + 1, k + 1, k + ring + 2, k + ring + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Grip ring: `n` rounded teeth between radii r0 and r1, from y0 to y1, chamfered at both ends. */
export function knurl(r0, r1, y0, y1, n = 60, round = 0.5) {
  const per = detail < 1 ? 6 : 8, prof = [[y0, 0], [y0 + 0.06, 1], [y1 - 0.06, 1], [y1, 0]], pos = [], idx = [];
  const N = n * per;
  prof.forEach(([y, k]) => {
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, w = 0.5 + 0.5 * Math.cos((i / per) * Math.PI * 2);
      const r = r0 + (r1 - r0) * k * THREE.MathUtils.smoothstep(w, 0.5 - round * 0.5, 0.5 + round * 0.35);
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
    }
  });
  for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  return smoothByAngle(g, 0.7);
}

/** Collects pieces that share a material into one mesh. */
export class Parts {
  constructor() { this.by = new Map(); }
  add(mat, geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, order = 'XYZ' } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, order)), Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale));
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    (this.by.get(mat) ?? this.by.set(mat, []).get(mat)).push(g);
    return this;
  }
  build(group) {
    for (const [mat, list] of this.by) {
      const g = mergeGeometries(list, false);
      list.forEach((x) => x.dispose());
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

/** Frees geometries, materials and their textures below `root`; textures listed in `keep` survive. */
export function disposeTree(root, keep = new Set()) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v?.isTexture && !keep.has(v)) v.dispose();
      for (const t of m.userData.textures ?? []) if (!keep.has(t)) t.dispose();
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
  });
  root.removeFromParent();
}
