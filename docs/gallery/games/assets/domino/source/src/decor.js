import * as THREE from 'three';
import { C, PRIMARIES } from './palette.js';
import { block, rod, ball, turned, cut, archShape, triShape, blobShape, polyShape, at } from './geo.js';

/** Toys left lying around the edges of the floor. Each draws itself at M; `h` is its rough height. */
const TOYS = {
  rings(b, M, R) { // stacking rings
    b.add(turned([[0, 0], [1.5, 0], [1.55, 0.1], [1.4, 0.34], [0, 0.36]], 30), C.wood, { raw: true, matrix: M });
    b.add(rod(0.2, 0.24, 3.6, 0.05, 18), C.woodPale, { raw: true, pos: [0, 2.0, 0], matrix: M });
    const n = R.int(3, 5), col = [C.red, C.yellow, C.green, C.blue, C.orange];
    for (let i = 0; i < n; i++) { const g = new THREE.TorusGeometry(1.12 - i * 0.16, 0.34 - i * 0.025, 14, 34); g.rotateX(Math.PI / 2); g.userData.kind = 'ball'; b.add(g, col[i], { pos: [0, 0.68 + i * 0.6, 0], matrix: M }); }
    if (n === 5) b.add(ball(0.36), C.red, { pos: [0, 3.95, 0], matrix: M });
    else { const g = new THREE.TorusGeometry(0.7, 0.26, 14, 30); g.rotateX(Math.PI / 2); g.userData.kind = 'ball'; b.add(g, col[4], { pos: [2.3, 0.26, 0.6], matrix: M }); }
  },
  castle(b, M, R) {
    const c = [...PRIMARIES].sort(() => R.next() - 0.5);
    b.add(block(1.5, 1.5, 1.5, 0.1), C.wood, { raw: true, pos: [-1.6, 0.75, 0], matrix: M });
    b.add(block(1.5, 1.5, 1.5, 0.1), c[0], { pos: [1.6, 0.75, 0.1], rot: [0, 0.12, 0], matrix: M });
    b.add(cut(archShape(4.8, 1.7, 1.0), 1.3, { bevel: 0.08 }), c[1], { pos: [0, 1.5, 0], matrix: M });
    b.add(rod(0.6, 0.6, 1.3, 0.08), c[2], { pos: [-1.5, 3.85, 0], matrix: M });
    b.add(rod(0.6, 0.6, 1.3, 0.08), C.wood, { raw: true, pos: [1.5, 3.85, 0], matrix: M });
    if (R.chance(0.6)) b.add(cut(triShape(1.9, 1.2), 1.2, { bevel: 0.07 }), c[3], { pos: [-1.5, 4.5, 0], matrix: M });
    b.add(turned([[0, 0], [0.85, 0], [0.87, 0.08], [0.05, 1.4], [0, 1.42]]), c[3], { pos: [1.5, 4.5, 0], matrix: M });
    b.add(block(1.2, 0.6, 0.6, 0.08), c[2], { pos: [0.1, 3.5, 0], matrix: M });
  },
  trees(b, M, R) { // cone trees on pegs
    const n = R.int(2, 4);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 1.9 + R.float(-0.3, 0.3), z = R.float(-0.8, 0.8), h = R.float(2.4, 4.0), r = h * 0.3;
      b.add(rod(0.2, 0.24, 0.9, 0.04, 14), C.wood, { raw: true, pos: [x, 0.45, z], matrix: M });
      if (R.chance(0.6)) b.add(turned([[0, 0], [r, 0], [r * 1.03, 0.1], [r * 0.6, h * 0.42], [r * 0.16, h * 0.9], [0, h * 0.95]], 24), i % 2 ? C.green : 0x7fb05c, { pos: [x, 0.8, z], matrix: M });
      else b.add(ball(r * 1.15), C.green, { pos: [x, 0.8 + r, z], scale: [1, 1.2, 1], matrix: M });
    }
  },
  abacus(b, M, R) {
    for (const s of [-1, 1]) b.add(block(0.4, 4.2, 0.7, 0.08), C.wood, { raw: true, pos: [s * 2.3, 2.1, 0], matrix: M });
    b.add(block(5.2, 0.4, 0.9, 0.08), C.red, { pos: [0, 4.2, 0], grain: 'x', matrix: M });
    b.add(block(5.2, 0.4, 1.3, 0.08), C.wood, { raw: true, pos: [0, 0.2, 0], grain: 'x', matrix: M });
    const col = [C.blue, C.yellow, C.green, C.red];
    for (let r = 0; r < 4; r++) {
      const y = 0.95 + r * 0.82, k = R.int(2, 6);
      b.add(rod(0.05, 0.05, 4.4, 0.01, 8), C.woodDark, { pos: [0, y, 0], rot: [0, 0, Math.PI / 2], matrix: M });
      for (let i = 0; i < 7; i++) b.add(ball(0.32, 14, 10), col[r], { pos: [i < k ? -1.9 + i * 0.5 : 1.9 - (6 - i) * 0.5, y, 0], scale: [0.72, 1, 1], matrix: M });
    }
  },
  tower(b, M, R) { // wobbly tower of cubes
    const n = R.int(3, 5), c = [C.red, C.blue, C.yellow, C.green, C.white];
    let y = 0;
    for (let i = 0; i < n; i++) { const s = 1.7 - i * 0.18; b.add(block(s, s, s, 0.12), c[(i + R.int(0, 4)) % 5], { pos: [R.float(-0.14, 0.14), y + s / 2, R.float(-0.1, 0.1)], rot: [0, R.float(-0.35, 0.35), 0], raw: i === 1, matrix: M }); y += s; }
    b.add(block(1.3, 1.3, 1.3, 0.12), C.wood, { raw: true, pos: [2.0, 0.65, 0.7], rot: [0, 0.5, 0], matrix: M });
    b.add(ball(0.55), C.orange, { pos: [2.0, 1.85, 0.7], matrix: M });
  },
  van(b, M, R) {
    const c = R.pick(PRIMARIES);
    b.add(cut(blobShape([[-2.2, 0.1], [-2.2, 1.9], [-1.2, 2.1], [0.6, 2.05], [1.2, 1.15], [2.2, 0.95], [2.25, 0.1], [0, 0.0]], 60, 0.15), 1.7, { bevel: 0.12 }), c, { pos: [0, 0.5, 0], matrix: M });
    for (const x of [-1.3, -0.1]) b.add(block(0.8, 0.7, 1.76, 0.08), C.woodPale, { raw: true, pos: [x, 1.95, 0], matrix: M });
    for (const x of [-1.3, 1.3]) for (const s of [-1, 1]) { b.add(rod(0.6, 0.6, 0.35, 0.07), C.ink, { pos: [x, 0.6, s * 0.95], rot: [Math.PI / 2, 0, 0], matrix: M }); b.add(rod(0.24, 0.24, 0.42, 0.04), C.yellow, { pos: [x, 0.6, s * 0.95], rot: [Math.PI / 2, 0, 0], matrix: M }); }
  },
  boat(b, M, R) {
    const c = R.pick([C.red, C.blue, C.green]);
    b.add(cut(polyShape([[-2.2, 1.0], [2.5, 1.0], [1.7, 0.1], [-1.7, 0.1]]), 1.5, { bevel: 0.14 }), c, { pos: [0, 0, 0], matrix: M });
    b.add(block(3.4, 0.2, 1.3, 0.05), C.woodPale, { raw: true, pos: [0.1, 1.08, 0], grain: 'x', matrix: M });
    b.add(rod(0.11, 0.13, 4.2, 0.03, 14), C.wood, { raw: true, pos: [0.1, 3.1, 0], matrix: M });
    b.add(cut(polyShape([[0.25, 1.6], [2.1, 1.6], [0.25, 4.9]]), 0.16, { bevel: 0.04 }), C.white, { matrix: M });
    b.add(cut(polyShape([[-0.05, 1.6], [-1.6, 1.6], [-0.05, 4.3]]), 0.16, { bevel: 0.04 }), C.yellow, { matrix: M });
    b.add(ball(0.2, 14, 10), C.red, { pos: [0.1, 5.25, 0], matrix: M });
  },
  pins(b, M, R) { // skittles, one of them already down
    const prof = [[0, 0], [0.34, 0], [0.38, 0.06], [0.5, 0.7], [0.46, 1.15], [0.2, 1.75], [0.19, 1.9], [0.3, 2.2], [0.28, 2.45], [0.12, 2.6], [0, 2.62]];
    const col = [C.red, C.yellow, C.blue, C.green, C.orange];
    [[-1.6, 0.2], [-0.4, -0.5], [0.8, 0.1], [0.2, 0.9]].forEach(([x, z], i) => {
      b.add(turned(prof, 24), C.wood, { raw: true, pos: [x, 0, z], matrix: M });
      b.add(turned([[0.485, 0.5], [0.515, 0.54], [0.53, 0.75], [0.5, 1.02], [0.455, 1.06]], 24), col[(i + R.int(0, 4)) % 5], { pos: [x, 0, z], matrix: M });
    });
    b.add(turned(prof, 24), C.wood, { raw: true, pos: [1.5, 0.42, 1.1], rot: [Math.PI / 2, 0, 0.9], matrix: M });
    b.add(ball(0.62, 26, 18), C.red, { pos: [2.5, 0.62, -0.4], matrix: M });
  },
  spin(b, M, R) { // spinning tops and balls
    for (let i = 0; i < 2; i++) {
      const K = M.clone().multiply(at(i * 2.6 - 1.2, 0, R.float(-0.6, 0.6), R.float(0, 6)));
      b.add(turned([[0, 0], [0.1, 0.1], [1.0, 0.9], [1.1, 1.1], [1.0, 1.3], [0.3, 1.5], [0.16, 1.7], [0.16, 2.3], [0, 2.35]], 30), [C.red, C.blue, C.green][R.int(0, 2)], { pos: [0, 0.48, 0], rot: [0, 0, 0.82], matrix: K });
    }
    b.add(ball(0.9, 30, 20), C.yellow, { pos: [0.4, 0.9, 1.8], matrix: M });
  },
};
export const TOY_KEYS = Object.keys(TOYS);

