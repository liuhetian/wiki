import * as THREE from 'three';
import gsap from 'gsap';
import { C, YARD, LOW } from '../config.js';
import { Builder, detail } from '../core/geo.js';
import { rigid } from '../core/rigid.js';
import { Rand } from '../core/rand.js';
import { createPlainMaterial } from '../mat/surface.js';
import { FLOWER_POTS, TREE_POT } from './props.js';
import { groundY } from './yard.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** A pointed, slightly cupped petal or leaf in the XY plane, base at the origin, tip at +y. */
function blade(w, h, cup = 0.2, n = 3) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, hw = w * Math.sin(Math.PI * (0.12 + 0.88 * t) * 0.98) * (1 - t * 0.12) * 0.5 * (t === 1 ? 0.04 : 1), z = cup * t * t * h;
    pos.push(-hw, t * h, z + hw * 0.35, 0, t * h, z - 0.02 * h, hw, t * h, z + hw * 0.35);
  }
  for (let i = 0; i < n; i++) { const a = i * 3; idx.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const leafGeometry = (...a) => new Builder().add(blade(...a), 0xffffff).build();

function bractGeometry() { // three papery bracts round a tiny white flower
  const b = new Builder();
  for (let i = 0; i < 3; i++) { // a kite folded down its middle: two triangles read as a whole petal from across the yard
    const g = new THREE.BufferGeometry(), w = 0.104, up = 0.036, m = [0, 0.115, 0.004], tip = [0, 0.222, 0.066];
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, ...m, -w, 0.105, m[2] + up, -w, 0.105, m[2] + up, ...m, ...tip, 0, 0, 0, w, 0.105, m[2] + up, ...m, w, 0.105, m[2] + up, ...tip, ...m], 3)); g.computeVertexNormals();
    b.add(g, 0xffffff, { rot: [0.9, (i / 3) * Math.PI * 2, 0], order: 'YXZ' });
  }
  b.add(new THREE.ConeGeometry(0.022, 0.1, 3, 1, true), 0xfff6d8, { pos: [0, 0.06, 0] });
  return b.build();
}

/** Scatter helper: an InstancedMesh from a list of { p, r, s, c }. */
function scatter(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => {
    _m.compose(o.p, _q.setFromEuler(_e.set(...o.r)), _s.setScalar(o.s)); m.setMatrixAt(i, _m); m.setColorAt(i, _c.set(o.c));
  });
  m.castShadow = m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

/** The bougainvillea over the back wall, the lemon tree, and the pots that bloom at the end. */
export class Plants {
  constructor(scene, quality) {
    this.group = new THREE.Group(); scene.add(this.group);
    const k = quality === 'high' ? 1 : quality === 'mid' ? 0.65 : 0.4;
    this.leafMat = createPlainMaterial({ rough: 0.7, sway: true, glow: 0.3, side: THREE.DoubleSide });
    this.petalMat = createPlainMaterial({ rough: 0.62, sway: true, glow: 0.34, side: THREE.DoubleSide });
    this.barkMat = createPlainMaterial({ rough: 0.9 });
    this._soil(); this._bougainvillea(k); this._lemon(k); this._pots();
  }

