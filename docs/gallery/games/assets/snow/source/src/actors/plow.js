import * as THREE from 'three';
import { Builder } from '../core/geo.js';
import { C } from '../core/palette.js';
import { shared } from '../core/materials.js';
import { bladeSweep } from '../world/terrain.js';
import { Pile } from './pile.js';
import { clamp, damp, wrapAngle } from '../core/util.js';

export const TIP = 4.9; // blade tip in front of the front axle: well clear of the cab, so the heap is in plain view
export const BASE = 3.1; // front axle to rear axle
export const TAIL = TIP + 4.95; // blade tip to the tow hook
const WHEEL_R = 0.64;
const BLADE_TOP = 1.72;

/**
 * The plow truck. Local +Z is forward, the origin is on the road under the front axle.
 * `s` is the arc length of the blade tip, the point everything else in the game measures from.
 */
export class Plow {
  constructor(scene, actorMat, snowMat, riderGeo, riderMat, quality) {
    this.s = 0;
    this.v = 0;
    this.object = new THREE.Group();
    scene.add(this.object);
    this.chassis = new THREE.Group(); // rides on springs
    this.object.add(this.chassis);
    this.bladeGroup = new THREE.Group();
    this.object.add(this.bladeGroup);
    const mesh = (geo, parent) => {
      const m = new THREE.Mesh(geo, actorMat);
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    this.body = mesh(this.buildBody(), this.chassis);
    this.blade = mesh(this.buildBlade(), this.bladeGroup);
    const wheelGeo = this.buildWheel();
    this.wheels = [[1.08, 0], [-1.08, 0], [1.05, -BASE], [-1.05, -BASE]].map(([x, z], i) => {
      const w = mesh(wheelGeo, this.object);
      w.position.set(x, WHEEL_R, z);
      w.scale.x = (x > 0 ? 1 : -1) * (i > 1 ? 1.5 : 1);
      return w;
    });
    const disc = new Builder();
    disc.cyl(0.46, 0.46, 0.05, 10, C.blade, {});
    for (let i = 0; i < 4; i++) disc.box(0.4, 0.09, 0.05, C.bladeDark, { pos: [Math.cos(i * 1.571) * 0.23, 0.06, Math.sin(i * 1.571) * 0.23], rot: [0, -i * 1.571, 0] });
    this.spinner = mesh(disc.build(), this.chassis); // grit spreader
    this.spinner.position.set(0, 0.5, -4.72);
    this.pile = new Pile(this.object, TIP, BLADE_TOP, snowMat, riderGeo, riderMat);

    this.buildLights(quality);

    // springs: lift of the nose and height of the body, with velocities
    this.pitch = 0; this.pitchV = 0; this.was = 0; this.accel = 0; this.wasYaw = 0; this.sway = 0;
    this.lift = 0; this.liftV = 0;
    this.roll = 0;
    this.spin = 0;
    this.shake = 0;
    this.stack = new THREE.Vector3(-0.98, 3.95, -0.98);
    this.hook = new THREE.Vector3(0, 0.75, -4.95 + 0.02);
    /** Work lights either side of the cab, aimed at the heap; every lamp list includes them. */
    this.work = [new THREE.Vector4(0, -999, 0, 0), new THREE.Vector4(0, -999, 0, 0)];
  }

  // ---------------------------------------------------------------- model
  buildBody() {
    const b = new Builder();
    const O = C.plow, D = C.plowDark, K = C.steel;
    // frame, axles, tanks
    b.box(1.2, 0.26, 6.2, K, { pos: [0, 0.82, -1.75] });
    for (const z of [0, -BASE]) b.box(1.9, 0.16, 0.2, K, { pos: [0, WHEEL_R, z] });
    b.cyl(0.3, 0.3, 1.0, 8, C.metal, { pos: [0.92, 0.8, -1.5], rot: [Math.PI / 2, 0, 0] });
    b.box(0.5, 0.46, 0.8, C.metal, { pos: [-0.92, 0.8, -1.55] });
    for (const x of [-0.92, 0.92]) b.box(0.5, 0.08, 0.5, 0x8d97ad, { pos: [x * 1.08, 0.6, -0.86] });

    // cab: square nose, windscreen set back under a brow
    b.box(2.34, 1.15, 1.95, O, { pos: [0, 1.5, 0.42] });
    // open greenhouse: posts, sills and headers around real window openings, so you see the driver
    for (const x of [-1, 1]) {
      b.bar([x * 1.03, 2.0, 1.12], [x * 1.0, 3.1, 1.0], 0.13, O);
      b.box(0.14, 1.1, 0.2, O, { pos: [x * 1.03, 2.56, -0.46] });
      b.box(0.12, 0.2, 1.5, O, { pos: [x * 1.04, 2.14, 0.26] });
      b.box(0.12, 0.16, 1.5, O, { pos: [x * 1.02, 3.02, 0.26] });
      b.box(0.1, 0.8, 0.07, D, { pos: [x * 1.05, 2.58, 0.56] }); // quarter light
    }
    b.box(2.1, 0.22, 0.12, O, { pos: [0, 2.12, 1.1] });
    b.box(2.1, 0.16, 0.12, O, { pos: [0, 3.02, 1.02] });
    b.box(2.1, 0.34, 0.12, O, { pos: [0, 2.2, -0.5] });
    b.box(2.1, 0.2, 0.12, O, { pos: [0, 3.0, -0.5] });
    for (const x of [-0.84, 0.84]) b.box(0.4, 0.8, 0.12, O, { pos: [x, 2.6, -0.5] });
    b.box(2.0, 0.08, 1.5, 0x161e38, { pos: [0, 2.03, 0.26] });
    // seat, dash, wheel, and the driver in a blue parka and bobble hat
    b.box(1.7, 0.34, 0.3, 0x232d52, { pos: [0, 2.2, 0.9] });
    b.box(0.36, 0.1, 0.02, 0x9fd0ff, { pos: [-0.45, 2.36, 0.745], rot: [-0.3, 0, 0], glow: 1.1 });
    b.add(new THREE.TorusGeometry(0.22, 0.03, 4, 10), 0x161e38, { pos: [0.42, 2.42, 0.62], rot: [-0.5, 0, 0] });
    b.box(0.6, 0.6, 0.12, 0x2b3762, { pos: [0.42, 2.38, -0.18] });
    b.box(0.5, 0.5, 0.36, 0x3f7fc4, { pos: [0.42, 2.3, 0.08] });
    b.box(0.4, 0.13, 0.36, 0xbcd2f5, { pos: [0.42, 2.57, 0.1] });
    b.box(0.32, 0.3, 0.32, 0x9fb0da, { pos: [0.42, 2.74, 0.12] });
    for (const x of [0.5, 0.34]) b.box(0.04, 0.05, 0.02, 0x1b2340, { pos: [x, 2.77, 0.285] });
    b.box(0.37, 0.14, 0.37, 0xcfe0ff, { pos: [0.42, 2.88, 0.11] });
    b.rock(0.07, C.white, { pos: [0.42, 2.98, 0.1] });
    for (const x of [0.64, 0.2]) b.bar([x, 2.42, 0.14], [0.42 + (x - 0.42) * 0.8, 2.42, 0.6], 0.1, 0x3f7fc4);
    b.box(2.42, 0.14, 1.9, D, { pos: [0, 3.14, 0.3] });
    b.box(2.38, 0.17, 1.84, C.snow, { pos: [0, 3.27, 0.2], jitter: 0.1 });
    b.box(2.36, 0.1, 0.3, D, { pos: [0, 3.08, 1.28] });
    b.box(0.07, 0.8, 0.06, D, { pos: [0, 2.56, 1.07] });
    // wipers parked across the windscreen, the snow they pushed aside
    for (const x of [-0.5, 0.45]) b.bar([x - 0.32, 2.26, 1.17], [x + 0.36, 2.36, 1.16], 0.035, C.tire);
    b.box(1.9, 0.09, 0.1, C.snow, { pos: [0, 2.25, 1.17], jitter: 0.05 });
    for (const x of [-1, 1]) {
      b.box(0.04, 1.5, 0.04, D, { pos: [x * 1.18, 1.75, -0.28] });
      b.box(0.05, 0.07, 0.26, C.blade, { pos: [x * 1.2, 1.82, -0.1] });
      b.box(0.06, 0.16, 1.95, C.white, { pos: [x * 1.16, 1.28, 0.42] });
      // mirrors
      b.bar([x * 1.12, 2.75, 1.0], [x * 1.46, 2.8, 1.16], 0.05, K);
      b.box(0.12, 0.5, 0.26, K, { pos: [x * 1.5, 2.62, 1.16] });
      // wheel arches
      b.box(0.42, 0.12, 1.6, D, { pos: [x * 1.15, 1.36, 0] });
      b.box(0.42, 0.42, 0.12, D, { pos: [x * 1.15, 1.16, -0.82], rot: [0.35, 0, 0] });
      b.box(0.5, 0.1, 1.7, K, { pos: [x * 1.1, 1.36, -BASE] });
      b.box(0.5, 0.6, 0.05, C.tire, { pos: [x * 1.08, 0.85, -BASE - 1.0] });
    }
    // light bar on the brow and small clearance lamps along the box
    b.box(1.9, 0.1, 0.16, K, { pos: [0, 3.2, 1.34] });
    for (let i = 0; i < 4; i++) {
      b.box(0.32, 0.22, 0.2, K, { pos: [-0.72 + i * 0.48, 3.33, 1.34] });
      b.box(0.24, 0.15, 0.03, 0xffd58a, { pos: [-0.72 + i * 0.48, 3.33, 1.455], glow: 2.4 });
    }
    for (const x of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.03, 0.08, 0.14, 0xffb04a, { pos: [x * 1.27, 1.12, -1.75 - i * 1.1], glow: 2.6 });
    // nose: grille, bumper, low lamps
    b.box(1.5, 0.62, 0.08, K, { pos: [0, 1.52, 1.4] });
    for (let i = 0; i < 4; i++) b.box(1.42, 0.06, 0.06, C.blade, { pos: [0, 1.3 + i * 0.15, 1.45] });
    b.box(2.5, 0.28, 0.3, C.blade, { pos: [0, 0.98, 1.46] });
    for (let i = 0; i < 6; i++) b.box(0.2, 0.27, 0.02, i % 2 ? K : C.white, { pos: [-1.05 + i * 0.42, 0.98, 1.625], rot: [0, 0, 0.5] });
    // raised work lights on brackets, so they shine over the blade
    for (const x of [-1, 1]) {
      b.bar([x * 0.9, 1.15, 1.5], [x * 1.0, 2.1, 1.62], 0.1, K);
      b.box(0.58, 0.46, 0.34, K, { pos: [x * 1.0, 2.22, 1.62] });
      b.box(0.46, 0.34, 0.05, 0xffd58a, { pos: [x * 1.0, 2.22, 1.81], glow: 3.0 });
      b.box(0.62, 0.11, 0.38, C.snow, { pos: [x * 1.0, 2.5, 1.62], jitter: 0.06 });
      b.box(0.3, 0.18, 0.05, 0xffc97a, { pos: [x * 0.98, 1.5, 1.41], glow: 1.5 }); // low lamps
    }
    // exhaust stack
    b.cyl(0.12, 0.12, 2.3, 7, C.blade, { pos: [-0.98, 2.6, -0.98] });
    b.cyl(0.17, 0.17, 1.0, 7, C.metal, { pos: [-0.98, 2.3, -0.98] });
    b.cyl(0.1, 0.13, 0.28, 7, C.metal, { pos: [-0.98, 3.85, -1.02], rot: [-0.4, 0, 0] });

    // hopper: ribbed box full of grit and snow, spreader at the back
    b.box(2.4, 1.05, 3.35, O, { pos: [0, 1.6, -2.85] });
    b.box(2.5, 0.14, 3.45, D, { pos: [0, 2.16, -2.85] });
    b.box(2.5, 0.12, 3.45, D, { pos: [0, 1.12, -2.85] });
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) b.box(0.1, 1.0, 0.14, D, { pos: [x * 1.23, 1.64, -1.4 - i * 0.73] });
    b.box(2.1, 0.5, 3.05, C.snowShade, { pos: [0, 2.2, -2.85], jitter: 0.26 });
    b.rock(0.9, C.snow, { pos: [0.15, 2.28, -2.4], scale: [1.05, 0.55, 1.2], jitter: 0.25 });
    b.rock(0.75, C.snow, { pos: [-0.2, 2.26, -3.5], scale: [1.1, 0.5, 1], jitter: 0.25 });
    b.box(2.4, 0.85, 0.08, D, { pos: [0, 1.6, -4.56] });
    for (let i = 0; i < 7; i++) b.box(0.2, 0.3, 0.03, i % 2 ? C.white : K, { pos: [-1.02 + i * 0.34, 1.34, -4.62], rot: [0, 0, 0.6] });
    b.cone(0.42, 0.5, 6, C.metal, { pos: [0, 0.82, -4.72], rot: [Math.PI, 0, 0] });
    for (const x of [-1, 1]) {
      b.box(0.28, 0.2, 0.06, 0xff4a36, { pos: [x * 0.98, 1.02, -4.63], glow: 2.6 });
      b.box(0.1, 0.1, 0.5, K, { pos: [x * 0.5, 0.75, -4.75] });
    }
    // ladder and shovel on the side
    for (const z of [-3.9, -3.5]) b.box(0.04, 1.2, 0.05, C.blade, { pos: [-1.31, 1.65, z] });
    for (let i = 0; i < 4; i++) b.box(0.04, 0.04, 0.42, C.blade, { pos: [-1.31, 1.2 + i * 0.3, -3.7] });
    b.bar([1.33, 1.2, -1.7], [1.33, 2.05, -2.6], 0.06, C.bark);
    b.box(0.05, 0.4, 0.34, C.blade, { pos: [1.33, 1.14, -1.62], rot: [0.82, 0, 0] });
    // beacon foot
    b.cyl(0.24, 0.28, 0.14, 8, K, { pos: [0.5, 3.4, 0.1] });

    // push frame between bumper and blade
    for (const x of [-1, 1]) {
      b.bar([x * 0.42, 0.72, 1.3], [x * 1.5, 0.5, TIP - 1.15], 0.2, D);
      b.bar([x * 0.42, 0.72, 1.3], [x * 0.3, 0.5, TIP - 0.65], 0.16, K);
      b.bar([x * 0.95, 1.2, 1.5], [x * 1.3, 1.15, TIP - 2.2], 0.17, K, { round: 7 }); // hydraulic rams
      b.bar([x * 1.3, 1.15, TIP - 2.2], [x * 1.55, 1.12, TIP - 1.15], 0.1, C.blade, { round: 7 });
      b.bar([x * 0.3, 1.0, 1.5], [x * 0.9, 0.72, 2.4], 0.06, C.tire);
    }
    return b.build();
  }

