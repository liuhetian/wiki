import * as THREE from 'three';
import { C } from '../core/palette.js';
import { HouseKit, doorPane, pane } from './houseKit.js';

// ------------------------------------------------------------------ houses
export function cottage(seed, v) {
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick(C.walls); k.roof = r.pick(C.roofs); k.door = r.pick([0x47537f, 0x436080, 0x5b5688]);
  const w = r.float(3.7, 4.9), d = r.float(3.1, 3.7), h = r.float(2.1, 2.5);
  b.box(w + 0.16, 1.3, d + 0.16, C.stone, { pos: [0, -0.42, 0] });
  b.box(w, h, d, k.wall, { pos: [0, h / 2 + 0.1, 0] });
  if (v % 2 === 0) k.boards(w, d, 0.2, h + 0.1);
  const rh = r.float(1.5, 2.1);
  const dx = r.pick([-1, 1]) * w * 0.27;
  k.doorway(dx, d / 2);
  const sh = r.chance(0.5);
  k.window(0, -dx * 0.95, 1.35, d / 2, 1.0, 0.95, { shutters: sh });
  for (const f of [1, 3]) k.window(f, r.float(-0.5, 0.5), 1.35, w / 2);
  k.window(2, -w * 0.25, 1.35, d / 2);
  k.window(2, w * 0.25, 1.35, d / 2);
  if (v % 3 === 1) { // gable toward the road, with an attic window
    k.gable(w, d, h + 0.08, rh + 0.25, { ridge: 'z' });
    k.window(0, 0, h + 0.75, d / 2, 0.6, 0.6);
    k.window(2, 0, h + 0.75, d / 2, 0.6, 0.6);
    k.chimney(w * 0.22, h + rh * 0.95, -d * 0.2);
  } else {
    const g = k.gable(w, d, h + 0.08, rh);
    k.window(1, 0, h + 0.62, w / 2, 0.5, 0.5);
    k.window(3, 0, h + 0.62, w / 2, 0.5, 0.5);
    k.chimney(-Math.sign(dx) * w * 0.28, g.ridgeY - 0.05, -0.55);
  }
  if (v % 3 === 2) { // lean-to shed with stacked wood
    const s = -Math.sign(dx);
    const x = s * (w / 2 + 0.75);
    b.box(1.5, 1.5, d * 0.72, k.wall, { pos: [x, 0.7, -d * 0.1] });
    b.box(1.9, 0.12, d * 0.85, k.roof, { pos: [x, 1.65, -d * 0.1], rot: [0, 0, -s * 0.3] });
    b.box(1.86, 0.26, d * 0.83, C.snow, { pos: [x, 1.85, -d * 0.1], rot: [0, 0, -s * 0.3], jitter: 0.12 });
    for (let i = 0; i < 7; i++) b.cyl(0.13, 0.13, 0.6, 6, C.bark, { pos: [x - 0.45 + (i % 4) * 0.28 + (i > 3 ? 0.14 : 0), 0.16 + (i > 3 ? 0.24 : 0), d * 0.36], rot: [Math.PI / 2, 0, 0] });
  }
  return k.done(3.1, { type: 'cottage', w, d });
}

export function tallHouse(seed) {
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick(C.walls); k.roof = r.pick(C.roofs);
  const w = r.float(3.5, 4.2), d = r.float(3.2, 3.6), h = 4.2;
  b.box(w + 0.16, 1.3, d + 0.16, C.stone, { pos: [0, -0.42, 0] });
  b.box(w, h, d, k.wall, { pos: [0, h / 2 + 0.1, 0] });
  b.box(w + 0.12, 0.14, d + 0.12, k.trim, { pos: [0, 2.25, 0] });
  if (r.chance(0.6)) k.boards(w, d, 2.3, h + 0.1);
  k.doorway(0, d / 2);
  for (const x of [-1, 1]) {
    k.window(0, x * w * 0.31, 1.3, d / 2, 0.62, 0.85);
    k.window(0, x * w * 0.26, 3.25, d / 2, 0.75, 0.85, { shutters: true });
    k.window(2, x * w * 0.26, 3.2, d / 2);
    k.window(2, x * w * 0.26, 1.3, d / 2);
  }
  for (const f of [1, 3]) { k.window(f, 0.1, 3.2, w / 2); k.window(f, -0.2, 1.3, w / 2); }
  const z = r.chance(0.5);
  const g = k.gable(w, d, h + 0.08, 1.6, { ridge: z ? 'z' : 'x' });
  k.chimney(z ? w * 0.25 : w * 0.3, g.ridgeY - (z ? 0.45 : 0), z ? -d * 0.25 : -0.5, 1.2);
  return k.done(3.0, { type: 'tall', w, d });
}

