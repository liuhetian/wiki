import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, rgb } from '../palette.js';
import { Kit } from '../world/kit.js';
import { shared } from '../fx/light.js';
import { NO_REFLECT } from '../fx/reflect.js';
import { glowMaterial } from '../fx/materials.js';
import { sdf } from '../world/collide.js';

export const ROBOT = { R: 1.2, reach: 3.84, vmax: 9.2 };
const SEG = 48; // segments of the belly ring
const FULL = 160; // beans per lap of the ring: in a good pile that is a beat every second and a half

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** A disc-shaped robot vacuum: drives toward a wish direction, sucks, fills its ring, puffs. */
export class Robot {
  /**
   * @param {object} o  scene, mats (body, line, hull materials for actors), row (headlight index),
   *                    tint (accent hex), hooks { onBeat(), onPuff(colors), onBump(speed, obstacle), onEat(color) }
   */
  constructor({ scene, mats, row = 0, tint = P.white, hooks = {}, brightness = 1 }) {
    Object.assign(this, { scene, row, hooks, brightness });
    this.object = new THREE.Group();
    scene.add(this.object);
    this.shell = new THREE.Group(); // squash, tilt and swell happen here
    this.object.add(this.shell);
    this.trash = [];
    this.buildShell(mats, tint);
    this.buildRing();
    this.buildBrushes(mats, tint);
    this.buildBeam();

    // what the bean field needs to know
    this.reach = ROBOT.reach; this.R = ROBOT.R; this.ahead = 1.95; this.mouth = 0.98; this.eddy = 1.12;
    this.spin = 1; this.gate = 0; this.power = 0.6; this.load = 0; this.chew = 0;
    this.eaten = 0;
    this.reset(0, 0, Math.PI);
  }

  reset(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading;
    this.vx = this.vz = 0; this.spinRate = 0; this.speed = 0;
    this.asleep = false; // waiting for the very first touch: lights low, no suction
    this.wish = null; // { x, z, k }: direction and throttle 0..1
    this.power = 0.6;
    this.fill = 0; this.flow = 0; this.ringShow = 0; this.drain = 0;
    this.segs.fill(0);
    this.swell = 0; this.swellV = 0; this.squash = 0; this.squashV = 0;
    this.tiltX = this.tiltZ = this.tiltVX = this.tiltVZ = 0;
    this.shiver = 0; this.boost = 0; this.blink = 0; this.lampK = 1;
    this.mouthCol = new THREE.Color(P.white).multiplyScalar(0.15);
    this.bumpCool = 0; this.stun = 0; this.puff = null; this.sore = 0; this.soreOf = null; this.wasHeld = false; this.touchT = 0; this.hitNx = this.hitNz = 0; this.latG = 0; this.load = 0; this.chew = 0;
    this.ringTex.needsUpdate = true;
    this.place();
  }

