import * as THREE from 'three';
import { P, rgb } from '../palette.js';

// Every piece stands on y = 0 around its own origin and faces +Z. Sizes are in robot units: the
// robot is 2.4 wide and 0.65 tall, so things with legs of 1.6 or more can be driven under.

export function sofa(k, w = 8.6, { seats = 3, pillows = true } = {}) {
  k.shade = P.body;
  const s = (w - 1.9) / seats;
  k.box(w - 1.2, 0.85, 3.0, 0, 0.3, 0.15, { r: 0.12, top: 0, foot: 0.5, edges: 0 });
  k.box(w - 0.9, 2.95, 0.95, 0, 0.3, -1.25, { r: 0.3 });
  for (let i = 0; i < seats; i++) {
    const x = (i - (seats - 1) / 2) * s;
    k.box(s - 0.08, 0.5, 2.45, x, 1.15, 0.42, { r: 0.22, foot: 0.5, edges: 0.4, gain: 0.75 });
    k.box(s - 0.2, 1.35, 0.4, x, 1.7, -0.68, { r: 0.18, foot: 0, edges: 0.35, gain: 0.6 });
  }
  for (const e of [1, -1]) k.box(0.95, 1.95, 3.35, e * (w / 2 - 0.5), 0.15, 0.1, { r: 0.36 });
  if (pillows) {
    cushion(k, -w / 2 + 1.75, 1.7, -0.25, 0.35, P.white);
    cushion(k, w / 2 - 1.8, 1.7, -0.25, -0.3, P.magenta);
  }
  for (const [x, z] of [[1, 1], [-1, 1]]) k.seg([x * (w / 2 - 0.4), 0, z * 1.5], [x * (w / 2 - 0.4), 0.2, z * 1.5], 0.8);
  k.solidBox(w, 3.5, 0, 0);
}

/** Square throw pillow leaning back: pinched sides, a stitched cross. */
function cushion(k, x, y, z, ry, hex) {
  const c = { color: rgb(hex), width: 0.06 }, q = 0.62, pts = [];
  for (let e = 0; e < 4; e++) for (let i = 0; i < 6; i++) {
    const t = i / 6, b = q * (1 - 0.13 * Math.sin(t * Math.PI)), u = -q + 2 * q * t;
    pts.push([[u, -b], [b, u], [-u, b], [-b, -u]][e]);
  }
  k.in(x, y + q * 0.92, z, ry, () => {
    const lean = (a, b, d) => [a, b * 0.92, d - b * 0.38];
    k.panel(pts, 0.24, { rot: [-0.39, 0, 0], pos: [0, 0, -0.12], line: rgb(hex), gain: 0.85, back: 0 });
    k.path([lean(-0.3, 0.3, 0.14), lean(0, 0, 0.14), lean(0.3, -0.3, 0.14)], 0.35, c);
    k.path([lean(-0.3, -0.3, 0.14), lean(0, 0, 0.14), lean(0.3, 0.3, 0.14)], 0.35, c);
  });
}

/** Table on four thin legs with a see-through top. */
export function table(k, w, d, h, { r = 0.18, gain = 1, thick = 0.16 } = {}) {
  k.box(w, thick, d, 0, h - thick, 0, { r, glass: true, foot: 0.45, edges: 0.5, gain });
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = sx * (w / 2 - 0.3), z = sz * (d / 2 - 0.3);
    k.seg([x * 0.96, h - thick, z * 0.96], [x, 0.02, z], gain * 0.9, { width: 0.1 });
    k.solidRound(0.1, x, z, { leg: true });
  }
}

export function roundTable(k, r, h) {
  k.cyl(r, r, 0.14, 0, h - 0.14, 0, { glass: true, foot: 0.4 });
  k.cyl(0.16, 0.16, h - 0.2, 0, 0.06, 0, { top: 0, foot: 0, sides: 0.7, n: 10 });
  k.cyl(0.75, 0.55, 0.12, 0, 0, 0, { top: 0.5 });
  k.solidRound(0.75, 0, 0);
}

export function chair(k, { h = 1.55, back = 3.3 } = {}) {
  k.box(1.7, 0.16, 1.7, 0, h, 0, { r: 0.2, foot: 0.4 });
  for (const sx of [1, -1]) {
    k.seg([sx * 0.7, h, 0.7], [sx * 0.78, 0.02, 0.78], 0.85, { width: 0.09 });
    k.seg([sx * 0.7, h, -0.72], [sx * 0.78, 0.02, -0.85], 0.7, { width: 0.09 });
    k.seg([sx * 0.7, h, -0.75], [sx * 0.66, back, -1.0], 1, { width: 0.1 });
  }
  k.box(1.5, 0.5, 0.12, 0, back - 0.45, -0.98, { r: 0.05, foot: 0.8 });
  k.seg([-0.68, (h + back) / 2 - 0.1, -0.87], [0.68, (h + back) / 2 - 0.1, -0.87], 0.6);
  k.solidBox(1.75, 1.85, 0, -0.05);
}

