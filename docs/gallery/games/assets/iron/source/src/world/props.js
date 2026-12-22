// Sewing things. Each maker returns a Group standing at y = 0 around its own origin.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../config.js';
import { Builder } from '../core/geo.js';
import { Rand } from '../core/rand.js';

const cyl = (a, b, h, n = 32) => new THREE.CylinderGeometry(a, b, h, n);
const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function group(mats, parts) {
  const g = new THREE.Group();
  for (const [b, m] of parts) {
    if (b.empty) continue;
    const o = new THREE.Mesh(b.build(), mats[m]);
    o.castShadow = true; o.receiveShadow = true;
    g.add(o);
  }
  return g;
}

function spool(mats, color, { h = 1.1, r = 0.5, lying = false } = {}) {
  const b = new Builder();
  const w = 0xc79a66;
  const o = lying ? { rot: [Math.PI / 2, 0, 0], pos: [0, r + 0.1, 0] } : { pos: [0, 0, 0] };
  const part = (geo, c, y, pattern) => { geo.translate(0, y, 0); b.add(geo, c, { ...o, pattern }); };
  const flange = (s) => lathe([[0, 0], [r + 0.06, 0], [r + 0.12, 0.05], [r + 0.12, 0.12], [r + 0.04, 0.18], [0.2, 0.2], [0.2, 0.215], [0, 0.215]].map(([x, y]) => [x, y * s]));
  part(flange(1), w, 0, 4);
  part(flange(1), w, h - 0.2, 4);
  // wound thread bulges in the middle
  const prof = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push([r * (0.86 + 0.14 * Math.sin(t * Math.PI)), 0.19 + t * (h - 0.4)]); }
  part(lathe(prof), color, 0, lying ? 5 : 2);
  part(cyl(0.12, 0.12, 0.02, 20), 0x4a3422, h + 0.018, 0);
  part(new THREE.TorusGeometry(0.135, 0.022, 8, 24).rotateX(Math.PI / 2), 0xa97c4c, h + 0.018, 4);
  part(new THREE.TorusGeometry(r * 0.72, 0.012, 6, 40).rotateX(Math.PI / 2), 0x9a6f42, h + 0.012, 4);
  if (lying) { // a loose end wandering off over the table
    const c = new THREE.CatmullRomCurve3([V(r * 0.9, r + 0.1, h * 0.45), V(r * 1.15, 0.3, h * 0.5), V(r * 1.5, 0.04, h * 0.7), V(r * 2.3, 0.035, h * 0.3), V(r * 3.1, 0.035, h * 0.9), V(r * 3.6, 0.035, h * 0.5)]);
    b.add(new THREE.TubeGeometry(c, 40, 0.028, 6), color, {});
  }
  return group(mats, [[b, 'matte']]);
}

