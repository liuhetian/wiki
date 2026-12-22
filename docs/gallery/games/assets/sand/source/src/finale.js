import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { assemble } from './tools.js';
import { matteMaterial, studioMaterial, GLSL_COMMON, GLSL_STUDIO, GLSL_SAND } from './lib.js';

const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const out = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export const FINALE = { mould: 0.7, pour: 0.52, gap: 0.5, press: 0.75, lift: 0.8 };

/**
 * End of a round: an open mould comes down, the eight colours pour in one after another, a lid
 * presses once, mould and lid lift and the striped block stands there.
 */
export class Finale {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.visible = false; parent.add(this.group);
    this.frameMat = matteMaterial({ color: 0xffffff, vertexColors: true, grain: 0.03, opacity: 0.34, height: false });
    this.lidMat = matteMaterial({ color: 0xffffff, vertexColors: true, grain: 0.05, height: false });
    this.u = { uBands: { value: Array.from({ length: 8 }, () => new THREE.Color()) }, uFull: { value: 1 }, uLevel: { value: 0.01 } };
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 24, 1, 32).translate(0, 0.5, 0), studioMaterial({
      uniforms: this.u,
      vertex: /* glsl */ `
        uniform float uLevel; varying vec3 vP, vN, vO;
        void main() {
          vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
          if (position.y > 0.5) p.y += 0.16 * exp(-dot(p.xz, p.xz) * 0.5) - 0.05 + 0.03 * sin(p.x * 5.0) * sin(p.z * 4.0);
          vO = p; vP = p; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragment: /* glsl */ `
        ${GLSL_COMMON}${GLSL_STUDIO}${GLSL_SAND}
        uniform vec3 uBands[8]; uniform float uFull; varying vec3 vP, vN, vO;
        void main() {
          #ifdef HEIGHT
          gl_FragColor = vec4(vP.y, 0.0, 0.0, 1.0);
          #else
          float tone, gl; vec3 n = normalize(vN), m = sandNormal(n, vO, 0.6, tone, gl);
          float t = clamp((vO.y - 0.04) / uFull * 8.0 + 0.05 * sin(vO.x * 2.3 + vO.z), 0.0, 7.99);
          vec3 q = vP + n * 0.06;
          gl_FragColor = vec4(studio(uBands[int(t)] * tone, m, vP, skyAO(q, n), softShadow(q)), 1.0);
          #endif
        }`,
    }));
    this.fill.frustumCulled = false;
    this.group.add(this.fill);
  }

  start(def, handle) {
    this.def = def; this.t = 0; this.level = 0; this.stage = 'mould'; this.n = -1; this.acc = 0; this.done = false; this.pressed = false; this.landed = false; this.swapped = false; this.leaving = false;
    const W = def.W, L = def.L, H = def.H, th = 0.16, c = handle.getHex();
    for (const k of ['frame', 'lid']) if (this[k]) { this[k].geometry.dispose(); this.group.remove(this[k]); }
    const tall = H + 0.55;
    this.frame = new THREE.Mesh(assemble([
      { geo: new RoundedBoxGeometry(W + th * 2 + 0.07, tall, th, 3, 0.05), pos: [0, tall / 2, L / 2 + th / 2 + 0.035] },
      { geo: new RoundedBoxGeometry(W + th * 2 + 0.07, tall, th, 3, 0.05), pos: [0, tall / 2, -L / 2 - th / 2 - 0.035] },
      { geo: new RoundedBoxGeometry(th, tall, L + 0.07, 3, 0.05), pos: [-W / 2 - th / 2 - 0.035, tall / 2, 0] },
      { geo: new RoundedBoxGeometry(th, tall, L + 0.07, 3, 0.05), pos: [W / 2 + th / 2 + 0.035, tall / 2, 0] },
    ]), this.frameMat);
    const lite = handle.clone().lerp(new THREE.Color(1, 1, 1), 0.6).getHex();
    this.lid = new THREE.Mesh(assemble([
      { geo: new RoundedBoxGeometry(W - 0.04, 0.34, L - 0.04, 4, 0.1), color: lite, pos: [0, 0.17, 0] },
      { geo: new THREE.CylinderGeometry(0.28, 0.4, 0.9, 28), color: c, pos: [0, 0.7, 0] },
      { geo: new RoundedBoxGeometry(0.62, 0.36, 2.3, 5, 0.17), color: c, pos: [0, 1.25, 0] },
    ]), this.lidMat);
    for (const m of [this.frame, this.lid]) { m.frustumCulled = false; this.group.add(m); }
    this.frame.renderOrder = 2;
    this.u.uFull.value = H * 1.07;
    def.pal.forEach((p, i) => this.u.uBands.value[i].set(p));
    this.fill.scale.set(W - 0.06, 0.01, L - 0.06); this.fill.visible = false;
    this.frame.position.y = 9; this.lid.position.y = 12; this.lid.visible = false;
    this.group.visible = true;
  }

  /** env: { grains, sfx, onSwap() } */
  update(dt, env) {
    const T = FINALE, H = this.def.H;
    this.t += dt;
    const pourEnd = T.mould + 8 * T.pour + T.gap;
    let t = this.t;
    if (t < T.mould) { this.frame.position.y = 8 * (1 - out(t / T.mould)); return; }
    if (!this.landed) { this.landed = true; env.sfx.thud(0.4); }
    t -= T.mould;
    if (t < 8 * T.pour) { // eight pours
      const k = Math.min(7, Math.floor(t / T.pour));
      if (k !== this.n) { this.n = k; env.sfx.fall(0.5); }
      this.acc += dt * 420;
      const c = this.u.uBands.value[k];
      while (this.acc > 1) {
        this.acc -= 1;
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random());
        env.grains.emit(Math.cos(a) * r * 0.75, 8.6 + Math.random() * 1.2, Math.sin(a) * r * 1.2, Math.cos(a) * r * 0.5, -7 - Math.random() * 2, Math.sin(a) * r * 0.9, 0.05 + Math.random() * 0.12, c, 0);
      }
    }
    const k = Math.min(1, Math.max(0, (t - 0.32) / (8 * T.pour)));
    this.level = H * 1.07 * k;
    this.fill.visible = k > 0.005;
    if (this.t < pourEnd) { this.fill.scale.y = Math.max(0.01, this.level); return; }
    // lid: in, press, out with the mould
    this.lid.visible = true;
    let p = (this.t - pourEnd) / T.press;
    if (p < 1) {
      const top = H * 1.07;
      this.lid.position.y = p < 0.55 ? 10 + (top - 10) * ease(p / 0.55) : top + (H - top) * ease((p - 0.55) / 0.3);
      if (p > 0.55 && !this.pressed) { this.pressed = true; env.sfx.thud(0.9); env.sfx.crack(0.5); env.kick(); }
      this.fill.scale.y = Math.min(top, Math.max(H, this.lid.position.y)); this.u.uFull.value = this.fill.scale.y;
      return;
    }
    if (!this.swapped) { this.swapped = true; this.fill.visible = false; env.onSwap(); }
    p = (this.t - pourEnd - T.press) / T.lift;
    this.frame.position.y = 9 * ease(p) ** 1.4; this.lid.position.y = H + 11 * ease(p * 1.1) ** 1.3;
    this.leaving = p > 0.35;
    if (p >= 1) this.stop(true);
  }
  stop(done = false) { this.group.visible = false; this.done = done; this.landed = this.swapped = this.leaving = false; }
}
