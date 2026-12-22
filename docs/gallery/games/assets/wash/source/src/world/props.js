import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C, POOL, LOW, STEPS, YARD } from '../config.js';
import { Builder, detail } from '../core/geo.js';
import { rigid } from '../core/rigid.js';
import { DirtVolumes } from '../dirt/volumes.js';
import { createPropMaterial } from '../mat/surface.js';
import { groundY } from './yard.js';

const M = { paint: 0, clay: 1, iron: 2, stone: 3, coir: 4, glazed: 5 };

const lathe = (pts, seg = 36) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// ---------------------------------------------------------------- shapes (object space, standing on y = 0)

function table(b) {
  const blue = C.chairBlue, top = 1.5;
  b.add(new THREE.CylinderGeometry(1.22, 1.22, 0.09, 48), 0xf7f2e6, { pos: [0, top, 0], mat: M.glazed });
  b.add(new THREE.TorusGeometry(1.22, 0.055, 10, 56), blue, { pos: [0, top, 0], rot: [Math.PI / 2, 0, 0], mat: M.iron });
  b.add(new THREE.TorusGeometry(0.82, 0.03, 8, 48), blue, { pos: [0, top + 0.035, 0], rot: [Math.PI / 2, 0, 0], mat: M.glazed });
  for (let i = 0; i < 8; i++) { // painted star on the top
    const a = (i * Math.PI) / 4;
    b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 3), i % 2 ? C.lemon : blue, { pos: [Math.cos(a) * 0.45, top + 0.045, Math.sin(a) * 0.45], rot: [0, -a + Math.PI / 2, 0], scale: [0.7, 1, 1.5], mat: M.glazed });
  }
  b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 24), C.terracotta, { pos: [0, top + 0.045, 0], mat: M.glazed });
  b.bar([0, 0.35, 0], [0, top, 0], 0.055, blue, { mat: M.iron });
  b.add(new THREE.SphereGeometry(0.11, 16, 12), blue, { pos: [0, 0.75, 0], mat: M.iron });
  for (let i = 0; i < 3; i++) { // scrolled feet and brackets
    const a = (i / 3) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a);
    b.tube([[0, 0.8, 0], [c * 0.22, 0.6, s * 0.22], [c * 0.5, 0.42, s * 0.5], [c * 0.78, 0.12, s * 0.78], [c * 0.9, 0.06, s * 0.9], [c * 0.94, 0.16, s * 0.94]], 0.038, blue, { mat: M.iron });
    b.tube([[0, 0.95, 0], [c * 0.3, 1.0, s * 0.3], [c * 0.52, 1.22, s * 0.52], [c * 0.75, 1.45, s * 0.75]], 0.028, blue, { mat: M.iron });
  }
}

function chair(b) {
  const col = C.chairBlue, w = 0.44, sy = 0.92;
  b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 36), col, { pos: [0, sy, 0], mat: M.iron });
  b.add(lathe([[0, 0], [0.43, 0], [0.46, 0.05], [0.43, 0.1], [0.3, 0.13], [0, 0.135]], 32), C.lemon, { pos: [0, sy + 0.03, 0], mat: M.paint });
  for (const [x, z] of [[-1, 1], [1, 1]]) b.tube([[x * w * 0.85, sy, z * w * 0.75], [x * w, 0.5, z * w * 0.95], [x * w * 1.12, 0, z * w * 1.15]], 0.034, col, { mat: M.iron });
  for (const x of [-1, 1]) b.tube([[x * w * 1.1, 0, -w * 1.2], [x * w, 0.5, -w], [x * w * 0.92, sy, -w * 0.9], [x * w * 0.98, 1.5, -w * 1.1], [x * w * 0.72, 1.98, -w * 1.28]], 0.034, col, { mat: M.iron });
  b.tube([[-w * 0.72, 1.98, -w * 1.28], [0, 2.14, -w * 1.36], [w * 0.72, 1.98, -w * 1.28]], 0.036, col, { mat: M.iron });
  b.tube([[-w * 0.97, 1.28, -w * 1.02], [w * 0.97, 1.28, -w * 1.02]], 0.026, col, { mat: M.iron });
  // heart-shaped scrolls in the back
  for (const s of [-1, 1]) b.tube([[0, 1.3, -w * 1.02], [s * 0.2, 1.5, -w * 1.1], [s * 0.26, 1.76, -w * 1.19], [s * 0.12, 1.88, -w * 1.24], [s * 0.03, 1.76, -w * 1.2], [s * 0.1, 1.66, -w * 1.17]], 0.022, col, { mat: M.iron });
  b.add(new THREE.TorusGeometry(0.36, 0.022, 8, 32), col, { pos: [0, 0.4, 0], rot: [Math.PI / 2, 0, 0], mat: M.iron });
}