export function floorLamp(k, h = 5.2) {
  k.cyl(0.72, 0.68, 0.14, 0, 0, 0, { foot: 0.9 });
  k.seg([0, 0.14, 0], [0, h - 1, 0], 1, { width: 0.09 });
  k.cyl(1.02, 0.55, 1.25, 0, h - 1.1, 0, { glass: true, foot: 1 });
  k.seg([0.45, h - 1.1, 0.2], [0.45, h - 1.75, 0.2], 0.6, { width: 0.04 });
  k.solidRound(0.72, 0, 0);
}

export function tv(k) {
  k.box(5.8, 0.95, 1.5, 0, 0.16, 0, { r: 0.1 });
  for (const x of [-0.95, 0.95]) k.seg([x, 0.3, 0.76], [x, 1.0, 0.76], 0.4);
  k.box(1.5, 0.14, 0.7, 0, 1.11, -0.1, { r: 0.1, gain: 0.5 });
  k.box(5.4, 3.1, 0.2, 0, 1.3, -0.15, { r: 0.05, foot: 1 });
  k.path([[-2.55, 1.5, -0.03], [2.55, 1.5, -0.03], [2.55, 4.26, -0.03], [-2.55, 4.26, -0.03]], 0.35, { closed: true });
  k.dot(2.35, 1.4, 0.0, P.red, 2.6, 0.15); // standby
  k.solidBox(5.8, 1.6, 0, 0);
}

export function bookshelf(k, r, w = 4.6, h = 5.4) {
  k.box(w, h, 1.3, 0, 0, 0, { r: 0.04 });
  const rows = 4, H = h / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * H + 0.12;
    if (i) k.seg([-w / 2 + 0.1, y, 0.67], [w / 2 - 0.1, y, 0.67], 0.65);
    let x = -w / 2 + 0.25;
    while (x < w / 2 - 0.5) {
      if (r.chance(0.12)) { x += 0.6; continue; }
      const bw = r.float(0.16, 0.36), bh = H * r.float(0.55, 0.84), lean = r.chance(0.1) ? 0.2 : 0;
      const c = r.chance(0.16) ? rgb(r.pick([P.magenta, P.amber, P.cyan])) : k.accent;
      k.path([[x, y, 0.68], [x + lean, y + bh, 0.68], [x + bw + lean, y + bh, 0.68], [x + bw, y, 0.68]], 0.42, { color: c, width: 0.05 });
      x += bw + 0.05;
    }
  }
  k.solidBox(w, 1.4, 0, 0);
}

export function rug(k, w, d, r = 0.3) {
  k.path(rectPts(w, d, r, 0.012), 0.42, { closed: true });
  k.path(rectPts(w - 0.6, d - 0.6, Math.max(0.05, r - 0.15), 0.012), 0.2, { closed: true });
  for (const s of [1, -1]) for (let x = -w / 2 + 0.2; x < w / 2; x += 0.42) k.seg([x, 0.012, s * d / 2], [x, 0.012, s * (d / 2 + 0.28)], 0.16, { width: 0.045 });
}

export function rectPts(w, d, r, y, n = 5) {
  const out = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) {
    const a = (a0 + i / n) * Math.PI / 2;
    out.push([sx * (w / 2 - r) + Math.cos(a) * r, y, sz * (d / 2 - r) + Math.sin(a) * r]);
  }
  return out;
}