function pincushion(mats, r) {
  const b = new Builder(), m = new Builder();
  const n = 8;
  const g = new THREE.SphereGeometry(1.15, 96, 26, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x), rad = Math.hypot(x, z);
    const pinch = 1 - 0.085 * Math.pow(Math.abs(Math.cos(a * n / 2)), 14) * Math.min(1, rad / 0.5);
    const dip = Math.exp(-((rad / 0.3) ** 2)) * 0.22;
    p.setXYZ(i, x * pinch, (y * 0.66 + 0.36) * (0.9 + 0.1 * pinch) - dip, z * pinch);
  }
  g.computeVertexNormals();
  b.add(g, COLORS.rose, { pattern: 3 });
  // felt star leaf and a button on top
  const s = new THREE.Shape();
  for (let i = 0; i <= 80; i++) { const a = (i / 80) * Math.PI * 2; const q = 0.2 + 0.52 * Math.pow(Math.abs(Math.cos(a * 2.5)), 1.3); const x = Math.cos(a) * q, y = Math.sin(a) * q; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  const leaf = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 4 });
  leaf.rotateX(-Math.PI / 2);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) { const rr = Math.hypot(lp.getX(i), lp.getZ(i)); lp.setY(i, lp.getY(i) + 1.0 + Math.sin(Math.min(1, rr / 0.5) * Math.PI) * 0.07 - rr * rr * 0.16); }
  b.add(leaf, COLORS.moss, { pattern: 3, flat: true });
  b.add(new THREE.SphereGeometry(0.13, 16, 10), COLORS.mustard, { pos: [0, 1.03, 0], scale: [1, 0.6, 1] });
  // pins with round heads
  const heads = [COLORS.mustard, 0xf6efdd, COLORS.indigo, 0x8fc9b5, COLORS.mustard, COLORS.fox, 0xf6efdd];
  heads.forEach((c, i) => {
    const a = (i / heads.length) * Math.PI * 2 + r.float(-0.3, 0.3), t = r.float(0.45, 0.95);
    const dir = V(Math.cos(a) * t, 1, Math.sin(a) * t).normalize();
    const base = V(Math.cos(a) * 0.75 * t, 0.86 - t * t * 0.2, Math.sin(a) * 0.75 * t);
    const tip = base.clone().addScaledVector(dir, 0.55);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
    const mm = new THREE.Matrix4().compose(base.clone().lerp(tip, 0.5), q, V(1, 1, 1));
    m.add(cyl(0.014, 0.014, 0.56, 6), 0xe6e8ea, { matrix: mm });
    b.add(new THREE.SphereGeometry(0.085, 16, 12), c, { pos: tip.toArray() });
  });
  return group(mats, [[b, 'matte'], [m, 'metal']]);
}

function thimble(mats) {
  const m = new Builder();
  m.add(lathe([[0.4, 0], [0.43, 0.03], [0.43, 0.09], [0.39, 0.12], [0.36, 0.5], [0.32, 0.66], [0.24, 0.74], [0.0, 0.77]]), 0xcfc3a4, {});
  for (let k = 0; k < 4; k++) for (let i = 0; i < 18; i++) { const a = ((i + (k % 2) / 2) / 18) * Math.PI * 2, y = 0.26 + k * 0.1, q = 0.385 - y * 0.05; m.add(new THREE.SphereGeometry(0.026, 6, 5), 0x8d8468, { pos: [Math.cos(a) * q, y, Math.sin(a) * q] }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.add(new THREE.SphereGeometry(0.026, 6, 5), 0x8d8468, { pos: [Math.cos(a) * 0.16, 0.755, Math.sin(a) * 0.16] }); }
  return group(mats, [[m, 'metal']]);
}

function scissors(mats) {
  const m = new Builder(), e = new Builder();
  const blade = (s) => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.25, -0.13); sh.lineTo(0.2, -0.15); sh.quadraticCurveTo(1.2, -0.12, 1.95, 0.0); sh.quadraticCurveTo(1.2, 0.09, 0.2, 0.12); sh.lineTo(-0.25, 0.12); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 });
    g.rotateX(-Math.PI / 2);
    return m.add(g, 0xd9dde0, { pos: [0, s > 0 ? 0.16 : 0.09, 0], rot: [0, s * 0.17, 0] });
  };
  blade(1); blade(-1);
  for (const s of [1, -1]) {
    const c = new THREE.CatmullRomCurve3([V(-0.2, 0.13, -s * 0.03), V(-0.6, 0.13, s * 0.12), V(-1.0, 0.13, s * 0.22)]);
    e.add(new THREE.TubeGeometry(c, 12, 0.085, 10), COLORS.indigo, {});
    const ring = new THREE.TorusGeometry(0.36, 0.09, 14, 40);
    ring.scale(1.18, 0.92, 1);
    e.add(ring, COLORS.indigo, { pos: [-1.42, 0.12, s * 0.4], rot: [Math.PI / 2, 0, s * 0.25] });
  }
  m.add(cyl(0.085, 0.085, 0.08, 20), 0xc9a24a, { pos: [0, 0.24, 0] });
  m.add(new THREE.BoxGeometry(0.12, 0.02, 0.025), 0x7a6430, { pos: [0, 0.285, 0], rot: [0, 0.6, 0] });
  return group(mats, [[m, 'metal'], [e, 'enamel']]);
}