  _soil() {
    const g = new THREE.PlaneGeometry(LOW.x1 - LOW.x0, LOW.z0 - YARD.z0, 24, 8); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, 0.07 * Math.sin(p.getX(i) * 3.1) * Math.cos(p.getZ(i) * 4.3) + 0.04 * Math.sin(p.getX(i) * 9));
    g.computeVertexNormals(); g.translate((LOW.x0 + LOW.x1) / 2, LOW.soil + 0.1, (LOW.z0 + YARD.z0) / 2);
    const m = new THREE.Mesh(new Builder().add(g, 0x5b4330).build(), createPlainMaterial({ rough: 1 })); m.receiveShadow = true; this.group.add(m);
  }

  _bougainvillea(k) {
    const r = new Rand(21), wood = new Builder(), bracts = [], leaves = [], z0 = YARD.z0, H = YARD.wallH;
    const arms = [
      [[-0.5, LOW.soil, z0 + 1.15], [-0.7, 2.4, z0 + 0.75], [-1.6, 3.6, z0 + 0.4], [-3.4, 4.7, z0 + 0.35], [-5.6, 5.25, z0 + 0.35], [-7.6, 5.2, z0 + 0.5]],
      [[-0.5, LOW.soil, z0 + 1.15], [-0.35, 2.6, z0 + 0.7], [-0.3, 4.0, z0 + 0.4], [-0.9, 5.2, z0 + 0.3], [-1.6, 6.1, z0 + 0.0]],
      [[-0.45, LOW.soil, z0 + 1.15], [0.2, 2.5, z0 + 0.7], [1.2, 3.8, z0 + 0.4], [2.5, 4.9, z0 + 0.35], [3.9, 5.6, z0 + 0.3]],
      [[-0.4, 2.6, z0 + 0.7], [0.5, 4.2, z0 + 0.45], [0.9, 5.4, z0 + 0.35], [1.2, 6.2, z0 + 0.0]],
      [[-3.4, 4.7, z0 + 0.35], [-4.2, 3.9, z0 + 0.5], [-4.7, 3.1, z0 + 0.6]], [[-5.6, 5.25, z0 + 0.35], [-6.4, 4.5, z0 + 0.55], [-6.8, 3.7, z0 + 0.65]],
      [[1.8, 4.4, z0 + 0.4], [2.5, 3.7, z0 + 0.55], [2.9, 3.0, z0 + 0.65]], [[-1.6, 3.6, z0 + 0.4], [-2.3, 3.2, z0 + 0.6], [-2.7, 2.6, z0 + 0.7]],
    ];
    arms.forEach((pts, ai) => {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), L = c.getLength();
      wood.tube(pts, ai < 4 ? 0.06 : 0.028, 0x8a6a4a, { steps: 24, seg: 7 });
      const n = Math.round(L * (ai < 4 ? 78 : 66) * k), p = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const t = Math.pow(r.float(), ai < 4 ? 0.62 : 0.8);
        c.getPoint(t, p);
        if (p.y < 2.4) continue;
        const sp = (0.3 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (ai < 4 ? 1 : 0.62), a = r.float(0, Math.PI * 2), q = Math.sqrt(r.float());
        const x = p.x + Math.cos(a) * q * sp * 1.15, y = p.y + Math.sin(a) * q * sp * 0.85;
        const bulge = Math.max(0, 1 - q) * 0.5 * sp, z = Math.max(z0 + 0.12, p.z + r.float(-0.1, 0.5) * sp + bulge) - (y > H + 0.3 ? r.float(0, 0.7) : 0);
        const o = { p: new THREE.Vector3(x, y, z), r: [r.float(-0.4, 1.5), r.float(0, 6.28), r.float(-0.7, 0.7)] };
        if (r.chance(0.74)) bracts.push({ ...o, s: r.float(0.75, 1.35), c: r.pick([C.magenta, C.magenta, 0xe0489a, 0xb9246a, 0xee6bb0, 0xc92b72]) });
        else leaves.push({ ...o, s: r.float(0.8, 1.4), c: r.pick([0x5f8a3c, 0x4c7433, 0x77a04a]) });
      }
    });
    const w = new THREE.Mesh(wood.build(), this.barkMat); w.castShadow = true; this.group.add(w);
    this.bracts = scatter(bractGeometry(), this.petalMat, bracts); this.bracts.userData.noAO = true; this.group.add(this.bracts);
    this.bleaves = scatter(leafGeometry(0.2, 0.34, 0.25, 2), this.leafMat, leaves); this.group.add(this.bleaves);
  }

  _lemon(k) {
    const r = new Rand(4), { x, z } = TREE_POT, y = groundY(x, z) + 1.1, b = new Builder(), leaves = [];
    b.tube([[x, y, z], [x + 0.06, y + 0.8, z], [x - 0.04, y + 1.5, z + 0.04]], 0.085, 0x8c7355, { seg: 9 });
    const blobs = [[0, 2.35, 0, 1.0], [0.55, 2.0, 0.25, 0.66], [-0.6, 2.1, 0.2, 0.68], [0.1, 2.0, 0.6, 0.62], [0.05, 2.95, -0.05, 0.66], [-0.2, 2.1, -0.5, 0.6]];
    for (const [bx, by, bz, br] of blobs) {
      b.tube([[x - 0.04, y + 1.3, z + 0.04], [x + bx * 0.5, y + (1.4 + by) / 2, z + bz * 0.5], [x + bx, y + by, z + bz]], 0.035, 0x8c7355, { seg: 6, steps: 8 });
      b.add(new THREE.IcosahedronGeometry(br * 0.78, 2), 0x3f6b33, { pos: [x + bx, y + by, z + bz] });
      const n = Math.round(br * br * 260 * k);
      for (let i = 0; i < n; i++) {
        const u = r.float(-1, 1), a = r.float(0, 6.28), s = Math.sqrt(1 - u * u), rr = br * r.float(0.72, 1.06);
        leaves.push({ p: new THREE.Vector3(x + bx + Math.cos(a) * s * rr, y + by + u * rr, z + bz + Math.sin(a) * s * rr), r: [r.float(0.2, 1.7), Math.PI / 2 - a + r.float(-0.5, 0.5), r.float(-0.6, 0.6)], s: r.float(0.8, 1.35), c: r.pick([0x4f8a3a, 0x3f7a34, 0x6aa047, 0x5a9340]) });
      }
    }
    for (let i = 0; i < 17; i++) {
      const [bx, by, bz, br] = r.pick(blobs), a = r.float(0.2, 2.9), u = r.float(-0.75, 0.45), s = Math.sqrt(1 - u * u);
      b.add(new THREE.SphereGeometry(0.135, 14, 10), r.pick([C.lemon, 0xf7dc55, 0xecc52f]), { pos: [x + bx + Math.cos(a) * s * br * 1.02, y + by + u * br, z + bz + Math.sin(a) * s * br * 1.02], scale: [0.85, 1.12, 0.85], rot: [r.float(-0.4, 0.4), 0, r.float(-0.4, 0.4)] });
    }
    const m = new THREE.Mesh(b.build(), createPlainMaterial({ rough: 0.55 })); m.castShadow = m.receiveShadow = true; this.group.add(m);
    this.lemonLeaves = scatter(leafGeometry(0.17, 0.36, 0.18, 2), this.leafMat, leaves); this.group.add(this.lemonLeaves);
  }

  _pots() {
    const mat = createPlainMaterial({ rough: 0.68, glow: 0.21, side: THREE.DoubleSide }), withered = [], living = [];
    this.pots = FLOWER_POTS.map((p, i) => {
      const r = new Rand(60 + i), g = new THREE.Group(); g.position.set(p.x, p.y + p.h * 0.86, p.z); this.group.add(g);
      const stems = new Builder(), heads = [], dead = new Builder(), R = p.r;
      const kind = ['geranium', 'daisy', 'lavender', 'geranium', 'poppy', 'daisy'][i], col = [0xe23b4e, 0xffffff, 0x8a6fd0, 0xf27aa8, 0xf0642f, 0xf4d03f][i];
      for (let j = 0; j < 5; j++) { const a = r.float(0, 6.28), h = r.float(0.18, 0.42), l = r.float(0.05, 0.22); dead.tube([[Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], [Math.cos(a) * l, h * 0.7, Math.sin(a) * l], [Math.cos(a) * l * 1.9, h * 0.82, Math.sin(a) * l * 1.9]], 0.011, 0x8f7650, { steps: 6, seg: 5 }); }
      const n = kind === 'lavender' ? 15 : kind === 'daisy' ? 13 : 9;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 * 2.4 + r.float(0, 0.5), q = Math.sqrt((j + 0.5) / n), lean = q * R * (kind === 'lavender' ? 1.2 : 1.45), h = (kind === 'lavender' ? 0.8 : 0.62) * (1.08 - q * 0.35) * r.float(0.9, 1.15);
        const tip = [Math.cos(a) * lean, h, Math.sin(a) * lean];
        stems.tube([[Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06], [Math.cos(a) * lean * 0.45, h * 0.6, Math.sin(a) * lean * 0.45], tip], 0.012, 0x5d8a3c, { steps: 7, seg: 5 });
        const hb = new Builder(), tilt = [Math.sin(a) * q * 0.7, 0, -Math.cos(a) * q * 0.7];
        if (kind === 'geranium') for (let f = 0; f < 12; f++) { const u = 1 - (f / 12) * 1.2, s = Math.sqrt(Math.max(0, 1 - u * u)), b = f * 2.4; hb.add(detail.q < 0.7 ? new THREE.IcosahedronGeometry(0.06, 0) : new THREE.SphereGeometry(0.058, 7, 5), _c.set(col).offsetHSL(0, 0, r.float(-0.05, 0.07)).getHex(), { pos: [Math.cos(b) * s * 0.115, u * 0.09, Math.sin(b) * s * 0.115], scale: [1, 0.72, 1] }); }
        else if (kind === 'lavender') for (let f = 0; f < 9; f++) hb.add(new THREE.IcosahedronGeometry(0.036, 0), _c.set(col).offsetHSL(0, 0, r.float(-0.06, 0.08)).getHex(), { pos: [Math.cos(f * 2.1) * 0.022, f * 0.032, Math.sin(f * 2.1) * 0.022], scale: 1.1 - f * 0.07 });
        else { const pn = kind === 'daisy' ? 10 : 5, pw = kind === 'daisy' ? 0.06 : 0.17, ph = kind === 'daisy' ? 0.13 : 0.15; for (let f = 0; f < pn; f++) hb.add(blade(pw, ph, kind === 'daisy' ? 0.1 : 0.5, 2), _c.set(col).offsetHSL(0, 0, r.float(-0.03, 0.03)).getHex(), { rot: [kind === 'daisy' ? 1.25 : 0.85, (f / pn) * Math.PI * 2, 0], order: 'YXZ' }); hb.add(new THREE.SphereGeometry(kind === 'daisy' ? 0.04 : 0.035, 10, 7), kind === 'daisy' ? (col === C.lemon ? 0x8a5a20 : C.lemon) : 0x3a2a20, { pos: [0, 0.015, 0], scale: [1, 0.6, 1] }); }
        const hd = new THREE.Bone(); hd.position.set(...tip); hd.rotation.set(...tilt); g.add(hd); heads.push(hd); living.push([hd, hb.build()]);
      }
      for (let j = 0; j < 22; j++) { const a = r.float(0, 6.28), q = r.float(0.1, 1), h = r.float(0.02, 0.36); stems.add(blade(kind === 'lavender' ? 0.05 : 0.17, kind === 'lavender' ? 0.3 : 0.23, 0.35, 2), r.pick([0x5c8f3e, 0x4b7d35, 0x74a450]), { pos: [Math.cos(a) * q * R * 0.75, h, Math.sin(a) * q * R * 0.75], rot: [r.float(0.5, 1.3), Math.PI / 2 - a, 0], order: 'YXZ' }); }
      const sm = new THREE.Bone(), dm = new THREE.Bone(); g.add(sm, dm); living.push([sm, stems.build()]); withered.push([dm, dead.build()]);
      return { g, stems: sm, heads, dead: dm };
    });
    this.withered = rigid(withered, mat); this.living = rigid(living, mat);
    for (const m of [this.withered, this.living]) { m.castShadow = true; this.group.add(m); }
  }

  reset() {
    this.withered.visible = true; this.living.visible = false;
    for (const p of this.pots) { for (const b of [p.stems, ...p.heads]) { gsap.killTweensOf(b.scale); b.scale.setScalar(1e-4); } gsap.killTweensOf(p.dead.scale); p.dead.scale.setScalar(1); p.g.rotation.z = 0; }
  }

  /** One pot after another. onPot(i) when each starts. */
  bloom(t0, gap, onPot) {
    const to = (b, s, duration, delay, ease, onComplete) => gsap.to(b.scale, { x: s, y: s, z: s, duration, delay, ease, onComplete });
    gsap.delayedCall(t0, () => { this.living.visible = true; });
    this.pots.forEach((p, i) => {
      const t = t0 + i * gap;
      gsap.delayedCall(t, () => onPot(i, p.g.position));
      to(p.dead, 1e-4, 0.3, t, 'power1.out', i === this.pots.length - 1 ? () => { this.withered.visible = false; } : undefined);
      to(p.stems, 1, 0.9, t, 'back.out(1.8)');
      p.heads.forEach((h, j) => to(h, 1.12, 0.8, t + 0.35 + j * 0.035, 'elastic.out(1, 0.55)'));
    });
  }

  update(dt, now) { if (this.living.visible) this.pots.forEach((p, i) => { p.g.rotation.z = 0.025 * Math.sin(now * 1.6 + i * 1.3); }); }
}