/** Potted plants; kind 0 broad leaves, 1 snake plant, 2 cactus, 3 monstera, 4 ball cactus, 5 palm. */
export function plant(k, r, kind = 0, s = 1) {
  const pot = rgb(r.pick([P.amber, P.amber, P.magenta, P.cyan]));
  k.at(0, 0, 0, 0, s);
  const top = kind === 2 || kind === 4 ? 0.85 : 1.05;
  k.cyl(0.52, 0.74, top, 0, 0, 0, { line: pot, gain: 0.85 });
  k.ring(0.66, top - 0.02, 0.35, { color: pot });
  if (kind === 0) {
    const n = 11;
    for (let i = 0; i < n; i++) k.leaf(0, top, 0, i * 2.4, { len: r.float(1.7, 2.5), wid: 0.34, lift: 1.35 - (i / n) * 0.75, droop: 0.9 + i * 0.05 });
  } else if (kind === 1) {
    for (let i = 0; i < 9; i++) { const a = i * 2.4; k.leaf(Math.cos(a) * 0.26, top, Math.sin(a) * 0.26, a, { len: r.float(1.8, 2.9), wid: 0.19, lift: 1.48, droop: 0.12, rib: 0.35 }); }
  } else if (kind === 2) {
    k.cyl(0.36, 0.34, 1.9, 0, top, 0, { top: 0.6 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047; k.seg([Math.cos(a) * 0.35, top, Math.sin(a) * 0.35], [Math.cos(a) * 0.34, top + 1.9, Math.sin(a) * 0.34], 0.3, { width: 0.045 }); }
    for (const [x, y0, y1] of [[0.85, 0.75, 1.55], [-0.8, 0.45, 1.3]]) { k.rod([Math.sign(x) * 0.3, top + y0, 0], [x, top + y0, 0], 0.19); k.cyl(0.2, 0.19, y1 - y0, x, top + y0, 0, { foot: 0 }); }
    k.dot(0, top + 1.95, 0, P.magenta, 1.6, 0.3);
  } else if (kind === 3) {
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + 0.4, L = r.float(1.2, 1.9); const e = [Math.cos(a) * L * 0.75, top + L * 0.95 - i * 0.07, Math.sin(a) * L * 0.75]; k.curve([[0, top, 0], [e[0] * 0.35, top + L * 0.7, e[2] * 0.35], e], 0.6, { width: 0.05 }); k.leaf(...e, a, { len: 1.35, wid: 0.56, lift: 0.25, droop: 0.9, rib: 0.5 }); }
  } else if (kind === 4) {
    k.ball(0.62, 0, top + 0.42, 0, { gain: 0.9 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI; k.path(Array.from({ length: 11 }, (_, j) => { const p = (j / 10) * Math.PI; return [Math.cos(a) * Math.cos(p) * 0.63, top + 0.42 + Math.sin(p) * 0.63, Math.sin(a) * Math.cos(p) * 0.63]; }), 0.26, { width: 0.045 }); }
    for (let i = 0; i < 4; i++) k.dot(Math.cos(i * 1.6) * 0.16, top + 1.06, Math.sin(i * 1.6) * 0.16, P.magenta, 1.4, 0.2);
  } else {
    k.curve([[0, top, 0], [0.1, top + 1.2, 0.05], [-0.05, top + 2.4, 0]], 0.9, { width: 0.14 });
    for (let i = 0; i < 9; i++) k.leaf(-0.05, top + 2.4, 0, i * 0.7, { len: r.float(1.9, 2.5), wid: 0.2, lift: 0.75 - (i % 3) * 0.25, droop: 1.35, rib: 0.4 });
  }
  k.end();
  k.solidRound(0.82 * s, 0, 0);
}

export function counter(k, w) {
  k.box(w, 2.35, 2.3, 0, 0.12, 0, { r: 0.05, foot: 0.6 });
  k.box(w + 0.12, 0.16, 2.5, 0, 2.47, 0.06, { r: 0.06, foot: 0.7 });
  const n = Math.max(2, Math.round(w / 2.1));
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (i / n) * w + 0.12, x1 = -w / 2 + ((i + 1) / n) * w - 0.12;
    k.path([[x0, 0.3, 1.17], [x1, 0.3, 1.17], [x1, 2.25, 1.17], [x0, 2.25, 1.17]], 0.42, { closed: true, width: 0.05 });
    k.seg([(i % 2 ? x0 + 0.2 : x1 - 0.2), 1.6, 1.2], [(i % 2 ? x0 + 0.2 : x1 - 0.2), 2.0, 1.2], 0.8, { width: 0.06 });
  }
  // sink with a bent tap, two hob rings, a kettle
  k.path(rectPts(1.7, 1.2, 0.25, 2.65).map(([x, y, z]) => [x - w * 0.22, y, z]), 0.7, { closed: true, width: 0.05 });
  k.curve([[-w * 0.22, 2.65, -0.85], [-w * 0.22, 3.75, -0.85], [-w * 0.22, 3.85, -0.35], [-w * 0.22, 3.5, -0.2]], 0.9);
  for (const x of [0.2, 0.2 + 1.15]) { k.ring(0.42, 2.65, 0.75, { x: w * 0.12 + x, n: 24, width: 0.05 }); k.ring(0.22, 2.65, 0.4, { x: w * 0.12 + x, n: 16, width: 0.045 }); }
  k.in(w * 0.12 + 1.35, 2.65, 0, 0, () => {
    k.cyl(0.42, 0.3, 0.62, 0, 0, 0, { gain: 0.9, line: rgb(P.white) });
    k.curve([[-0.3, 0.55, 0], [-0.2, 1.05, 0], [0.2, 1.05, 0], [0.3, 0.55, 0]], 0.8, { color: rgb(P.white), width: 0.05 });
    k.seg([0.36, 0.3, 0], [0.72, 0.62, 0], 0.8, { color: rgb(P.white), width: 0.06 });
  });
  k.solidBox(w + 0.1, 2.5, 0, 0.05);
}