function button(b, color, x, y, z, r, tilt = [0, 0, 0], holes = 4) {
  const g = lathe([[0, 0], [r * 0.9, 0], [r, 0.03], [r, 0.07], [r * 0.92, 0.105], [r * 0.78, 0.1], [r * 0.7, 0.065], [0, 0.06]], 30);
  const M = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt)), V(1, 1, 1));
  b.add(g, color, { matrix: M });
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2 + 0.785, q = r * 0.27;
    b.add(cyl(r * 0.12, r * 0.12, 0.012, 10), 0x4a3f38, { pos: [Math.cos(a) * q, 0.066, Math.sin(a) * q], matrix: M });
  }
}

function buttonDish(mats, r) {
  const e = new Builder(), b = new Builder();
  e.add(lathe([[0, 0.05], [0.7, 0.05], [0.74, 0], [0.8, 0], [0.84, 0.06], [1.2, 0.2], [1.5, 0.36], [1.53, 0.4], [1.5, 0.43], [1.18, 0.29], [0.84, 0.15], [0.7, 0.12], [0, 0.12]], 56), 0xf6efdd, {});
  e.add(new THREE.TorusGeometry(1.5, 0.035, 8, 64), COLORS.indigo, { pos: [0, 0.405, 0], rot: [Math.PI / 2, 0, 0] });
  const cols = [COLORS.rose, COLORS.mustard, COLORS.indigo, 0x8fc9b5, COLORS.fox, 0xf1e2c4, COLORS.moss, 0xa9774a];
  const spots = [[0, 0], [0.55, 0.1], [-0.5, 0.2], [0.1, 0.58], [0.15, -0.55], [-0.42, -0.4], [0.62, -0.42], [0.65, 0.6], [-0.5, 0.72], [0.0, 0.2], [-0.15, -0.15]];
  spots.forEach(([x, z], i) => button(b, cols[(i + r.int(0, 2)) % cols.length], x, 0.14 + (i > 8 ? 0.12 : 0) + Math.hypot(x, z) * 0.08, z, r.float(0.22, 0.33), [r.float(-0.12, 0.12), r.float(0, 3), r.float(-0.12, 0.12)], i % 3 ? 4 : 2));
  return group(mats, [[e, 'enamel'], [b, 'enamel']]);
}

function looseButtons(mats, r) {
  const b = new Builder();
  const cols = [COLORS.mustard, COLORS.rose, 0x8fc9b5];
  cols.forEach((c, i) => button(b, c, (i - 1) * 0.72 + r.float(-0.1, 0.1), 0.0, r.float(-0.35, 0.35), r.float(0.24, 0.36), [0, r.float(0, 3), 0], i % 2 ? 2 : 4));
  return group(mats, [[b, 'enamel']]);
}

