import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LineSet } from '../fx/lines.js';
import { P, rgb } from '../palette.js';
import { box as obBox, circle as obCircle } from './collide.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _c = new THREE.Color();

/** Rounded rectangle outline in the XZ plane as [x, z] points, counter-clockwise seen from above. */
export function roundRect(w, d, r, n = 5) {
  r = Math.min(r, w / 2 - 1e-3, d / 2 - 1e-3);
  if (r <= 0.01) return [[w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]];
  const out = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= n; i++) {
      const a = (a0 + i / n) * Math.PI / 2;
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]);
    }
  }
  return out;
}

/**
 * Builds furniture out of three layers at once: dark bodies, neon contour lines, and collision
 * shapes. Everything added goes through the current transform, so a chair can be written once in
 * its own space and placed with at().
 */
export class Kit {
  constructor({ accent = P.cyan, obstacles = [], origin = [0, 0], dry = false } = {}) {
    this.dry = dry; // only record collision shapes (used while trying out layouts)
    this.accent = rgb(accent);
    this.bodies = []; this.glass = []; this.organic = [];
    this.lines = new LineSet();
    this.obstacles = obstacles;
    this.origin = origin; // room offset: collision shapes are stored in world space
    this.M = new THREE.Matrix4();
    this.ry = 0;
    this.stack = [];
    this.shade = P.body;
  }

