import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, PRIMARIES } from './palette.js';
import { block, rod, cut, turned, ball, archShape, triShape, polyShape, at } from './geo.js';

/**
 * Obstacles on the route. Each builder adds its wood to `b` through matrix M (local +z is the
 * direction of travel, origin on the floor at the middle) and reports, in the same local frame:
 *   solids     things no domino may stand in and no falling domino passes through
 *   platforms  raised flat areas dominoes can stand on
 * `len` is the straight run it needs, `half` its half width across the route, `foot` the distance from
 * its middle to the first riser (so steps can be lined up with the domino spacing).
 */
export const OBSTACLES = {
  arch: { len: 2.6, half: 2.5, build: arch },
  gate: { len: 3, half: 3.0, build: gate },
  steps: { len: 10.4, half: 1.7, foot: 4.95, build: (b, M, R) => steps(b, M, R, 3) },
  stepsLow: { len: 6.7, half: 1.7, foot: 3.15, build: (b, M, R) => steps(b, M, R, 2) },
  bridge: { len: 6.2, half: 2.9, foot: 2.7, build: bridge },
  stumps: { len: 7.4, half: 4.1, build: stumps },
};

const box = (x, z, hx, hz, y0, y1) => ({ kind: 'box', x, z, hx, hz, y0, y1 });

// Two pillars of stacked cubes, a sawn arch on top and something on the roof.
function arch(b, M, R) {
  const p = [...PRIMARIES].sort(() => R.next() - 0.5);
  for (const s of [-1, 1]) {
    b.add(block(1.1, 1.1, 1.2), C.wood, { raw: true, pos: [s * 1.85, 0.55, 0], grain: 'x', matrix: M });
    b.add(block(1.0, 1.1, 1.1), p[0], { pos: [s * 1.85, 1.65, 0.02], rot: [0, s * 0.05, 0], matrix: M });
    b.add(block(1.25, 0.28, 1.3, 0.06), C.white, { pos: [s * 1.85, 2.34, 0], matrix: M });
  }
  b.add(cut(archShape(4.9, 2.1, 1.35), 1.1), p[1], { pos: [0, 2.48, 0], matrix: M });
  if (R.chance(0.5)) {
    b.add(cut(triShape(3.0, 1.35), 0.95), p[2], { pos: [0, 4.58, 0], matrix: M });
    b.add(ball(0.3), p[3], { pos: [0, 6.1, 0], matrix: M });
  } else {
    b.add(block(1.0, 0.8, 1.0), C.wood, { raw: true, pos: [0, 4.98, 0], rot: [0, 0.2, 0], matrix: M });
    for (const s of [-1, 1]) b.add(rod(0.34, 0.34, 0.9), p[2], { pos: [s * 1.75, 5.03, 0], matrix: M });
    b.add(turned([[0, 0], [0.62, 0], [0.64, 0.06], [0.06, 1.05], [0, 1.08]]), p[3], { pos: [0, 5.38, 0], matrix: M });
  }
  return { solids: [box(-1.85, 0, 0.62, 0.65, 0, 2.5), box(1.85, 0, 0.62, 0.65, 0, 2.5), box(0, 0, 2.45, 0.55, 3.86, 6)], platforms: [], top: 6.4 };
}

// Castle gate: two square towers with battlements, an arch block between them and a pennant on each side.
function gate(b, M, R) {
  const p = [C.blue, C.red, C.green].sort(() => R.next() - 0.5);
  for (const s of [-1, 1]) {
    const x = s * 2.15;
    b.add(block(1.35, 1.25, 1.35, 0.08), C.wood, { raw: true, pos: [x, 0.625, 0], grain: 'x', matrix: M });
    b.add(block(1.25, 1.25, 1.25, 0.08), p[0], { pos: [x, 1.875, 0], matrix: M });
    b.add(block(1.35, 1.25, 1.35, 0.08), C.wood, { raw: true, pos: [x, 3.125, 0], grain: 'z', matrix: M });
    b.add(block(1.55, 0.26, 1.55, 0.05), p[1], { pos: [x, 3.88, 0], matrix: M });
    for (const a of [-1, 1]) for (const c of [-1, 1]) b.add(block(0.44, 0.5, 0.44, 0.06), C.wood, { raw: true, pos: [x + a * 0.5, 4.26, c * 0.5], matrix: M });
    b.add(rod(0.05, 0.06, 1.7, 0.01, 10), C.woodPale, { raw: true, pos: [x, 4.8, 0], matrix: M });
    b.add(cut(polyShape([[0, 0], [0.85, -0.26], [0, -0.52]]), 0.1, { bevel: 0.03 }), C.yellow, { pos: [x + 0.04, 5.6, 0], matrix: M });
  }
  b.add(cut(archShape(3.0, 1.45, 1.1, 0.0), 0.9), C.yellow, { pos: [0, 2.46, 0], matrix: M });
  for (let i = 0; i < 4; i++) b.add(block(0.46, 0.46, 0.7, 0.06), i % 2 ? p[2] : C.wood, { raw: !(i % 2), pos: [-1.02 + i * 0.68, 4.14, 0], matrix: M });
  return { solids: [box(-2.15, 0, 0.7, 0.7, 0, 3.9), box(2.15, 0, 0.7, 0.7, 0, 3.9), box(0, 0, 1.5, 0.45, 3.5, 4.4)], platforms: [], top: 5.7 };
}