function hoop(mats, motif = 0) {
  const b = new Builder();
  b.add(new THREE.TorusGeometry(1.9, 0.11, 12, 80), 0xc79a66, { pos: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.4], pattern: 4 });
  b.add(new THREE.TorusGeometry(1.74, 0.08, 12, 80), 0xb0834f, { pos: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.4], pattern: 4 });
  b.add(cyl(1.72, 1.72, 0.05, 64), 0xefe6d4, { pos: [0, 0.13, 0], pattern: 3 });
  // one stitched flower
  const petal = (a, d, c, s) => b.add(new THREE.SphereGeometry(0.3, 16, 10), c, { pos: [Math.cos(a) * d, 0.17, Math.sin(a) * d], scale: [s, 0.16, s * 0.62], rot: [0, -a, 0], pattern: 3 });
  if (motif === 0) {
    for (let i = 0; i < 6; i++) petal((i / 6) * Math.PI * 2, 0.46, COLORS.rose, 1.1);
    b.add(new THREE.SphereGeometry(0.22, 16, 10), COLORS.mustard, { pos: [0, 0.19, 0], scale: [1, 0.3, 1], pattern: 3 });
    for (const a of [0.9, 2.2, 3.9, 5.3]) petal(a, 1.05, COLORS.moss, 0.95);
  } else if (motif === 1) { // a wreath of leaves and berries
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; petal(a, 1.0 + (i % 2) * 0.2, i % 3 ? COLORS.moss : 0x476d3c, 0.8); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2; b.add(new THREE.SphereGeometry(0.09, 10, 8), COLORS.rose, { pos: [Math.cos(a) * 0.78, 0.2, Math.sin(a) * 0.78], scale: [1, 0.6, 1] }); }
  } else { // sun over two waves
    for (let i = 0; i < 12; i++) petal((i / 12) * Math.PI * 2, 0.62, COLORS.mustard, 0.62);
    b.add(new THREE.SphereGeometry(0.42, 20, 12), COLORS.fox, { pos: [0, 0.18, 0], scale: [1, 0.2, 1], pattern: 3 });
    for (const z of [0.95, 1.22]) { const pts = Array.from({ length: 11 }, (_, i) => V((i - 5) * 0.2, 0.18, z + (i % 2 ? 0.08 : -0.08))); b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.045, 6), COLORS.indigo, {}); }
  }
  const m = new Builder();
  m.add(cyl(0.06, 0.06, 0.5, 12), 0xc9a24a, { pos: [0, 0.2, -2.12], rot: [0, 0, Math.PI / 2] });
  m.add(cyl(0.13, 0.13, 0.16, 16), 0xc9a24a, { pos: [0.3, 0.2, -2.12], rot: [0, 0, Math.PI / 2] });
  return group(mats, [[b, 'matte'], [m, 'metal']]);
}

/** Tape measure: one ribbon standing on edge, wound up, its end running out flat-ish over the table. */
function tape(mats) {
  const pts = [], turns = 4.6, n = 190;
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2, r = 0.34 + t * 0.5; pts.push(V(Math.cos(a) * r, 0, Math.sin(a) * r)); }
  const e = pts[n], d = e.clone().sub(pts[n - 1]).normalize();
  for (let i = 1; i <= 60; i++) { const t = i / 60; pts.push(V(e.x + d.x * t * 3.2 + Math.sin(t * 4.2) * 0.5, 0, e.z + d.z * t * 3.2 + Math.cos(t * 4.2) * 0.5 - 0.5)); }
  const b = new Builder();
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], l = p.distanceTo(q), k = Math.max(0, (i - n) / 60); // k: lies down toward the end
    const rot = [k * 1.25, -Math.atan2(q.z - p.z, q.x - p.x), 0];
    b.add(new THREE.BoxGeometry(l * 1.12, 0.44, 0.022), 0xf0cf62, { pos: [(p.x + q.x) / 2, 0.22 - k * 0.13, (p.z + q.z) / 2], rot, order: 'YXZ' });
    if (Math.floor(s / 0.17) !== Math.floor((s + l) / 0.17)) { const big = Math.floor((s + l) / 0.17) % 5 === 0; b.add(new THREE.BoxGeometry(0.022, big ? 0.45 : 0.2, 0.03), big ? COLORS.rose : COLORS.ink, { pos: [(p.x + q.x) / 2, (big ? 0.22 : 0.34) - k * 0.13, (p.z + q.z) / 2], rot, order: 'YXZ' }); }
    s += l;
  }
  const last = pts[pts.length - 1];
  b.add(new THREE.BoxGeometry(0.16, 0.46, 0.04), 0xc9a24a, { pos: [last.x, 0.1, last.z], rot: [1.25, 0, 0] });
  return group(mats, [[b, 'matte']]);
}

