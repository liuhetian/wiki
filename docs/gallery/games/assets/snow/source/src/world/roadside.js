import * as THREE from 'three';
import { Builder } from '../core/geo.js';
import { C } from '../core/palette.js';
import { Rand } from '../core/rand.js';

// ------------------------------------------------------------------ trees and roadside bits
export function pine(seed) {
  const r = new Rand(seed);
  const b = new Builder({ vary: 0.14 });
  const n = r.int(4, 5), H = r.float(3.9, 5.9), R = H * r.float(0.24, 0.31), sides = r.int(6, 8);
  b.cyl(0.13, 0.2, 1.4, 5, C.trunk, { pos: [0, 0.1, 0] });
  const lean = r.float(-0.03, 0.03), wind = r.float(0, 6.28); // snow sticks to the windward side
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const rr = R * (1 - k) ** 0.82 * r.float(0.92, 1.1), hh = (H / n) * 1.7;
    const y = 0.5 + (H / n) * i * 0.94 + hh / 2;
    const rot = [lean * i, r.float(0, 3), lean];
    b.cone(rr, hh, sides, r.chance(0.5) ? C.pine : C.pineLight, { pos: [0, y, 0], rot, jitter: 0.2, open: true });
    const cover = i === n - 1 ? 0.7 : r.float(0.46, 0.76), off = rr * (0.95 - cover) * 0.62;
    const sh = hh * (0.34 + cover * 0.36);
    b.cone(rr * cover, sh, sides, C.snow, { pos: [Math.cos(wind) * off, y + hh / 2 - sh / 2 + 0.05, Math.sin(wind) * off], rot, jitter: 0.2, open: true });
    if (i < n - 1 && i % 2 === 0) { // a loaded branch end here and there
      for (let j = 0; j < 2; j++) { const a = wind + r.float(-1.5, 1.5); b.rock(rr * r.float(0.16, 0.26), C.snow, { pos: [Math.cos(a) * rr * 0.72, y - hh * 0.2, Math.sin(a) * rr * 0.72], scale: [1.3, 0.6, 1.1], rot: [0, r.float(0, 6), 0] }); }
    }
  }
  return b.template();
}

export function deadTree(seed) {
  const r = new Rand(seed);
  const b = new Builder();
  const H = r.float(2.4, 3.8);
  const top = [r.float(-0.3, 0.3), H, r.float(-0.3, 0.3)];
  b.bar([0, -0.4, 0], [top[0] * 0.5, H * 0.5, top[2] * 0.5], 0.26, C.trunk);
  b.bar([top[0] * 0.5, H * 0.5, top[2] * 0.5], top, 0.16, C.trunk);
  const n = r.int(5, 8);
  for (let i = 0; i < n; i++) {
    const k = r.float(0.4, 0.98), a = r.float(0, 6.28), l = r.float(0.6, 1.5) * (1.25 - k * 0.6);
    const p = [top[0] * k, H * k, top[2] * k];
    const q = [p[0] + Math.cos(a) * l, p[1] + l * r.float(0.5, 1), p[2] + Math.sin(a) * l];
    b.bar(p, q, 0.09, C.bark);
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.08, (p[2] + q[2]) / 2];
    b.bar([m[0] - (q[0] - p[0]) * 0.3, m[1] - (q[1] - p[1]) * 0.3, m[2] - (q[2] - p[2]) * 0.3], [m[0] + (q[0] - p[0]) * 0.36, m[1] + (q[1] - p[1]) * 0.36, m[2] + (q[2] - p[2]) * 0.36], 0.1, C.snow);
    const a2 = a + r.float(0.5, 1.1);
    b.bar(m, [m[0] + Math.cos(a2) * l * 0.5, m[1] + l * 0.4, m[2] + Math.sin(a2) * l * 0.5], 0.06, C.bark);
  }
  b.rock(0.42, C.snow, { pos: [0, 0, 0], scale: [1.5, 0.5, 1.5] });
  return b.template();
}