export const RISE = 0.44;
const TREAD = 1.8; // two dominoes per step
// A staircase of building blocks: up n steps and down again. Every layer is a row of separate blocks, so
// the stepped outline shows from the side as well as from above.
function steps(b, M, R, n) {
  const col = [C.red, C.yellow, C.blue, C.green];
  const first = R.int(0, 3);
  const platforms = [];
  const solids = [];
  const top = 2.7;
  for (let i = 0; i < n; i++) {
    const half = top / 2 + (n - 1 - i) * TREAD, y0 = i * RISE, w = 2.5;
    // row of blocks, one per tread; only the ends show, the rest is the body of the staircase
    const cells = Math.round((half * 2) / 0.9 / 2), len = (half * 2) / cells;
    for (let k = 0; k < cells; k++) {
      const end = k === 0 || k === cells - 1, z = -half + (k + 0.5) * len;
      const paint = i === n - 1 ? true : end;
      b.add(block(w - (end ? 0 : 0.08), RISE - 0.012, len - 0.03, 0.045), paint ? col[(first + i) % 4] : C.wood, { raw: !paint, pos: [0, y0 + RISE / 2 - 0.006, z], grain: 'x', matrix: M });
    }
    // pale nosing on each step's front edge
    for (const s of [-1, 1]) b.add(block(w + 0.06, 0.12, 0.2, 0.035), C.white, { pos: [0, y0 + RISE - 0.055, s * (half - 0.09)], grain: 'x', matrix: M });
    platforms.push({ x: 0, z: 0, hx: w / 2, hz: half, y: y0 + RISE });
    solids.push(box(0, 0, w / 2, half, y0, y0 + RISE - 0.004));
  }
  return { solids: solids.map((s) => ({ ...s, stand: true })), platforms, top: n * RISE };
}

// A painted river board with a narrow plank bridge over it.
function bridge(b, M, R) {
  const wave = [];
  const hw = 2.75, hl = 2.05;
  for (let i = 0; i <= 16; i++) wave.push([-hw + (i / 16) * hw * 2, hl + Math.sin(i * 1.35) * 0.16]);
  for (let i = 16; i >= 0; i--) wave.push([-hw + (i / 16) * hw * 2, -hl + Math.sin(i * 1.35 + 1) * 0.16]);
  b.add(cut(polyShape(wave), 0.16, { bevel: 0.04 }), C.blue, { pos: [0, 0.08, 0], rot: [-Math.PI / 2, 0, 0], matrix: M });
  // white ripples inlaid in the board
  for (let i = 0; i < 7; i++) {
    const x = (R.chance(0.5) ? 1 : -1) * R.float(1.35, 2.3), z = -1.6 + i * 0.52;
    b.add(block(R.float(0.45, 0.8), 0.05, 0.09, 0.02), C.white, { pos: [x, 0.165, z], matrix: M });
  }
  const deck = 2.7, w = 1.6, H = 0.4;
  for (let i = 0; i < 11; i++) b.add(block(w, 0.16, (deck * 2) / 11 - 0.045, 0.04), i % 2 ? C.woodPale : C.wood, { raw: true, pos: [0, H - 0.08, -deck + (i + 0.5) * ((deck * 2) / 11)], grain: 'x', matrix: M });
  const side = new THREE.Shape(); // sawn side board with three openings the water runs through
  side.moveTo(-deck, 0); side.lineTo(-deck, 0.3); side.lineTo(deck, 0.3); side.lineTo(deck, 0);
  for (let i = 2; i >= 0; i--) { const c = -1.62 + i * 1.62; side.lineTo(c + 0.56, 0); side.absellipse(c, 0, 0.56, 0.2, 0, Math.PI, false, 0); }
  side.closePath();
  for (const s of [-1, 1]) {
    b.add(cut(side, 0.16, { bevel: 0.03 }), C.red, { pos: [s * (w / 2 - 0.1), 0, 0], rot: [0, Math.PI / 2, 0], matrix: M });
    for (const z of [-deck + 0.22, -0.88, 0.88, deck - 0.22]) {
      b.add(rod(0.1, 0.12, 1.25, 0.03, 14), C.red, { pos: [s * 0.95, 0.62, z], matrix: M });
      b.add(ball(0.17, 14, 10), C.yellow, { pos: [s * 0.95, 1.34, z], matrix: M });
    }
    for (const y of [0.72, 1.05]) b.add(rod(0.05, 0.05, deck * 2 - 0.4, 0.02, 10), C.woodPale, { raw: true, pos: [s * 0.95, y, 0], rot: [Math.PI / 2, 0, 0], matrix: M });
  }
  return {
    solids: [box(-1.85, 0, 1.0, 2.25, 0, 0.5), box(1.85, 0, 1.0, 2.25, 0, 0.5), { ...box(0, 0, w / 2, deck, 0, H - 0.004), stand: true }, { ...box(-0.95, 0, 0.12, deck, 0, 1.35), open: true }, { ...box(0.95, 0, 0.12, deck, 0, 1.35), open: true }], // open: one can see and point between the rails
    platforms: [{ x: 0, z: 0, hx: w / 2, hz: deck, y: H }], top: 1.5,
  };
}