export function wingHouse(seed) { // L-shaped farmhouse
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick(C.walls); k.roof = r.pick(C.roofs);
  const m = r.chance(0.5) ? 1 : -1;
  b.box(5.2, 1.3, 3.2, C.stone, { pos: [0, -0.42, -0.5] });
  b.box(5.0, 2.3, 3.0, k.wall, { pos: [0, 1.25, -0.5] });
  b.box(2.5, 2.3, 1.9, k.wall, { pos: [m * 1.2, 1.25, 1.6] });
  b.box(2.6, 1.3, 2.0, C.stone, { pos: [m * 1.2, -0.42, 1.6] });
  const g = k.gable(5.0, 3.0, 2.38, 1.6, { at: [0, -0.5], slab: true });
  k.gable(2.5, 3.4, 2.38, 1.45, { ridge: 'z', at: [m * 1.2, 0.85], slab: false });
  k.window(0, m * 1.2, 1.35, 2.55, 1.1, 0.95);
  k.window(0, m * 1.2, 2.95, 2.55, 0.5, 0.5);
  k.doorway(-m * 0.75, 1.0);
  k.window(0, -m * 2.0, 1.4, 1.0, 0.6, 0.8);
  k.window(1, 0.5, 1.35, 2.5); k.window(3, -0.5, 1.35, 2.5);
  k.window(2, -1.2, 1.35, 2.0); k.window(2, 1.2, 1.35, 2.0);
  k.chimney(-m * 1.6, g.ridgeY - 0.05, -1.1);
  return k.done(3.4, { type: 'wing', w: 5, d: 5 });
}

export function aFrame(seed) {
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick(C.walls); k.roof = r.pick(C.roofs);
  const w = 4.2, d = 3.8, h = 4.4;
  b.box(w + 0.5, 0.9, d + 1.4, C.stone, { pos: [0, -0.3, 0.3] });
  k.gable(w, d, 0.15, h, { ridge: 'z', over: 0.3, skylight: true });
  k.doorway(0, d / 2 + 0.02, 0.8, 1.5);
  k.window(0, -1.05, 1.0, d / 2, 0.5, 0.7); k.window(0, 1.05, 1.0, d / 2, 0.5, 0.7);
  k.window(0, 0, 2.75, d / 2, 0.75, 0.75);
  k.window(2, 0, 2.6, d / 2, 0.7, 0.7); k.window(2, -0.8, 1.1, d / 2, 0.7, 0.8); k.window(2, 0.8, 1.1, d / 2, 0.7, 0.8);
  b.box(w + 0.5, 0.1, 1.3, C.bark, { pos: [0, 0.16, d / 2 + 0.6] });
  for (const x of [-1, 1]) b.bar([x * 2.1, 0.2, d / 2 + 1.2], [x * 2.1, 0.95, d / 2 + 1.2], 0.1, C.bark);
  k.chimney(1.1, 3.3, -0.8, 1.4);
  return k.done(3.0, { type: 'aframe', w, d });
}

export function logCabin(seed) {
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick([0x6f7590, 0x7b809a, 0x666f8c]); k.roof = r.pick(C.roofs);
  const w = r.float(4.2, 4.9), d = 3.4, n = 7, R = 0.17;
  b.box(w + 0.3, 1.2, d + 0.3, C.stone, { pos: [0, -0.45, 0] });
  b.box(w - 0.1, n * R * 2, d - 0.1, k.wall, { pos: [0, 0.15 + n * R, 0] });
  for (let i = 0; i < n; i++) { // logs overlap at the corners, alternating
    const y = 0.15 + R + i * R * 2, e = i % 2 ? 0.5 : 0.28, e2 = i % 2 ? 0.28 : 0.5;
    for (const z of [-1, 1]) b.cyl(R, R, w + e * 2, 6, k.wall, { pos: [0, y, z * d / 2], rot: [0, 0, Math.PI / 2] });
    for (const x of [-1, 1]) b.cyl(R, R, d + e2 * 2, 6, k.wall, { pos: [x * w / 2, y, 0], rot: [Math.PI / 2, 0, 0] });
  }
  const h = 0.15 + n * R * 2, o = d / 2 + R;
  const s = r.pick([-1, 1]);
  k.doorway(s * w * 0.24, o);
  k.window(0, -s * w * 0.22, 1.35, o, 1.0, 0.8);
  k.window(1, 0, 1.35, w / 2 + R, 0.8, 0.8); k.window(3, 0, 1.35, w / 2 + R, 0.8, 0.8); k.window(2, 0.4, 1.35, o, 0.8, 0.8);
  const g = k.gable(w, d, h, 1.75, { over: 0.55 });
  // field-stone chimney climbing the gable end
  const cx = -s * (w / 2 + 0.42);
  b.box(0.8, h + 0.4, 1.0, C.stone, { pos: [cx, h / 2, 0.3], jitter: 0.12 });
  k.chimney(cx, g.ridgeY - 0.1, 0.3, 1.9);
  return k.done(3.3, { type: 'log', w, d });
}