/** Low things for the near side of the floor. Dominoes may go there too: the toys hop out of the way then. */
const FLATS = {
  puzzle(b, M, R) {
    const c = R.pick(PRIMARIES);
    b.add(block(1.9, 0.3, 1.9, 0.07), c, { pos: [0, 0.15, 0], matrix: M });
    b.add(rod(0.42, 0.42, 0.3, 0.06), c, { pos: [1.15, 0.15, 0], matrix: M });
    b.add(rod(0.42, 0.42, 0.3, 0.06), c, { pos: [0, 0.15, 1.15], matrix: M });
    b.add(rod(0.36, 0.36, 0.34, 0.05), C.woodPale, { raw: true, pos: [-0.62, 0.16, 0], matrix: M });
  },
  star(b, M, R) {
    const p = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.55 : 1.2; p.push([Math.sin(a) * r, Math.cos(a) * r]); }
    b.add(cut(blobShape(p, 80, 0.12), 0.34, { bevel: 0.07 }), C.yellow, { pos: [0, 0.17, 0], rot: [-Math.PI / 2, 0, 0], matrix: M });
    if (R.chance(0.5)) b.add(cut(blobShape([[0, -0.8], [0.9, 0.1], [0.5, 0.75], [0, 0.4], [-0.5, 0.75], [-0.9, 0.1]], 60), 0.34, { bevel: 0.07 }), C.red, { pos: [2.3, 0.17, 0.5], rot: [-Math.PI / 2, 0, 0.4], matrix: M });
  },
  marbles(b, M, R) {
    for (let i = 0; i < 5; i++) { // loosely round a circle, never through each other
      const a = i * 1.257 + R.float(-0.25, 0.25), d = R.float(0.75, 1.25), r = R.float(0.26, 0.42);
      b.add(ball(r, 20, 14), [C.red, C.blue, C.yellow, C.green, C.wood][i], { raw: i === 4, pos: [Math.cos(a) * d * 1.3, r, Math.sin(a) * d], matrix: M });
    }
  },
  planks(b, M, R) { for (let i = 0; i < 4; i++) b.add(block(3.0, 0.34, 0.7, 0.07), i % 2 ? PRIMARIES[i] : C.wood, { raw: !(i % 2), pos: [R.float(-0.5, 0.5), 0.17 + (i === 3 ? 0.34 : 0), (i % 3) * 0.85 - 0.8], rot: [0, R.float(-0.3, 0.3), 0], grain: 'x', matrix: M }); },
};
const FLAT_KEYS = Object.keys(FLATS);