  // ---------------------------------------------------------------- model
  buildShell(mats, tint) {
    const R = ROBOT.R;
    const b = [];
    const col = (g, hex, k = 1) => {
      g = g.index ? g.toNonIndexed() : g;
      const c = rgb(hex), n = g.attributes.position.count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c[i % 3] * k), 3));
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(a)) g.deleteAttribute(a);
      b.push(g);
    };
    // the disc, with the intake cut out of its front: a lathe over most of the turn, then a lintel
    const prof = [[0, 0.1], [R * 0.9, 0.1], [R, 0.18], [R, 0.4], [R * 0.985, 0.46], [R * 0.93, 0.53], [R * 0.78, 0.6], [R * 0.76, 0.585], [R * 0.6, 0.6], [R * 0.58, 0.625], [0, 0.64]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const half = 0.56; // half angle of the intake
    col(new THREE.LatheGeometry(prof, 64, half, Math.PI * 2 - half * 2), P.shell);
    const lintel = [[R * 0.8, 0.31], [R, 0.31], [R, 0.4], [R * 0.985, 0.46], [R * 0.93, 0.53], [R * 0.78, 0.6], [R * 0.76, 0.585], [R * 0.6, 0.6], [R * 0.58, 0.625], [0, 0.64]].map(([x, y]) => new THREE.Vector2(x, y));
    col(new THREE.LatheGeometry(lintel, 16, -half, half * 2), P.shell);
    // dark throat
    col(new THREE.CylinderGeometry(R * 0.82, R * 0.82, 0.24, 24, 1, true, -half, half * 2), 0x05060c);
    col(new THREE.CircleGeometry(R, 24).rotateX(-Math.PI / 2).translate(0, 0.09, 0), 0x05060c);
    // bumper: a thin outer arc over the front half, with a gap above and below
    const arc = new THREE.CylinderGeometry(R + 0.035, R + 0.035, 0.1, 40, 1, true, -1.45, 2.9).translate(0, 0.385, 0);
    col(arc, P.shell, 1.5);
    // side cheeks of the intake
    for (const s of [1, -1]) col(new THREE.BoxGeometry(0.07, 0.26, 0.2).translate(0, 0.2, R * 0.93).rotateY(s * half), P.shell, 1.3);
    // recess behind the exhaust grille
    col(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.15, 12, 1, true, Math.PI - 0.5, 1.0).translate(0, 0.3, 0), 0x05060c);
    // panel seams: a groove between lid and body, two split lines down the sides
    col(new THREE.TorusGeometry(R * 0.77, 0.012, 6, 72).rotateX(Math.PI / 2).translate(0, 0.6, 0), 0x05060c);
    for (const s of [1, -1]) col(new THREE.BoxGeometry(0.02, 0.24, 0.02).translate(0, 0.29, R + 0.004).rotateY(s * 1.5), 0x05060c);
    // lidar puck with its cap
    col(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 24).translate(0, 0.67, -0.42), P.shell, 1.4);
    const g = mergeGeometries(b, false);
    for (const p of b) p.dispose();
    this.trash.push(g);
    this.bodyMesh = new THREE.Mesh(g, mats.shell);
    this.shell.add(this.bodyMesh);

    const k = new Kit({ accent: tint });
    const a = (r, y, gain, a0, a1, n = 40) => k.ring(r, y, gain, { a0: a0 + Math.PI / 2, a1: a1 + Math.PI / 2, n, width: 0.05 });
    a(R + 0.018, 0.185, 0.5, half + 0.06, Math.PI * 2 - half - 0.06, 72); // skirt
    a(R + 0.05, 0.44, 0.55, -1.45, 1.45, 48); // bumper, upper and lower edge, closed at the ends
    a(R + 0.05, 0.335, 0.28, half + 0.03, 1.45, 16); a(R + 0.05, 0.335, 0.28, -1.45, -half - 0.03, 16);
    for (const s of [1, -1]) k.seg([Math.sin(1.45 * s) * (R + 0.05), 0.335, Math.cos(1.45) * (R + 0.05)], [Math.sin(1.45 * s) * (R + 0.05), 0.44, Math.cos(1.45) * (R + 0.05)], 0.4, { width: 0.04 });
    k.ring(0.21, 0.72, 0.45, { z: -0.42, n: 24, width: 0.04 }); // lidar
    k.lines.side([0, 0.64, -0.42], 0.22, 0.2, 0.07, k.accent, 0.35, 0.035);
    // power button: a broken circle and a bar, drawn like the symbol
    k.ring(0.12, 0.655, 1, { z: 0.36, a0: Math.PI / 2 + 0.6, a1: Math.PI * 2.5 - 0.6, n: 20, width: 0.045 });
    k.seg([0, 0.655, 0.38], [0, 0.655, 0.51], 1, { width: 0.045 });
    // the model's badge: a thin moon
    const moon = [];
    for (let i = 0; i <= 12; i++) { const t = 0.5 + (i / 12) * 4.1; moon.push([Math.cos(t) * 0.17 - 0.48, 0.65, Math.sin(t) * 0.17]); }
    for (let i = 12; i >= 0; i--) { const t = 0.72 + (i / 12) * 3.66; moon.push([Math.cos(t) * 0.14 - 0.425, 0.65, Math.sin(t) * 0.14 - 0.02]); }
    k.path(moon, 0.5, { closed: true, width: 0.03 });
    this.trash.push(...k.finish(this.shell, mats));

    // white ring around the top cap
    const ring = new THREE.TorusGeometry(R * 0.665, 0.028, 8, 72).rotateX(Math.PI / 2).translate(0, 0.602, 0);
    this.whiteMat = glowMaterial(P.white, 1.15);
    this.shell.add(new THREE.Mesh(ring, this.whiteMat));
    // glowing lip of the intake
    const lip = new THREE.TorusGeometry(R * 0.985, 0.03, 6, 24, half * 2).rotateX(Math.PI / 2).rotateY(half - Math.PI / 2).translate(0, 0.295, 0);
    this.lipMat = glowMaterial(P.white, 1);
    this.lip = new THREE.Mesh(lip, this.lipMat);
    this.shell.add(this.lip);
    // twin headlight lenses in the bumper
    const lens = mergeGeometries([0.34, -0.34].map((s) => new THREE.SphereGeometry(0.07, 12, 8).scale(1.5, 0.75, 0.6).translate(0, 0.4, R + 0.03).rotateY(s)));
    this.lensMat = glowMaterial(P.lamp, 2.4);
    this.shell.add(new THREE.Mesh(lens, this.lensMat));
    // exhaust louvres: glow with whatever went in last, flare up with the puff
    const vents = mergeGeometries([-3, -2, -1, 0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.075, 0.1, 0.02).translate(0, 0.3, -R - 0.008).rotateY(i * 0.125)));
    this.ventMat = glowMaterial(P.white, 0.3);
    this.shell.add(new THREE.Mesh(vents, this.ventMat));
    // two small tail lights
    const tail = mergeGeometries([1, -1].map((s) => new THREE.SphereGeometry(0.035, 10, 6).scale(1.6, 0.8, 0.6).translate(0, 0.3, -R - 0.01).rotateY(s * 0.72)));
    this.tailMat = glowMaterial(P.red, 1.3);
    this.shell.add(new THREE.Mesh(tail, this.tailMat));
    this.trash.push(ring, lip, lens, vents, tail, this.whiteMat, this.lipMat, this.lensMat, this.ventMat, this.tailMat);
  }

  /** The belly ring: a sloped band on the shoulder, filled segment by segment with eaten colours. */
  buildRing() {
    const R = ROBOT.R;
    this.segs = new Float32Array(SEG * 4);
    this.ringTex = new THREE.DataTexture(this.segs, SEG, 1, THREE.RGBAFormat, THREE.FloatType);
    this.ringTex.magFilter = this.ringTex.minFilter = THREE.NearestFilter;
    this.ringTex.wrapS = THREE.RepeatWrapping;
    const g = new THREE.LatheGeometry([[R * 0.8, 0.608], [R * 0.935, 0.545], [R * 0.995, 0.468]].map(([x, y]) => new THREE.Vector2(x, y)), 96);
    this.ringMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: shared.uTime, tSeg: { value: this.ringTex }, uFill: { value: 0 }, uFlash: { value: 0 }, uDim: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tSeg; uniform float uFill, uFlash, uTime, uDim; varying vec2 vUv;
        void main() {
          float u = fract(vUv.x); // starts at the nose, runs around
          float i = floor(u * ${SEG}.0);
          float f = fract(u * ${SEG}.0);
          float cell = smoothstep(0.04, 0.14, f) * smoothstep(0.96, 0.86, f);
          vec3 c = texture2D(tSeg, vec2((i + 0.5) / ${SEG}.0, 0.5)).rgb;
          float on = step(i + 0.5, uFill * ${SEG}.0);
          float tip = exp(-abs(u - uFill) * 34.0) * step(0.002, uFill);
          float edge = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
          vec3 o = vec3(0.012, 0.014, 0.026) + c * on * (1.05 + 0.2 * sin(uTime * 5.0 - u * 25.0));
          o += (c * 0.8 + 0.12) * tip * 0.9 * on;
          o = o * (0.25 + 0.75 * cell * edge) + c * uFlash * 2.2;
          gl_FragColor = vec4(o * uDim, 1.0);
        }`,
    });
    this.ringMesh = new THREE.Mesh(g, this.ringMat);
    this.ringMesh.position.y = 0.006;
    this.shell.add(this.ringMesh);
    this.trash.push(g, this.ringMat, this.ringTex);
  }

  buildBrushes(mats, tint) {
    const k = new Kit({ accent: tint });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const p = (t, w) => [Math.cos(a + w) * t, 0, Math.sin(a + w) * t];
      for (const w of [-0.16, 0, 0.16]) k.path([p(0.07, 0), p(0.3, w * 0.7), p(0.5, w + 0.14)], 0.5, { width: 0.032 });
    }
    k.ring(0.08, 0.01, 0.8, { n: 12, width: 0.035 });
    const proto = new THREE.Group();
    this.trash.push(...k.finish(proto, mats));
    this.brushes = [1, -1].map((s) => {
      const g = proto.clone();
      g.position.set(s * Math.sin(0.86) * ROBOT.R * 0.98, 0.07, Math.cos(0.86) * ROBOT.R * 0.98);
      this.object.add(g);
      return g;
    });
  }

  /** Faint visible beam in the air: a low fan that fades out, additive. */
  buildBeam() {
    const n = 24, L = 7.5, A = 0.5;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n * 2 - 1) * A;
      pos.push(Math.sin(a) * 1.22, 0.4, Math.cos(a) * 1.22, Math.sin(a) * L, 0.34, Math.cos(a) * L);
      uv.push(i / n, 0, i / n, 1);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uK: { value: 1 }, uColor: { value: new THREE.Color(P.lamp) }, uVis: shared.uVis, uRow: { value: (this.row + 0.5) / 3 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; varying vec3 vL; void main() { vUv = uv; vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uK, uTime, uRow; uniform sampler2D uVis; varying vec2 vUv; varying vec3 vL;
        void main() {
          float d = length(vL.xz);
          float a = atan(vL.x, vL.z);
          float h = texture2D(uVis, vec2(a / 1.15 * 0.5 + 0.5, uRow)).r;
          float e = 1.0 - smoothstep(h - 0.1, h + 0.2, d);
          float s = smoothstep(0.5, 0.08, abs(a));
          float k = exp(-(d - 1.2) * 0.5) * s * s * e * (1.0 - smoothstep(3.6, 7.4, d)) * smoothstep(1.15, 1.7, d);
          gl_FragColor = vec4(uColor * k * uK * 0.085, 1.0);
        }`,
    });
    this.beam = new THREE.Mesh(g, this.beamMat);
    this.beam.layers.set(NO_REFLECT);
    this.beam.renderOrder = 5;
    this.object.add(this.beam);
    this.trash.push(g, this.beamMat);
  }

  // ---------------------------------------------------------------- eating
  eat(color) {
    this.eaten++;
    this.flow += 1;
    this.swellV += 0.34;
    const c = this.hooks.rgb?.[color] ?? [1, 1, 1];
    this.mouthCol.r += (c[0] - this.mouthCol.r) * 0.5;
    this.mouthCol.g += (c[1] - this.mouthCol.g) * 0.5;
    this.mouthCol.b += (c[2] - this.mouthCol.b) * 0.5;
    if (this.drain <= 0) {
      const i = Math.min(SEG - 1, Math.floor(this.fill * SEG)) * 4;
      if (!this.segs[i + 3]) { // the first bean to reach a segment paints it; averaging would go pastel
        this.segs[i] = c[0]; this.segs[i + 1] = c[1]; this.segs[i + 2] = c[2]; this.segs[i + 3] = 1;
        this.ringTex.needsUpdate = true;
      }
      this.fill = Math.min(1, this.fill + 1 / FULL);
      if (this.fill >= 1) this.beat();
    }
    this.hooks.onEat?.(color, this);
  }

  /** The ring is full: shudder in place, puff a band of light out of the back, start over. */
  beat() {
    const colors = [];
    for (let i = 0; i < SEG; i++) colors.push([this.segs[i * 4], this.segs[i * 4 + 1], this.segs[i * 4 + 2]]);
    this.drain = 0.55;
    this.shiver = 0.34;
    this.puff = colors; // comes out when the shudder is over
    this.hooks.onBeat?.(colors, this);
  }

  // ---------------------------------------------------------------- motion
  update(dt, obstacles) {
    // steer: the body turns first, then pushes along its own nose
    let throttle = 0, err = 0;
    const w = this.wish;
    this.touchT -= dt;
    if (w && w.k > 0.01) {
      // leaning on something: turn along it instead of pushing at it, so corners let go by themselves
      let wx = w.x, wz = w.z;
      const into = wx * this.hitNx + wz * this.hitNz;
      if (this.touchT > 0 && into < 0) { wx -= this.hitNx * into * 1.05; wz -= this.hitNz * into * 1.05; if (Math.hypot(wx, wz) < 0.12) { wx = w.x; wz = w.z; } }
      err = wrap(Math.atan2(wx, wz) - this.heading);
      throttle = w.k;
    }
    const want = clamp(err * 7.5, -5.6, 5.6) * (throttle > 0 ? Math.min(1, throttle * 2.5) : 0);
    this.spinRate += (want - this.spinRate) * (1 - Math.exp(-dt * (throttle > 0 ? 11 : 5)));
    this.heading = wrap(this.heading + this.spinRate * dt);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const align = Math.max(0, Math.cos(err));
    const held = this.shiver > 0.1;
    if (this.wasHeld && !held) { const kick = throttle > 0 ? 3.2 : 1.2; this.vx += fx * kick; this.vz += fz * kick; this.squashV += 1.6; this.boost = 1; if (this.puff) this.hooks.onPuff?.(this.puff, this); this.puff = null; } // then the jet shoves it along
    this.wasHeld = held;
    this.sore = Math.max(0, this.sore - dt * 0.8);
    this.stun = Math.max(0, this.stun - dt); // wheels let go for a moment after a knock, so the bounce travels
    const freeze = held ? 0.25 : 1; // holds its breath during the shudder
    // a deep pile is hard work: the robot slows down and chews
    const q = clamp((this.load - 70) / 260, 0, 1);
    this.chew += (q - this.chew) * Math.min(1, dt * 5);
    const target = ROBOT.vmax * throttle * align * align * freeze * (1 + this.boost * 0.9) * (1 - 0.6 * this.chew);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx;
    const rate = this.stun > 0 ? 1.2 : target > vf ? 3.4 : throttle > 0 ? 3.2 : 1.55; // glides a good while after letting go
    vf += ((this.stun > 0 ? 0 : target) - vf) * (1 - Math.exp(-dt * rate));
    vl *= Math.exp(-dt * 3.1); // drifts sideways through corners
    const ovx = this.vx, ovz = this.vz;
    this.vx = fx * vf + fz * vl; this.vz = fz * vf - fx * vl;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.boost = Math.max(0, this.boost - dt * 1.6);
    this.bumpCool -= dt;

    // collisions: three passes settle corners where two things touch at once
    const n = { nx: 0, nz: 0 };
    let hit = null, hitV = 0;
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const o of obstacles) {
        const d = sdf(o, this.x, this.z, n) - this.R;
        if (d >= 0) continue;
        any = true;
        if (o.push) { o.push(this, n, -d); if (!o.firm) continue; }
        this.x -= n.nx * d; this.z -= n.nz * d;
        const vn = this.vx * n.nx + this.vz * n.nz;
        if (!o.push) { this.touchT = 0.15; this.hitNx = n.nx; this.hitNz = n.nz; }
        if (vn < 0) {
          const e = -vn > 1.2 ? 0.42 * (o === this.soreOf ? 1 - 0.75 * this.sore : 1) : 0;
          this.vx -= (1 + e) * vn * n.nx; this.vz -= (1 + e) * vn * n.nz;
          if (-vn > hitV) { hitV = -vn; hit = o; }
        }
      }
      if (!any) break;
    }
    if (hit && hitV > 1.3 && this.bumpCool <= 0) {
      this.bumpCool = 0.22;
      this.stun = Math.min(0.26, hitV * 0.034) * (hit === this.soreOf ? 1 - this.sore : 1);
      this.sore = 1; this.soreOf = hit; // pushing on against the same thing settles down instead of hammering
      this.squashV -= Math.min(6, hitV * 0.9);
      // pitch away from what it ran into
      const bx = this.hitNx * fx + this.hitNz * fz, bl = this.hitNx * fz - this.hitNz * fx;
      this.tiltVX += bx * Math.min(4, hitV * 0.5); this.tiltVZ += bl * Math.min(4, hitV * 0.5);
      this.hooks.onBump?.(hitV, hit, this);
    }
    this.speed = Math.hypot(this.vx, this.vz);
    const ax = (this.vx - ovx) / dt, az = (this.vz - ovz) / dt;
    const aLat = ax * fz - az * fx, aFwd = ax * fx + az * fz;
    this.latG += (clamp(aLat, -40, 40) - this.latG) * Math.min(1, dt * 8);

    // suction follows the throttle
    const p = this.asleep ? 0 : 0.62 + 0.38 * Math.min(1, this.speed / 4);
    this.power += (p - this.power) * Math.min(1, dt * (this.asleep ? 40 : 6));
    this.gate = Math.min(5, this.gate + dt * 125); // beans per second that fit through the mouth
    this.flow *= Math.exp(-dt * 3.2);

    // ring, swelling, springs
    if (this.drain > 0) {
      this.drain -= dt;
      if (this.drain <= 0) { this.fill = 0; this.segs.fill(0); this.ringTex.needsUpdate = true; }
    }
    this.shiver = Math.max(0, this.shiver - dt);
    const full = this.shiver > 0.1 ? 0.16 : this.drain > 0 ? -0.06 : this.fill * 0.11; // cheeks full, then out with it
    this.swellV += ((full - this.swell) * 170 - this.swellV * 15) * dt;
    this.swell += this.swellV * dt;
    this.squashV += (-this.squash * 300 - this.squashV * 14) * dt;
    this.squash += this.squashV * dt;
    const tx = clamp(aFwd * -0.0022, -0.06, 0.06), tz = clamp(this.latG * 0.0035, -0.09, 0.09);
    this.tiltVX += ((tx - this.tiltX) * 160 - this.tiltVX * 13) * dt; this.tiltX += this.tiltVX * dt;
    this.tiltVZ += ((tz - this.tiltZ) * 160 - this.tiltVZ * 13) * dt; this.tiltZ += this.tiltVZ * dt;
    this.mouthCol.lerp(_idle, Math.min(1, dt * 3));
    this.blink = Math.max(0, this.blink - dt);
    this.place(dt);
  }

  place(dt = 0) {
    const t = shared.uTime.value;
    this.object.position.set(this.x, 0, this.z);
    this.object.rotation.y = this.heading;
    const s = this.shell;
    const j = this.shiver > 0 ? Math.sin(t * 95) * 0.055 * (this.shiver / 0.34) : 0;
    s.position.set(j, this.shiver > 0 ? Math.abs(Math.sin(t * 60)) * 0.05 : 0, 0);
    const w = 1 + this.swell * 0.75 - this.squash * 0.35;
    s.scale.set(w, 1 + this.swell * 2.6 + this.squash, w);
    s.rotation.set(this.tiltX, 0, this.tiltZ);
    if (dt) for (const [i, b] of this.brushes.entries()) b.rotation.y += (i ? -1 : 1) * dt * (5 + 14 * this.power);
    const u = this.ringMat.uniforms;
    u.uFill.value = this.drain > 0 ? 1 : this.fill;
    u.uFlash.value = this.drain > 0 ? (this.drain / 0.55) ** 2 * 1.2 : 0;
    const bl = this.blink > 0 ? (Math.sin(this.blink * 26) > 0 ? 1.9 : 0.15) : 1;
    this.lamp = this.brightness * this.lampK * bl * (this.asleep ? 0.5 + 0.12 * Math.sin(t * 1.8) : 1);
    this.lensMat.uniforms.uGain.value = 2.4 * this.lamp;
    this.beamMat.uniforms.uK.value = this.lamp;
    this.lipMat.uniforms.uColor.value.copy(this.mouthCol);
    this.lipMat.uniforms.uGain.value = 1.1 + Math.min(1.6, this.flow * 0.12);
    this.ventMat.uniforms.uColor.value.copy(this.mouthCol);
    this.ventMat.uniforms.uGain.value = 0.35 + Math.min(0.8, this.flow * 0.03) + (this.drain > 0 ? this.drain * 5 : 0);
    this.tailMat.uniforms.uGain.value = this.speed < 0.5 && this.wish === null ? 0.9 : 1.4;
    this.whiteMat.uniforms.uGain.value = (this.asleep ? 0.7 + 0.35 * Math.sin(t * 1.8) : 1.05 + 0.12 * Math.sin(t * 2.2)) + Math.min(0.7, this.flow * 0.03) + u.uFlash.value * 1.5;
    // hand the headlight to the shaders
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    shared.uLampPos.value[this.row].set(this.x + fx * 0.9, 0.4, this.z + fz * 0.9);
    shared.uLampDir.value[this.row].set(fx, fz);
    shared.uLampCol.value[this.row].set(P.lamp).multiplyScalar(this.lamp);
  }

  /** Flash the headlights a few times (hello to the other robot). */
  wink(seconds = 0.5) { this.blink = seconds; }

  dispose() {
    this.object.removeFromParent();
    for (const t of this.trash) t.dispose();
    shared.uLampCol.value[this.row].setRGB(0, 0, 0);
    shared.uLampPos.value[this.row].set(0, -50, 0);
  }
}

const _idle = new THREE.Color(P.white).multiplyScalar(0.22);