export function barn(seed) {
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick([0x7a6f96, 0x6c7696, 0x66809a]); k.roof = r.pick(C.roofs);
  const w = 4.8, d = 4.2, h = 2.3;
  b.box(w + 0.2, 1.2, d + 0.2, C.stone, { pos: [0, -0.45, 0] });
  // gambrel body along the road axis, seen from its barn-door end
  const prof = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w * 0.3, h + 1.5], [0, h + 2.15], [-w * 0.3, h + 1.5], [-w / 2, h]];
  b.prism(prof, -d / 2, d / 2, k.wall, { rot: [0, -Math.PI / 2, 0], pos: [0, 0.12, 0] });
  k.boards(w, d, 0.15, h, 0.4);
  for (const sg of [1, -1]) {
    const slab = (x0, y0, x1, y1, t, lift, color, jitter, depth) => {
      const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y0 - y1, x1 - x0), nx = Math.sin(a), ny = Math.cos(a);
      b.box(L, t, depth, color, { pos: [sg * ((x0 + x1) / 2 + nx * lift), 0.12 + (y0 + y1) / 2 + ny * lift, 0], rot: [0, 0, -sg * a], jitter });
    };
    slab(w * 0.3 - 0.06, h + 1.52, w / 2 + 0.3, h - 0.6, 0.12, 0.06, k.roof, 0, d + 0.6);
    slab(0, h + 2.15, w * 0.3, h + 1.5, 0.12, 0.06, k.roof, 0, d + 0.6);
    slab(w * 0.3, h + 1.42, w / 2 + 0.2, h - 0.3, 0.24, 0.2, C.snow, 0.12, d + 0.5);
    slab(-0.05, h + 2.2, w * 0.32, h + 1.46, 0.3, 0.24, C.snow, 0.12, d + 0.5);
  }
  // barn doors with cross braces, one ajar so the light comes out
  for (const x of [-1, 1]) {
    b.box(1.0, 1.9, 0.1, k.door ?? C.door, { pos: [x * 1.05, 1.1, d / 2 + 0.1] });
    for (const m of [-1, 1]) b.box(0.1, 2.0, 0.05, k.trim, { pos: [x * 1.05, 1.1, d / 2 + 0.17], rot: [0, 0, m * 0.46] });
    for (const y of [0.18, 2.02]) b.box(1.0, 0.1, 0.05, k.trim, { pos: [x * 1.05, y, d / 2 + 0.17] });
  }
  k.panes.push(doorPane(1.0, 1.9, { pos: [0, 1.12, d / 2 + 0.08] }));
  k.door2 = { x: 0, z: d / 2 + 0.6 };
  k.window(0, 0, h + 1.05, d / 2 + 0.02, 0.7, 0.7);
  for (const f of [1, 3]) for (const u of [-1.1, 1.1]) k.window(f, u, 1.35, w / 2, 0.6, 0.6);
  k.window(2, -1, 1.35, d / 2, 0.7, 0.7); k.window(2, 1, 1.35, d / 2, 0.7, 0.7); k.window(2, 0, h + 1.05, d / 2, 0.6, 0.6);
  return k.done(3.4, { type: 'barn', w, d });
}

