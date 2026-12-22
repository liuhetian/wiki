import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const KEEP = new Set(['position', 'normal', 'color', 'aLoc', 'aInfo']);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();
let partSeed = 0;

/**
 * Collects wooden parts and merges them into one geometry for the shared wood material.
 * Every part keeps its own local coordinates (aLoc, wood grain runs along local Y unless `grain`
 * says otherwise) and an edge amount (aInfo.y) so paint can wear off along its bevels.
 */
export class Builder {
  constructor() { this.parts = []; }

  /**
   * @param {THREE.BufferGeometry} geo  fresh geometry, consumed
   * @param {number} color              sRGB hex
   * @param {object} o  pos, rot, scale (number or [x,y,z]), raw: bare wood instead of paint,
   *                    grain: 'x'|'y'|'z', gloss: 0..1 extra, matrix: applied last
   */
  add(geo, color, o = {}) {
    const kind = geo.userData.kind ?? 'box';
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const n = g.attributes.position.count;
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const loc = new Float32Array(n * 3);
    const info = new Float32Array(n * 2);
    const seed = ((partSeed++ * 7.31) % 97);
    const ax = o.grain === 'x' ? [1, 0, 2] : o.grain === 'z' ? [0, 2, 1] : [0, 1, 2];
    const sc = o.scale ?? 1;
    const sv = Array.isArray(sc) ? sc : [sc, sc, sc];
    for (let i = 0; i < n; i++) {
      const p = [pos.getX(i) * sv[0], pos.getY(i) * sv[1], pos.getZ(i) * sv[2]];
      loc[i * 3] = p[ax[0]] + seed;
      loc[i * 3 + 1] = p[ax[1]] + seed * 3.7;
      loc[i * 3 + 2] = p[ax[2]] + seed * 1.9;
      const x = Math.abs(nor.getX(i)), y = Math.abs(nor.getY(i)), z = Math.abs(nor.getZ(i));
      let e = 0;
      if (kind === 'box') e = 1 - Math.max(x, y, z);
      else if (kind === 'lathe') e = 1 - Math.max(y, Math.hypot(x, z));
      else if (kind === 'cut') e = 1 - Math.max(z, Math.hypot(x, y));
      info[i * 2] = o.raw ? 0 : 1;
      info[i * 2 + 1] = Math.min(1, e / 0.28);
    }
    g.setAttribute('aLoc', new THREE.BufferAttribute(loc, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
    _e.set(...(o.rot ?? [0, 0, 0]), o.order ?? 'XYZ');
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(...(o.pos ?? [0, 0, 0])), _q, new THREE.Vector3(...sv));
    g.applyMatrix4(_m);
    if (o.matrix) g.applyMatrix4(o.matrix);
    const col = new Float32Array(n * 3);
    _c.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
    this.parts.push(g);
    return this;
  }

  get empty() { return this.parts.length === 0; }

  build() {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

const tag = (g, kind) => { g.userData.kind = kind; return g; };

/** Sawn block with rounded edges. */
export function block(w, h, d, r = 0.08, seg = 2) {
  return tag(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w * 0.48, h * 0.48, d * 0.48)), 'box');
}

/** Turned piece from a radius profile [[r, y], …] (bottom to top). Corners stay crisp, curves smooth. */
export function turned(profile, seg = 28, crease = 0.7) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
  return tag(toCreasedNormals(g, crease), 'lathe');
}

/** Rod or disc with bevelled rims, centred on the origin. */
export function rod(rTop, rBot, h, bevel = 0.06, seg = 24) {
  const b = Math.min(bevel, h * 0.45, Math.max(rTop, rBot) * 0.45);
  const y = h / 2;
  return turned([[0, -y], [rBot - b, -y], [rBot - b * 0.3, -y + b * 0.3], [rBot, -y + b], [rTop, y - b], [rTop - b * 0.3, y - b * 0.3], [rTop - b, y], [0, y]], seg, 0.62);
}

export function ball(r, w = 24, h = 16) { return tag(new THREE.SphereGeometry(r, w, h), 'ball'); }

/** Flat shape sawn out of a board of thickness `t` (centred on z = 0) with rounded edges. */
export function cut(shape, t, { bevel = 0.06, curve = 10, crease = 0.6 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: t - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve });
  g.translate(0, 0, -(t - bevel * 2) / 2);
  g.clearGroups();
  return tag(toCreasedNormals(g, crease), 'cut');
}

export function polyShape(pts) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}

/** Smooth closed outline through points: good for animal silhouettes. */
export function blobShape(pts, n = 60, tension = 0.5) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', tension);
  return polyShape(c.getPoints(n).slice(0, -1).map((p) => [p.x, p.y]));
}

/** Toy arch block: w × h board with a round opening of radius r at the bottom. */
export function archShape(w, h, r, lift = 0) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-r, 0);
  s.lineTo(-r, lift);
  s.absarc(0, lift, r, Math.PI, 0, true);
  s.lineTo(r, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  return s;
}

export function triShape(w, h) { return polyShape([[-w / 2, 0], [w / 2, 0], [0, h]]); }

/** Matrix from position and yaw. */
export function at(x, y, z, yaw = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
}