export function rock(seed) {
  const r = new Rand(seed);
  const b = new Builder({ vary: 0.12 });
  const s = r.float(0.6, 1.3);
  b.rock(s, C.stone, { pos: [0, s * 0.2, 0], scale: [1.2, 0.8, 1], jitter: s * 0.4, rot: [0, r.float(0, 6), 0] });
  b.rock(s * 0.92, C.snow, { pos: [0, s * 0.5, 0], scale: [1.15, 0.6, 0.95], jitter: s * 0.3 });
  return b.template();
}

export function bush(seed) { // low shrub bent under its own load of snow
  const r = new Rand(seed);
  const b = new Builder({ vary: 0.12 });
  const n = r.int(2, 4);
  for (let i = 0; i < n; i++) {
    const s = r.float(0.5, 0.85), x = (i - (n - 1) / 2) * 0.62 + r.float(-0.1, 0.1), z = r.float(-0.35, 0.35), ry = r.float(0, 6);
    b.rock(s, r.chance(0.5) ? C.pine : C.pineLight, { pos: [x, s * 0.28, z], scale: [1.05, 0.72, 1], rot: [0, ry, 0], jitter: s * 0.3 });
    b.rock(s * 0.94, C.snow, { pos: [x + 0.04, s * 0.5, z], scale: [1.02, 0.62, 0.96], rot: [0.12, ry, 0.1], jitter: s * 0.26 });
  }
  return b.template();
}

export function stake() { // y = 0 is the road surface here, the snow comes up to 0.9
  const b = new Builder();
  b.box(0.11, 2.3, 0.11, C.steel, { pos: [0, 0.95, 0] });
  b.box(0.15, 0.3, 0.15, C.white, { pos: [0, 1.86, 0] });
  b.box(0.15, 0.12, 0.15, 0x6f8fd6, { pos: [0, 1.6, 0] });
  b.box(0.2, 0.1, 0.2, C.snow, { pos: [0, 2.12, 0], jitter: 0.04 });
  return b.template();
}