function foldedCloth(mats, r) {
  const b = new Builder();
  const cols = [COLORS.indigo, 0xd9797b, 0x8fc9b5, COLORS.moss, COLORS.mustard, COLORS.rose, 0x9db4cf];
  const prints = [3, 6, 7, 8, 9];
  const o = r.int(0, 6), q = r.int(0, 4);
  for (let i = 0; i < 4; i++) {
    const c = cols[(o + i * 2) % cols.length], pattern = prints[(q + i) % prints.length];
    const w = 3.4 - i * 0.12 + r.float(-0.1, 0.1), d = 2.4 + r.float(-0.12, 0.12), tw = r.float(-0.05, 0.05), x = r.float(-0.07, 0.07), z = r.float(-0.07, 0.07);
    for (let k = 0; k < 2; k++) b.add(new RoundedBoxGeometry(w, 0.175, d, 3, 0.085), c, { pos: [x, 0.09 + (i * 2 + k) * 0.165, z], rot: [0, tw, 0], pattern });
    // the fold itself, along one long side
    b.add(new THREE.CylinderGeometry(0.168, 0.168, w - 0.16, 16, 1, false, 0, Math.PI), c, { pos: [x, 0.172 + i * 0.33, z + d / 2 - 0.09], rot: [0, 0, Math.PI / 2], order: 'ZYX', pattern });
  }
  return group(mats, [[b, 'matte']]);
}

/** Skeins of embroidery floss with their paper bands. */
function skeins(mats, colors) {
  const b = new Builder();
  colors.forEach((c, i) => {
    const x = (i - (colors.length - 1) / 2) * 0.78, tilt = [0.05, -0.08, 0.03, -0.04][i % 4];
    for (let k = 0; k < 13; k++) {
      const off = (k % 6) * 0.04, h = 0.06 + Math.floor(k / 6) * 0.075, L = 1.2 - off * 0.9 + (k % 3) * 0.03, W = 0.29 - off;
      const pts = [];
      for (let q = 0; q < 28; q++) { const a = (q / 28) * Math.PI * 2; const sx = Math.cos(a), sz = Math.sin(a); pts.push(V(sx * W * (1 - 0.35 * Math.exp(-((sz * L) ** 2) * 6)), h + 0.02 * Math.sin(a * 3 + k), sz * L)); }
      b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, 0.034, 5, true), c, { pos: [x, 0, 0], rot: [0, tilt, 0], pattern: 5 });
    }
    for (const z of [-0.55, 0.5]) b.add(new RoundedBoxGeometry(0.46, 0.25, z < 0 ? 0.4 : 0.26, 3, 0.08), z < 0 ? 0xf6efdd : 0x3b3330, { pos: [x + z * tilt, 0.135, z], rot: [0, tilt, 0] });
    for (const q of [-0.1, 0, 0.1]) b.add(new THREE.BoxGeometry(q ? 0.2 : 0.28, 0.004, 0.03), q ? 0x3b3330 : 0xc9a24a, { pos: [x - 0.55 * tilt, 0.262, -0.55 + q], rot: [0, tilt, 0] });
  });
  return group(mats, [[b, 'matte']]);
}

function ruler(mats) {
  const b = new Builder();
  b.add(new RoundedBoxGeometry(6.4, 0.07, 0.62, 2, 0.02), 0xd8b27c, { pos: [0, 0.035, 0], pattern: 1 });
  for (let i = 0; i <= 60; i++) { const big = i % 10 === 0, mid = i % 5 === 0; b.add(new THREE.BoxGeometry(0.014, 0.004, big ? 0.26 : mid ? 0.19 : 0.12), COLORS.ink, { pos: [-3 + i * 0.1, 0.072, -0.31 + (big ? 0.13 : mid ? 0.095 : 0.06)] }); }
  b.add(cyl(0.07, 0.07, 0.004, 20), COLORS.ink, { pos: [3.07, 0.072, 0.1] });
  return group(mats, [[b, 'matte']]);
}

/** Tailor's chalk: worn little wedges. */
function chalk(mats) {
  const b = new Builder();
  [[0xf4f0e6, 0, 0, 0.3], [0xe79aa6, 0.75, 0.3, -0.7]].forEach(([c, x, z, a]) => {
    const sh = new THREE.Shape(); sh.moveTo(-0.36, -0.22); sh.quadraticCurveTo(0, -0.32, 0.36, -0.22); sh.quadraticCurveTo(0.26, 0.12, 0.05, 0.36); sh.quadraticCurveTo(0, 0.4, -0.05, 0.36); sh.quadraticCurveTo(-0.26, 0.12, -0.36, -0.22);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.03, bevelSegments: 3 }); g.rotateX(-Math.PI / 2);
    b.add(g, c, { pos: [x, 0.03, z], rot: [0, a, 0], pattern: 3 });
  });
  return group(mats, [[b, 'matte']]);
}