// ------------------------------------------------------------------ along the wall
/** Low cubby shelf standing against the skirting board, with toys in its boxes. */
function shelf(b, M, R) {
  const n = 4, w = 2.9, W = n * w, H = 5.4, D2 = 2.6;
  b.add(block(W + 0.5, 0.34, D2 + 0.2, 0.08), C.wood, { raw: true, pos: [0, H, 0], grain: 'x', matrix: M });
  b.add(block(W + 0.4, 0.3, D2, 0.08), C.wood, { raw: true, pos: [0, 0.45, 0], grain: 'x', matrix: M });
  b.add(block(W, 0.24, D2 - 0.1, 0.06), C.wood, { raw: true, pos: [0, 2.95, 0], grain: 'x', matrix: M });
  b.add(block(W, H - 0.4, 0.14, 0.04), C.woodPale, { raw: true, pos: [0, H / 2 + 0.2, -D2 / 2 + 0.1], matrix: M });
  for (let i = 0; i <= n; i++) b.add(block(0.26, H - 0.2, D2, 0.06), C.wood, { raw: true, pos: [-W / 2 + i * w, H / 2 + 0.15, 0], matrix: M });
  for (let i = 0; i < n; i++) for (const y of [0.6, 3.07]) {
    const x = -W / 2 + (i + 0.5) * w, k = R.int(0, 5);
    if (k < 2) b.add(block(w - 0.5, 1.5, D2 - 0.5, 0.1), R.pick(PRIMARIES), { pos: [x, y + 0.76, 0.1], matrix: M }); // a painted bin
    else if (k === 2) for (let j = 0; j < 3; j++) b.add(ball(0.46, 18, 12), PRIMARIES[(i + j) % 4], { pos: [x - 0.8 + j * 0.8, y + 0.46, 0.3], matrix: M });
    else if (k === 3) for (let j = 0; j < 5; j++) b.add(block(0.3, R.float(1.2, 1.7), 1.5, 0.05), [C.red, C.white, C.blue, C.yellow, C.green][j], { pos: [x - 0.8 + j * 0.34, y + 0.8, 0.1], rot: [0, 0, j === 4 ? 0.2 : 0], matrix: M });
    else if (k === 4) { b.add(block(1.0, 1.0, 1.0, 0.1), C.yellow, { pos: [x - 0.3, y + 0.5, 0.2], matrix: M }); b.add(turned([[0, 0], [0.6, 0], [0.62, 0.06], [0.05, 0.9], [0, 0.92]], 20), C.red, { pos: [x - 0.3, y + 1.0, 0.2], matrix: M }); }
  }
  const t = R.int(0, 2);
  if (t === 0) { b.add(rod(0.5, 0.65, 1.2, 0.08), C.blue, { pos: [-3.6, H + 0.77, 0], matrix: M }); b.add(ball(1.0, 22, 16), C.green, { pos: [-3.6, H + 2.1, 0], matrix: M }); }
  if (t <= 1) { b.add(cut(archShape(2.6, 1.5, 0.8), 1.0, { bevel: 0.07 }), C.red, { pos: [2.6, H + 0.17, 0], matrix: M }); b.add(ball(0.5, 18, 12), C.yellow, { pos: [2.6, H + 2.15, 0], matrix: M }); }
}