export function fridge(k) {
  k.box(3.1, 6.1, 2.7, 0, 0.1, 0, { r: 0.22 });
  k.path([[-1.5, 3.95, 1.37], [1.5, 3.95, 1.37]], 0.6);
  k.seg([1.1, 4.25, 1.4], [1.1, 5.2, 1.4], 0.9, { width: 0.1 });
  k.seg([1.1, 2.2, 1.4], [1.1, 3.6, 1.4], 0.9, { width: 0.1 });
  // the lower door is not quite shut
  const warm = rgb(P.lamp);
  k.seg([1.45, 0.25, 1.42], [1.45, 3.88, 1.42], 2.3, { color: warm, width: 0.11 });
  k.seg([-1.4, 3.9, 1.42], [1.45, 3.9, 1.42], 0.9, { color: warm, width: 0.05 });
  for (const [x, y, c] of [[-0.7, 5.2, P.magenta], [-0.2, 4.7, P.cyan], [-0.95, 4.6, P.green]]) k.path([[x, y, 1.38], [x + 0.28, y, 1.38], [x + 0.28, y + 0.28, 1.38], [x, y + 0.28, 1.38]], 0.7, { closed: true, color: rgb(c), width: 0.05 });
  k.solidBox(3.1, 2.9, 0, 0.05);
}

/** A jar lying on its side, open end toward +Z. */
export function jar(k) {
  k.rod([0, 0.72, -1.15], [0, 0.72, 0.75], 0.72, 0.72, { glass: true, caps: [1, 0.6] });
  k.rod([0, 0.72, 0.75], [0, 0.72, 1.0], 0.72, 0.56, { glass: true, caps: [0, 0], sides: 0.8 });
  k.rod([0, 0.72, 1.0], [0, 0.72, 1.22], 0.58, 0.58, { glass: true, caps: [0.7, 1] });
  k.in(1.5, 0, 1.0, 0.7, () => { k.cyl(0.62, 0.62, 0.2, 0, 0, 0, { gain: 0.9 }); k.ring(0.45, 0.22, 0.4, { n: 24 }); });
  k.solidBox(1.45, 2.4, 0, 0);
}

export function block(k, size, letter, color, ry = 0) {
  const s = size;
  const c = { color: rgb(color), width: 0.065 };
  k.at(0, 0, 0, ry);
  k.box(s, s, s, 0, 0, 0, { r: 0.1, line: rgb(color) });
  const m = 0.16 * s, z = s / 2 + 0.015;
  k.path([[-s / 2 + m, m, z], [s / 2 - m, m, z], [s / 2 - m, s - m, z], [-s / 2 + m, s - m, z]], 0.4, { closed: true, ...c });
  const G = { A: [[[-0.5, -0.6], [0, 0.6], [0.5, -0.6]], [[-0.28, -0.1], [0.28, -0.1]]], B: [[[-0.4, -0.6], [-0.4, 0.6], [0.2, 0.6], [0.4, 0.32], [0.2, 0.02], [-0.4, 0.02]], [[0.2, 0.02], [0.5, -0.28], [0.2, -0.6], [-0.4, -0.6]]],
    C: [[[0.45, 0.42], [0.1, 0.6], [-0.3, 0.45], [-0.48, 0], [-0.3, -0.45], [0.1, -0.6], [0.45, -0.42]]], Z: [[[-0.45, 0.55], [0.45, 0.55], [-0.45, -0.55], [0.45, -0.55]]], '☆': [Array.from({ length: 11 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? 0.26 : 0.64; return [Math.sin(a) * q, Math.cos(a) * q]; })] }[letter] ?? [];
  for (const st of G) {
    k.path(st.map(([x, y]) => [x * s * 0.42, s / 2 + y * s * 0.42, z]), 0.95, c);
    k.path(st.map(([x, y]) => [x * s * 0.42, s + 0.015, -y * s * 0.42]), 0.6, c);
  }
  k.end();
}

