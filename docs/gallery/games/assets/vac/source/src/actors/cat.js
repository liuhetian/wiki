import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P } from '../palette.js';
import { bodyMaterial, hullMaterial } from '../fx/materials.js';
import { shared } from '../fx/light.js';
import { seg } from '../quality.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mix = (a, b, t) => a + (b - a) * t;

// rigid parts
const HIP = 0, CHEST = 1, HEAD = 2, EAR_L = 3, EAR_R = 4, PAW_L = 5, PAW_R = 6, LEG_L = 7, LEG_R = 8, TAIL = 9;
const TAIL_N = 14;
const PARTS = TAIL + TAIL_N;

/**
 * A black cat: pure silhouette, thin neon contour, two glowing eyes. One skinned mesh posed from a
 * handful of springs (lean, tail, ears, crouch) plus a sit ↔ run blend.
 * States: sofa → leap → ride; for its own errands ride → leap → run → dig → leap → ride.
 */
export class Cat {
  constructor(scene, sfx) {
    this.scene = scene; this.sfx = sfx;
    this.object = new THREE.Group();
    this.object.rotation.order = 'YXZ';
    scene.add(this.object);
    this.parts = { value: Array.from({ length: PARTS }, () => new THREE.Matrix4()) };
    this.tint = { value: new THREE.Color(P.white) };
    this.edge = { value: 0.75 }; // contour brightness; on the dark sofa only the eyes show
    const g = this.buildGeometry();
    this.bodyMat = bodyMaterial({ self: 0.12, rim: 0.05, parts: this.parts, accent: this.tint });
    this.hullMat = hullMaterial({ width: 0.034, parts: this.parts, tint: this.tint, gain: this.edge });
    for (const m of [this.bodyMat, this.hullMat]) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.object.add(o); }
    // eyes: almond, slit pupil drawn in the shader
    this.eyeMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(P.eye) }, uGain: { value: 1.7 }, uSlit: { value: 0.22 }, uOpen: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= 0.0015 * gl_Position.w; }',
      fragmentShader: `uniform vec3 uColor; uniform float uGain, uSlit, uOpen; varying vec2 vUv;
        void main() { float lid = (1.0 - vUv.x * vUv.x) * uOpen; float e = lid - abs(vUv.y); if (e < 0.0) discard;
          float p = length(vec2(vUv.x / uSlit, vUv.y / 0.82)); float k = smoothstep(0.85, 1.05, p); gl_FragColor = vec4(uColor * uGain * k * (0.8 + 0.3 * smoothstep(0.0, 0.4, e)), 1.0); }`,
      side: THREE.DoubleSide,
    });
    const eg = mergeGeometries([1, -1].map((s) => new THREE.PlaneGeometry(0.23, 0.25).rotateZ(s * 0.22).translate(0, 0, 0.365).rotateX(-0.06).rotateY(s * 0.44)));
    this.eyes = new THREE.Mesh(eg, this.eyeMat);
    this.eyes.matrixAutoUpdate = false;
    this.object.add(this.eyes);
    this.object.visible = false;
    this.state = 'none';
    this.resetPose();
  }

  buildGeometry() {
    const list = [];
    const add = (geo, part, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], part2 = part, w = null } = {}) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
      const n = g.attributes.position.count, p = new Float32Array(n * 3), c = new Float32Array(n * 3).fill(0.004), l = new Float32Array(n * 3).fill(1);
      for (let i = 0; i < n; i++) { p[i * 3] = part; p[i * 3 + 1] = part2; p[i * 3 + 2] = w ? w(g.attributes.position, i) : 0; }
      g.setAttribute('aPart', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLine', new THREE.BufferAttribute(l, 3));
      g.deleteAttribute('uv');
      list.push(g);
    };
    const ball = (r) => new THREE.SphereGeometry(r, seg(r < 0.2 ? 16 : 22), seg(r < 0.2 ? 11 : 16));
    // haunches, belly bridging into the chest, shoulders and neck
    add(ball(0.5), HIP, { scale: [1.0, 0.92, 1.08] });
    // a capsule whose two ends belong to different bones: collapse it to a ball and keep the old
    // height as the weight, so it stretches from wherever the hips are to wherever the chest is
    const trunk = new THREE.CapsuleGeometry(0.36, 0.5, seg(8), seg(20), 6).toNonIndexed(), ty = trunk.attributes.position, tw = [];
    for (let i = 0; i < ty.count; i++) { const y = ty.getY(i), c = clamp(y, -0.25, 0.25); tw.push(c / 0.5 + 0.5); ty.setY(i, y - c); }
    add(trunk, HIP, { part2: CHEST, w: (p, i) => tw[i] });
    add(ball(0.37), CHEST, { scale: [1, 1.12, 1.02] });
    add(ball(0.25), CHEST, { at: [0, 0.38, 0.05], scale: [1, 1.2, 1] });
    // head with cheeks and muzzle
    add(ball(0.37), HEAD, { scale: [1.1, 0.92, 0.98] });
    add(ball(0.15), HEAD, { at: [0.085, -0.12, 0.3], scale: [1, 0.8, 0.8] });
    add(ball(0.15), HEAD, { at: [-0.085, -0.12, 0.3], scale: [1, 0.8, 0.8] });
    const ear = () => new THREE.ConeGeometry(0.17, 0.36, 14).translate(0, 0.15, 0);
    add(ear(), EAR_L, { scale: [1, 1, 0.55] }); add(ear(), EAR_R, { scale: [1, 1, 0.55] });
    for (const p of [PAW_L, PAW_R]) {
      add(new THREE.CapsuleGeometry(0.115, 0.52, seg(6, 3), seg(12, 8)), p, { at: [0, -0.3, 0] });
      add(ball(0.135), p, { at: [0, -0.6, 0.07], scale: [1, 0.62, 1.35] });
    }
    for (const p of [LEG_L, LEG_R]) {
      add(ball(0.27), p, { at: [0, 0, 0], scale: [0.62, 1.1, 1.2] });
      add(new THREE.CapsuleGeometry(0.1, 0.28, seg(6, 3), seg(12, 8)), p, { at: [0, -0.22, 0.02] });
      add(ball(0.135), p, { at: [0, -0.36, 0.2], scale: [1, 0.55, 1.8] });
    }
    // tail: a tube with one ring of vertices per bone, so it bends without seams
    const tp = [], tn = [], tpart = [], Q = seg(14, 8), RAD = (i) => 0.11 - 0.034 * (i / (TAIL_N - 1));
    for (let i = 0; i + 1 < TAIL_N; i++) for (let q = 0; q < Q; q++) {
      const v = (j, k) => { const a = (k / Q) * Math.PI * 2, r = RAD(j); tp.push(Math.cos(a) * r, 0, Math.sin(a) * r); tn.push(Math.cos(a), 0, Math.sin(a)); tpart.push(TAIL + j, TAIL + j, 0); };
      v(i, q); v(i + 1, q); v(i, q + 1); v(i, q + 1); v(i + 1, q); v(i + 1, q + 1);
    }
    const tube = new THREE.BufferGeometry(), n = tp.length / 3;
    tube.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tube.setAttribute('normal', new THREE.Float32BufferAttribute(tn, 3));
    tube.setAttribute('aPart', new THREE.Float32BufferAttribute(tpart, 3));
    tube.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.004), 3)); tube.setAttribute('aLine', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    list.push(tube);
    add(new THREE.SphereGeometry(RAD(TAIL_N - 1), Q, 8, 0, Math.PI * 2, 0, Math.PI / 2), TAIL + TAIL_N - 1);
    const g = mergeGeometries(list, false);
    for (const p of list) p.dispose();
    this.geometry = g;
    return g;
  }

  // ---------------------------------------------------------------- state
  resetPose() {
    this.run = 0; this.crouch = 0; this.crouchGoal = 0;
    this.lean = 0; this.leanV = 0; this.pitch = 0; this.pitchV = 0;
    this.tail = 0; this.tailV = 0; this.tailGoal = 0; this.tailHold = 0;
    this.ears = 0; this.earsV = 0; this.earHold = 0;
    this.headYaw = 0; this.headPitch = 0; this.lookT = 0; this.look = null; this.glance = 0;
    this.blinkT = 2; this.open = 1; this.sq = 0; this.sqV = 0;
    this.bob = 0; this.gait = 0;
    this.leaps = null; this.route = null; this.onLand = null;
  }

  hide() { this.state = 'none'; this.object.visible = false; this.resetPose(); }

  /** Sit on a sofa (world position and facing). */
  sitAt(x, y, z, yaw) {
    this.resetPose();
    this.state = 'sofa'; this.object.visible = true; this.edge.value = 0.06;
    this.object.position.set(x, y, z); this.yaw = yaw;
  }

  rideOn(robot) { this.resetPose(); this.robot = robot; this.state = 'ride'; this.object.visible = true; this.yaw = robot.heading; this.seat(); }

  /** Jump along an arc to a target that may move. */
  leapTo(target, { dur = 0.62, height = 2.0, then } = {}) {
    this.state = 'leap';
    this.leaps = { from: this.object.position.clone(), target, t: 0, dur, height, then, y0: this.yaw };
    this.sqV -= 5;
  }

  /** Run along floor points, then call back. */
  runAlong(points, then, speed = 10) { this.state = 'run'; this.route = { points, i: 0, then, speed }; }

  saddle(out = new THREE.Vector3()) {
    const r = this.robot, s = r.shell;
    return out.set(r.x - Math.sin(r.heading) * 0.1, 0.66 * s.scale.y + s.position.y, r.z - Math.cos(r.heading) * 0.1);
  }

  seat() { this.saddle(this.object.position); }

  bumped(v) { this.ears = Math.max(this.ears, 0.4); this.earHold = 0.55; this.pitchV += Math.min(5, v * 0.6); this.sqV -= 2; }
  /** Stand the tail up: a big gulp of beans. */
  perk(t = 0.7) { this.tailHold = Math.max(this.tailHold, t); }

  // ---------------------------------------------------------------- per step
  update(dt, ctx) {
    if (this.state === 'none') return;
    const o = this.object, t = shared.uTime.value;
    let runGoal = 0, leanGoal = 0;

    if (this.state === 'leap') {
      const j = this.leaps;
      j.t += dt / j.dur;
      const e = Math.min(1, j.t), to = j.target(_v);
      const k = e * e * (3 - 2 * e);
      o.position.lerpVectors(j.from, to, k);
      o.position.y = mix(j.from.y, to.y, k) + j.height * 4 * e * (1 - e);
      const dx = to.x - j.from.x, dz = to.z - j.from.z;
      const face = Math.hypot(dx, dz) > 0.4 ? Math.atan2(dx, dz) : this.yaw;
      this.yaw += wrap(face - this.yaw) * Math.min(1, dt * 12);
      runGoal = e < 0.75 ? 1 : 0;
      this.pitch = (0.5 - e) * -1.0;
      if (e >= 1) { this.pitch = 0; this.sqV -= 7; this.sfx.land(); this.leaps = null; const then = j.then; this.state = 'idle'; then?.(); }
    } else if (this.state === 'run') {
      const r = this.route;
      let step = r.speed * dt;
      while (step > 0 && r.i < r.points.length) {
        const [x, z] = r.points[r.i], dx = x - o.position.x, dz = z - o.position.z, d = Math.hypot(dx, dz);
        if (d > 0.05) this.yaw += wrap(Math.atan2(dx, dz) - this.yaw) * Math.min(1, dt * 14);
        if (d <= step) { o.position.x = x; o.position.z = z; step -= d; r.i++; } else { o.position.x += dx / d * step; o.position.z += dz / d * step; step = 0; }
      }
      this.gait += dt * 15;
      o.position.y = Math.abs(Math.sin(this.gait)) * 0.16;
      runGoal = 1;
      if (r.i >= r.points.length) { o.position.y = 0; this.route = null; this.state = 'idle'; r.then?.(); }
    } else if (this.state === 'dig') {
      this.gait += dt * 22;
      runGoal = 0.75;
    } else if (this.state === 'ride') {
      const r = this.robot;
      this.yaw = r.heading;
      this.seat();
      leanGoal = clamp(r.latG * 0.021, -0.5, 0.5);
      const fwd = clamp(((r.speed - (this.prevSpeed ?? r.speed)) / dt) * 0.012, -0.22, 0.22);
      this.prevSpeed = r.speed;
      this.pitchV += (-fwd) * 60 * dt;
      if (r.flow > 24) this.perk(0.6);
    }

    const lit = this.state === 'sofa' ? 0.06 + 0.5 * (ctx?.lit ?? 1) ** 3 : 0.75;
    this.edge.value += (lit - this.edge.value) * Math.min(1, dt * 4);
    this.eyeMat.uniforms.uGain.value = this.state === 'sofa' ? 2.6 : 1.7;

    // springs
    this.leanV += ((leanGoal - this.lean) * 75 - this.leanV * 8.5) * dt; this.lean += this.leanV * dt;
    if (this.state !== 'leap') { this.pitchV += (-this.pitch * 120 - this.pitchV * 12) * dt; this.pitch += this.pitchV * dt; }
    this.run += (runGoal - this.run) * Math.min(1, dt * 11);
    this.crouch += (this.crouchGoal - this.crouch) * Math.min(1, dt * 8);
    this.tailHold -= dt;
    const tg = this.tailHold > 0 ? 1 : this.run > 0.5 ? 0.45 : 0;
    this.tailV += ((tg - this.tail) * 90 - this.tailV * 10) * dt; this.tail += this.tailV * dt;
    this.earHold -= dt;
    const eg = this.earHold > 0 ? 1 : 0;
    this.earsV += ((eg - this.ears) * 260 - this.earsV * 22) * dt; this.ears += this.earsV * dt;
    this.sqV += (-this.sq * 240 - this.sqV * 15) * dt; this.sq += this.sqV * dt;

    // head: watch something interesting, else glance back at the player now and then
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = 1.6 + Math.random() * 2.6; this.glance = this.state === 'sofa' ? 2 : Math.random() < 0.42 ? 1 : Math.random() < 0.5 ? (Math.random() - 0.5) * 1.1 : 0; }
    let hy = 0, hp = 0.05;
    const bot = ctx?.robot, near = bot && Math.hypot(bot.x - o.position.x, bot.z - o.position.z) < 6;
    // from the sofa it stares straight at the player, until the robot comes close
    if (this.state === 'sofa' && !near) this.glance = 1;
    const aim = ctx?.look ?? ((this.state === 'sofa' && near) || this.state === 'idle' ? bot : null);
    if (aim) {
      const dx = aim.x - o.position.x, dz = aim.z - o.position.z;
      hy = clamp(wrap(Math.atan2(dx, dz) - this.yaw), -1.5, 1.5);
      hp = clamp(Math.atan2(o.position.y + 1.2 - (aim.y ?? 0.4), Math.hypot(dx, dz)), -0.4, 0.55);
    } else if (this.glance === 1 && ctx?.camYaw !== undefined) { hy = clamp(wrap(ctx.camYaw - this.yaw), -1.9, 1.9); hp = -0.38; } else if (this.state === 'ride') { hy = clamp(this.robot.spinRate * 0.2, -0.6, 0.6) + (this.glance % 1); }
    this.headYaw += (hy - this.headYaw) * Math.min(1, dt * 6);
    this.headPitch += (hp - this.headPitch) * Math.min(1, dt * 6);
    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = this.state === 'sofa' ? 1.6 + Math.random() * 1.6 : 2.2 + Math.random() * 3.5;
    const bl = this.blinkT < 0.16 ? Math.abs(this.blinkT / 0.08 - 1) : 1;
    this.eyeMat.uniforms.uOpen.value = Math.max(0.04, bl) * (1 - 0.35 * this.crouch);
    this.eyeMat.uniforms.uSlit.value = 0.2 + 0.22 * clamp(this.tail, 0, 1);

    o.rotation.set(this.pitch * 0.5, this.yaw, 0);
    o.rotation.z = -this.lean * 0.35;
    this.pose(t);
  }

  /** Forward kinematics for all parts, sitting and running poses blended. */
  pose(t) {
    const M = this.parts.value, u = this.run, c = this.crouch, g = this.gait;
    const set = (i, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M[i].compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.setScalar(s));
    const sq = 1 + this.sq * 0.4, lean = this.lean;
    const breath = Math.sin(t * 2.1) * 0.012;
    const low = 1 - 0.36 * c;
    const st = this.state === 'dig' ? 0 : Math.sin(g) * u;
    // sitting: weight on the haunches, chest upright. running: spine level.
    const hipY = mix(0.43, 0.62, u) * mix(1, 0.85, c) * sq, hipZ = mix(-0.14, -0.42, u);
    const chY = mix(0.94 + breath, 0.66, u) * low * sq, chZ = mix(0.16, 0.4, u) + c * 0.12;
    const chX = lean * 0.42;
    set(HIP, 0, hipY, hipZ, 0, 0, 0);
    set(CHEST, chX, chY, chZ, mix(0.1, 0.5, u) + c * 0.25, 0, -lean * 0.7);
    // the trunk capsule spans hips to chest: its two ends use HIP and CHEST, so nothing else to do
    const hY = chY + mix(0.5, 0.34, u) * mix(1, 0.62, c) * sq, hZ = chZ + mix(0.1, 0.42, u) + c * 0.14, hX = chX + lean * 0.3;
    _h.compose(_p.set(hX, hY, hZ), _q.setFromEuler(_e.set(this.headPitch - this.pitch * 0.6, this.headYaw, lean * 0.55, 'YXZ')), _s.setScalar(1));
    M[HEAD].copy(_h);
    this.eyes.matrix.copy(_h);
    const ear = (i, s) => { const k = clamp(this.ears, -0.2, 1.2), h = Math.min(1, c) * (1 - clamp(k, 0, 1)); M[i].copy(_h).multiply(_m.compose(_p.set(s * mix(0.21, 0.25, Math.max(k, h)), mix(0.27, 0.2, k) - h * 0.04, mix(0.02, -0.1, k)), _q.setFromEuler(_e.set(-1.15 * k + 0.05, s * (0.25 + 0.5 * k), -s * (mix(0.2, 0.75, k) + h * 0.75), 'YXZ')), _s.setScalar(1))); };
    ear(EAR_L, 1); ear(EAR_R, -1);
    // front legs: planted when sitting, galloping or digging otherwise
    const dig = this.state === 'dig' ? Math.sin(g) : 0;
    for (const [i, s] of [[PAW_L, 1], [PAW_R, -1]]) {
      const sw = this.state === 'dig' ? (i === PAW_L ? dig : -dig) * 0.8 - 0.5 : -st * 1.0 * (1 + s * 0.12);
      const y = mix(0.7 * mix(1, 0.8, c), 0.62, u);
      set(i, s * 0.17 + lean * 0.12, y * sq, chZ + mix(0.12, 0.02, u) + c * 0.1, sw, 0, 0, 1);
    }
    for (const [i, s] of [[LEG_L, 1], [LEG_R, -1]]) set(i, s * mix(0.36, 0.22, u), mix(0.34, 0.48, u), mix(0.06, -0.44, u), st * 1.0 * (1 - s * 0.12) + mix(0, -0.1, u), 0, 0, 1);
    // tail: curled around on the floor side when calm, a question mark when perked
    let x = 0, y = mix(0.2, 0.62, Math.max(u, clamp(this.tail, 0, 1) * 0.4)), z = hipZ - 0.42;
    const k = clamp(this.tail, -0.15, 1.15), idle = Math.sin(t * 1.3) * 0.16;
    let rx = mix(-1.75, -0.18, k), ry = 0, rz = 0;
    _q2.setFromEuler(_e.set(rx, 0, 0, 'YXZ'));
    for (let i = 0; i < TAIL_N; i++) {
      const f = i / (TAIL_N - 1);
      ry = mix(0.2 + idle * 0.22, 0, k); // calm: bends sideways around the cat
      rx = mix(f > 0.55 ? 0.14 : 0.03, f > 0.6 ? -0.27 : 0.03, k) + Math.sin(t * 2.6 + i * 0.4) * 0.02 + Math.sin(g * 0.5 + i * 0.6) * 0.06 * u;
      rz = Math.sin(t * 1.7 - i * 0.35) * 0.055 * (0.3 + k) - lean * 0.11 * f;
      _q2.multiply(_q.setFromEuler(_e.set(rx, 0, rz - ry, 'YXZ')));
      M[TAIL + i].compose(_p.set(x, y, z), _q2, _s.setScalar(1));
      _v2.set(0, 0.145, 0).applyQuaternion(_q2);
      x += _v2.x; y = Math.max(0.1, y + _v2.y); z += _v2.z;
    }
  }

  dispose() { this.object.removeFromParent(); this.geometry.dispose(); this.eyes.geometry.dispose(); for (const m of [this.bodyMat, this.hullMat, this.eyeMat]) m.dispose(); }
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _h = new THREE.Matrix4();
