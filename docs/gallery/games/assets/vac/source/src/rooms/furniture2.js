import * as THREE from 'three';
import { P, rgb } from '../palette.js';

// Second and third versions of the big pieces, so the same room never looks quite the same twice,
// plus a few things that stand around. Same conventions as furniture.js.

const ball = (r, n = 22) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));
const circle = (r, y, n = 32, x = 0, z = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });

/** Corner sofa: two seats and a chaise on side e (+1 right, -1 left). */
export function sectional(k, e = 1) {
  const W = 8.4;
  k.box(W - 0.8, 0.85, 3.0, 0, 0.3, 0.1, { r: 0.14, top: 0, foot: 0.5, edges: 0 });
  k.box(W - 0.2, 2.55, 0.85, 0, 0.3, -1.35, { r: 0.38 });
  k.box(2.75, 0.85, 5.3, e * (W / 2 - 1.5), 0.3, 1.3, { r: 0.3, foot: 0.6, edges: 0.6, top: 0 });
  k.box(2.65, 0.5, 4.75, e * (W / 2 - 1.5), 1.15, 1.45, { r: 0.32, foot: 0.5, edges: 0.4, gain: 0.85 });
  for (let i = 0; i < 2; i++) {
    const x = -e * (W / 2 - 1.95 - i * 2.42);
    k.box(2.34, 0.5, 2.45, x, 1.15, 0.36, { r: 0.24, foot: 0.5, edges: 0.4, gain: 0.75 });
    k.box(2.2, 1.15, 0.4, x, 1.7, -0.75, { r: 0.2, foot: 0, edges: 0.35, gain: 0.6 });
  }
  k.box(0.9, 1.7, 3.2, -e * (W / 2 - 0.45), 0.15, 0.1, { r: 0.36 });
  // a blanket thrown over the chaise
  const c = { color: rgb(P.magenta), width: 0.055 };
  for (const z of [1.5, 2.1, 2.7, 3.3]) k.curve([[e * (W / 2 - 2.75), 1.68, z], [e * (W / 2 - 1.5), 1.71, z + 0.12], [e * (W / 2 - 0.22), 1.68, z], [e * (W / 2 - 0.12), 0.8, z + 0.06]], z === 1.5 || z === 3.3 ? 0.8 : 0.35, c);
  k.solidBox(W, 3.5, 0, -0.05);
  k.solidBox(2.75, 3.4, e * (W / 2 - 1.5), 2.3);
}

/** Round glass coffee table on three splayed legs, low enough to make the cat duck. */
export function roundCoffee(k, r = 2.35, h = 1.65) {
  k.cyl(r, r, 0.14, 0, h - 0.14, 0, { glass: true, foot: 0.45, n: 44 });
  k.path(circle(r - 0.28, h + 0.005, 44), 0.25, { closed: true, width: 0.05 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.52, x = Math.cos(a) * r * 0.86, z = Math.sin(a) * r * 0.86;
    k.seg([x * 0.62, h - 0.14, z * 0.62], [x, 0.03, z], 0.9, { width: 0.1 });
    k.solidRound(0.1, x, z, { leg: true });
  }
}

/** Lamp on a long arc with a dome over the room. */
export function arcLamp(k, e = 1) {
  k.cyl(0.82, 0.78, 0.2, 0, 0, 0, { foot: 0.9 });
  k.curve([[0, 0.2, 0], [0.05 * e, 3.2, 0], [0.8 * e, 5.2, 0.2], [2.3 * e, 5.7, 0.5], [3.3 * e, 5.0, 0.8]], 1, { width: 0.1, n: 26 });
  k.cyl(0.95, 0.3, 0.62, 3.32 * e, 4.35, 0.82, { glass: true, foot: 1 });
  k.solidRound(0.82, 0, 0);
}

/** Tripod lamp with a glass ball. */
export function ballLamp(k) {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.4; k.seg([Math.cos(a) * 0.1, 3.4, Math.sin(a) * 0.1], [Math.cos(a) * 0.72, 0.03, Math.sin(a) * 0.72], 0.9, { width: 0.09 }); }
  k.path(circle(0.36, 1.75, 18), 0.35, { closed: true, width: 0.045 });
  k.ball(0.72, 0, 4.1, 0);
  k.ring(0.22, 3.42, 0.7, { n: 16 });
  k.solidRound(0.72, 0, 0);
}