export function tent(k) {
  const R = 2.25, H = 4.7;
  const foot = (i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; return [Math.cos(a) * R * 1.2, 0, Math.sin(a) * R * 1.2]; };
  const apex = [0, H - 0.75, 0];
  const faces = [];
  for (const [i, j] of [[1, 2], [2, 3], [3, 0]]) faces.push(...foot(i), ...apex, ...foot(j));
  // front face has an opening
  const f0 = foot(0), f1 = foot(1);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const q0 = mix(f1, f0, 0.26), q1 = mix(f1, f0, 0.74), top = mix([0, 0, f0[2]], apex, 0.62);
  faces.push(...f1, ...q0, ...apex, ...q0, ...top, ...apex, ...q1, ...f0, ...apex, ...top, ...q1, ...apex);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces, 3));
  g.computeVertexNormals();
  k.body(g, {});
  for (let i = 0; i < 4; i++) {
    const a = foot(i), b = foot((i + 1) % 4);
    const tip = mix(a, apex, 1.22);
    k.seg(a, tip, 1, { width: 0.1 });
    if (i === 0) { k.seg(f1, q0, 0.8); k.seg(q1, f0, 0.8); } else k.seg(a, b, 0.7);
  }
  k.path([q0, top, q1], 1);
  // flap folded aside, stripes
  for (const t of [0.3, 0.52]) for (const [i, j] of [[3, 0], [1, 2]]) k.seg(mix(foot(i), apex, t), mix(foot(j), apex, t), 0.35, { color: rgb(P.amber) });
  k.curve([q1, mix(q1, f0, 0.5), mix(top, f0, 0.35), top], 0.6, { color: rgb(P.amber) });
  // pennants on the front edge
  for (const s of [0, 1]) for (let i = 1; i < 5; i++) { const p = mix(s ? f0 : f1, apex, i * 0.17 + 0.08); k.path([p, [p[0] + 0.02, p[1] - 0.34, p[2] + 0.12], [p[0] + (s ? -0.26 : 0.26), p[1] - 0.02, p[2] + 0.05]], 0.7, { color: rgb([P.cyan, P.amber, P.green][i % 3]), width: 0.045 }); }
  k.solidBox(R * 1.7 + 0.15, R * 1.7 + 0.15, 0, 0);
}

export function chest(k) {
  k.box(3.4, 1.5, 1.9, 0, 0, 0, { r: 0.12 });
  k.box(3.5, 0.42, 2.0, 0, 1.52, 0, { r: 0.16, foot: 0.6 });
  k.path(Array.from({ length: 11 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? 0.17 : 0.42; return [Math.sin(a) * q, 0.82 + Math.cos(a) * q, 0.97]; }), 0.9, { color: rgb(P.amber), width: 0.05 });
  k.solidBox(3.5, 2.0, 0, 0);
}

export function desk(k, w = 7, d = 3.2, h = 2.75) {
  k.box(w, 0.18, d, 0, h - 0.18, 0, { r: 0.08, glass: true, foot: 0.5 });
  for (const s of [1, -1]) { k.box(0.18, h - 0.2, d - 0.3, s * (w / 2 - 0.2), 0, 0, { r: 0.03, gain: 0.8 }); k.solidBox(0.2, d - 0.3, s * (w / 2 - 0.2), 0); }
  k.box(1.5, 0.5, d - 0.6, w / 2 - 1.15, h - 0.7, 0, { r: 0.03, gain: 0.45 });
  // keyboard, mug, small lamp
  k.path(rectPts(1.9, 0.6, 0.08, h + 0.03).map(([x, y, z]) => [x, y, z + 0.75]), 0.6, { closed: true, width: 0.045 });
  for (const z of [0.6, 0.75, 0.9]) k.seg([-0.85, h + 0.03, z], [0.85, h + 0.03, z], 0.22, { width: 0.04 });
  k.cyl(0.2, 0.2, 0.42, 1.75, h, 0.75, { line: rgb(P.amber), n: 16 });
  k.path([[-w / 2 + 0.9, h, -0.5], [-w / 2 + 0.6, h + 1.25, -0.5], [-w / 2 + 1.5, h + 1.9, -0.25]], 0.9, { width: 0.06 });
  k.rod([-w / 2 + 1.35, h + 2.0, -0.3], [-w / 2 + 1.7, h + 1.62, -0.16], 0.12, 0.4);
  k.cyl(0.36, 0.34, 0.08, -w / 2 + 0.9, h, -0.5, { n: 18 });
}