export function sign(v) {
  const b = new Builder();
  b.box(0.12, 2.7, 0.12, C.metal, { pos: [0, 1.1, 0] });
  if (v === 0) { // curve chevrons
    b.box(1.5, 0.8, 0.08, 0x5878c8, { pos: [0, 2.2, 0.08] });
    for (let i = 0; i < 3; i++) for (const k of [-1, 1]) b.box(0.1, 0.4, 0.05, C.white, { pos: [-0.4 + i * 0.42, 2.2 + k * 0.13, 0.14], rot: [0, 0, k * 0.75] });
    b.box(1.6, 0.16, 0.22, C.snow, { pos: [0, 2.66, 0.08], jitter: 0.07 });
  } else if (v === 1) { // round disc, snowflake strokes
    b.cyl(0.55, 0.55, 0.08, 10, C.white, { pos: [0, 2.2, 0.08], rot: [Math.PI / 2, 0, 0] });
    b.cyl(0.47, 0.47, 0.1, 10, 0x4b6cc0, { pos: [0, 2.2, 0.09], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) b.box(0.08, 0.7, 0.05, C.white, { pos: [0, 2.2, 0.15], rot: [0, 0, (i * Math.PI) / 3] });
    b.box(0.7, 0.16, 0.24, C.snow, { pos: [0, 2.74, 0.08], jitter: 0.08 });
  } else { // wooden finger posts
    b.box(1.3, 0.3, 0.1, C.bark, { pos: [0.3, 2.2, 0.08], rot: [0, 0.2, 0.04] });
    b.box(1.1, 0.28, 0.1, 0x55628a, { pos: [-0.25, 1.78, 0.08], rot: [0, -0.25, -0.05] });
    b.box(1.3, 0.12, 0.2, C.snow, { pos: [0.3, 2.4, 0.08], rot: [0, 0.2, 0.04], jitter: 0.06 });
    b.box(1.1, 0.1, 0.18, C.snow, { pos: [-0.25, 1.96, 0.08], rot: [0, -0.25, -0.05], jitter: 0.06 });
  }
  return b.template();
}

export function fence(seed) { // 2.4 long along X
  const r = new Rand(seed);
  const b = new Builder();
  for (const x of [-1.2, 0]) {
    const h = r.float(0.85, 1.05);
    b.box(0.16, h + 0.6, 0.16, C.bark, { pos: [x, h / 2 - 0.3, 0], rot: [r.float(-0.06, 0.06), 0, r.float(-0.06, 0.06)] });
    b.box(0.24, 0.16, 0.24, C.snow, { pos: [x, h + 0.06, 0], jitter: 0.07 });
  }
  for (const y of [0.35, 0.72]) b.box(2.44, 0.12, 0.08, 0x4a5678, { pos: [0, y, 0.06], rot: [0, 0, r.float(-0.03, 0.03)] });
  b.box(2.4, 0.11, 0.16, C.snow, { pos: [0, 0.83, 0.06], jitter: 0.06 });
  return b.template();
}

export function mailbox(seed) {
  const r = new Rand(seed);
  const b = new Builder();
  const color = r.pick([0x5f86cc, 0x7a72c4, 0x4c97a8, 0x8ba3d6]);
  b.box(0.13, 1.6, 0.13, C.bark, { pos: [0, 0.4, 0] });
  b.box(0.42, 0.34, 0.7, color, { pos: [0, 1.3, 0] });
  b.prism([[-0.35, 1.47], [0.35, 1.47], [0.2, 1.62], [-0.2, 1.62]].map(([x, y]) => [x * 0.6, y]), -0.35, 0.35, color, { rot: [0, Math.PI / 2, 0] });
  b.box(0.05, 0.34, 0.12, C.white, { pos: [0.25, 1.5, 0.1] });
  b.box(0.42, 0.14, 0.72, C.snow, { pos: [0, 1.68, 0], jitter: 0.07 });
  return b.template();
}

export function lampPost() {
  const b = new Builder();
  b.cyl(0.09, 0.14, 5.4, 6, C.steel, { pos: [0, 2.1, 0] });
  b.bar([0, 4.6, 0], [0, 5.0, 1.3], 0.1, C.steel);
  b.bar([0, 4.1, 0], [0, 4.82, 0.8], 0.06, C.steel);
  b.box(0.52, 0.16, 0.78, C.steel, { pos: [0, 5.0, 1.5] });
  b.box(0.56, 0.17, 0.84, C.snow, { pos: [0, 5.15, 1.5], jitter: 0.08 });
  b.rock(0.4, C.snow, { pos: [0, 0.05, 0], scale: [1.3, 0.6, 1.3] });
  return b.template();
}
export function lampGlow() {
  const b = new Builder({ vary: 0 });
  b.box(0.4, 0.14, 0.62, 0xffd184, { pos: [0, 4.88, 1.5] });
  return b.template();
}

export function snowman(seed) {
  const r = new Rand(seed);
  const b = new Builder();
  b.rock(0.62, C.snow, { pos: [0, 0.4, 0], detail: 1, jitter: 0.1 });
  b.rock(0.45, C.snow, { pos: [0, 1.15, 0], detail: 1, jitter: 0.08 });
  b.rock(0.32, C.snow, { pos: [0, 1.72, 0], detail: 1, jitter: 0.06 });
  b.cone(0.07, 0.36, 5, 0x8fb4e6, { pos: [0, 1.72, 0.44], rot: [Math.PI / 2, 0, 0] });
  for (const x of [-0.11, 0.11]) b.box(0.06, 0.06, 0.06, C.tire, { pos: [x, 1.82, 0.28] });
  b.cyl(0.3, 0.33, 0.1, 8, 0x46568f, { pos: [0, 1.98, 0] });
  b.cyl(0.2, 0.22, 0.34, 8, 0x46568f, { pos: [0, 2.18, 0] });
  b.cyl(0.38, 0.38, 0.14, 8, r.pick([0x6f8fd6, 0x7c72c9]), { pos: [0, 1.46, 0] });
  for (const k of [-1, 1]) b.bar([k * 0.4, 1.2, 0], [k * 1.0, 1.6, 0.1], 0.06, C.bark);
  return b.template();
}

export function buriedCar() {
  const b = new Builder();
  b.box(1.7, 0.7, 3.4, 0x50639f, { pos: [0, 0.35, 0] });
  b.box(1.5, 0.55, 1.9, 0x2b3762, { pos: [0, 0.9, -0.2] });
  b.box(1.66, 0.34, 2.1, C.snow, { pos: [0, 1.28, -0.2], jitter: 0.2 });
  b.box(1.76, 0.24, 1.0, C.snow, { pos: [0, 0.78, 1.25], jitter: 0.16 });
  b.rock(1.4, C.snow, { pos: [0.5, 0, -0.6], scale: [1, 0.4, 1.5], jitter: 0.2 });
  return b.template();
}

export function woodPile(seed) {
  const r = new Rand(seed);
  const b = new Builder();
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) b.cyl(0.2, 0.2, 1.6, 6, r.chance(0.5) ? C.bark : 0x4b5577, { pos: [(i - (4 - j) / 2) * 0.4, 0.15 + j * 0.34, 0], rot: [Math.PI / 2, r.float(0, 1), 0] });
  b.box(1.5, 0.22, 1.7, C.snow, { pos: [0, 1.14, 0], jitter: 0.16 });
  return b.template();
}