/** Old tube television with rabbit ears on a little chest of drawers. */
export function tube(k) {
  k.box(4.4, 1.35, 1.9, 0, 0.18, 0, { r: 0.08 });
  for (const y of [0.45, 0.95]) { k.path([[-1.95, y, 0.97], [1.95, y, 0.97]], 0.35, { width: 0.05 }); k.dot(0, y + 0.26, 0.98, P.white, 0.9, 0.1); }
  k.box(3.7, 2.6, 1.6, 0, 1.6, -0.05, { r: 0.22 });
  // bulging screen, dials, speaker slots
  const scr = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, p = (v, q) => Math.sign(v) * Math.abs(v) ** q; return [-0.42 + p(Math.cos(a), 0.42) * 1.16, 2.92 + p(Math.sin(a), 0.42) * 0.96, 0.77]; });
  k.path(scr, 0.9, { closed: true });
  k.curve([[-1.2, 3.5, 0.78], [-0.9, 3.62, 0.78], [-0.4, 3.66, 0.78]], 0.35, { width: 0.05 });
  for (const y of [3.5, 2.98]) k.path(Array.from({ length: 15 }, (_, i) => [1.3 + Math.cos(i * 0.4488) * 0.18, y + Math.sin(i * 0.4488) * 0.18, 0.77]), 0.7, { width: 0.05 });
  for (const y of [2.05, 2.2, 2.35, 2.5]) k.seg([1.08, y, 0.77], [1.52, y, 0.77], 0.35, { width: 0.04 });
  k.dot(1.3, 2.7, 0.78, P.red, 2.6, 0.14);
  for (const s of [1, -1]) { k.seg([0.1 * s, 4.2, -0.2], [1.25 * s, 5.9, -0.35], 0.85, { width: 0.06 }); k.dot(1.25 * s, 5.9, -0.35, P.white, 0.9, 0.12); }
  k.solidBox(4.4, 2.0, 0, 0);
}

export function stool(k) {
  k.cyl(0.78, 0.82, 0.2, 0, 1.75, 0, { n: 26 });
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; k.seg([Math.cos(a) * 0.5, 1.75, Math.sin(a) * 0.5], [Math.cos(a) * 0.78, 0.03, Math.sin(a) * 0.78], 0.85, { width: 0.08 }); }
  k.path(circle(0.66, 0.75, 20), 0.5, { closed: true, width: 0.05 });
  k.solidRound(0.85, 0, 0);
}

/** Wall cupboards above a counter, one door ajar. */
export function wallUnits(k, w) {
  k.box(w, 1.9, 1.0, 0, 4.4, -0.65, { r: 0.04, foot: 1 });
  const n = Math.round(w / 1.9);
  for (let i = 1; i < n; i++) k.seg([-w / 2 + (i / n) * w, 4.45, -0.14], [-w / 2 + (i / n) * w, 6.25, -0.14], 0.5, { width: 0.05 });
  for (let i = 0; i < n; i++) k.dot(-w / 2 + ((i + (i % 2 ? 0.2 : 0.8)) / n) * w, 4.75, -0.13, P.white, 0.9, 0.1);
  const x = -w / 2 + w / n;
  k.path([[x, 4.45, -0.12], [x + 0.5, 4.45, 0.75], [x + 0.5, 6.25, 0.75], [x, 6.25, -0.12]], 0.8, {});
}