function amphora(b, h = 2.1, tone = C.terracotta) {
  const k = h / 2.1;
  b.add(lathe([[0, 0], [0.3, 0], [0.33, 0.06], [0.3, 0.12], [0.46, 0.45], [0.62, 0.85], [0.66, 1.15], [0.56, 1.45], [0.32, 1.68], [0.24, 1.8], [0.24, 1.94], [0.34, 2.04], [0.36, 2.1], [0.3, 2.1], [0.2, 1.98], [0.17, 1.8]], 40), tone, { scale: k, mat: M.clay });
  b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24), 0x2a1a12, { pos: [0, 1.9 * k, 0], scale: k, mat: M.paint });
  for (const s of [-1, 1]) b.tube([[s * 0.25, 1.86, 0], [s * 0.5, 1.9, 0], [s * 0.64, 1.68, 0], [s * 0.6, 1.4, 0]].map((p) => p.map((v) => v * k)), 0.055 * k, tone, { mat: M.clay });
  b.add(new THREE.TorusGeometry(0.645, 0.026, 8, 48), 0xf4f1e6, { pos: [0, 1.0 * k, 0], rot: [Math.PI / 2, 0, 0], scale: k, mat: M.paint });
  b.add(new THREE.TorusGeometry(0.66, 0.026, 8, 48), C.cobalt, { pos: [0, 1.1 * k, 0], rot: [Math.PI / 2, 0, 0], scale: k, mat: M.paint });
}

function urn(b, h = 1.2, tone = C.terracotta) { // squat storage jar
  const k = h / 1.2;
  b.add(lathe([[0, 0], [0.36, 0], [0.4, 0.05], [0.58, 0.38], [0.62, 0.62], [0.52, 0.92], [0.38, 1.06], [0.38, 1.12], [0.46, 1.17], [0.46, 1.2], [0.36, 1.2], [0.32, 1.1]], 40), tone, { scale: k, mat: M.clay });
  b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 24), 0x2a1a12, { pos: [0, 1.06 * k, 0], scale: k, mat: M.paint });
  b.add(new THREE.TorusGeometry(0.6, 0.035, 8, 40), tone, { pos: [0, 0.72 * k, 0], rot: [Math.PI / 2, 0, 0], scale: k, mat: M.clay });
}

function pot(b, h = 0.6, r = 0.36, tone = C.terracotta, band = null) {
  b.add(lathe([[0, 0], [r * 0.68, 0], [r * 0.7, 0.03], [r * 0.94, h * 0.74], [r * 0.96, h * 0.76], [r * 1.08, h * 0.77], [r * 1.1, h * 0.8], [r * 1.1, h * 0.97], [r * 1.05, h], [r * 0.93, h], [r * 0.9, h * 0.86], [0, h * 0.86]], 32), tone, { mat: band === 'glazed' ? M.glazed : M.clay });
  b.add(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.02, 24), 0x3b2a1e, { pos: [0, h * 0.87, 0], mat: M.coir });
  if (band && band !== 'glazed') b.add(new THREE.CylinderGeometry(r * 0.9, r * 0.84, h * 0.16, 32, 1, true), band, { pos: [0, h * 0.46, 0], scale: [1.015, 1, 1.015], mat: M.paint });
}