export function bales(seed) { // round straw bales under snow
  const r = new Rand(seed);
  const b = new Builder({ vary: 0.08 });
  const n = r.int(2, 4);
  for (let i = 0; i < n; i++) {
    const x = (i % 2) * 1.5 - 0.7, z = Math.floor(i / 2) * 1.35 - 0.5, ry = r.float(-0.3, 0.3);
    b.cyl(0.62, 0.62, 1.15, 9, 0x56628c, { pos: [x, 0.5, z], rot: [0, ry, Math.PI / 2], jitter: 0.06 });
    b.box(1.1, 0.26, 0.95, C.snow, { pos: [x, 1.12, z], rot: [0, ry, 0], jitter: 0.18 });
    b.cone(0.3, 0.1, 7, 0x6c79a6, { pos: [x + 0.6 * Math.cos(ry), 0.5, z], rot: [0, ry, -Math.PI / 2] });
  }
  return b.template();
}

export function stoneWall(seed) { // 3.6 long along X
  const r = new Rand(seed);
  const b = new Builder({ vary: 0.16 });
  for (let i = 0; i < 7; i++) {
    const x = -1.6 + i * 0.53, h = r.float(0.4, 0.62);
    b.box(0.5, h, 0.5, C.stone, { pos: [x, h / 2 - 0.1, r.float(-0.05, 0.05)], rot: [0, r.float(-0.2, 0.2), r.float(-0.06, 0.06)], jitter: 0.1 });
    b.box(0.56, 0.2, 0.56, C.snow, { pos: [x, h + 0.02, 0], rot: [0, r.float(-0.2, 0.2), 0], jitter: 0.14 });
  }
  return b.template();
}

export function well() {
  const b = new Builder();
  b.cyl(0.72, 0.78, 0.85, 8, C.stone, { pos: [0, 0.3, 0], jitter: 0.08 });
  b.cyl(0.8, 0.74, 0.18, 8, C.snow, { pos: [0, 0.8, 0], jitter: 0.08 });
  for (const x of [-0.7, 0.7]) b.box(0.12, 1.7, 0.12, C.bark, { pos: [x, 1.2, 0] });
  b.cyl(0.07, 0.07, 1.4, 6, C.bark, { pos: [0, 1.5, 0], rot: [0, 0, Math.PI / 2] });
  for (const k of [-1, 1]) { b.box(1.9, 0.08, 0.85, C.roofs[0], { pos: [0, 2.15, k * 0.34], rot: [k * 0.65, 0, 0] }); b.box(1.86, 0.18, 0.84, C.snow, { pos: [0, 2.27, k * 0.36], rot: [k * 0.65, 0, 0], jitter: 0.08 }); }
  return b.template();
}

export function bench() {
  const b = new Builder();
  for (const x of [-0.65, 0.65]) { b.box(0.1, 0.8, 0.5, C.steel, { pos: [x, 0.2, 0] }); b.box(0.1, 0.7, 0.1, C.steel, { pos: [x, 0.7, -0.26] }); }
  b.box(1.7, 0.08, 0.5, C.bark, { pos: [0, 0.5, 0] });
  b.box(1.7, 0.36, 0.08, C.bark, { pos: [0, 0.86, -0.28] });
  b.box(1.66, 0.2, 0.52, C.snow, { pos: [0, 0.62, 0.02], jitter: 0.1 });
  b.box(1.7, 0.12, 0.16, C.snow, { pos: [0, 1.08, -0.28], jitter: 0.05 });
  return b.template();
}