/** Framed wooden picture: hills, a sun, a little house, all sawn from board. */
function picture(b, M, R) {
  const w = 5.4, h = 4.0;
  b.add(block(w, h, 0.14, 0.04), 0xdfe9ee, { pos: [0, 0, 0], matrix: M });
  for (const s of [-1, 1]) { b.add(block(w + 0.6, 0.36, 0.34, 0.08), C.wood, { raw: true, pos: [0, (s * h) / 2, 0.06], grain: 'x', matrix: M }); b.add(block(0.36, h + 0.1, 0.34, 0.08), C.wood, { raw: true, pos: [(s * w) / 2, 0, 0.06], matrix: M }); }
  b.add(rod(0.55, 0.55, 0.12, 0.04, 26), C.yellow, { pos: [R.chance(0.5) ? 1.6 : -1.6, 0.95, 0.14], rot: [Math.PI / 2, 0, 0], matrix: M });
  b.add(cut(blobShape([[-2.6, -1.8], [-2.6, -0.5], [-1.3, 0.1], [0.2, -0.6], [1.5, 0], [2.6, -0.7], [2.6, -1.8]], 50, 0.3), 0.12, { bevel: 0.03 }), C.green, { pos: [0, 0, 0.12], matrix: M });
  b.add(block(0.9, 0.8, 0.12, 0.03), C.white, { pos: [-0.5, -0.5, 0.22], matrix: M });
  b.add(cut(triShape(1.3, 0.7), 0.12, { bevel: 0.03 }), C.red, { pos: [-0.5, -0.12, 0.22], matrix: M });
}