export function shop(seed) {
  const k = new HouseKit(seed);
  const { r, b } = k;
  k.wall = r.pick(C.walls); k.roof = r.pick(C.roofs);
  const w = 4.6, d = 3.4, h = 2.9;
  b.box(w + 0.16, 1.3, d + 0.16, C.stone, { pos: [0, -0.42, 0] });
  b.box(w, h, d, k.wall, { pos: [0, h / 2 + 0.1, 0] });
  b.box(w + 0.1, 0.9, 0.22, k.wall, { pos: [0, h + 0.4, d / 2 - 0.05] }); // false front
  b.box(w + 0.26, 0.2, 0.42, C.snow, { pos: [0, h + 0.93, d / 2 - 0.05], jitter: 0.1 });
  b.box(w - 0.1, 0.3, d - 0.2, C.snow, { pos: [0, h + 0.14, -0.15], jitter: 0.14 });
  for (const x of [-1, 1]) b.box(0.16, 0.42, d, k.roof, { pos: [x * w / 2, h + 0.22, 0] }); // parapet, hatch and a vent on the flat roof
  b.box(w + 0.16, 0.42, 0.16, k.roof, { pos: [0, h + 0.22, -d / 2] });
  b.box(0.8, 0.34, 0.7, k.roof, { pos: [-0.45, h + 0.4, -0.5] }); b.box(0.86, 0.16, 0.76, C.snow, { pos: [-0.45, h + 0.62, -0.5], jitter: 0.07 });
  const s = r.pick([-1, 1]);
  k.doorway(-s * 1.5, d / 2);
  k.window(0, s * 0.65, 1.25, d / 2, 2.3, 1.25);
  for (let i = 0; i < 4; i++) b.box(r.float(0.16, 0.3), r.float(0.2, 0.42), 0.06, r.pick([0x5f74a8, 0x3f6f80, 0x6c5f9a]), { pos: [s * 0.65 - 0.8 + i * 0.52, 0.82, d / 2 + 0.12] }); // goods on display
  // striped awning under its own snow
  const aw = 2.8, n = 7;
  for (let i = 0; i < n; i++) b.box(aw / n, 0.06, 0.95, i % 2 ? 0x5f86cc : C.white, { pos: [s * 0.65 - aw / 2 + (i + 0.5) * (aw / n), 2.22, d / 2 + 0.46], rot: [0.42, 0, 0] });
  b.box(aw, 0.15, 0.8, C.snow, { pos: [s * 0.65, 2.4, d / 2 + 0.4], rot: [0.42, 0, 0], jitter: 0.1 });
  // sign board lit from below
  b.box(2.4, 0.5, 0.08, 0x4f66a6, { pos: [s * 0.4, h + 0.38, d / 2 + 0.1] });
  for (let i = 0; i < 4; i++) b.box(0.3, 0.24, 0.04, C.white, { pos: [s * 0.4 - 0.75 + i * 0.5, h + 0.38, d / 2 + 0.16], rot: [0, 0, (i % 2) * 0.12] });
  k.panes.push(pane(2.2, 0.08, { pos: [s * 0.4, h + 0.09, d / 2 + 0.16] }, 0xffcf74));
  for (const f of [1, 3]) k.window(f, 0, 1.5, w / 2);
  k.window(2, -1, 1.5, d / 2); k.window(2, 1, 1.5, d / 2);
  k.chimney(s * 1.5, h + 0.6, -0.8, 1.1);
  return k.done(3.1, { type: 'shop', w, d });
}

// ------------------------------------------------------------------ landmarks
export function church() {
  const k = new HouseKit(71);
  const { b } = k;
  k.wall = 0x7d86a6; k.roof = C.roofs[0];
  b.box(4.4, 1.6, 7.4, C.stone, { pos: [0, -0.5, -1.2] });
  b.box(4.1, 3.4, 7.0, k.wall, { pos: [0, 1.8, -1.2] });
  k.gable(4.1, 7.0, 3.5, 2.6, { ridge: 'z', at: [0, -1.2] });
  // tower
  b.box(2.5, 7.4, 2.5, k.wall, { pos: [0, 3.6, 3.0] });
  b.box(2.8, 0.22, 2.8, k.trim, { pos: [0, 5.2, 3.0] });
  b.box(2.8, 0.22, 2.8, k.trim, { pos: [0, 7.3, 3.0] });
  b.box(2.86, 0.16, 2.86, C.snow, { pos: [0, 7.48, 3.0], jitter: 0.06 });
  b.cone(1.75, 4.6, 4, k.roof, { pos: [0, 9.8, 3.0], rot: [0, Math.PI / 4, 0] });
  b.cone(1.42, 4.0, 4, C.snow, { pos: [0.3, 9.95, 2.7], rot: [0, Math.PI / 4, 0], jitter: 0.1 }); // only the windward faces
  b.cone(0.3, 0.7, 4, C.snow, { pos: [0, 11.95, 3.0], rot: [0, Math.PI / 4, 0] });
  b.box(0.1, 1.2, 0.1, C.white, { pos: [0, 12.5, 3.0] });
  b.box(0.62, 0.1, 0.1, C.white, { pos: [0, 12.7, 3.0] });
  k.doorway(0, 4.25, 1.1, 1.9);
  k.window(0, 0, 3.55, 4.25, 0.8, 1.0);
  for (const f of [0, 1, 3]) k.window(f, f ? (f === 1 ? -3.0 : 3.0) : 0, 6.3, f ? 1.25 : 4.25, 0.8, 1.3);
  for (let i = 0; i < 3; i++) for (const f of [1, 3]) k.window(f, (f === 1 ? 1 : -1) * (-0.6 + i * 1.9), 2.0, 2.05, 0.6, 1.5);
  k.window(2, 0, 2.6, 4.7, 1.0, 1.6);
  return k.done(5.2, { w: 4.4, d: 8, big: true });
}