  buildBlade() {
    const b = new Builder({ vary: 0.05 });
    // cross-section of the mouldboard: [forward, up], a shallow hook that curls the snow over
    const sec = [[0.3, 0.02], [0.14, 0.16], [0.0, 0.5], [-0.02, 0.95], [0.1, 1.38], [0.28, BLADE_TOP]];
    const N = 5;
    for (const sg of [1, -1]) {
      const at = (u, i, back) => {
        const x = sg * (u * 3.06);
        const rise = 1 + 0.1 * u;
        const [f, y] = sec[i];
        return [x, y * rise, TIP - bladeSweep(Math.abs(x)) + f - 0.22 - back];
      };
      const pos = [];
      const quad = (a, c, d, e) => pos.push(...a, ...c, ...d, ...a, ...d, ...e);
      const edge = [];
      for (let j = 0; j < N; j++) {
        const u0 = j / N, u1 = (j + 1) / N;
        for (let i = 0; i < sec.length - 1; i++) {
          const dst = i === 0 ? edge : pos;
          const A = at(u0, i, 0), B = at(u1, i, 0), D2 = at(u1, i + 1, 0), E = at(u0, i + 1, 0);
          const A2 = at(u0, i, 0.09), B2 = at(u1, i, 0.09), D3 = at(u1, i + 1, 0.09), E2 = at(u0, i + 1, 0.09);
          const q = (a, c, d, e) => dst.push(...a, ...c, ...d, ...a, ...d, ...e);
          if (sg > 0) { q(A, B, D2, E); q(B2, A2, E2, D3); } else { q(B, A, E, D2); q(A2, B2, D3, E2); }
        }
        const t = sec.length - 1; // top rim
        const a = at(u0, t, 0), c = at(u1, t, 0), d = at(u1, t, 0.09), e = at(u0, t, 0.09);
        if (sg > 0) quad(a, c, d, e); else quad(c, a, e, d);
      }
      const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return g; };
      b.add(mk(pos), C.blade);
      b.add(mk(edge), C.bladeDark);
      // ribs and a beam behind, end plate, marker rod with a pale flag
      for (const u of [0.12, 0.4, 0.68, 0.94]) {
        const x = sg * u * 3.06, z = TIP - bladeSweep(Math.abs(x)) - 0.4;
        b.box(0.09, 1.4, 0.2, C.bladeDark, { pos: [x, 0.8, z] });
      }
      const z0 = TIP - 0.5, z1 = TIP - bladeSweep(3.0) - 0.5;
      b.bar([sg * 0.05, 1.12, z0], [sg * 3.0, 1.2, z1], 0.13, C.metal);
      b.bar([sg * 0.05, 0.45, z0], [sg * 3.0, 0.45, z1], 0.13, C.metal);
      b.box(0.07, 1.75, 0.5, C.bladeDark, { pos: [sg * 3.08, 0.92, TIP - bladeSweep(3.06) - 0.12] });
      b.bar([sg * 3.02, 1.8, z1 + 0.35], [sg * 3.1, 2.75, z1 + 0.3], 0.045, C.white);
      b.box(0.04, 0.24, 0.34, 0x7fa4ea, { pos: [sg * 3.1, 2.62, z1 + 0.12] });
      for (let i = 0; i < 4; i++) { // caked snow on the rim and behind the ribs
        const u = 0.16 + i * 0.25, x = sg * u * 3.06, z = TIP - bladeSweep(Math.abs(x));
        b.box(0.62 - i * 0.06, 0.12, 0.24, C.snow, { pos: [x, BLADE_TOP * (1 + 0.1 * u) + 0.03, z + 0.0], rot: [0.1, -sg * 0.4, 0], jitter: 0.1 });
      }
      b.box(2.6, 0.12, 0.2, C.snow, { pos: [sg * 1.55, 1.27, (z0 + z1) / 2 - 0.02], rot: [0, sg * 0.397, 0], jitter: 0.09 });
    }
    b.box(0.26, 1.7, 0.16, C.bladeDark, { pos: [0, 0.9, TIP - 0.3] });
    return b.build();
  }

  buildWheel() {
    const b = new Builder({ vary: 0.1 });
    const R = [0, 0, Math.PI / 2];
    b.cyl(WHEEL_R, WHEEL_R, 0.4, 12, C.tire, { rot: R });
    for (let i = 0; i < 12; i++) { // tread blocks
      const a = (i / 12) * Math.PI * 2;
      b.box(0.42, 0.07, 0.15, 0x242c44, { pos: [0, Math.cos(a) * (WHEEL_R + 0.0), Math.sin(a) * (WHEEL_R + 0.0)], rot: [a, 0, 0] });
    }
    for (let i = 0; i < 6; i++) { // snow chains, zig-zag across the tread
      const a = (i / 6) * Math.PI * 2, c = a + Math.PI / 6, r = WHEEL_R + 0.045;
      b.bar([-0.2, Math.cos(a) * r, Math.sin(a) * r], [0.2, Math.cos(c) * r, Math.sin(c) * r], 0.05, C.bladeDark);
      b.bar([0.2, Math.cos(c) * r, Math.sin(c) * r], [-0.2, Math.cos(a + Math.PI / 3) * r, Math.sin(a + Math.PI / 3) * r], 0.05, C.bladeDark);
      b.bar([0.215, Math.cos(a) * (r - 0.1), Math.sin(a) * (r - 0.1)], [0.215, Math.cos(a + Math.PI / 3) * (r - 0.1), Math.sin(a + Math.PI / 3) * (r - 0.1)], 0.035, C.bladeDark);
    }
    b.cyl(0.36, 0.36, 0.43, 8, C.blade, { rot: R });
    b.cyl(0.14, 0.14, 0.5, 6, C.plowDark, { rot: R });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box(0.46, 0.07, 0.07, C.steel, { pos: [0, Math.cos(a) * 0.25, Math.sin(a) * 0.25] }); }
    return b.build();
  }

  // ---------------------------------------------------------------- light
  buildLights(quality) {
    // One spot does the work of both headlights. It sits a bit above them so the full heap in
    // front of the blade never swallows the light.
    this.head = new THREE.SpotLight(0xffd28c, 7.0, 66, 0.46, 0.5, 0);
    this.head.position.set(0, 8.4, 0.2);
    this.head.target.position.set(0, -2.4, 21);
    this.head.castShadow = quality !== 'low';
    const hs = quality === 'high' ? 1024 : 512;
    this.head.shadow.mapSize.set(hs, hs);
    this.head.shadow.bias = -0.0012;
    this.head.shadow.normalBias = 0.05;
    this.head.shadow.radius = 2;
    this.head.shadow.camera.near = 1.6;
    this.object.add(this.head, this.head.target);

    // Visible shafts of light: open cones, soft at the rim and fading with distance.
    // vT can run a hair past 1 at the far edge (interpolation, MSAA); pow() of a negative is NaN on real GPUs.
    const beam = (color, r0, r1, len, strength, rim) => {
      const g = new THREE.CylinderGeometry(r1, r0, len, 18, 6, true);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0, len / 2);
      return new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
        uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: strength }, uLen: { value: len } },
        vertexShader: `varying float vT; varying vec3 vN, vV; uniform float uLen;
          void main() { vT = position.z / uLen; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uC; uniform float uK; varying float vT; varying vec3 vN, vV;
          void main() { float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, ${rim.toFixed(1)}) * pow(max(1.0 - vT, 0.0), 1.7) * smoothstep(0.0, 0.03, vT); gl_FragColor = vec4(uC * a * uK, 1.0); }`,
      }));
    };
    this.beams = [-1, 1].map((x) => {
      const m = beam(0xffcf80, 0.22, 4.4, 20, 0.42, 2.0);
      m.position.set(x, 2.22, 1.85);
      m.rotation.set(0.085, x * 0.05, 0);
      m.renderOrder = 7;
      this.chassis.add(m);
      return m;
    });

    // Rotating beacon: a dome that flares when it faces you, two fan beams, and a sweep on the snow.
    this.beacon = new THREE.Group();
    this.beacon.position.set(0.5, 3.62, 0.1);
    this.chassis.add(this.beacon);
    this.domeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.beacon) });
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.34, 8), this.domeMat);
    this.beacon.add(dome);
    this.sweeper = new THREE.Group();
    this.beacon.add(this.sweeper);
    for (const a of [0, Math.PI]) {
      const m = beam(C.beacon, 0.08, 1.1, 6, 0.22, 1.5);
      m.rotation.y = a;
      m.rotation.order = 'YXZ';
      m.rotation.x = 0.1;
      m.renderOrder = 7;
      this.sweeper.add(m);
    }
    this.sweep = new THREE.SpotLight(C.beacon, 1.5, 17, 0.6, 1, 0);
    this.sweep.position.set(0, 0.2, 0);
    this.sweep.target.position.set(0, -2.6, 8);
    this.sweeper.add(this.sweep, this.sweep.target);
  }

  // ---------------------------------------------------------------- motion
  /** Stand on the road with the blade tip at s: front and rear axle both sit on the centre line. */
  place(path, s) {
    this.s = s;
    path.toWorld(s - TIP, 0, 0, _f);
    path.toWorld(s - TIP - BASE, 0, 0, _r);
    this.object.position.copy(_f);
    const dx = _f.x - _r.x, dz = _f.z - _r.z, dy = _f.y - _r.y;
    this.yaw = Math.atan2(dx, dz);
    this.object.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), this.yaw, 0, 'YXZ');
  }

  /** Reaction when the heap is thrown: the nose kicks up, the body hops. */
  kick(p = 1) { this.pitchV += 1.15 * p; this.liftV += 1.9 * p; }

  update(dt, t, moved, strain, camera) {
    // wheels, suspension
    this.spin += moved / WHEEL_R;
    for (const w of this.wheels) w.rotation.x = this.spin;
    this.spinner.rotation.y += clamp(Math.abs(this.v) / 3) * 13 * dt;
    const v = Math.abs(this.v);
    const rough = clamp(v / 6);
    // weight: the tail squats when it pulls away, the nose dives when it stops
    const acc = clamp((this.v - this.was) / Math.max(dt, 1e-4), -9, 9);
    this.was = this.v;
    this.accel += (acc - this.accel) * damp(11, dt);
    this.pitchV += (this.accel * 0.95 - this.pitch * 130 - this.pitchV * 11) * dt;
    this.pitch += this.pitchV * dt;
    this.liftV += (-this.lift * 160 - this.liftV * 12) * dt;
    this.lift += this.liftV * dt;
    const s = this.s;
    const bump = (Math.sin(s * 2.3) * 0.5 + Math.sin(s * 3.7 + 1) * 0.35 + Math.sin(s * 7.1) * 0.15) * rough;
    const jit = strain * (Math.sin(t * 71) * 0.5 + Math.sin(t * 53 + 1) * 0.5);
    // leans out of the bend
    const turn = dt > 0 ? clamp(wrapAngle(this.yaw - this.wasYaw) / dt, -0.8, 0.8) : 0;
    this.wasYaw = this.yaw;
    this.sway += (turn * this.v * 0.03 - this.sway) * damp(3, dt);
    this.roll += ((Math.sin(s * 1.7 + 2) * 0.012 * rough + jit * 0.014 + this.sway) - this.roll) * damp(18, dt);
    this.chassis.position.y = this.lift + bump * 0.028 + jit * 0.03 + Math.sin(t * 27) * 0.004;
    this.chassis.rotation.set(-this.pitch - strain * 0.022 - this.v * 0.0012, 0, this.roll);
    this.bladeGroup.position.y = Math.max(-0.02, this.lift * 0.55 + Math.abs(bump) * 0.03 + jit * 0.03);
    this.bladeGroup.rotation.x = -this.pitch * 0.35;
    this.pile.push(dt, this.accel);

    // beacon
    const a = t * 5.2;
    this.sweeper.rotation.y = a;
    camera.getWorldPosition(_f).sub(this.object.position);
    const face = Math.abs(Math.cos(Math.atan2(_f.x, _f.z) - this.yaw - a));
    this.domeMat.color.set(C.beacon).multiplyScalar(1.3 + 6 * face ** 10);

    // where the headlights are, for flakes and powder
    this.object.updateMatrixWorld();
    this.work.forEach((w, i) => { _f.set(i ? 3.0 : -3.6, 4.6, TIP - 0.9).applyMatrix4(this.object.matrixWorld); w.set(_f.x, _f.y, _f.z, i ? 0.28 : 0.62); });
    this.head.getWorldPosition(shared.uHeadPos.value);
    this.head.target.getWorldPosition(_f);
    shared.uHeadDir.value.copy(_f.sub(shared.uHeadPos.value)).normalize();
  }

  toWorld(v, out = new THREE.Vector3()) { return out.copy(v).applyMatrix4(this.chassis.matrixWorld); }
}
const _f = new THREE.Vector3(), _r = new THREE.Vector3();