// A ring of tree stumps with a way in and a way out.
function stumps(b, M, R) {
  const solids = [];
  const n = 10, r = 3.45;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.34) continue; // the gaps, in line with the route
    const x = Math.sin(a) * r, z = Math.cos(a) * r, s = R.float(0.5, 0.68), h = R.float(0.65, 1.35);
    const yaw = R.float(0, 6);
    b.add(bark(s, h, R), C.bark, { raw: true, pos: [x, 0, z], rot: [0, yaw, 0], matrix: M });
    b.add(rod(s - 0.06, s - 0.06, 0.1, 0.03, 26), C.woodPale, { raw: true, pos: [x, h, z], matrix: M });
    for (const k of [0.72, 0.42]) b.add(ringGeo((s - 0.05) * k), C.woodDark, { pos: [x + 0.02, h + 0.052, z], matrix: M });
    if (R.chance(0.35)) { // a wooden mushroom keeps it company
      const mx = x * 1.22, mz = z * 1.22;
      b.add(rod(0.09, 0.12, 0.34, 0.03, 12), C.white, { pos: [mx, 0.17, mz], matrix: M });
      b.add(turned([[0, 0], [0.3, 0.02], [0.32, 0.08], [0.22, 0.24], [0, 0.31]], 18), C.red, { pos: [mx, 0.3, mz], matrix: M });
    }
    solids.push({ kind: 'disc', x, z, r: s * 1.1, y0: 0, y1: h });
  }
  return { solids, platforms: [], top: 1.4 };
}
/** Stump wall: flared foot, shallow vertical ridges, never quite round. */
function bark(s, h, R) {
  const g = turned([[s * 1.22, 0], [s * 1.1, 0.12], [s * 1.0, h * 0.4], [s * 0.99, h * 0.75], [s, h - 0.06], [s - 0.07, h + 0.005]], 48, 1.1);
  const p = g.attributes.position, f = R.float(0, 6), n = 7 + R.int(0, 2);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i)), y = p.getY(i) / h;
    const k = 1 + 0.03 * Math.sin(a * 3 + f) + 0.035 * Math.sin(a * n + f * 2) * (1.15 - y) - 0.02 * Math.abs(Math.sin(a * 13 + y * 1.5 + f));
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  const out = toCreasedNormals(g, 0.9);
  out.userData.kind = 'lathe';
  return out;
}
function ringGeo(r) { const g = new THREE.TorusGeometry(r, 0.018, 5, 24); g.rotateX(Math.PI / 2); g.userData.kind = 'ball'; return g; }

/** Bring an obstacle's local solids and platforms into the world. */
export function toWorld(o, x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const tr = (p) => ({ ...p, x: x + p.x * c + p.z * s, z: z - p.x * s + p.z * c, yaw });
  return { solids: o.solids.map(tr), platforms: o.platforms.map(tr) };
}
export { at };
