// The iron: a small enamelled electric one from the fifties, seen mostly from above.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS, IRON_SCALE, SOLE_1 } from '../config.js';
import { Builder } from '../core/geo.js';

const PTS = 72;

/** Point on the sole outline, pushed inward by `inset`; u 0..1 runs once round. Sides bulge a little. */
function outline(inset = 0, bulge = 0.1) {
  const { r1, r2, h, back } = SOLE_1;
  const a0 = Math.asin((r1 - r2) / h); // where the straight sides leave the circles
  const pts = [];
  const R1 = r1 - inset, R2 = Math.max(0.02, r2 - inset * 0.55);
  const nose = back + h - inset * 0.75;
  const nHeel = 30, nNose = 14, nSide = (PTS - nHeel - nNose) / 2;
  const half = Math.PI / 2 + a0; // heel arc half angle measured from -x
  for (let i = 0; i < nHeel; i++) { const a = Math.PI + half - (i / (nHeel - 1)) * 2 * half; pts.push([back + Math.cos(a) * R1, Math.sin(a) * R1]); }
  const side = (p, q, s) => { for (let i = 1; i <= nSide; i++) { const t = i / (nSide + 1); const b = Math.sin(t * Math.PI) * bulge; pts.push([p[0] + (q[0] - p[0]) * t + b * Math.sin(a0), p[1] + (q[1] - p[1]) * t + s * b]); } };
  const nosePts = [];
  const hn = Math.PI / 2 - a0;
  for (let i = 0; i < nNose; i++) { const a = hn - (i / (nNose - 1)) * 2 * hn; nosePts.push([nose + Math.cos(a) * R2, Math.sin(a) * R2]); }
  // the heel arc ends on +z or -z side depending on direction; connect to the matching nose end
  const last = pts[pts.length - 1];
  if (Math.sign(last[1]) !== Math.sign(nosePts[0][1])) nosePts.reverse();
  side(last, nosePts[0], Math.sign(last[1]));
  pts.push(...nosePts);
  side(nosePts[nosePts.length - 1], pts[0], -Math.sign(last[1]));
  return pts;
}