/** What the season left on the table: daisies, autumn leaves, felt snowflakes, cherry petals. */
function seasonal(mats, r, season) {
  const b = new Builder();
  const spots = [[-10.6, -7.4], [3.4, -7.0], [9.6, -7.3], [-11, 7.6], [-0.6, 7.2], [11.2, 7.3], [-9, -13], [4.2, -10.4], [9, 10.6], [-9.4, 10.2], [2.2, 14.2], [-4, 14.4]];
  const flat = (sh, d) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.rotateX(-Math.PI / 2); return g; };
  const bend = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getX(i) ** 2 + p.getZ(i) ** 2) * k); return g; };
  spots.forEach(([x0, z0], i) => {
    const x = x0 + r.float(-0.4, 0.4), z = z0 + r.float(-0.25, 0.25), a = r.float(0, 6.28);
    const at = (dx, dz) => [x + Math.cos(a) * dx + Math.sin(a) * dz, 0.02, z - Math.sin(a) * dx + Math.cos(a) * dz];
    if (season === 0) {
      if (i % 2) return;
      for (let k = 0; k < 9; k++) { const t = (k / 9) * Math.PI * 2; b.add(new THREE.SphereGeometry(0.15, 10, 6), 0xfbf6ea, { pos: [x + Math.cos(t) * 0.2, 0.05, z + Math.sin(t) * 0.2], scale: [1, 0.22, 0.5], rot: [0, -t, 0], pattern: 3 }); }
      b.add(new THREE.SphereGeometry(0.1, 12, 8), COLORS.mustard, { pos: [x, 0.07, z], scale: [1, 0.6, 1], pattern: 3 });
    } else if (season === 1) {
      const sh = new THREE.Shape(); // a toothed leaf
      sh.moveTo(-0.52, 0);
      for (let k = 1; k <= 14; k++) { const t = k / 14, w = Math.sin(t * Math.PI) ** 0.8 * 0.27 * (k % 2 ? 1.12 : 0.88); sh.lineTo(-0.52 + t * 1.04, w); }
      for (let k = 13; k >= 0; k--) { const t = k / 14, w = Math.sin(t * Math.PI) ** 0.8 * 0.27 * (k % 2 ? 1.12 : 0.88); sh.lineTo(-0.52 + t * 1.04, -w); }
      const c = [COLORS.fox, COLORS.mustard, 0xa8472c, 0xc98a2e][i % 4];
      b.add(bend(flat(sh, 0.02), 0.28), c, { pos: [x, 0.02, z], rot: [0, a, 0], pattern: 3 });
      b.add(bend(new THREE.BoxGeometry(1.3, 0.02, 0.028, 10, 1, 1), 0.28), 0x7b4a26, { pos: at(-0.1, 0).map((v, q) => (q === 1 ? 0.045 : v)), rot: [0, a, 0] });
    } else if (season === 2) {
      for (let k = 0; k < 3; k++) b.add(new RoundedBoxGeometry(0.95, 0.04, 0.075, 2, 0.02), 0xf7f4ee, { pos: [x, 0.03, z], rot: [0, a + (k * Math.PI) / 3, 0], pattern: 3 });
      for (let k = 0; k < 6; k++) { const t = a + (k * Math.PI) / 3; for (const s of [-1, 1]) b.add(new RoundedBoxGeometry(0.22, 0.04, 0.06, 2, 0.02), 0xf7f4ee, { pos: [x + Math.cos(t) * 0.32 + Math.cos(t + s * 1.05) * 0.1, 0.03, z - Math.sin(t) * 0.32 - Math.sin(t + s * 1.05) * 0.1], rot: [0, t + s * 1.05, 0], pattern: 3 }); }
    } else {
      for (let k = 0; k < 4; k++) { const t = r.float(0, 6.28), q = r.float(0.1, 0.8); const sh = new THREE.Shape(); sh.moveTo(0, -0.17); sh.bezierCurveTo(0.2, -0.08, 0.16, 0.16, 0.035, 0.17); sh.lineTo(0, 0.12); sh.lineTo(-0.035, 0.17); sh.bezierCurveTo(-0.16, 0.16, -0.2, -0.08, 0, -0.17); b.add(bend(flat(sh, 0.012), 1.4), k % 2 ? 0xf3b7c4 : 0xf9d5dc, { pos: [x + Math.cos(t) * q, 0.015, z + Math.sin(t) * q], rot: [0, r.float(0, 6.28), 0], pattern: 3 }); }
    }
  });
  return group(mats, [[b, 'matte']]);
}