function mat(b) {
  b.add(new RoundedBoxGeometry(2.5, 0.1, 1.35, 3, 0.04), 0xb98b4a, { pos: [0, 0.05, 0], mat: M.coir });
  b.add(new RoundedBoxGeometry(2.14, 0.1, 1.0, 3, 0.03), C.cobalt, { pos: [0, 0.056, 0], mat: M.coir });
  b.add(new RoundedBoxGeometry(2.0, 0.1, 0.86, 3, 0.03), 0xd2a662, { pos: [0, 0.062, 0], mat: M.coir });
  for (const x of [-0.55, 0, 0.55]) b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 4), x ? C.cobalt : C.terracotta, { pos: [x, 0.068, 0], mat: M.coir });
  for (let i = 0; i < 18; i++) for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.09, 0.02, 0.035), 0xb98b4a, { pos: [s * 1.29, 0.03, -0.6 + i * 0.07], mat: M.coir });
}

function column(b) {
  const s = 0xd9d2c2;
  b.add(lathe([[0, 0], [0.62, 0], [0.62, 0.14], [0.52, 0.2], [0.5, 0.28], [0.4, 0.36], [0.36, 0.5], [0.34, 1.35], [0.38, 1.45], [0.5, 1.52], [0.52, 1.6], [0.0, 1.6]], 40), s, { mat: M.stone });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.bar([Math.cos(a) * 0.36, 0.5, Math.sin(a) * 0.36], [Math.cos(a) * 0.345, 1.34, Math.sin(a) * 0.345], 0.035, s, { mat: M.stone, seg: 8 }); }
  // scalloped basin
  b.add(lathe([[0.3, 1.58], [0.7, 1.7], [1.02, 1.86], [1.08, 1.94], [1.04, 1.98], [0.92, 1.93], [0.6, 1.83], [0, 1.8]], 48), s, { mat: M.stone });
}