export function books(k, r, n = 6) {
  let y = 0;
  for (let i = 0; i < n; i++) {
    const h = r.float(0.2, 0.36), w = r.float(1.25, 1.65), d = r.float(0.95, 1.2);
    k.box(w, h, d, r.float(-0.08, 0.08), y, r.float(-0.08, 0.08), { r: 0.04, ry: r.float(-0.28, 0.28), gain: 0.8, foot: i ? 0.3 : 0.8, line: rgb(r.pick([P.green, P.green, P.amber, P.cyan, P.magenta])) });
    y += h;
  }
  k.solidRound(0.92, 0, 0);
  return y;
}

export function globe(k) {
  k.cyl(0.62, 0.5, 0.16, 0, 0, 0, {});
  k.seg([0, 0.16, 0], [0, 0.6, 0], 0.9, { width: 0.1 });
  k.ball(0.95, 0, 1.65, 0);
  for (const t of [-0.5, 0, 0.5]) k.ring(0.95 * Math.cos(t), 1.65 + Math.sin(t) * 0.95, 0.35, { n: 28, width: 0.045 });
  for (const a of [0.3, 1.35, 2.4]) k.path(Array.from({ length: 25 }, (_, i) => { const p = (i / 24) * Math.PI * 2; return [Math.cos(a) * Math.cos(p) * 0.96, 1.65 + Math.sin(p) * 0.96, Math.sin(a) * Math.cos(p) * 0.96]; }), 0.28, { width: 0.045 });
  k.path(Array.from({ length: 15 }, (_, i) => { const p = -1.25 + (i / 14) * 2.5; return [Math.cos(p) * 1.12, 1.65 + Math.sin(p) * 1.12, 0]; }), 0.9, { color: rgb(P.amber) });
  k.solidRound(0.85, 0, 0);
}

export function bin(k, r) {
  k.cyl(0.55, 0.75, 1.4, 0, 0, 0, {});
  for (const t of [0.35, 0.7]) k.ring(0.55 + 0.2 * t, 1.4 * t, 0.3, { n: 24, width: 0.045 });
  for (let i = 0; i < 3; i++) k.ball(0.26, r.float(-0.3, 0.3), 1.45 + i * 0.1, r.float(-0.3, 0.3), { line: rgb(P.white), gain: 0.5 });
  k.solidRound(0.78, 0, 0);
}

export function tub(k) {
  const W = 7.2, D = 3.3, H = 1.85;
  k.box(W, H, D, 0, 0, 0, { r: 1.2, foot: 0.8, edges: 0.7 });
  k.path(rectPts(W - 0.7, D - 0.7, 0.95, H + 0.015, 8), 0.85, { closed: true });
  k.path(rectPts(W - 0.5, D - 0.5, 1.02, H + 0.015, 8), 0.3, { closed: true, width: 0.05 });
  // taps at the head end
  k.curve([[W / 2 - 0.3, H, 0], [W / 2 - 0.3, H + 1.25, 0], [W / 2 - 0.75, H + 1.4, 0], [W / 2 - 1.15, H + 0.95, 0]], 1, { width: 0.1 });
  for (const z of [0.6, -0.6]) { k.cyl(0.09, 0.09, 0.35, W / 2 - 0.3, H, z, { n: 10 }); k.seg([W / 2 - 0.3, H + 0.4, z - 0.22], [W / 2 - 0.3, H + 0.4, z + 0.22], 0.9); }
  k.solidBox(W, D, 0, 0);
  return H;
}

export function toilet(k) {
  k.box(2.1, 1.7, 0.85, 0, 1.15, -1.1, { r: 0.14 });
  k.dot(0, 2.9, -1.1, P.white, 1.2, 0.16);
  k.cyl(0.62, 0.72, 1.0, 0, 0, 0.1, { top: 0, n: 24 });
  k.cyl(0.8, 0.98, 0.5, 0, 0.95, 0.3, { foot: 0.35 });
  k.ring(0.62, 1.48, 0.7, { z: 0.36, rz: 0.72, width: 0.055 });
  k.solidBox(2.1, 3.0, 0, -0.15);
}

export function basin(k) {
  k.box(3.6, 2.5, 1.9, 0, 0, 0, { r: 0.08 });
  k.seg([0, 0.3, 0.97], [0, 2.3, 0.97], 0.45);
  for (const s of [1, -1]) k.seg([s * 0.25, 1.5, 0.99], [s * 0.25, 1.95, 0.99], 0.8);
  k.ring(0.95, 2.52, 0.9, { rz: 0.62, z: 0.1 });
  k.curve([[0, 2.5, -0.75], [0, 3.35, -0.75], [0, 3.45, -0.3], [0, 3.15, -0.1]], 0.9, { width: 0.08 });
  // round mirror above it
  const c = { width: 0.075 };
  k.path(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [Math.cos(a) * 1.45, 5.0 + Math.sin(a) * 1.45, -0.85]; }), 1, c);
  for (const [a, b] of [[-0.5, 0.4], [-0.1, 0.75]]) k.seg([a - 0.4, 4.55 + b * 0.3, -0.84], [a + 0.35, 5.3 + b * 0.3, -0.84], 0.3, { width: 0.05 });
  k.cyl(0.14, 0.12, 0.6, 1.3, 2.5, 0.1, { n: 12, line: rgb(P.cyan) });
  k.seg([1.26, 2.9, 0.1], [1.12, 3.5, 0.1], 0.9, { color: rgb(P.magenta), width: 0.05 });
  k.solidBox(3.6, 2.0, 0, 0);
}