export function gasStation() {
  const k = new HouseKit(72);
  const { b } = k;
  k.wall = 0x737d9d; k.roof = C.roofs[1];
  b.box(5.2, 1.3, 2.8, C.stone, { pos: [0, -0.4, -2.2] });
  b.box(5.0, 2.5, 2.6, k.wall, { pos: [0, 1.3, -2.2] });
  b.box(5.4, 0.2, 3.0, k.roof, { pos: [0, 2.65, -2.2] });
  b.box(5.3, 0.3, 2.9, C.snow, { pos: [0, 2.88, -2.2], jitter: 0.12 });
  k.doorway(-1.5, -0.9, 0.9, 1.6);
  k.window(0, 0.9, 1.4, -0.9, 2.4, 1.2);
  k.window(1, 2.2, 1.4, 2.5, 0.8, 0.8); k.window(3, -2.2, 1.4, 2.5, 0.8, 0.8); k.window(2, 0, 1.5, 3.5, 1.2, 0.8);
  // canopy with a lit underside edge
  for (const x of [-2.1, 2.1]) b.box(0.26, 3.4, 0.26, k.trim, { pos: [x, 1.6, 1.6] });
  b.box(5.8, 0.4, 3.2, 0x55649a, { pos: [0, 3.45, 1.6] });
  b.box(5.7, 0.34, 3.1, C.snow, { pos: [0, 3.8, 1.6], jitter: 0.14 });
  k.panes.push(pane(5.4, 0.16, { pos: [0, 3.44, 3.22] }, 0xffcf74));
  k.panes.push(pane(4.6, 2.2, { pos: [0, 3.24, 1.6], rot: [Math.PI / 2, 0, 0] }, 0xffcf74));
  for (const x of [-1.1, 1.1]) {
    b.box(0.62, 0.2, 1.0, C.stone, { pos: [x, 0.1, 1.6] });
    b.box(0.5, 1.35, 0.62, 0x5f7fc0, { pos: [x, 0.85, 1.6] });
    b.box(0.56, 0.2, 0.68, C.snow, { pos: [x, 1.6, 1.6], jitter: 0.06 });
    k.panes.push(pane(0.34, 0.26, { pos: [x, 1.2, 1.92] }, 0xffe0a0));
    b.bar([x + 0.28, 1.2, 1.6], [x + 0.36, 0.5, 1.7], 0.05, C.tire);
  }
  // price pole
  b.box(0.16, 4.4, 0.16, k.trim, { pos: [3.7, 2.0, 2.6] });
  b.box(1.2, 1.5, 0.22, 0x5f7fc0, { pos: [3.7, 4.2, 2.6] });
  b.box(1.26, 0.18, 0.28, C.snow, { pos: [3.7, 5.02, 2.6], jitter: 0.05 });
  k.panes.push(pane(0.9, 0.42, { pos: [3.7, 4.45, 2.73] }, 0xffcf74), pane(0.9, 0.42, { pos: [3.7, 3.9, 2.73] }, 0xffb84a));
  k.panes.push(pane(0.9, 0.42, { pos: [3.7, 4.45, 2.47], rot: [0, Math.PI, 0] }, 0xffcf74));
  return k.done(5.0, { w: 6, d: 6, big: true, lampAt: [0, 2.6, 3.4] });
}