function dolphin(b) {
  const g = 0xa9bac3, pale = 0xe9e4d6;
  // a smooth body swept along a leap: tail low at the back, head over the rim at +z
  const path = new THREE.CatmullRomCurve3([[0, 0.34, -0.98], [0, 0.42, -0.74], [0, 0.72, -0.5], [0, 1.08, -0.18], [0, 1.24, 0.2], [0, 1.17, 0.56], [0, 1.0, 0.86], [0, 0.93, 1.0]].map((p) => new THREE.Vector3(...p)));
  const N = Math.round(56 * detail.q), R = Math.round(26 * detail.q), pos = [], idx = [], col = [];
  const prof = [[0, 0.035], [0.1, 0.07], [0.25, 0.16], [0.42, 0.27], [0.58, 0.325], [0.72, 0.3], [0.84, 0.235], [0.93, 0.165], [1, 0.07]];
  const rad = (t) => { let i = 1; while (i < prof.length - 1 && prof[i][0] < t) i++; const [a, ra] = prof[i - 1], [c, rc] = prof[i], k = THREE.MathUtils.smoothstep((t - a) / (c - a), 0, 1); return ra + (rc - ra) * k; };
  const ux = new THREE.Vector3(1, 0, 0), p = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), cg = new THREE.Color(g), cp = new THREE.Color(pale), cc = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const k = i / N, r = rad(k); path.getPoint(k, p); path.getTangent(k, t); n.crossVectors(t, ux).normalize();
    for (let j = 0; j < R; j++) {
      const a = (j / R) * Math.PI * 2, s = Math.sin(a), w = r * (0.9 + 0.06 * Math.cos(a * 2));
      pos.push(p.x + Math.cos(a) * w * 0.88, p.y + n.y * s * r, p.z + n.z * s * r);
      cc.copy(cg).lerp(cp, THREE.MathUtils.smoothstep(-s * Math.sign(n.y || 1), 0.15, 0.6)); col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, c = i * R + ((j + 1) % R), d = a + R, e = c + R; idx.push(a, c, d, c, e, d); }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); body.setIndex(idx); body.computeVertexNormals();
  b.add(body, null, { mat: M.stone });
  const ball = (r, s, at, c, rot = [0, 0, 0], seg = 20) => b.add(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.65)), c, { pos: at, scale: s, rot, mat: M.stone });
  ball(0.17, [0.95, 0.85, 1.0], [0, 1.07, 0.86], g);                                  // melon
  ball(0.085, [0.92, 0.5, 2.1], [0, 0.965, 1.13], g, [0.2, 0, 0]);                     // upper beak
  ball(0.075, [0.88, 0.42, 2.0], [0, 0.885, 1.06], pale, [0.5, 0, 0]);                 // lower jaw, open for the spout
  const fin = (pts, th) => {
    const s = new THREE.Shape(); s.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i += 2) s.quadraticCurveTo(...pts[i], ...pts[i + 1]);
    const e = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 8 }); e.translate(0, 0, -th / 2); return e;
  };
  // swept-back dorsal fin, two flippers, horizontal flukes
  b.add(fin([[0.2, 0], [0.06, 0.2], [-0.24, 0.36], [-0.12, 0.16], [-0.16, -0.02], [0.02, -0.06], [0.2, 0]], 0.03), g, { pos: [0, 1.44, 0.02], rot: [0, -Math.PI / 2, 0], mat: M.stone });
  for (const s of [-1, 1]) {
    b.add(fin([[0.1, 0.02], [0.04, -0.2], [-0.16, -0.46], [-0.14, -0.2], [-0.1, 0.02], [0, 0.05], [0.1, 0.02]], 0.03), g, { pos: [s * 0.24, 1.0, 0.5], rot: [0.15, -Math.PI / 2, s * 0.85], order: 'ZYX', mat: M.stone });
    b.add(fin([[0, -0.07], [0.2, -0.06], [0.48, -0.26], [0.36, 0.02], [0.12, 0.1], [0.04, 0.1], [0, 0.07]], 0.035), g, { pos: [0, 0.34, -1.0], rot: [Math.PI / 2 - 0.35, 0, s > 0 ? 0 : Math.PI], scale: [1, s, 1], order: 'XYZ', mat: M.stone });
    b.add(new THREE.SphereGeometry(0.03, 14, 10), 0x1f2a33, { pos: [s * 0.185, 1.08, 0.8], mat: M.glazed });
    b.add(new THREE.TorusGeometry(0.038, 0.01, 6, 18), pale, { pos: [s * 0.182, 1.08, 0.8], rot: [0, Math.PI / 2, 0], mat: M.stone });
  }
  // the burst of foam that carries it
  b.add(lathe([[0, 0], [0.46, 0], [0.42, 0.07], [0.3, 0.12], [0, 0.14]], 32), pale, { pos: [0, 0, -0.1], mat: M.stone });
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, q = Math.sqrt(i / 22), h = 0.42 * (1 - q), r = 0.075 + 0.05 * (((i * 53) % 7) / 7) + 0.03 * (1 - q);
    ball(r, [1, 0.9, 1], [Math.cos(a) * q * 0.4, 0.06 + h, Math.sin(a) * q * 0.4 - 0.13], pale, [0, 0, 0], 11);
  }
  b.add(new THREE.CylinderGeometry(0.1, 0.2, 0.75, 16), pale, { pos: [0, 0.42, -0.22], rot: [-0.25, 0, 0], mat: M.stone });   // support hidden behind the wave
}

function lantern(b) {
  b.add(new RoundedBoxGeometry(0.5, 0.08, 0.5, 2, 0.02), 0x2b2d31, { pos: [0, 0.04, 0], mat: M.iron });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.bar([x * 0.2, 0.08, z * 0.2], [x * 0.17, 0.72, z * 0.17], 0.02, 0x2b2d31, { mat: M.iron });
  b.add(new THREE.CylinderGeometry(0.05, 0.34, 0.24, 4), 0x2b2d31, { pos: [0, 0.83, 0], rot: [0, Math.PI / 4, 0], mat: M.iron });
  b.add(new THREE.TorusGeometry(0.08, 0.018, 8, 20), 0x2b2d31, { pos: [0, 1.02, 0], mat: M.iron });
  b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 18), 0xf6efdc, { pos: [0, 0.24, 0], mat: M.paint });
}