/** Bunting: painted wooden triangles on a sagging string. */
function bunting(b, x0, x1, y, z) {
  const n = Math.round((x1 - x0) / 1.7);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, sag = 1.5 * 4 * u * (1 - u), slope = (-1.5 * 4 * (1 - 2 * u)) / (x1 - x0);
    b.add(cut(polyShape([[-0.6, 0], [0.6, 0], [0, -1.25]]), 0.12, { bevel: 0.03 }), [C.red, C.yellow, C.blue, C.white, C.green][i % 5], { pos: [x0 + u * (x1 - x0), y - sag, z], rot: [0, 0, Math.atan(slope)] });
    b.add(block((x1 - x0) / n + 0.04, 0.05, 0.05, 0.02), C.woodDark, { pos: [x0 + u * (x1 - x0), y - sag + 0.02, z], rot: [0, 0, Math.atan(slope)] });
  }
}

/** Everything that stands or hangs at the far wall of one stretch. */
export function furnish(b, R, L) {
  const x = R.float(8, 14), far = -24.2;
  shelf(b, at(x, 0, far), R);
  picture(b, at(x + R.float(14, 17), R.float(8.6, 9.6), -25.7), R);
  bunting(b, 1, L / 2, 12.6, -25.4);
  bunting(b, L / 2, L - 1, 12.6, -25.4);
}

/** Scatter a stretch's share of toys, never the same one twice in a row. `near(x, z, draw)` gets each one on the near side. */
export function scatter(b, R, L, near) {
  let last = '';
  for (let x = 3 + R.float(0, 2); x < L - 2; x += R.float(7.5, 10.5)) {
    const k = R.pick(TOY_KEYS.filter((t) => t !== last)); last = k;
    TOYS[k](b, at(x, 0, R.float(-20.5, -17), R.float(-0.5, 0.5)), R);
  }
  for (let x = R.float(3, 9); x < L; x += R.float(11, 17)) {
    const toy = FLATS[R.pick(FLAT_KEYS)], z = R.float(12.2, 14.5), yaw = R.float(0, 6);
    near(x, z, (own) => toy(own, at(0, 0, 0, yaw), R));
  }
}

let crate = null;
/** The open crate of dominoes that every doll hands on. Shared geometry. */
export function crateGeometry(Builder) {
  if (crate) return crate;
  const b = new Builder();
  b.add(block(2.0, 0.14, 1.3, 0.04), C.wood, { raw: true, pos: [0, 0.07, 0], grain: 'x' });
  for (const s of [-1, 1]) {
    b.add(block(2.0, 0.34, 0.12, 0.04), C.wood, { raw: true, pos: [0, 0.3, s * 0.6], grain: 'x' });
    b.add(block(2.0, 0.34, 0.12, 0.04), C.red, { pos: [0, 0.7, s * 0.6], grain: 'x' });
    b.add(block(0.12, 0.8, 1.16, 0.04), C.wood, { raw: true, pos: [s * 0.95, 0.48, 0], grain: 'z' });
    for (const x of [-0.8, 0.8]) b.add(block(0.16, 0.86, 0.1, 0.03), C.woodPale, { raw: true, pos: [x, 0.46, s * 0.68] });
  }
  const cols = [C.red, C.orange, C.yellow, C.green, 0x3f9fa6, C.blue];
  // the dominoes come last, so a shorter draw range empties the crate one by one
  const before = b.parts.reduce((n, g) => n + g.attributes.position.count, 0);
  cols.forEach((c, i) => b.add(block(0.2, 1.36, 0.86, 0.05), c, { pos: [-0.68 + i * 0.27, 0.82, 0.02 * (i % 2)], rot: [0, 0, 0.06 - 0.02 * i] }));
  const total = b.parts.reduce((n, g) => n + g.attributes.position.count, 0);
  crate = b.build();
  crate.userData = { before, each: (total - before) / cols.length, count: cols.length };
  return crate;
}

/** A crate of its own for one stretch: its own copy, so its fill level and disposal are separate. */
export function crateFor(Builder) {
  const src = crateGeometry(Builder), g = new THREE.BufferGeometry();
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k].clone());
  g.boundingSphere = src.boundingSphere;
  g.userData = src.userData;
  return g;
}
/** Leave `n` of the dominoes in the crate. */
export function fillCrate(g, n) { const u = g.userData; g.setDrawRange(0, u.before + u.each * Math.max(0, Math.min(u.count, n))); }