/** Skin through a stack of outlines: levels = [[y, inset, color?], ...], optionally closed on top. */
function loft(levels, { cap = true, color = 0xffffff } = {}) {
  const rings = levels.map(([y, inset]) => outline(inset).map(([x, z]) => [x, y, z]));
  const n = rings[0].length;
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  rings.forEach((ring, k) => { c.set(levels[k][2] ?? color); for (const p of ring) { pos.push(...p); col.push(c.r, c.g, c.b); } });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + ((i + 1) % n), d = a + n, e = b + n;
      idx.push(a, d, b, b, d, e);
    }
  }
  if (cap) {
    const ring = rings[rings.length - 1];
    const m = ring.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n], [0, 0, 0]);
    pos.push(...m); c.set(levels[levels.length - 1][2] ?? color); col.push(c.r, c.g, c.b);
    const o = pos.length / 3 - 1, k = (rings.length - 1) * n;
    for (let i = 0; i < n; i++) idx.push(k + i, o, k + ((i + 1) % n));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure the skin faces outward whichever way the outline ran
  const nrm = g.attributes.normal, p = g.attributes.position;
  let out = 0;
  for (let i = 0; i < p.count; i++) out += nrm.getX(i) * (p.getX(i) + 0.3) + nrm.getZ(i) * p.getZ(i) + nrm.getY(i) * 0.2;
  if (out < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

export class Iron {
  constructor(mats) {
    const root = this.object = new THREE.Group(); // position and heading
    const body = this.body = new THREE.Group(); // lift, pitch, bank
    root.add(body);
    root.scale.setScalar(IRON_SCALE);
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; body.add(o); return o; };

    // soleplate: bright metal with a rounded lower edge
    mesh(loft([[0.0, 0.05], [0.03, 0.01], [0.07, 0.0], [0.13, 0.0], [0.16, 0.03], [0.17, 0.12]], { color: COLORS.silver }), mats.metal);
    // dark gap, then the enamel shell
    mesh(loft([[0.15, 0.16], [0.24, 0.16]], { cap: false, color: 0x4a4744 }), mats.metal);
    const E = COLORS.enamel, W = 0xf6efdd;
    mesh(loft([
      [0.22, 0.17, E], [0.22, 0.10, E], [0.27, 0.075, E], [0.36, 0.085, E], [0.40, 0.095, E], [0.405, 0.095, W], [0.50, 0.125, W], [0.505, 0.125, E],
      [0.66, 0.19, E], [0.82, 0.29, E], [0.95, 0.42, E], [1.04, 0.57, E], [1.09, 0.74, E], [1.11, 0.92, E],
    ], { color: E }), mats.shell);

    // steam vents: a row of dark holes in the cream band, both flanks, behind the widest point
    const v = new Builder();
    const ring = outline(0.112);
    const flank = ring.filter(([x]) => x > -1.5 && x < 0.75);
    let lastX = { 1: 9, [-1]: 9 };
    for (const [x, z] of flank.sort((a, b) => a[0] - b[0])) {
      const side = Math.sign(z);
      if (Math.abs(x - lastX[side]) < 0.2) continue;
      lastX[side] = x;
      v.add(new THREE.SphereGeometry(0.034, 10, 8), 0x3d3a37, { pos: [x, 0.452, z] });
    }
    // rubber bumper at the heel
    v.add(new RoundedBoxGeometry(0.2, 0.34, 0.92, 3, 0.09), 0x4b4743, { pos: [-2.22, 0.42, 0] });

    // handle posts, dial and fittings in chrome
    const m = new Builder();
    const cyl = (r0, r1, h, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n);
    for (const x of [-1.55, 0.2]) {
      m.add(cyl(0.2, 0.28, 0.1), COLORS.silver, { pos: [x, 1.1, 0] });
      m.add(cyl(0.11, 0.14, 0.72), COLORS.silver, { pos: [x, 1.45, 0] });
    }
    m.add(new THREE.TorusGeometry(0.31, 0.035, 10, 36), COLORS.silver, { pos: [0.86, 1.04, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(cyl(0.16, 0.2, 0.3), COLORS.silver, { pos: [-2.0, 0.95, 0], rot: [0, 0, Math.PI / 2.6] });
    // ferrules on the grip, screws on the post feet, a collar for the pilot light
    for (const x of [-1.66, 0.3]) m.add(cyl(0.262, 0.262, 0.1, 28), 0xe3d3a6, { pos: [x, 1.86, 0], rot: [0, 0, Math.PI / 2] });
    for (const x of [-1.55, 0.2]) for (const z of [-0.2, 0.2]) m.add(new THREE.SphereGeometry(0.042, 10, 8), 0xf0f0f0, { pos: [x + 0.04, 1.155, z], scale: [1, 0.5, 1] });
    m.add(new THREE.TorusGeometry(0.095, 0.026, 8, 24), COLORS.silver, { pos: [-1.95, 0.845, 0.42], rot: [1.15, 0, -0.35] });
    mesh(m.build(), mats.metal);
    mesh(v.build(), mats.matte);

    // wooden handle: a turned grip, thicker in the palm
    const prof = [[0, -1.12], [0.15, -1.12], [0.22, -1.06], [0.235, -0.98], [0.215, -0.92], [0.25, -0.8], [0.3, -0.35], [0.31, 0.1], [0.28, 0.55], [0.235, 0.82], [0.215, 0.9], [0.235, 0.96], [0.22, 1.04], [0.14, 1.1], [0, 1.1]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const w = new Builder();
    w.add(new THREE.LatheGeometry(prof, 28), COLORS.wood, { pos: [-0.68, 1.86, 0], rot: [0, 0, -Math.PI / 2], pattern: 1 });
    mesh(w.build(), mats.matte);

    // temperature dial: cream disc, ticks, red pointer
    const d = new Builder();
    d.add(cyl(0.27, 0.29, 0.14, 36), 0xf6efdd, { pos: [0, 0.07, 0] });
    d.add(cyl(0.13, 0.16, 0.12, 24), 0xf6efdd, { pos: [0, 0.19, 0] });
    for (let i = 0; i < 9; i++) { const a = (i / 12) * Math.PI * 2 - 0.5; d.add(new THREE.BoxGeometry(0.07, 0.012, 0.018), COLORS.ink, { pos: [Math.cos(a) * 0.215, 0.145, Math.sin(a) * 0.215], rot: [0, -a, 0] }); }
    d.add(new RoundedBoxGeometry(0.24, 0.05, 0.05, 2, 0.02), 0xc94f6d, { pos: [0.04, 0.26, 0] });
    this.dial = mesh(d.build(), mats.matte);
    this.dial.position.set(0.86, 1.0, 0);

    // small pilot light
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xd9642b, emissive: 0xff7a30, emissiveIntensity: 0.6, roughness: 0.3 });
    this.lamp = mesh(new THREE.SphereGeometry(0.075, 16, 12), this.lampMat);
    this.lamp.position.set(-1.95, 0.83, 0.42);
    this.lamp.castShadow = false;
    root.traverse((o) => { o.frustumCulled = false; });
    /** where the cord leaves the body, in body space */
    this.plug = new THREE.Vector3(-2.12, 1.02, 0);
  }

  /** Place from the physics body; y is the height of whatever it stands on. */
  pose(b, y = 0.03, dial = 0) {
    this.object.position.set(b.x, y, b.z);
    this.object.rotation.y = -b.heading;
    this.body.position.y = (b.lift * 0.62) / IRON_SCALE;
    this.body.rotation.set(b.bank, 0, b.pitch - b.lift * 0.02);
    this.dial.rotation.y = dial;
    this.lampMat.emissiveIntensity = b.held ? 1.6 : 0.5;
  }
}