function wateringCan(b) {
  const z = 0xf4d03f, d = 0xd9b22e;
  b.add(lathe([[0, 0], [0.34, 0], [0.36, 0.03], [0.34, 0.07], [0.31, 0.6], [0.33, 0.63], [0.31, 0.66], [0.2, 0.72], [0, 0.72]], 36), z, { mat: M.iron });
  b.add(new THREE.TorusGeometry(0.325, 0.018, 8, 40), d, { pos: [0, 0.34, 0], rot: [Math.PI / 2, 0, 0], mat: M.iron });
  b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.015, 24), 0x2a2620, { pos: [0.06, 0.725, 0], mat: M.paint });
  b.bar([0.28, 0.16, 0], [0.86, 0.78, 0], 0.062, z, { mat: M.iron, r2: 0.036, seg: 16 });
  b.add(new THREE.CylinderGeometry(0.14, 0.05, 0.12, 24), d, { pos: [0.91, 0.83, 0], rot: [0, 0, -0.75], mat: M.iron });
  b.add(new THREE.SphereGeometry(0.139, 20, 6, 0, Math.PI * 2, 0, 0.9), 0xbf9a22, { pos: [0.89, 0.81, 0], rot: [0, 0, -0.75], mat: M.iron });
  b.tube([[-0.3, 0.12, 0], [-0.56, 0.3, 0], [-0.54, 0.64, 0], [-0.26, 0.6, 0]], 0.03, d, { mat: M.iron });
  b.tube([[-0.14, 0.7, 0], [-0.06, 1.0, 0], [0.2, 1.0, 0], [0.26, 0.69, 0]], 0.026, d, { mat: M.iron });
}

// ---------------------------------------------------------------- placement

const POT_X = [-2.7, -1.62, -0.55, 0.55, 1.62, 2.6];
export const FLOWER_POTS = POT_X.map((x, i) => ({ x, y: LOW.h, z: (LOW.z0 + LOW.z1) / 2 + 0.03, h: [0.62, 0.5, 0.68, 0.54, 0.64, 0.5][i], r: [0.36, 0.32, 0.38, 0.33, 0.36, 0.31][i] }));
export const TABLE = { x: 8.5, z: 3.4 };
export const TREE_POT = { x: 11.3, z: -6.9 };

const LIST = [
  { name: 'table', make: table, x: TABLE.x, z: TABLE.z, rot: 0.2, region: 0, sound: 'iron', foot: 0.12, coll: 'table', weight: 0.8 },
  { name: 'chairA', make: chair, x: 6.6, z: 2.5, rot: 1.12, region: 0, sound: 'iron', coll: 'chair', weight: 0.8 },
  { name: 'chairB', make: chair, x: 9.75, z: 5.1, rot: 3.75, region: 0, sound: 'iron', coll: 'chair', weight: 0.8 },
  { name: 'amphoraA', make: (b) => amphora(b, 2.3), x: -11.6, z: 3.2, rot: 0.5, region: 0, sound: 'clay', foot: 0.3, coll: [0.62, 2.3] },
  { name: 'amphoraB', make: (b) => amphora(b, 1.65, 0xd07a4c), x: -10.2, z: 2.2, rot: 2.1, region: 0, sound: 'clay', foot: 0.22, coll: [0.5, 1.65] },
  { name: 'urnA', make: (b) => urn(b, 1.25, 0xbd5c37), x: -11.5, z: 5.2, rot: 0, region: 0, sound: 'clay', foot: 0.36, coll: [0.6, 1.25] },
  { name: 'urnB', make: (b) => urn(b, 0.95, 0xd88a5c), x: 10.9, z: 8.0, rot: 0, region: 0, sound: 'clay', foot: 0.28, coll: [0.48, 0.95] },
  { name: 'amphoraC', make: (b) => amphora(b, 1.9, 0xc26a42), x: 11.8, z: 6.9, rot: 1.2, region: 0, sound: 'clay', foot: 0.26, coll: [0.56, 1.9] },
  // close to where most people start, so the first thing pops clean within seconds
  { name: 'can', make: wateringCan, x: 2.7, z: 4.3, rot: 2.5, region: 0, sound: 'iron', foot: 0.28, coll: [0.4, 0.8] },
  { name: 'treePot', make: (b) => pot(b, 1.25, 0.85, 0xc8643c, 0xf4f1e6), x: TREE_POT.x, z: TREE_POT.z, rot: 0, region: 0, sound: 'clay', foot: 0.55, coll: [0.9, 1.25] },
  { name: 'doormat', make: mat, x: 6.2, z: -3.35, rot: 0.06, region: 0, sound: 'mat', coll: 'mat', weight: 0.7 },
  { name: 'lantern', make: lantern, x: 10.1, z: -5.0, rot: 0.3, region: 0, sound: 'iron', foot: 0.2, coll: [0.3, 1.0], weight: 0.7 },
  { name: 'column', make: column, x: POOL.x, y: POOL.floorY, z: POOL.z, rot: 0, region: 1, sound: 'stone', coll: 'column' },
  { name: 'dolphin', make: dolphin, x: POOL.x, y: POOL.floorY + 1.82, z: POOL.z, rot: 1.2, region: 1, sound: 'stone', coll: 'dolphin', weight: 1.2 },
  ...FLOWER_POTS.map((p, i) => ({ name: `pot${i}`, make: (b) => pot(b, p.h, p.r, [0xc8643c, 0x2a6fd0, 0xd07a4c, 0xc8643c, 0xf1e9d6, 0xbd5c37][i], [null, 'glazed', 0xf4f1e6, 0x1f4fa8, 'glazed', null][i]), x: p.x, y: p.y, z: p.z, rot: i, region: 2, sound: 'clay', coll: [p.r * 1.05, p.h] })),
];