/** Snipped thread ends scattered over the table, off the cloth. */
function snips(mats, r) {
  const b = new Builder();
  const cols = [COLORS.rose, COLORS.indigo, COLORS.fox, COLORS.moss, COLORS.mustard];
  for (let i = 0; i < 26; i++) {
    const x = r.float(-12, 12), z = (r.chance(0.5) ? -1 : 1) * r.float(6.7, 17), l = r.float(0.3, 0.9), a = r.float(0, 6.28), k = r.float(-0.8, 0.8);
    const pts = [0, 1, 2, 3].map((q) => { const t = q / 3 - 0.5, e = a + k * t * 2.4; return V(x + Math.cos(e) * t * l, 0.022, z + Math.sin(e) * t * l); });
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.02, 5), cols[i % cols.length], {});
  }
  return group(mats, [[b, 'matte']]);
}

function needle(mats, color) {
  const m = new Builder(), b = new Builder();
  m.add(cyl(0.012, 0.035, 1.7, 8), 0xe6e8ea, { pos: [0, 0.05, 0], rot: [0, 0, Math.PI / 2] });
  const c = new THREE.CatmullRomCurve3([V(0.82, 0.05, 0), V(1.2, 0.04, 0.35), V(1.9, 0.04, 0.1), V(2.3, 0.04, -0.5), V(1.8, 0.04, -0.85), V(1.35, 0.05, -0.45), V(1.9, 0.04, 0.35), V(3.0, 0.04, 0.5)]);
  b.add(new THREE.TubeGeometry(c, 70, 0.032, 6), color, {});
  return group(mats, [[m, 'metal'], [b, 'matte']]);
}

/** Crocheted round mat where the iron rests: rings of little clusters, a scalloped edge. */
export function restMat(mats) {
  const b = new Builder();
  b.add(cyl(2.1, 2.1, 0.05, 48), 0xd9cbb0, { pos: [0, 0.025, 0], pattern: 3 });
  const ring = (n, rad, len, wid, color, lift = 0.07, skew = 0.22) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.add(new THREE.SphereGeometry(1, 7, 5), color, { pos: [Math.cos(a) * rad, lift, Math.sin(a) * rad], scale: [len, 0.06, wid], rot: [0, -a + skew, 0], pattern: 3 });
    }
  };
  const cream = 0xf1e6cf;
  b.add(new THREE.TorusGeometry(0.13, 0.06, 8, 18), cream, { pos: [0, 0.07, 0], rot: [Math.PI / 2, 0, 0], pattern: 3 });
  ring(10, 0.34, 0.15, 0.1, cream); ring(16, 0.62, 0.16, 0.115, COLORS.rose); ring(22, 0.9, 0.16, 0.12, cream); ring(28, 1.18, 0.16, 0.125, cream);
  ring(34, 1.46, 0.16, 0.13, COLORS.enamel); ring(40, 1.74, 0.16, 0.13, cream); ring(46, 2.0, 0.15, 0.13, cream);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (let k = -2; k <= 2; k++) { const t = a + k * 0.062, q = 2.22 + 0.15 * Math.cos((k / 2) * 1.35); b.add(new THREE.SphereGeometry(1, 6, 5), COLORS.rose, { pos: [Math.cos(t) * q, 0.07, Math.sin(t) * q], scale: [0.15, 0.06, 0.075], rot: [0, -a - k * 0.3, 0], pattern: 3 }); }
  }
  return group(mats, [[b, 'matte']]);
}

export const REST = { x: 5.6, z: -8.0, heading: 2.85 };