/** Teddy bear sitting on the floor, face toward +Z. */
export function teddy(k, hex = P.amber) {
  const o = { line: rgb(hex), gain: 0.95 };
  k.blob(ball(0.82), { ...o, pos: [0, 0.8, 0], scale: [1, 1.02, 0.9] });
  k.blob(ball(0.66), { ...o, pos: [0, 2.0, 0.08], scale: [1.08, 0.96, 0.95] });
  for (const s of [1, -1]) {
    k.blob(ball(0.24, 16), { ...o, pos: [s * 0.52, 2.52, 0] });
    k.blob(ball(0.3, 16), { ...o, pos: [s * 0.82, 1.1, 0.28], scale: [0.82, 1.45, 0.85], rot: [0.5, 0, s * 0.5] });
    k.blob(ball(0.36, 16), { ...o, pos: [s * 0.55, 0.34, 0.85], scale: [0.85, 0.85, 1.5] });
    k.dot(s * 0.22, 2.12, 0.68, P.white, 1.1, 0.11);
    k.path(circle(0.17, 0, 14).map(([x, , z]) => [s * 0.57 + x, 0.36 + z, 1.4]), 0.5, { closed: true, color: rgb(hex), width: 0.045 });
  }
  k.blob(ball(0.25, 16), { ...o, pos: [0, 1.84, 0.6], scale: [1.15, 0.85, 0.75] });
  k.dot(0, 1.94, 0.8, P.white, 0.9, 0.12);
  k.curve([[-0.14, 1.76, 0.8], [0, 1.7, 0.83], [0.14, 1.76, 0.8]], 0.7, { color: rgb(hex), width: 0.045 });
  // stitched tummy and a bow
  k.path(circle(0.42, 0, 20).map(([x, , z]) => [x, 0.82 + z, 0.74 - (x * x + z * z) * 0.35]), 0.4, { closed: true, color: rgb(hex), width: 0.05 });
  k.path([[0, 1.46, 0.72], [-0.34, 1.62, 0.66], [-0.34, 1.3, 0.66], [0, 1.46, 0.72], [0.34, 1.62, 0.66], [0.34, 1.3, 0.66]], 0.9, { closed: true, color: rgb(P.magenta), width: 0.06 });
  k.solidRound(1.15, 0, 0.2);
}

/** Toy rocket on three fins. */
export function rocket(k, hex = P.cyan) {
  const c = rgb(hex), m = { color: c };
  const prof = [[0.42, 0.75], [0.66, 1.2], [0.8, 2.1], [0.74, 3.0], [0.5, 3.8], [0.18, 4.4], [0.01, 4.62]];
  k.body(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 24));
  for (const [r, y, g] of [[0.42, 0.75, 0.8], [0.79, 1.9, 0.4], [0.75, 2.95, 0.9], [0.51, 3.78, 0.5]]) k.path(circle(r, y, 28), g, { closed: true, ...m });
  for (let i = 0; i + 1 < prof.length; i++) k.lines.side(k.pt(0, prof[i][1], 0), prof[i][0], prof[i + 1][0], prof[i + 1][1] - prof[i][1], c, 0.95, 0.075);
  k.path(circle(0.26, 0, 18).map(([x, , z]) => [x, 2.45 + z, 0.8 - x * x * 0.4]), 1, { closed: true, color: rgb(P.white) });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + 1.571, C = Math.cos(a), S = Math.sin(a), q = (r, y) => [C * r, y, S * r];
    const f = [q(0.66, 1.75), q(1.3, 0.9), q(1.38, 0.05), q(0.95, 0.55), q(0.5, 0.85)];
    const g = new THREE.BufferGeometry(); const v = [];
    for (let t = 1; t + 1 < f.length; t++) v.push(...f[0], ...f[t], ...f[t + 1], ...f[0], ...f[t + 1], ...f[t]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); k.body(g);
    k.path(f, 1, { closed: true, color: rgb(P.magenta) });
  }
  k.solidRound(1.2, 0, 0);
}