/** Furniture, jars and the fountain figure. Each has its own bone so it can wobble and bounce. */
export class Props {
  constructor(scene, yard) {
    this.vol = new DirtVolumes();
    this.mat = createPropMaterial(this.vol);
    this.items = [];
    this.byName = {};
    const parts = [];
    for (const d of LIST) {
      const b = new Builder({ region: d.region, mats: true });
      d.make(b);
      const geo = b.build();
      const y = d.y ?? (d.name === 'doormat' ? groundY(d.x, d.z) + 0.005 : groundY(d.x, d.z));
      const mesh = new THREE.Bone();      // the part's own frame; all props are drawn together below
      mesh.position.set(d.x, y, d.z); mesh.rotation.y = d.rot;
      mesh.updateMatrixWorld(true);
      const dirt = this.vol.add(geo, mesh.matrixWorld, { name: d.name, region: d.region, weight: d.weight ?? 1 });
      const it = { name: d.name, mesh, dirt, region: d.region, sound: d.sound, home: mesh.position.clone(), rot: d.rot, tx: 0, tz: 0, vx: 0, vz: 0, pop: 1, popT: -1, heavy: d.name === 'column' || d.name === 'doormat' };
      parts.push([mesh, geo]);
      this.items.push(it); this.byName[d.name] = it;
      scene.add(mesh);
      if (d.foot) yard.footprints.push([d.x, d.z, d.foot]);
      this._collide(yard, d, mesh, it);
    }
    this.mesh = rigid(parts, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
  }

  _collide(yard, d, mesh, it) {
    const add = (g) => { g.applyMatrix4(mesh.matrixWorld); const c = yard.collider(g, d.sound); c.userData.item = it; };
    if (Array.isArray(d.coll)) { const [r, h] = d.coll; const g = new THREE.CylinderGeometry(r, r * 0.75, h, 14); g.translate(0, h / 2, 0); add(g); return; }
    if (d.coll === 'table') {
      const g = new THREE.CylinderGeometry(1.26, 1.26, 0.12, 24); g.translate(0, 1.5, 0); add(g);
      const p = new THREE.CylinderGeometry(0.1, 0.1, 1.4, 8); p.translate(0, 0.75, 0); add(p);
    } else if (d.coll === 'chair') {
      const g = new THREE.CylinderGeometry(0.52, 0.52, 0.16, 18); g.translate(0, 0.97, 0); add(g);
      const p = new THREE.BoxGeometry(0.8, 0.9, 0.08); p.translate(0, 1.6, -0.5); add(p);
    } else if (d.coll === 'mat') {
      const g = new THREE.BoxGeometry(2.5, 0.12, 1.35); g.translate(0, 0.06, 0); add(g);
    } else if (d.coll === 'column') {
      const g = new THREE.CylinderGeometry(0.42, 0.5, 1.6, 14); g.translate(0, 0.8, 0); add(g);
      const p = new THREE.CylinderGeometry(1.06, 0.5, 0.34, 18); p.translate(0, 1.78, 0); add(p);
    } else if (d.coll === 'dolphin') {
      const g = new THREE.SphereGeometry(0.5, 14, 10); g.scale(0.7, 1, 1.15); g.translate(0, 0.98, 0.25); add(g);
      const p = new THREE.SphereGeometry(0.36, 10, 8); p.translate(0, 0.4, -0.25); add(p);
    }
  }

  fill(rnd) { this.vol.fill(rnd); for (const i of this.items) { i.tx = i.tz = i.vx = i.vz = 0; i.popT = -1; i.mesh.scale.setScalar(1); i.mesh.rotation.set(0, i.rot, 0); i.mesh.position.copy(i.home); } }

  /**
   * Push things near the water: around the spot (p) and along the last stretch of the jet itself, so a chair rattles
   * when the fan rakes through its open frame. Returns the items the jet passes through.
   */
  shove(p, from, dir, power, dt, through = []) {
    through.length = 0;
    const len = from.distanceTo(p);
    for (const it of this.items) {
      const c = it.dirt.center, r = it.dirt.radius;
      const dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z;
      const t = Math.min(len, Math.max(0, (c.x - from.x) * dir.x + (c.y - from.y) * dir.y + (c.z - from.z) * dir.z));
      const ex = from.x + dir.x * t - c.x, ey = from.y + dir.y * t - c.y, ez = from.z + dir.z * t - c.z, e = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (e < r * 0.55 && t < len - 0.1) through.push(it);
      if (it.heavy) continue;
      const k = Math.max(1 - Math.sqrt(dx * dx + dz * dz + dy * dy * 0.5) / (r + 0.5), 1 - e / (r * 0.8)) * power * dt;
      if (k <= 0) continue;
      const j = 0.6 + 1.3 * Math.random();
      it.vx += dir.z * k * 15 * j + (Math.random() - 0.5) * k * 30; it.vz += -dir.x * k * 15 * j + (Math.random() - 0.5) * k * 30;
    }
    return through;
  }

  bounce(it) { it.popT = 0; }

  update(dt) {
    for (const it of this.items) {
      const moving = Math.abs(it.tx) + Math.abs(it.tz) + Math.abs(it.vx) + Math.abs(it.vz) > 1e-4;
      if (moving) {
        it.vx += (-it.tx * 210 - it.vx * 7) * dt; it.vz += (-it.tz * 210 - it.vz * 7) * dt;
        it.tx += it.vx * dt; it.tz += it.vz * dt;
        const m = 0.11; it.tx = THREE.MathUtils.clamp(it.tx, -m, m); it.tz = THREE.MathUtils.clamp(it.tz, -m, m);
      }
      let sy = 1, hop = 0;
      if (it.popT >= 0) {
        it.popT += dt;
        const t = it.popT, e = Math.exp(-t * 5.2);
        sy = 1 - 0.3 * e * Math.cos(t * 19);
        hop = Math.max(0, Math.sin(Math.min(1, t / 0.34) * Math.PI)) * 0.34 * (t < 0.34 ? 1 : 0);
        if (t > 1.3) it.popT = -1;
      }
      if (moving || it.popT >= 0 || it.mesh.scale.y !== 1) {
        it.mesh.rotation.set(it.tx, it.rot, it.tz, 'XYZ');
        it.mesh.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
        it.mesh.position.set(it.home.x, it.home.y + hop, it.home.z);
      }
    }
  }
}