export function basket(k) {
  k.cyl(0.85, 1.05, 1.9, 0, 0, 0, {});
  for (const t of [0.3, 0.6]) k.ring(0.85 + 0.2 * t, 1.9 * t, 0.35, { n: 30, width: 0.05 });
  k.curve([[-0.7, 1.9, 0.3], [-0.3, 2.35, 0.5], [0.3, 2.1, 0.6], [0.85, 1.5, 0.75], [0.95, 0.9, 0.8]], 0.7, { color: rgb(P.cyan) });
  k.solidRound(1.08, 0, 0);
}

/**
 * One pair of shoes, toes toward +Z; kind 0 sneaker, 1 boot, 2 pump, 3 small rain boot. Drawn so
 * they read from above: the sole, the opening for the foot, and what is typical for the kind.
 */
export function shoes(k, kind, color) {
  const c = rgb(color), o = { color: c, width: 0.06 }, white = { color: rgb(P.white), width: 0.05 };
  const S = kind === 3 ? 0.78 : 1;
  for (const s of [1, -1]) {
    k.at(s * 0.43, 0, 0, s * -0.05, S);
    // sole: narrow at the arch, wider at the ball of the foot, slightly curved inward
    const sole = (w, y, l = 0.86) => Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2, z = Math.sin(a) * l, q = w * (0.82 + 0.18 * Math.sin(z * 2.1 + 0.1)) * (z < 0 ? 0.86 : 1);
      return [Math.cos(a) * q + s * 0.05 * z * z, y, z];
    });
    const oval = (w, l, y, z, n = 18) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * w, y, z + Math.sin(a) * l]; });
    const ball = () => new THREE.SphereGeometry(1, 16, 10);
    if (kind !== 2) k.body(ball(), { scale: [0.33, 0.42, 0.5], pos: [0, 0.12, 0.34] });
    k.path(sole(0.36, 0.03), 0.8, { closed: true, ...o });
    if (kind === 0) {
      k.body(new THREE.CylinderGeometry(0.27, 0.33, 0.62, 16), { pos: [0, 0.33, -0.38], scale: [1, 1, 1.35] });
      k.path(sole(0.37, 0.17), 0.45, { closed: true, ...o });
      k.path(oval(0.23, 0.36, 0.66, -0.36), 1, { closed: true, ...o });
      k.curve([[-0.3, 0.2, 0.5], [0, 0.5, 0.42], [0.3, 0.2, 0.5]], 0.8, o); // toe cap
      for (const z of [0.06, 0.19, 0.32]) k.seg([-0.15, 0.6 - z * 0.3, z], [0.15, 0.6 - z * 0.3, z], 0.8, white);
      for (const e of [1, -1]) k.curve([[e * 0.22, 0.64, -0.1], [e * 0.2, 0.54, 0.18], [e * 0.14, 0.46, 0.42]], 0.6, o);
    } else if (kind === 2) {
      k.body(ball(), { scale: [0.28, 0.26, 0.42], pos: [0, 0.12, 0.42] });
      k.path([...oval(0.22, 0.62, 0, -0.1)].map(([x, , z]) => [x, 0.3 + (z < 0.3 ? (0.3 - z) * 0.42 : 0), z]), 1, { closed: true, ...o });
      k.seg([0, 0.62, -0.7], [0, 0.03, -0.64], 1, { ...o, width: 0.1 }); // heel
      k.path([[-0.1, 0.36, 0.5], [0, 0.4, 0.56], [0.1, 0.36, 0.5]], 0.9, white);
    } else {
      const h = kind === 1 ? 1.75 : 1.2;
      k.cyl(0.3, 0.33, h, 0, 0.1, -0.36, { line: c, foot: 0, n: 18, width: 0.06 });
      k.ring(0.315, h - 0.18, 0.45, { z: -0.36, n: 18, color: c, width: 0.05 });
      k.curve([[-0.32, 0.18, 0.3], [0, 0.56, 0.2], [0.32, 0.18, 0.3]], 0.7, o);
      if (kind === 1) for (const y of [0.55, 0.8, 1.05]) k.seg([-0.13, y, -0.05], [0.13, y, -0.05], 0.7, white);
      else k.seg([0.33, 0.9, -0.36], [0.4, 1.05, -0.36], 0.9, white);
    }
    k.end();
  }
  k.solidBox(1.6, 1.85, 0, 0);
}