/** Beach ball with segments. */
export function beachBall(k, r = 0.95) {
  k.ball(r, 0, r, 0, { line: rgb(P.cyan) });
  const C = [P.amber, P.magenta, P.cyan];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + 0.3; k.path(Array.from({ length: 25 }, (_, j) => { const p = (j / 24) * Math.PI * 2; return [Math.cos(a) * Math.cos(p) * r * 1.01, r + Math.sin(p) * r * 1.01, Math.sin(a) * Math.cos(p) * r * 1.01]; }), 0.6, { color: rgb(C[i]), width: 0.055 }); }
  k.path(circle(0.2, r * 1.98, 14), 0.8, { closed: true, color: rgb(P.white), width: 0.05 });
  k.solidRound(r, 0, 0);
}

/** Telescope on a tripod, looking up at the window. */
export function telescope(k) {
  const top = [0, 2.7, 0];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.6; k.seg(top, [Math.cos(a) * 1.0, 0.03, Math.sin(a) * 1.0], 0.9, { width: 0.1 }); k.seg([Math.cos(a) * 0.42, 1.55, Math.sin(a) * 0.42], [Math.cos(a + 2.094) * 0.42, 1.55, Math.sin(a + 2.094) * 0.42], 0.35, { width: 0.05 }); }
  k.rod([-0.9, 2.2, 0.25], [0.9, 3.9, -0.5], 0.26, 0.26);
  k.rod([0.9, 3.9, -0.5], [1.42, 4.4, -0.72], 0.34, 0.36);
  k.rod([-1.25, 1.87, 0.4], [-0.9, 2.2, 0.25], 0.13, 0.17, { gain: 0.9, line: rgb(P.amber) });
  k.rod([-0.4, 3.0, 0.05], [0.35, 3.72, -0.28], 0.07, 0.07, { gain: 0.7, caps: [0.6, 0.6] });
  k.solidRound(1.1, 0, 0);
}

/** Front-loading washing machine; the drum itself is a live part. */
export function washer(k) {
  k.box(2.7, 3.2, 2.3, 0, 0.05, 0, { r: 0.12 });
  k.path([[-1.2, 2.68, 1.17], [1.2, 2.68, 1.17]], 0.5, { width: 0.05 });
  k.path([[-1.15, 2.8, 1.17], [-0.4, 2.8, 1.17], [-0.4, 3.1, 1.17], [-1.15, 3.1, 1.17]], 0.45, { closed: true, width: 0.045 });
  k.dot(0.95, 2.95, 1.18, P.green, 1.6, 0.12);
  const ring = (r, z, g) => k.path(circle(r, 0, 36).map(([x, , y]) => [x, 1.42 + y, z]), g, { closed: true });
  ring(0.95, 1.18, 1); ring(0.78, 1.22, 0.5);
  k.solidBox(2.7, 2.4, 0, 0);
}