export function windmill() {
  const k = new HouseKit(73);
  const { b } = k;
  k.wall = 0x7d86a8; k.roof = C.roofs[0];
  b.cyl(2.0, 2.3, 1.4, 8, C.stone, { pos: [0, 0.2, 0], rot: [0, Math.PI / 8, 0] });
  b.cyl(1.25, 1.95, 5.6, 8, k.wall, { pos: [0, 3.6, 0], rot: [0, Math.PI / 8, 0] });
  b.cyl(2.1, 2.1, 0.14, 8, k.trim, { pos: [0, 2.2, 0], rot: [0, Math.PI / 8, 0] });
  b.cyl(2.14, 2.14, 0.14, 8, C.snow, { pos: [0, 2.33, 0], rot: [0, Math.PI / 8, 0], jitter: 0.06 });
  b.cyl(1.4, 1.4, 0.25, 8, k.trim, { pos: [0, 6.5, 0], rot: [0, Math.PI / 8, 0] });
  b.cone(1.62, 1.8, 8, k.roof, { pos: [0, 7.5, 0], rot: [0, Math.PI / 8, 0] });
  b.cone(1.35, 1.45, 8, C.snow, { pos: [0, 7.83, 0], rot: [0, Math.PI / 8, 0], jitter: 0.1 });
  k.doorway(0, 1.95, 0.85, 1.5);
  k.window(0, 0, 4.0, 1.58, 0.65, 0.8);
  k.window(1, 0, 3.6, 1.64, 0.6, 0.8); k.window(3, 0, 3.6, 1.64, 0.6, 0.8); k.window(2, 0, 4.4, 1.5, 0.6, 0.8);
  b.bar([0, 6.1, 1.0], [0, 6.1, 1.95], 0.22, C.steel);
  return k.done(3.4, { w: 4, d: 4, big: true, mover: 'sails', moverAt: [0, 6.1, 1.95] });
}

export function cableStation() {
  const k = new HouseKit(74);
  const { b } = k;
  k.wall = 0x6f7a9c; k.roof = C.roofs[1];
  b.box(5.4, 1.4, 4.2, C.stone, { pos: [0, -0.4, 0] });
  b.box(5.2, 2.6, 4.0, k.wall, { pos: [0, 1.4, 0] });
  b.box(3.2, 1.7, 4.0, k.wall, { pos: [0, 3.5, 0] });
  b.box(5.7, 0.2, 4.5, k.roof, { pos: [0, 2.75, 0] });
  for (const x of [-2.2, 2.2]) b.box(1.35, 0.3, 4.4, C.snow, { pos: [x, 2.98, 0], jitter: 0.12 });
  b.box(3.8, 0.2, 4.7, k.roof, { pos: [0, 4.42, 0], rot: [0.12, 0, 0] });
  b.box(3.7, 0.32, 4.6, C.snow, { pos: [0, 4.68, 0], rot: [0.12, 0, 0], jitter: 0.12 });
  k.doorway(-1.5, 2.0, 0.9, 1.6);
  k.window(0, 0.9, 1.45, 2.0, 2.0, 1.0);
  k.window(0, 0, 3.55, 2.0, 2.4, 0.8);
  for (const f of [1, 3]) { k.window(f, 0, 1.4, 2.6, 1.4, 0.9); }
  k.window(2, 0, 1.4, 2.0, 1.4, 0.9);
  b.cyl(0.9, 0.9, 0.2, 10, C.metal, { pos: [0, 3.5, -2.3] });
  return k.done(4.4, { w: 5.4, d: 4.4, big: true, mover: 'cable' });
}

export function fishingHut() {
  const k = new HouseKit(75);
  const { b } = k;
  k.wall = 0x78829f; k.roof = C.roofs[2];
  b.box(2.2, 1.9, 2.0, k.wall, { pos: [0, 1.0, 0] });
  k.gable(2.2, 2.0, 1.9, 0.9, { over: 0.25 });
  k.doorway(-0.4, 1.0, 0.7, 1.35);
  k.window(0, 0.65, 1.15, 1.0, 0.45, 0.5); k.window(1, 0, 1.15, 1.1, 0.6, 0.55); k.window(3, 0, 1.15, 1.1, 0.6, 0.55); k.window(2, 0, 1.15, 1.0, 0.6, 0.55);
  b.cyl(0.09, 0.09, 0.9, 6, C.steel, { pos: [0.7, 2.9, -0.4] });
  k.smoke = [0.7, 3.4, -0.4];
  return k.done(1.8, { w: 2.2, d: 2 });
}