export function umbrellas(k) {
  k.cyl(0.6, 0.66, 1.5, 0, 0, 0, {});
  for (const [x, z, c, t] of [[0.15, 0.1, P.magenta, 0.2], [-0.2, -0.1, P.cyan, -0.16]]) {
    k.seg([x, 0.4, z], [x + t, 3.0, z], 0.9, { color: rgb(c), width: 0.12 });
    k.curve([[x + t, 3.0, z], [x + t + 0.02, 3.3, z], [x + t + 0.3, 3.35, z], [x + t + 0.34, 3.1, z]], 1, { color: rgb(c), width: 0.08 });
  }
  k.solidRound(0.7, 0, 0);
}

export function armchair(k) {
  // rattan: round seat, bowed back with spokes
  k.cyl(1.05, 1.25, 0.3, 0, 0.95, 0, { foot: 0.5 });
  for (const a of [0.8, 2.34, 3.94, 5.48]) k.seg([Math.cos(a) * 0.95, 0.95, Math.sin(a) * 0.95], [Math.cos(a) * 1.15, 0.02, Math.sin(a) * 1.15], 0.8, { width: 0.09 });
  const back = (r, y, t) => { const a = Math.PI + t * Math.PI; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  k.path(Array.from({ length: 25 }, (_, i) => { const t = i / 24; return back(1.3, 1.9 + Math.sin(t * Math.PI) * 1.9, t); }), 1, { width: 0.1 });
  k.path(Array.from({ length: 25 }, (_, i) => { const t = i / 24; return back(1.24, 1.5 + Math.sin(t * Math.PI) * 1.1, t); }), 0.5);
  for (let i = 1; i < 8; i++) { const t = i / 8; k.seg(back(1.15, 1.25, t), back(1.3, 1.9 + Math.sin(t * Math.PI) * 1.9, t), 0.4, { width: 0.05 }); }
  for (const t of [0, 1]) k.seg(back(1.2, 1.1, t), back(1.3, 1.9, t), 0.9, { width: 0.09 });
  k.solidRound(1.35, 0, 0);
}

export function wateringCan(k) {
  k.cyl(0.62, 0.55, 1.0, 0, 0, 0, {});
  k.seg([0.5, 0.3, 0], [1.35, 1.25, 0], 0.9, { width: 0.12 });
  k.rod([1.3, 1.2, 0], [1.5, 1.4, 0], 0.1, 0.26);
  k.curve([[-0.5, 0.9, 0], [-0.75, 1.5, 0], [0, 1.75, 0], [0.4, 1.0, 0]], 0.9, { width: 0.08 });
  k.solidRound(0.75, 0.2, 0);
}

/** Low cupboard with a gap under it: the cat's hiding place. */
export function cupboard(k, w = 4.6) {
  k.box(w, 2.1, 1.8, 0, 0.75, 0, { r: 0.06, foot: 1 });
  for (const x of [-0.5, 0, 0.5]) k.seg([x * w * 0.66, 0.95, 0.92], [x * w * 0.66, 2.65, 0.92], 0.4);
  for (const x of [-0.12, 0.12]) k.seg([x, 1.6, 0.94], [x, 1.95, 0.94], 0.9);
  for (const sx of [1, -1]) for (const sz of [1, -1]) k.seg([sx * (w / 2 - 0.2), 0.75, sz * 0.75], [sx * (w / 2 - 0.3), 0.02, sz * 0.75], 0.9, { width: 0.1 });
  // a vase and a photo frame on it
  k.cyl(0.2, 0.3, 0.5, w * 0.28, 2.85, 0, { top: 0, n: 16, line: rgb(P.magenta) });
  k.cyl(0.3, 0.14, 0.35, w * 0.28, 3.35, 0, { foot: 0, n: 16, line: rgb(P.magenta) });
  k.path([[-w * 0.3, 2.87, 0.2], [-w * 0.3 + 0.9, 2.87, 0.2], [-w * 0.3 + 0.9, 3.9, 0], [-w * 0.3, 3.9, 0]], 0.7, { closed: true, width: 0.055 });
  k.solidBox(w, 1.9, 0, 0);
}