/** Coat tree with a hat and a scarf. */
export function coatTree(k) {
  k.seg([0, 0.1, 0], [0, 5.4, 0], 1, { width: 0.12 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.4, C = Math.cos(a), S = Math.sin(a);
    k.curve([[0, 0.5, 0], [C * 0.45, 0.35, S * 0.45], [C * 0.8, 0.05, S * 0.8]], 0.8, { width: 0.09 });
    k.curve([[0, 4.5, 0], [C * 0.45, 4.55, S * 0.45], [C * 0.65, 5.0, S * 0.65]], 0.9, { width: 0.08 });
  }
  k.body(ball(0.42, 16), { pos: [0.5, 5.05, 0.35], scale: [1, 0.6, 1] });
  k.path(circle(0.72, 5.0, 24, 0.5, 0.35), 0.95, { closed: true, color: rgb(P.amber) });
  k.curve([[0.1, 5.02, 0.35], [0.22, 5.4, 0.35], [0.78, 5.4, 0.35], [0.9, 5.02, 0.35]], 0.9, { color: rgb(P.amber) });
  for (const o of [0, 0.22]) k.curve([[-0.5 - o, 4.9, 0.2], [-0.62 - o, 4.0, 0.3], [-0.45 - o, 3.1, 0.25], [-0.6 - o, 2.4, 0.3]], 0.85, { color: rgb(P.magenta), width: 0.06 });
  k.solidRound(0.82, 0, 0);
}

/** Hanging egg chair in its frame. */
export function eggChair(k) {
  k.path(circle(1.35, 0.03, 34), 0.9, { closed: true, width: 0.1 });
  k.curve([[0, 0.05, -1.35], [0, 3.2, -1.75], [0, 5.5, -1.3], [0, 5.75, -0.1]], 1, { width: 0.12, n: 22 });
  k.seg([0, 5.75, -0.1], [0, 4.7, -0.05], 0.6, { width: 0.05 });
  const egg = (t, p) => { const r = 1.18 * Math.sin(p) * (1 + 0.12 * Math.cos(p)); return [Math.cos(t) * r, 2.75 - Math.cos(p) * -1.95, Math.sin(t) * r * 0.9 - 0.15]; };
  k.body(new THREE.SphereGeometry(1.1, 18, 14, 0.15, Math.PI - 0.3), { pos: [0, 2.75, -0.15], scale: [1.05, 1.7, 0.95], rot: [0, Math.PI, 0] });
  for (let i = 0; i < 9; i++) { const t = Math.PI + (i / 8) * Math.PI; k.path(Array.from({ length: 17 }, (_, j) => egg(t, (j / 16) * Math.PI)), i === 0 || i === 8 ? 1 : 0.35, { width: i === 0 || i === 8 ? 0.09 : 0.05 }); }
  for (const p of [0.7, 1.2, 1.7, 2.2, 2.6]) k.path(Array.from({ length: 13 }, (_, i) => egg(Math.PI + (i / 12) * Math.PI, p)), 0.3, { width: 0.045 });
  k.path(circle(0.85, 1.65, 24, 0, 0.1), 0.8, { closed: true, color: rgb(P.amber) });
  k.solidRound(1.4, 0, 0);
}

/** Something hanging on a wall peg: 0 coat, 1 hooded raincoat, 2 bag. `e` is the side of its wall. */
export function coat(k, kind, hex, e) {
  const line = rgb(hex), o = { color: line, width: 0.055 };
  k.seg([e * 0.78, 3.75, 0], [0, 3.62, 0], 0.7, { width: 0.06 });
  k.curve([[0, 3.62, 0], [0.09, 3.72, 0], [0.02, 3.8, 0]], 0.7, { width: 0.045 });
  if (kind === 2) {
    k.curve([[-0.36, 2.2, 0.1], [-0.2, 3.3, 0.1], [0, 3.6, 0.1], [0.2, 3.3, 0.1], [0.36, 2.2, 0.1]], 0.9, o);
    k.panel([[-0.5, 2.3], [-0.58, 1.35], [0.58, 1.35], [0.5, 2.3]], 0.3, { line, pos: [0, 0, -0.1] });
    k.path([[-0.53, 2.0, 0.21], [0, 1.82, 0.21], [0.53, 2.0, 0.21]], 0.6, o);
    k.dot(0, 1.84, 0.22, P.white, 1, 0.12);
    return;
  }
  const hood = kind === 1 ? [[-0.2, 3.4], [-0.26, 3.66], [0, 3.82], [0.26, 3.66], [0.2, 3.4]] : [[-0.16, 3.42], [0.16, 3.42]];
  k.panel([[-0.55, 3.2], ...hood, [0.55, 3.2], [0.8, 2.1], [0.56, 2.02], [0.46, 2.6], [0.54, 1.25], [-0.54, 1.25], [-0.46, 2.6], [-0.56, 2.02], [-0.8, 2.1]].reverse(), 0.16, { line, pos: [0, 0, -0.08], back: 0.2 });
  k.seg([0, 3.36, 0.09], [0, 1.27, 0.09], 0.5, o);
  for (const y of [2.95, 2.5, 2.05]) k.dot(0.1, y, 0.1, P.white, 0.8, 0.085);
  for (const x of [-0.32, 0.32]) k.seg([x - 0.12, 1.95, 0.09], [x + 0.12, 1.95, 0.09], 0.6, o);
}