  // ---------------------------------------------------------------- transform
  at(x, y, z, ry = 0, scale = 1) {
    this.stack.push([this.M.clone(), this.ry]);
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), new THREE.Vector3(scale, scale, scale));
    this.M.multiply(_m);
    this.ry += ry;
    return this;
  }

  end() { [this.M, this.ry] = this.stack.pop(); return this; }

  /** Run fn inside a transform. */
  in(x, y, z, ry, fn, scale = 1) { this.at(x, y, z, ry, scale); fn(this); this.end(); return this; }

  pt(x, y, z) { _v.set(x, y, z).applyMatrix4(this.M); return [_v.x, _v.y, _v.z]; }

  // ---------------------------------------------------------------- layers
  put(list, geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = this.shade, line = this.accent, gain = 1 } = {}) {
    if (this.dry) { geo.dispose(); return this; }
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    _m.compose(_v.set(...pos), _q.setFromEuler(_e.set(...rot)), new THREE.Vector3(...scale));
    g.applyMatrix4(_m).applyMatrix4(this.M);
    const n = g.attributes.position.count;
    _c.set(color);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [_c.r, _c.g, _c.b][i % 3]), 3));
    if (list === this.organic) g.setAttribute('aLine', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => line[i % 3] * gain), 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aLine'].includes(k)) g.deleteAttribute(k);
    list.push(g);
    return this;
  }

  /** Body without lines. */
  body(geo, o) { return this.put(this.bodies, geo, o); }
  /** See-through body (table tops, tanks) without lines. */
  pane(geo, o) { return this.put(this.glass, geo, o); }
  /** Smooth shape that gets its contour from an inverted hull; needs smooth normals. */
  blob(geo, o) { return this.put(this.organic, geo, o); }

  seg(a, b, gain = 1, { color = this.accent, width = 0.082 } = {}) {
    if (this.dry) return this;
    // keep the round ends of tubes that stand on the floor above it, or the floor slices them off
    const A = this.pt(...a), B = this.pt(...b), m = width * 0.55;
    if (A[1] < m && B[1] > m) A[1] = m;
    if (B[1] < m && A[1] > m) B[1] = m;
    this.lines.seg(A, B, color, gain, width);
    return this;
  }

  /** Polyline through [x, y, z] points. */
  path(pts, gain = 1, { closed = false, color = this.accent, width = 0.082 } = {}) {
    if (this.dry) return this;
    for (let i = 0; i + 1 < pts.length; i++) this.lines.seg(this.pt(...pts[i]), this.pt(...pts[i + 1]), color, gain, width);
    if (closed) this.lines.seg(this.pt(...pts[pts.length - 1]), this.pt(...pts[0]), color, gain, width);
    return this;
  }

  /** Smooth curve through a few control points. */
  curve(pts, gain = 1, o = {}) {
    if (this.dry) return this;
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), o.closed ?? false);
    return this.path(c.getPoints(o.n ?? pts.length * 6).map((p) => [p.x, p.y, p.z]), gain, { ...o, closed: false });
  }

  ring(r, y, gain = 1, { x = 0, z = 0, n = 36, a0 = 0, a1 = Math.PI * 2, rz = r, ...o } = {}) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([x + Math.cos(a) * r, y, z + Math.sin(a) * rz]); }
    return this.path(pts, gain, o);
  }

  // ---------------------------------------------------------------- solids with contours
  /**
   * Box standing on y: its top and bottom loops and its upright corners.
   * @param {object} o  r corner radius, gain, top / foot / edges gains (0 hides), glass, color, line
   */
  box(w, h, d, x = 0, y = 0, z = 0, { r = 0.12, ry = 0, gain = 1, top = 1, foot = 0.7, edges = 0.85, glass = false, color, line, width } = {}) {
    if (this.dry) return this;
    this.at(x, y, z, ry);
    const loop = roundRect(w, d, r);
    const shape = new THREE.Shape(loop.map(([a, b]) => new THREE.Vector2(a, -b)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2);
    this.put(glass ? this.glass : this.bodies, g, { color });
    const o = { closed: true, ...(line && { color: line }), ...(width && { width }) };
    if (top) this.path(loop.map(([a, b]) => [a, h, b]), gain * top, o);
    if (foot) this.path(loop.map(([a, b]) => [a, 0.02, b]), gain * foot, o);
    if (edges) {
      // on the crest of each rounded corner, a hair outside the body so it never sinks into it
      const q = Math.min(r, w / 2 - 1e-3, d / 2 - 1e-3), m = 0.014 - q * 0.2929;
      for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const a = sx * (w / 2 + m), b = sz * (d / 2 + m); this.seg([a, 0.02, b], [a, h, b], gain * edges, o); }
    }
    this.end();
    return this;
  }

  /** Upright cylinder or cone: two rings plus the two contour lines of the current view. */
  cyl(r0, r1, h, x = 0, y = 0, z = 0, { gain = 1, top = 1, foot = 0.7, sides = 0.85, glass = false, color, line, n = 32, open = false, width = 0.082 } = {}) {
    if (this.dry) return this;
    const g = new THREE.CylinderGeometry(r1, r0, h, n, 1, open);
    this.put(glass ? this.glass : this.bodies, g, { pos: [x, y + h / 2, z], color });
    const c = line ?? this.accent;
    if (top && r1 > 0.02) this.ring(r1, y + h, gain * top, { x, z, n, color: c, width });
    if (foot && r0 > 0.02) this.ring(r0, y + 0.02, gain * foot, { x, z, n, color: c, width });
    if (sides) {
      const s = Math.hypot(this.M.elements[0], this.M.elements[1], this.M.elements[2]);
      this.lines.side(this.pt(x, y + 0.02, z), r0 * s, r1 * s, h * s, c, gain * sides, width);
    }
    return this;
  }

  ball(r, x, y, z, { gain = 1, color, line, width = 0.082 } = {}) {
    if (this.dry) return this;
    this.put(this.bodies, new THREE.SphereGeometry(r, 20, 14), { pos: [x, y, z], color });
    const s = Math.hypot(this.M.elements[0], this.M.elements[1], this.M.elements[2]);
    this.lines.ball(this.pt(x, y, z), r * s, line ?? this.accent, gain, width);
    return this;
  }

  /** Flat panel lying on its edge: outline of a shape in the local XY plane with a little depth. */
  panel(points, depth, { gain = 1, back = 0.35, color, line, pos = [0, 0, 0], rot = [0, 0, 0], glass = false, ribs = [] } = {}) {
    if (this.dry) return this;
    const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    this.put(glass ? this.glass : this.bodies, g, { pos, rot, color });
    _m.compose(_v.set(...pos), _q.setFromEuler(_e.set(...rot)), new THREE.Vector3(1, 1, 1));
    const tf = _m.clone();
    const map = (a, b, c) => { const v = new THREE.Vector3(a, b, c).applyMatrix4(tf); return [v.x, v.y, v.z]; };
    const o = { closed: true, ...(line && { color: line }) };
    this.path(points.map(([a, b]) => map(a, b, depth)), gain, o);
    if (back) this.path(points.map(([a, b]) => map(a, b, 0)), gain * back, o);
    for (const i of ribs) this.seg(map(...points[i], 0), map(...points[i], depth), gain * 0.8, line ? { color: line } : {});
    return this;
  }

  /**
   * Cylinder between two points in any direction. Its two long contours are chosen for the default
   * camera, which looks down from +Z.
   */
  rod(a, b, r0, r1 = r0, { gain = 1, caps = [1, 1], sides = 0.85, color, line, n = 24, width = 0.082, glass = false } = {}) {
    if (this.dry) return this;
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), ax = B.clone().sub(A), L = ax.length();
    ax.normalize();
    const g = new THREE.CylinderGeometry(r1, r0, L, n, 1).translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax)).translate(...a);
    this.put(glass ? this.glass : this.bodies, g, { color });
    const view = new THREE.Vector3(0, 0.82, 0.57).applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.ry);
    const u = ax.clone().cross(view).normalize(), v = ax.clone().cross(u);
    const o = { color: line ?? this.accent, width };
    const at = (P, r, t) => P.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r).toArray();
    [[A, r0, caps[0]], [B, r1, caps[1]]].forEach(([P, r, c]) => {
      if (c && r > 0.02) this.path(Array.from({ length: n + 1 }, (_, i) => at(P, r, (i / n) * Math.PI * 2)), gain * c, o);
    });
    if (sides) for (const t of [0, Math.PI]) this.seg(at(A, r0, t), at(B, r1, t), gain * sides, o);
    return this;
  }

  /** Curved leaf blade growing from a point: dark blade, bright outline, faint midrib. */
  leaf(x, y, z, yaw, { len = 1.5, wid = 0.35, lift = 1.1, droop = 1.1, gain = 0.8, line, rib = 0.3, n = 8 } = {}) {
    if (this.dry) return this;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const L = [], R = [], M = [];
    let px = 0, py = 0, a = lift;
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = wid * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06)) ** 0.8 * (t > 0.999 ? 0 : 1);
      const bx = x + cs * px, bz = z + sn * px, by = y + py;
      M.push([bx, by, bz]); L.push([bx - sn * w, by + w * 0.15, bz + cs * w]); R.push([bx + sn * w, by + w * 0.15, bz - cs * w]);
      px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; a -= droop * 1.6 / n;
    }
    const pos = [];
    for (let i = 0; i < n; i++) pos.push(...L[i], ...R[i], ...L[i + 1], ...R[i], ...R[i + 1], ...L[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    this.put(this.bodies, g);
    const o = { width: 0.055, ...(line && { color: line }) };
    this.path([...L, ...R.reverse()], gain, o);
    if (rib) this.path(M, gain * rib, o);
    return this;
  }

  /** A single bright point (standby light, knob). */
  dot(x, y, z, hex, gain = 2, size = 0.14) { return this.seg([x, y, z], [x + 0.001, y, z], gain, { color: rgb(hex), width: size }); }

  // ---------------------------------------------------------------- collision
  solidBox(w, d, x = 0, z = 0, ry = 0, o = {}) {
    const p = this.pt(x, 0, z);
    const ob = obBox(p[0] + this.origin[0], p[2] + this.origin[1], w / 2, d / 2, this.ry + ry, o);
    this.obstacles.push(ob);
    return ob;
  }

  solidRound(r, x = 0, z = 0, o = {}) {
    const p = this.pt(x, 0, z);
    const ob = obCircle(p[0] + this.origin[0], p[2] + this.origin[1], r, o);
    this.obstacles.push(ob);
    return ob;
  }

  // ---------------------------------------------------------------- output
  /** Turn the layers into meshes inside `group`; returns the geometries to dispose later. */
  finish(group, mats) {
    const trash = [];
    const add = (list, mat, after) => {
      if (!list.length) return null;
      const g = mergeGeometries(list, false);
      for (const p of list) p.dispose();
      g.computeBoundingSphere();
      trash.push(g);
      const m = new THREE.Mesh(g, mat);
      group.add(m);
      after?.(m, g);
      return m;
    };
    add(this.bodies, mats.body);
    add(this.glass, mats.glass, (m) => { m.renderOrder = 2; });
    add(this.organic, mats.body, (m, g) => { const o = new THREE.Mesh(g, mats.hull); group.add(o); });
    if (!this.lines.empty) { const m = this.lines.mesh(mats.line); trash.push(m.geometry); group.add(m); }
    this.bodies = []; this.glass = []; this.organic = [];
    return trash;
  }
}