export function sled(seed) {
  const r = new Rand(seed);
  const b = new Builder();
  const c = r.pick([0x6f86d0, 0x5aa0b0, 0x8a7ccf]);
  for (const x of [-0.26, 0.26]) { b.box(0.06, 0.06, 1.4, C.blade, { pos: [x, 0.08, 0] }); b.box(0.06, 0.3, 0.06, C.blade, { pos: [x, 0.2, 0.72], rot: [-0.5, 0, 0] }); }
  for (let i = 0; i < 3; i++) b.box(0.18, 0.05, 1.3, c, { pos: [-0.2 + i * 0.2, 0.28, 0] });
  b.rock(0.3, C.snow, { pos: [0.05, 0.34, -0.2], scale: [1, 0.5, 1.4] });
  return b.template();
}

export function footprint() { // a pressed-in boot mark: dark sole, thin raised rim
  const b = new Builder({ vary: 0.03 });
  b.cyl(0.13, 0.11, 0.02, 6, 0x8ea2d6, { scale: [0.8, 1, 1.5], pos: [0, 0.022, 0] });
  b.cyl(0.18, 0.2, 0.02, 6, C.snow, { scale: [0.85, 1, 1.5], pos: [0, 0.01, 0.02] });
  return b.template();
}

export function pole() { // power pole
  const b = new Builder();
  b.cyl(0.1, 0.15, 7.4, 6, C.trunk, { pos: [0, 3.0, 0] });
  b.box(1.7, 0.12, 0.12, C.bark, { pos: [0, 6.2, 0] });
  b.box(1.7, 0.1, 0.16, C.snow, { pos: [0, 6.3, 0], jitter: 0.04 });
  for (const x of [-0.75, 0, 0.75]) b.cyl(0.05, 0.07, 0.2, 5, C.white, { pos: [x, 6.42, 0] });
  b.cone(0.18, 0.22, 6, C.snow, { pos: [0, 6.8, 0] });
  return b.template();
}

export function sails() {
  const b = new Builder();
  for (let i = 0; i < 4; i++) {
    const M = new THREE.Matrix4().makeRotationZ((i * Math.PI) / 2);
    b.box(0.12, 3.6, 0.1, C.bark, { pos: [0, 1.9, 0], matrix: M });
    b.box(0.72, 2.7, 0.05, 0x8ea0cc, { pos: [0.4, 2.3, 0], matrix: M });
    for (let j = 0; j < 4; j++) b.box(0.8, 0.06, 0.08, C.bark, { pos: [0.4, 1.1 + j * 0.8, 0.02], matrix: M });
    b.box(0.74, 0.14, 0.12, C.snow, { pos: [0.4, 3.66, 0], matrix: M, jitter: 0.04 });
  }
  b.cyl(0.26, 0.26, 0.4, 8, C.steel, { rot: [Math.PI / 2, 0, 0] });
  return b;
}

export function cabin() {
  const b = new Builder();
  b.box(1.5, 1.35, 1.9, 0x6a82cc, { pos: [0, -1.5, 0] });
  b.box(1.6, 0.14, 2.0, C.white, { pos: [0, -0.78, 0] });
  b.box(1.56, 0.2, 1.96, C.snow, { pos: [0, -0.64, 0], jitter: 0.08 });
  for (const x of [-1, 1]) b.box(0.03, 0.62, 1.5, C.warm, { pos: [x * 0.76, -1.3, 0], glow: 1.9 });
  for (const z of [-1, 1]) b.box(1.1, 0.62, 0.03, C.warm, { pos: [0, -1.3, z * 0.96], glow: 1.9 });
  b.bar([0, -0.8, 0], [0, 0.1, 0], 0.1, C.steel);
  b.box(0.2, 0.2, 0.7, C.steel, { pos: [0, 0.1, 0] });
  return b;
}
