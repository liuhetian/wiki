import * as THREE from 'three';
import gsap from 'gsap';
import { STEPS, YARD, DOOR } from '../config.js';
import { Builder } from '../core/geo.js';
import { rigid } from '../core/rigid.js';
import { patch } from '../mat/surface.js';

const O = 0xe8933a, W = 0xfbf3e4, P = 0xe58a8a;
const REST = new THREE.Vector3(3.7, 0, -2.7);
const _p = new THREE.Vector3(), _q = new THREE.Vector3();

/** Ginger cat: comes out of the blue door, pads down the steps and lies down on the clean tiles. */
export class Cat {
  constructor(scene, game) {
    this.game = game;
    const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), {
      key: 'wash-cat', vertexDecl: 'varying vec3 vObj;', vertexMain: 'vObj = position;', fragmentDecl: 'varying vec3 vObj;',
      fragmentColor: `
        float orange = step(0.02, diffuseColor.r - diffuseColor.b - 0.35);
        float st = smoothstep(0.55, 0.8, sin(vObj.z * 34.0 + 2.2 * texture2D(uNoise, vObj.xy * 0.5).g * 2.0) * 0.5 + 0.5) * smoothstep(-0.05, 0.12, vObj.y + 0.06);
        diffuseColor.rgb *= 1.0 - 0.45 * st * orange;
        diffuseColor.rgb *= 0.9 + 0.18 * texture2D(uNoise, vObj.zy * 1.3).b;`,
    });
    const parts = [], mk = (b) => { const bone = new THREE.Bone(); parts.push([bone, b.build()]); return bone; };
    const ball = (b, r, s, p, c) => b.add(r > 0.11 ? new THREE.SphereGeometry(r, 32, 22) : new THREE.SphereGeometry(r, 16, 11), c, { pos: p, scale: s });
    this.root = new THREE.Group(); scene.add(this.root);
    this.tip = new THREE.Group(); this.root.add(this.tip);       // rolls the whole cat on its side
    const b = new Builder();                                       // trunk, +z forward
    b.add(new THREE.CapsuleGeometry(0.155, 0.4, 8, 28), O, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1] });
    ball(b, 0.168, [0.98, 1, 1.05], [0, 0.0, 0.2], O); ball(b, 0.175, [1, 1.03, 1.1], [0, -0.005, -0.2], O);
    ball(b, 0.13, [0.95, 0.8, 1.9], [0, -0.062, 0.05], W); ball(b, 0.12, [1, 1.1, 0.9], [0, 0.03, 0.3], W);
    this.trunk = mk(b); this.trunk.position.y = 0.46; this.tip.add(this.trunk);
    const h = new Builder();
    ball(h, 0.16, [1.02, 0.92, 0.95], [0, 0, 0], O); ball(h, 0.085, [1.2, 0.78, 0.8], [0, -0.05, 0.11], W); ball(h, 0.02, [1.2, 0.8, 0.8], [0, -0.02, 0.178], P);
    for (const s of [-1, 1]) {
      h.add(new THREE.ConeGeometry(0.07, 0.14, 4), O, { pos: [s * 0.095, 0.155, -0.01], rot: [-0.1, Math.PI / 4, -s * 0.22], scale: [1, 1, 0.6] });
      h.add(new THREE.ConeGeometry(0.042, 0.09, 4), P, { pos: [s * 0.093, 0.15, 0.022], rot: [-0.1, Math.PI / 4, -s * 0.22], scale: [1, 1, 0.5] });
      for (let i = 0; i < 3; i++) h.bar([s * 0.06, -0.05 + i * 0.012, 0.16], [s * 0.24, -0.08 + i * 0.045, 0.14], 0.003, 0xffffff, { seg: 4 });
    }
    this.head = mk(h); this.head.position.set(0, 0.17, 0.42); this.trunk.add(this.head);
    const eyes = new Builder(); for (const s of [-1, 1]) { ball(eyes, 0.028, [1, 1.1, 0.6], [s * 0.066, 0.022, 0.132], 0x7fae3a); ball(eyes, 0.017, [0.6, 1.3, 0.6], [s * 0.066, 0.022, 0.147], 0x14181a); }
    this.eyes = mk(eyes); this.head.add(this.eyes);
    const lids = new Builder(); for (const s of [-1, 1]) lids.add(new THREE.TorusGeometry(0.026, 0.006, 6, 12, Math.PI), 0x5a3618, { pos: [s * 0.066, 0.018, 0.14], rot: [0, s * 0.3, Math.PI] });
    this.lids = mk(lids); this.head.add(this.lids);
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => {
      const l = new Builder();
      l.add(new THREE.CapsuleGeometry(f < 0 ? 0.062 : 0.052, 0.2, 6, 14), O, { pos: [0, -0.1, 0] }); l.add(new THREE.CapsuleGeometry(0.043, 0.16, 6, 12), O, { pos: [0, -0.27, 0.0] });
      ball(l, 0.055, [1, 0.62, 1.35], [0, -0.395, 0.025], W);
      const m = mk(l); m.position.set(s * 0.1, -0.03, f > 0 ? 0.24 : -0.26); m.userData = { s, f }; this.trunk.add(m); return m;
    });
    this.tail = []; let par = this.trunk;
    for (let i = 0; i < 9; i++) { const t = new Builder(); t.add(new THREE.CapsuleGeometry(0.042 - i * 0.0015, 0.09, 5, 12), i > 6 ? W : O, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.045] }); const m = mk(t); m.position.set(0, i ? 0 : 0.07, i ? -0.09 : -0.38); par.add(m); this.tail.push(m); par = m; }
    this.root.scale.setScalar(1.55);
    this.mesh = rigid(parts, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);

    // keep right of the open door leaf, then drift across the steps
    const x = DOOR.x + 0.58, s = STEPS, pts = [[x, s.top, YARD.z0 - 0.75], [x, s.top, YARD.z0 + 0.45]];
    for (let i = s.n - 2; i >= 0; i--) pts.push([x - [0, 0, 0.18, 0.5, 0.9][s.n - 1 - i], (i + 1) * s.rise, s.zFront - i * s.tread - 0.4]);
    pts.push([x - 1.45, 0.0, s.zFront + 0.65], [5.0, 0, -3.1], [REST.x, 0, REST.z]);
    this.way = pts.map((p) => new THREE.Vector3(...p)); this.len = [0];
    for (let i = 1; i < this.way.length; i++) this.len.push(this.len[i - 1] + Math.hypot(this.way[i].x - this.way[i - 1].x, this.way[i].z - this.way[i - 1].z));
    this.total = this.len.at(-1);
  }

  reset() { gsap.killTweensOf(this); this.walk = 0; this.lie = 0; this.gait = 0; this.startle = 0; this.yaw = 0; this.root.visible = this.mesh.visible = false; this.settled = false; this._y = null; }

  /** Start walking after `delay`; the walk takes `dur` seconds. */
  come(delay, dur) {
    gsap.delayedCall(delay, () => { this.root.visible = this.mesh.visible = true; this.gait = 1; });
    gsap.to(this, { walk: 1, duration: dur, delay, ease: 'sine.inOut' });
    gsap.to(this, { gait: 0, duration: 0.3, delay: delay + dur - 0.25 });
    gsap.to(this, { lie: 1, duration: 1.1, delay: delay + dur + 0.15, ease: 'power2.inOut', onComplete: () => { this.settled = true; } });
  }

  update(dt, now) {
    if (!this.root.visible) return;
    // ---- where
    const d = this.walk * this.total; let i = 1; while (i < this.len.length - 1 && this.len[i] < d) i++;
    const a = this.way[i - 1], b = this.way[i], t = THREE.MathUtils.clamp((d - this.len[i - 1]) / (this.len[i] - this.len[i - 1]), 0, 1);
    _p.lerpVectors(a, b, t);
    if (Math.abs(a.y - b.y) > 0.05) { const k = THREE.MathUtils.smoothstep(t, 0.3, 0.85); _p.y = a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * 0.12; }
    _q.subVectors(b, a); let yaw = Math.atan2(_q.x, _q.z); if (this.walk > 0.985) yaw = this.yaw;
    let dy = yaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * (1 - Math.exp(-dt * 7));
    const L = this.lie, slope = THREE.MathUtils.clamp((b.y - a.y) * 1.2, -0.5, 0.5) * this.gait;
    // ---- water lands close by: a hop and flat ears
    const g = this.game, near = this.settled && g.power > 0.4 && !g.hit.air && g.hit.p.distanceTo(this.root.position) < 1.9;
    if (near && this.startle <= 0) { this.startle = 1; g.sfx.meow(); }
    if (this.startle > 0) this.startle = Math.max(0, this.startle - dt * (near ? 0.35 : 1.1));
    const st = this.startle, up = L * (1 - Math.min(1, st * 2.2)), hop = st > 0.75 ? Math.sin(((1 - st) / 0.25) * Math.PI) * 0.3 : 0;
    // ---- pose
    const ph = d * 8.4, G = this.gait;
    this.root.position.set(_p.x, _p.y + hop, _p.z); this.root.rotation.y = this.yaw + L * 0.9;
    this.tip.rotation.z = -1.38 * up; this.tip.position.y = 0.13 * up; this.tip.rotation.x = -slope;
    this.trunk.position.y = 0.46 - 0.44 * up * 1.0 + Math.abs(Math.sin(ph)) * 0.016 * G;
    this.trunk.scale.set(1, 1 + 0.018 * Math.sin(now * 2.1) * (1 - G), 1);
    this.legs.forEach((m, k) => { const { s, f } = m.userData, o = (s * f > 0 ? 0 : Math.PI) + (f < 0 ? 0.5 : 0); m.rotation.x = Math.sin(ph + o) * 0.55 * G + up * (f > 0 ? -0.75 - k * 0.22 : 0.45 + (k - 2) * 0.3); m.position.y = -0.03 + Math.max(0, Math.cos(ph + o)) * 0.035 * G; });
    const look = Math.sin(now * 0.7) * 0.22 * (1 - G);
    this.head.rotation.set(0.06 - slope * 0.6 + 0.1 * Math.sin(ph * 2) * G * 0.3, look * (1 - up * 0.4), up * 1.0);
    this.head.position.set(up * 0.05, 0.17, 0.42);
    const doze = up > 0.9 && st <= 0; const awake = !doze && !((now * 0.31) % 1 < 0.035); this.eyes.scale.setScalar(awake ? 1 : 1e-4); this.lids.scale.setScalar(awake ? 1e-4 : 1);
    this.tail.forEach((m, k) => { m.rotation.x = (1 - up) * (0.16 - k * 0.012) + (k ? 0 : 0.35 * (1 - up)); m.rotation.y = Math.sin(now * (1.5 + G) - k * 0.5) * (0.07 + 0.07 * up) + up * 0.12; });
  }
}