export function PROPS(root, mats, round) {
  const r = new Rand(round * 977 + 5);
  const put = (g, x, z, rot = 0, s = 1) => { g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(s); g.userData.s = s; root.add(g); };
  put(restMat(mats), REST.x, REST.z - 0.15, 0.2, 0.88);
  root.children[0].userData.fixed = true; // the iron may be standing on it
  // near the cloth, peeking into a wide screen
  const A = [
    () => put(pincushion(mats, r), 0, 0),
    () => { const g = new THREE.Group(); [[COLORS.indigo, -2.1, -0.35, 1.25, true], [COLORS.mustard, 0.05, 0.15, 0, false], [COLORS.moss, 1.0, -0.55, 0.5, true]].forEach(([c, x, z, a, lying], i) => { const s = spool(mats, c, { h: 1.15 + i * 0.1, r: 0.48, lying }); s.position.set(x, 0, z); s.rotation.y = a; g.add(s); }); put(g, 0, 0); },
    () => put(buttonDish(mats, r), 0, 0),
    () => put(scissors(mats), 0, 0, r.float(-0.3, 0.3), 1.15),
  ];
  const slots = [[-2.2, -7.6], [-8.2, 7.75], [8.6, 7.75], [1.6, 7.7]];
  const rot = round % 4;
  A.forEach((make, i) => {
    make();
    const g = root.children[root.children.length - 1];
    const [x, z] = slots[(i + rot) % 4];
    g.position.x = x + r.float(-0.3, 0.3);
    g.position.z = z;
  });
  put(thimble(mats), 1.35 + r.float(-0.2, 0.2), -7.3);
  put(looseButtons(mats, r), -5.0, 7.25 + r.float(-0.1, 0.1), r.float(-0.3, 0.3));
  put(needle(mats, COLORS.rose), 4.2, 7.1, -0.12);
  put(skeins(mats, r.pick([[COLORS.fox, COLORS.mustard, COLORS.rose], [COLORS.indigo, 0x8fc9b5, COLORS.moss], [COLORS.rose, 0xf1e2c4, COLORS.indigo]])), -6.5, -7.95, 1.35 + r.float(-0.2, 0.2));
  put(chalk(mats), 1.7, -8.9, r.float(-0.4, 0.4));
  put(ruler(mats), round % 2 ? -4.2 : 4.4, 9.75, r.float(-0.05, 0.05));
  put(snips(mats, r), 0, 0);
  put(seasonal(mats, r, round % 4), 0, 0);
  for (const g of root.children.slice(-2)) g.userData.fixed = true; // spread all over, cannot grow from one point
  // further out: only a tall phone screen or a tilted camera sees these
  const far = [
    () => hoop(mats, round % 3), () => foldedCloth(mats, r), () => tape(mats), () => foldedCloth(mats, r),
    () => spool(mats, COLORS.rose, { h: 1.5, r: 0.7, lying: true }), () => hoop(mats, (round + 1) % 3), () => spool(mats, 0x8fc9b5, { h: 1.3, r: 0.62 }), () => looseButtons(mats, r),
  ];
  const fs = [[-6.2, -11.6], [0.8, -12.4], [-7.0, 12.4], [5.6, 12.6], [7.8, -12.6], [-0.6, 15.8], [-1.6, 11.9], [-3.2, -15.8]];
  far.forEach((f, i) => { const [x, z] = fs[(i + round * 3) % fs.length]; put(f(), x, z, i === 2 ? 2.4 + r.float(-0.3, 0.3) : r.float(-0.5, 0.5), 1.1); });
  // what the cord has to climb over: a footprint and a height per thing
  const box = new THREE.Box3(), size = V(0, 0, 0), mid = V(0, 0, 0);
  root.updateMatrixWorld(true);
  root.userData.bumps = root.children.flatMap((o) => {
    box.setFromObject(o).getSize(size);
    box.getCenter(mid);
    return size.y > 0.25 && Math.max(size.x, size.z) < 9 ? [[mid.x, mid.z, size.x / 2, size.z / 2, size.y]] : [];
  });
}
