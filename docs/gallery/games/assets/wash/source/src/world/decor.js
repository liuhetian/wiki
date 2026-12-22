import * as THREE from 'three';
import gsap from 'gsap';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C, YARD, DOOR, STEPS, LOW } from '../config.js';
import { Builder } from '../core/geo.js';
import { again } from '../core/rigid.js';
import { Rand } from '../core/rand.js';
import { createPlainMaterial, patch } from '../mat/surface.js';

const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Things that hang on the walls and things that fly: never dirty, never in the way. */
export class Decor {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.life = { value: 0 };      // the wall plants and plates are dusty until the floor is done
    this._plates(); this._lamps(); this._hangingPots(); this._pillars(); this._machine(); this._gulls(); this._butterflies(); this._petals();
  }

  _mesh(b, mat, shadow = true) { const m = new THREE.Mesh(b.build(), mat); m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); return m; }

  /** Painted plates on the sunny wall. */
  _plates() {
    const b = new Builder(), r = new Rand(9), W = 0xf6f2e6;
    const plate = (y, z, R, kind) => {
      // local +y points out of the wall (toward -x)
      const M = new THREE.Matrix4().compose(new THREE.Vector3(YARD.x1 - 0.015, y, z), _q.setFromEuler(_e.set(0, r.float(-0.2, 0.2), Math.PI / 2, 'ZYX')), _s.setScalar(R));
      const add = (g, c, o = {}) => b.add(g, c, { ...o, matrix: M.clone() });
      const [c1, c2] = [[C.cobalt, C.lemon], [0x0f8a94, 0xf08a5d], [C.cobalt, C.terracotta], [0x2f8f57, C.lemon], [C.terracotta, C.cobalt]][kind % 5];
      add(lathe([[0, 0.05], [0.55, 0.05], [0.66, 0.08], [1, 0.17], [1.0, 0.2], [0.94, 0.2], [0.66, 0.115], [0.55, 0.085], [0, 0.085]].reverse(), 40), W);
      const ring = (a, w, y0, c) => { const t = new THREE.TorusGeometry(a, w, 4, 40); t.scale(1, 1, 0.35); t.rotateX(Math.PI / 2); add(t, c, { pos: [0, y0, 0] }); };
      ring(0.97, 0.03, 0.2, c1); ring(0.62, 0.02, 0.108, c1); ring(0.8, 0.012, 0.158, c2);
      const n = [8, 6, 12, 8, 10][kind % 5];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, g = new THREE.SphereGeometry(1, 6, 3); g.scale(0.075, 0.012, 0.19);
        add(g, i % 2 && kind % 2 ? c2 : c1, { pos: [Math.sin(a) * 0.3, 0.09, Math.cos(a) * 0.3], rot: [0, a, 0] });
        const d = new THREE.SphereGeometry(0.045, 5, 3); d.scale(1, 0.35, 1); add(d, i % 2 ? c2 : c1, { pos: [Math.sin(a + 0.3) * 0.81, 0.162, Math.cos(a + 0.3) * 0.81] });
      }
      const d = new THREE.SphereGeometry(0.1, 16, 8); d.scale(1, 0.3, 1); add(d, c2, { pos: [0, 0.092, 0] });
    };
    [[3.5, -3.4, 0.5, 0], [4.1, -2.3, 0.34, 1], [3.15, -2.15, 0.4, 2], [3.85, -1.1, 0.46, 3], [3.05, -0.5, 0.31, 4]].forEach((p) => plate(...p));
    this._mesh(b, createPlainMaterial({ rough: 0.22, life: this.life }));
  }

  /** Iron lanterns either side of the blue door. */
  _lamps() {
    const b = new Builder(), g = new Builder(), I = 0x23262b;
    for (const s of [-1, 1]) {
      const x = DOOR.x + s * 1.58, y = STEPS.top + 2.55, z = YARD.z0 + 0.3;
      b.add(new RoundedBoxGeometry(0.16, 0.42, 0.05, 2, 0.015), I, { pos: [x, y, z + 0.02] });
      b.tube([[x, y - 0.1, z + 0.04], [x, y - 0.02, z + 0.2], [x, y + 0.2, z + 0.3], [x, y + 0.26, z + 0.42], [x, y + 0.18, z + 0.46]], 0.018, I, { steps: 18 });
      const cy = y - 0.12, cz = z + 0.46;
      b.add(new THREE.CylinderGeometry(0.03, 0.2, 0.16, 6), I, { pos: [x, cy + 0.24, cz], flat: true }); b.add(new THREE.CylinderGeometry(0.15, 0.11, 0.05, 6), I, { pos: [x, cy - 0.2, cz], flat: true }); b.add(new THREE.SphereGeometry(0.03, 10, 8), I, { pos: [x, cy - 0.25, cz] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; b.bar([x + Math.cos(a) * 0.11, cy - 0.18, cz + Math.sin(a) * 0.11], [x + Math.cos(a) * 0.16, cy + 0.17, cz + Math.sin(a) * 0.16], 0.009, I, { seg: 5 }); }
      g.add(new THREE.CylinderGeometry(0.145, 0.1, 0.34, 6), 0xffe9b4, { pos: [x, cy - 0.005, cz], flat: true });
    }
    this._mesh(b, createPlainMaterial({ rough: 0.5, metal: 0.3 }));
    this._mesh(g, createPlainMaterial({ rough: 0.2 }), false);
  }

  /** Blue pots on brackets on the shaded wall, trailing green and red. */
  _hangingPots() {
    const b = new Builder(), leaf = new Builder(), r = new Rand(33), list = [], blooms = [];
    for (const [z, y, col] of [[-0.2, 3.3, C.doorBlue], [1.9, 3.75, C.terracotta], [7.2, 3.4, C.doorBlue]]) {
      const x = YARD.x0 + 0.42;
      b.add(new THREE.TorusGeometry(0.3, 0.02, 8, 28), 0x23262b, { pos: [x, y - 0.06, z], rot: [Math.PI / 2, 0, 0] });
      b.bar([YARD.x0, y - 0.06, z], [x - 0.28, y - 0.06, z], 0.018, 0x23262b); b.tube([[YARD.x0 + 0.01, y - 0.42, z], [YARD.x0 + 0.1, y - 0.36, z], [x - 0.24, y - 0.08, z]], 0.014, 0x23262b, { steps: 10 });
      b.add(lathe([[0, -0.42], [0.2, -0.42], [0.21, -0.4], [0.29, -0.06], [0.34, -0.05], [0.34, 0.05], [0.3, 0.05], [0.28, -0.02], [0, -0.02]], 30), col, { pos: [x, y, z] });
      for (let i = 0; i < 34; i++) { // bushy crown
        const a = r.float(0, 6.28), q = Math.sqrt(r.float());
        list.push({ p: [Math.max(YARD.x0 + 0.06, x + Math.cos(a) * q * 0.32), y + 0.05 + r.float(0, 0.22) * (1.2 - q), z + Math.sin(a) * q * 0.32], r: [r.float(0.3, 1.3), Math.PI / 2 - a, 0], s: r.float(0.7, 1.2), c: r.pick([0x5c8f3e, 0x4b7d35, 0x74a450]) });
        if (i % 4 === 0) blooms.push({ p: [Math.max(YARD.x0 + 0.1, x + Math.cos(a) * q * 0.3), y + 0.2 + r.float(0.04, 0.16), z + Math.sin(a) * q * 0.3], c: r.pick([0xe23b4e, 0xf0568a, 0xe8452f]) });
      }
      for (let i = 0; i < 9; i++) { // trailing stems with leaves in pairs
        const a = r.float(-1.5, 1.5), L = r.float(0.35, 0.95), cx = Math.cos(a), cz = Math.sin(a), pts = [[x + cx * 0.28, y + 0.04, z + cz * 0.28], [x + cx * 0.39, y + 0.03, z + cz * 0.39], [x + cx * 0.41, y - L * 0.5, z + cz * 0.4], [x + cx * 0.37 + r.float(-0.04, 0.04), y - L, z + cz * 0.37 + r.float(-0.08, 0.08)]];
        b.tube(pts, 0.009, 0x5f8740, { steps: 10, seg: 5 });
        const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), q = new THREE.Vector3();
        for (let k = 0; k < 7; k++) { c.getPoint(0.3 + (k / 6) * 0.7, q); for (const sd of [-1, 1]) list.push({ p: q.toArray(), r: [r.float(1.5, 2.2), Math.PI / 2 - a + sd * 1.1, 0], s: r.float(0.5, 0.85), c: r.pick([0x5c8f3e, 0x6c9c48, 0x74a450]) }); }
        c.getPoint(0.97, q); blooms.push({ p: q.toArray(), c: r.pick([0xe23b4e, 0xf0568a, 0xe8452f]) });
      }
    }
    this._mesh(b, createPlainMaterial({ rough: 0.5 }));
    { const g = new THREE.CircleGeometry(0.1, 7); g.scale(0.85, 1, 1); g.translate(0, 0.1, 0); leaf.add(g, 0xffffff); }
    const im = new THREE.InstancedMesh(leaf.build(), createPlainMaterial({ rough: 0.75, sway: true, glow: 0.3, side: THREE.DoubleSide, life: this.life }), list.length);
    list.forEach((o, i) => { _m.compose(new THREE.Vector3(...o.p), _q.setFromEuler(_e.set(...o.r, 'YXZ')), _s.setScalar(o.s)); im.setMatrixAt(i, _m); im.setColorAt(i, _c.set(o.c)); });
    im.castShadow = im.receiveShadow = true; im.userData.noAO = true; this.group.add(im);
    const fb = new Builder(); for (const o of blooms) for (let k = 0; k < 5; k++) fb.add(new THREE.IcosahedronGeometry(0.042, 0), _c.set(o.c).offsetHSL(0, 0, r.float(-0.05, 0.06)).getHex(), { pos: [o.p[0] + r.float(-0.05, 0.05), o.p[1] + r.float(-0.04, 0.05), o.p[2] + r.float(-0.05, 0.05)] });
    this.wallBlooms = this._mesh(fb, createPlainMaterial({ rough: 0.7, glow: 0.2, life: this.life }));
  }

  /** Agaves on the two end pillars and along the outside of the walls. */
  _pillars() {
    const b = new Builder(), r = new Rand(14);
    const agave = (x, y, z, s, pot) => {
      if (pot) b.add(lathe([[0, 0], [0.3, 0], [0.34, 0.05], [0.42, 0.4], [0.48, 0.42], [0.48, 0.54], [0.42, 0.54], [0.4, 0.46], [0, 0.46]], 30), C.terracotta, { pos: [x, y, z] });
      const y0 = y + (pot ? 0.46 : 0);
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4, k = i / 17, up = 0.35 + k * 0.95, L = s * (0.95 - 0.25 * k), dx = Math.cos(a) * Math.cos(up), dz = Math.sin(a) * Math.cos(up), dy = Math.sin(up);
        const g = new THREE.ConeGeometry(0.085 * s, L, 5, 3); g.scale(1, 1, 0.42); g.translate(0, L / 2, 0);
        g.applyQuaternion(_q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()));
        b.add(g, r.pick([0x7fa08a, 0x8fb09a, 0x6f9480]), { pos: [x + dx * 0.05, y0, z + dz * 0.05] });
      }
    };
    for (const s of [-1, 1]) agave(s * (YARD.x1 + YARD.wallT / 2 + 0.05), YARD.wallH + 0.7, YARD.z1 + 0.35, 0.85, true);
    for (const [x, z, k] of [[-14.6, 6.4, 0.9], [-14.7, 2.2, 0.7], [-14.6, -2.6, 1.0], [-14.8, -7.2, 0.8], [14.7, 6.8, 0.8], [14.6, 1.4, 1.0], [14.8, -3.4, 0.75], [14.7, -7.4, 0.9]]) agave(x, -0.2, z, k * 1.15, false);
    this._mesh(b, createPlainMaterial({ rough: 0.6 }), false);
    // a shuttered window and a line of stones break up each outside wall
    const w = new Builder();
    for (const s of [-1, 1]) {
      const x = s * (YARD.x1 + YARD.wallT + 0.03), z = -1.5;
      w.add(new RoundedBoxGeometry(0.08, 1.5, 1.1, 2, 0.03), 0xffffff, { pos: [x, 2.6, z] }); w.add(new THREE.BoxGeometry(0.09, 1.2, 0.8), 0x2e4a66, { pos: [x, 2.6, z] });
      for (const q of [-1, 1]) { w.add(new RoundedBoxGeometry(0.07, 1.26, 0.46, 2, 0.02), C.doorBlue, { pos: [x + s * 0.03, 2.6, z + q * 0.72] }); for (let i = 0; i < 7; i++) w.add(new THREE.BoxGeometry(0.03, 0.02, 0.36), 0x184a9c, { pos: [x + s * 0.07, 2.12 + i * 0.16, z + q * 0.72] }); }
      w.add(new RoundedBoxGeometry(0.26, 0.1, 1.3, 2, 0.03), 0xffffff, { pos: [x + s * 0.08, 1.86, z] });
      for (let i = 0; i < 26; i++) w.add(new RoundedBoxGeometry(0.2, r.float(0.28, 0.5), 0.66, 1, 0.06), _c.set(0xd9c8a8).offsetHSL(0, 0, r.float(-0.05, 0.05)).getHex(), { pos: [x, 0.02, -8.8 + i * 0.7], rot: [r.float(-0.04, 0.04), 0, 0] });
    }
    this._mesh(w, createPlainMaterial({ rough: 0.8 }), false);
  }

  /** The pressure washer itself, parked on the paving, its hose running off to the player's hands. */
  _machine() {
    const b = new Builder(), K = 0x23262b, Y = C.gun, S = 0xc9ced4, M = new THREE.Matrix4().makeRotationY(0.42).setPosition(-7.6, 0.0, 10.75);
    const add = (g, c, o = {}) => b.add(g, c, { ...o, matrix: M });
    add(new RoundedBoxGeometry(1.5, 0.22, 0.95, 4, 0.08), K, { pos: [0, 0.24, 0] });
    add(new RoundedBoxGeometry(1.36, 0.72, 0.84, 4, 0.16), Y, { pos: [-0.02, 0.66, 0] });
    add(new RoundedBoxGeometry(0.9, 0.12, 0.86, 4, 0.05), K, { pos: [-0.1, 0.97, 0] });
    for (let i = 0; i < 7; i++) add(new RoundedBoxGeometry(0.05, 0.02, 0.6, 2, 0.008), 0x3a3e44, { pos: [-0.42 + i * 0.1, 1.04, 0] });
    add(new RoundedBoxGeometry(0.5, 0.24, 0.02, 2, 0.01), C.cobalt, { pos: [-0.22, 0.68, 0.425] });
    add(new THREE.SphereGeometry(0.06, 16, 12), 0xf6f2e6, { pos: [-0.36, 0.66, 0.437], scale: [1, 1, 0.2] }); add(new THREE.ConeGeometry(0.056, 0.11, 16), 0xf6f2e6, { pos: [-0.36, 0.73, 0.437], scale: [1, 1, 0.2] });
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.22 - i * 0.05, 0.026, 0.01), i ? 0xbcd0ee : 0xf6f2e6, { pos: [-0.14 - i * 0.025, 0.74 - i * 0.055, 0.437] });
    for (let i = 0; i < 5; i++) add(new RoundedBoxGeometry(0.02, 0.2, 0.02, 2, 0.008), K, { pos: [0.24 + i * 0.07, 0.66, 0.42], rot: [0, 0, 0.2] });
    for (const z of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.27, 0.27, 0.13, 28), K, { pos: [-0.5, 0.27, z * 0.5], rot: [Math.PI / 2, 0, 0] }); add(new THREE.CylinderGeometry(0.15, 0.15, 0.15, 24), Y, { pos: [-0.5, 0.27, z * 0.5], rot: [Math.PI / 2, 0, 0] }); add(new THREE.CylinderGeometry(0.04, 0.04, 0.17, 14), S, { pos: [-0.5, 0.27, z * 0.5], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; add(new THREE.BoxGeometry(0.03, 0.05, 0.135), 0x111316, { pos: [-0.5 + Math.cos(a) * 0.268, 0.27 + Math.sin(a) * 0.268, z * 0.5], rot: [0, 0, a] }); }
      add(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 16), K, { pos: [0.55, 0.08, z * 0.34] });
    }
    b.tube([[-0.66, 0.5, -0.36], [-0.86, 1.0, -0.36], [-1.0, 1.62, -0.34], [-1.02, 1.72, -0.2], [-1.02, 1.72, 0.2], [-1.0, 1.62, 0.34], [-0.86, 1.0, 0.36], [-0.66, 0.5, 0.36]], 0.035, S, { steps: 44, seg: 8, matrix: M });
    add(new THREE.CylinderGeometry(0.052, 0.052, 0.4, 16), K, { pos: [-1.02, 1.72, 0], rot: [Math.PI / 2, 0, 0] });
    // hose drum on the far end
    for (const x of [0.76, 1.0]) add(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 30), Y, { pos: [x, 0.66, 0], rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.26, 0.032, 10, 36), 0x2b2f35, { pos: [0.805 + i * 0.05, 0.66, 0], rot: [0, Math.PI / 2, 0] });
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 14), K, { pos: [1.06, 0.66, 0], rot: [0, 0, Math.PI / 2] });
    const hose = [[-6.58, 0.5, 10.5], [-6.2, 0.1, 10.95], [-5.3, 0.06, 11.7], [-4.0, 0.06, 11.1], [-2.6, 0.06, 10.5], [-0.6, 0.06, 11.4], [1.6, 0.06, 12.3], [3.8, 0.06, 11.7], [5.6, 0.06, 12.4], [7.5, 0.06, 15.5]];
    b.tube(hose, 0.062, 0x2b2f35, { steps: 110, seg: 8 });
    b.tube(hose.map(([x, y, z]) => [x, y + 0.052, z]), 0.016, Y, { steps: 110, seg: 4 });
    this._mesh(b, createPlainMaterial({ rough: 0.42 }));
  }

  /** Flapping is done in the vertex shader: |x| is the distance along the wing. */
  _flyers(geo, n, rate, amp) {
    const ph = new Float32Array(n).map((_, i) => (i * 2.399) % 6.283);
    const g = new THREE.InstancedBufferGeometry().copy(geo); g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
    const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.06 }), {
      key: 'wash-fly', uniforms: { uFly: { value: new THREE.Vector2(amp, rate) } }, vertexDecl: 'attribute float aPh; uniform vec2 uFly;',
      vertexMain: `float wg = abs(position.x); transformed.y += wg * uFly.x * sin(uTime * uFly.y + aPh - wg * 0.6) * (0.55 + 0.45 * sin(uTime * 0.6 + aPh * 3.0));`,
    }), n);
    m.frustumCulled = false; m.userData.noAO = true; this.group.add(m);
    return m;
  }

  _gulls() {
    const b = new Builder(), W = 0xffffff, G = 0xaebccb;
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0.06, 0, 0.16, 0.06, 0, -0.14, 0.7, 0.05, 0.0, 0.06, 0, 0.16, 0.7, 0.05, 0.0, 0.66, 0.05, 0.16, 0.66, 0.05, 0.16, 0.7, 0.05, 0.0, 1.35, 0, -0.16], 3)); wing.computeVertexNormals();
    b.add(wing.clone(), W, {}); b.add(wing.clone(), W, { scale: [-1, 1, 1] }); wing.dispose();
    b.add(new THREE.SphereGeometry(0.1, 10, 8), W, { scale: [0.85, 0.75, 2.6] }); b.add(new THREE.ConeGeometry(0.03, 0.1, 6), 0xf2a93b, { pos: [0, 0, 0.3], rot: [Math.PI / 2, 0, 0] }); b.add(new THREE.ConeGeometry(0.1, 0.2, 4), G, { pos: [0, 0, -0.3], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3] });
    this.gulls = this._flyers(b.build(), 6, 5.2, 0.42); for (let i = 0; i < 6; i++) this.gulls.setColorAt(i, _c.set(0xffffff));
  }

  _butterflies() {
    const b = new Builder(), s = new THREE.Shape(); s.moveTo(0.01, -0.02); s.quadraticCurveTo(0.12, 0.16, 0.17, 0.1); s.quadraticCurveTo(0.19, 0.02, 0.1, 0.0); s.quadraticCurveTo(0.15, -0.1, 0.07, -0.12); s.quadraticCurveTo(0.02, -0.1, 0.01, -0.02);
    for (const k of [1, -1]) { const g = new THREE.ShapeGeometry(s, 5); g.rotateX(-Math.PI / 2); b.add(g, 0xffffff, { scale: [k, 1, 1] }); }
    b.add(new THREE.CapsuleGeometry(0.01, 0.1, 3, 6), 0x3a2c20, { rot: [Math.PI / 2, 0, 0] });
    this.bf = this._flyers(b.build(), 7, 17, 2.2);
    [0xf7d94c, 0xffffff, 0xf58a3c, 0x9ec9f5, 0xf7d94c, 0xffffff, 0xf2a0c4].forEach((c, i) => this.bf.setColorAt(i, _c.set(c)));
  }

  /** A few petals always coming off the bougainvillea and drifting down the wall. */
  _petals() {
    const b = new Builder(), g = new THREE.CircleGeometry(0.085, 6); g.scale(0.75, 1.15, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) ** 2 * 4 + p.getY(i) ** 2 * 2); g.computeVertexNormals(); b.add(g, 0xffffff);
    const r = new Rand(71);
    this.fall = Array.from({ length: 22 }, () => ({ x: r.float(-6.6, 3.4), z: YARD.z0 + r.float(0.7, 1.9), y: r.float(3.6, 5.6), k: r.float(0.05, 0.085), o: r.float(0, 1), w: r.float(0.5, 1.3), s: r.float(0.8, 1.3) }));
    this.petals = new THREE.InstancedMesh(b.build(), createPlainMaterial({ rough: 0.7, glow: 0.3, side: THREE.DoubleSide }), this.fall.length);
    this.fall.forEach((o, i) => this.petals.setColorAt(i, _c.set(r.pick([C.magenta, 0xe0489a, 0xee6bb0]))));
    this.petals.frustumCulled = false; this.petals.userData.noAO = true; this.group.add(this.petals);
  }

  lie(on) { if (this.rest) this.restMesh.visible = this.restHose.visible = on; }

  /** The lance put down on the paving once the work is over. */
  layDown(gun) {
    this.rest = new THREE.Group();
    const gauge = new THREE.Group(); gauge.position.copy(gun.gauge.position); gauge.rotation.copy(gun.gauge.rotation); this.rest.add(gauge);
    const bones = [gun.body, gun.needle, gun.trigger, gun.head].map((m) => { const c = new THREE.Bone(); c.position.copy(m.position); (m === gun.needle ? gauge : this.rest).add(c); return c; });
    bones[1].rotation.z = 2.2;
    this.restMesh = again(gun.mesh, bones); this.restMesh.castShadow = this.restMesh.receiveShadow = true; this.group.add(this.restMesh);
    this.rest.scale.setScalar(1.5); this.rest.rotation.set(0.02, 0.95, Math.PI / 2 - 0.06, 'YXZ'); this.rest.position.set(3.4, 0.13, 10.75);
    this.group.add(this.rest); this.rest.updateMatrixWorld(true);
    // the hose the hand was holding now runs back to the line on the ground
    const e = new THREE.Vector3(0.26, -0.96, 0.49).applyMatrix4(this.rest.matrixWorld), b = new Builder(), y = 0.07, path = [[e.x - 0.12, e.y, e.z], [e.x + 0.35, Math.max(y, e.y * 0.5), e.z + 0.02], [e.x + 1.15, y, e.z + 0.5], [e.x + 1.1, y, e.z + 1.35], [5.75, y, 12.5]];
    b.tube(path, 0.046, 0x2b2f35, { steps: 60, seg: 10 }); b.tube(path.map(([a, q, c]) => [a, q + 0.04, c]), 0.012, C.gun, { steps: 60, seg: 5 });
    this.restHose = this._mesh(b, createPlainMaterial({ rough: 0.42 })); this.restHose.userData.keep = true;
    this.lie(false);
  }

  reset() { this.lie(false); gsap.killTweensOf(this.life); this.life.value = 0; this.out = 0; this.hatch = 0; this.bf.visible = false; }
  celebrate(region) {
    if (region === 0) gsap.to(this.life, { value: 1, duration: 2.2, delay: 0.6, ease: 'power1.inOut' });
    if (region === 2) this.hatch = 3.2;
  }

  update(dt, now) {
    this.wallBlooms.visible = this.life.value > 0.5;
    for (let i = 0; i < 6; i++) { // slow circles over the sea, banking into the turn
      const far = i < 4, a = now * (far ? 0.085 : 0.12) * (i % 2 ? 1 : -1) + i * 1.7, R = far ? 15 + i * 4 : 9 + i, cx = far ? -18 + i * 13 : 10 - i * 4, cz = far ? -62 - i * 9 : -30, y = far ? 9 + i * 2.6 : 15 + i + Math.sin(now * 0.4 + i) * 0.8, d = i % 2 ? 1 : -1;
      _m.compose(new THREE.Vector3(cx + Math.cos(a) * R * 1.5, y + Math.sin(a * 2) * 1.2, cz + Math.sin(a) * R), _q.setFromEuler(_e.set(0, -a + (d > 0 ? 0 : Math.PI), -0.35 * d, 'YXZ')), _s.setScalar(far ? 1.5 : 1.0));
      this.gulls.setMatrixAt(i, _m);
    }
    this.gulls.instanceMatrix.needsUpdate = true;
    this.fall.forEach((o, i) => {
      const t = (now * o.k + o.o) % 1, y = o.y * (1 - t) + 0.05, sw = t * 14 * o.w + o.o * 9;
      const low = o.x > LOW.x0 && o.x < LOW.x1 ? LOW.soil + 0.15 : 0.05;   // lands on the bed or on the floor
      _m.compose(new THREE.Vector3(o.x + Math.sin(sw) * 0.5 + t * 0.9, Math.max(low, y), o.z + Math.cos(sw * 0.8) * 0.28 + t * 0.7), _q.setFromEuler(_e.set(-1.2 + Math.sin(sw * 1.7) * 0.9, sw, Math.cos(sw) * 0.7)), _s.setScalar(o.s * Math.min(1, t * 12, (1 - t) * 8)));
      this.petals.setMatrixAt(i, _m);
    });
    this.petals.instanceMatrix.needsUpdate = true;
    if (this.hatch > 0 && (this.hatch -= dt) <= 0) this.bf.visible = true;
    if (!this.bf.visible) return;
    this.out = Math.min(1, this.out + dt * 0.4);
    for (let i = 0; i < 7; i++) {
      const t = now * 0.55 + i * 2.1, hx = LOW.x0 + 0.4 + ((i * 0.97) % 1) * (LOW.x1 - LOW.x0 - 0.8), x = hx + Math.sin(t * 1.3) * 1.1 + Math.sin(t * 2.9 + i) * 0.25, y = LOW.h + 0.95 + Math.sin(t * 1.9 + i) * 0.4 + (1 - this.out) * -0.5, z = (LOW.z0 + LOW.z1) / 2 + 0.35 + Math.cos(t) * 0.75;
      _m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(-0.35, Math.atan2(Math.cos(t * 1.3), -Math.sin(t)), 0, 'YXZ')), _s.setScalar(0.78 * this.out)); this.bf.setMatrixAt(i, _m);
    }
    this.bf.instanceMatrix.needsUpdate = true;
  }
}
