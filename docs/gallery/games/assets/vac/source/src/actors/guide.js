import * as THREE from 'three';
import { P, rgb } from '../palette.js';
import { Kit } from '../world/kit.js';
import { lineMaterial } from '../fx/lines.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Two small chevrons floating at the robot's side. They point to the open door, to the cat while it
 * is away, or, when the
 * player has been driving over clean floor for a while, to the biggest patch that is left.
 */
export class Guide {
  constructor(scene) {
    this.gain = { value: 0 };
    this.mat = lineMaterial({ gain: this.gain, halo: 0.3 });
    this.group = new THREE.Group();
    const k = new Kit({ accent: 0xffffff });
    for (const [z, g, s] of [[0, 0.55, 0.8], [0.5, 1, 1]]) k.path([[-0.5 * s, 0.1, z - 0.42 * s], [0, 0.1, z], [0.5 * s, 0.1, z - 0.42 * s]], g, { width: 0.12 });
    k.finish(this.group, { line: this.mat });
    scene.add(this.group);
    // a small ring on the floor where the pointer is holding
    this.markGain = { value: 0 };
    this.markMat = lineMaterial({ gain: this.markGain, halo: 0.25 });
    this.mark = new THREE.Group();
    const m = new Kit({ accent: 0xffffff });
    m.ring(0.42, 0.04, 1, { n: 28, width: 0.06 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; m.seg([Math.cos(a) * 0.6, 0.04, Math.sin(a) * 0.6], [Math.cos(a) * 0.85, 0.04, Math.sin(a) * 0.85], 0.8, { width: 0.06 }); }
    m.finish(this.mark, { line: this.markMat });
    scene.add(this.mark);
    this.mk = 0;
    this.k = 0; this.a = 0; this.dry = 0; this.t = 0; this.target = null;
  }

  reset() { this.k = 0; this.dry = 0; this.target = null; this.gain.value = 0; this.group.visible = false; this.mk = 0; this.mark.visible = false; }

  update(dt, game) {
    const { robot: r, current: c } = game, b = c.beans;
    this.t += dt;
    const invite = !game.aim && game.fresh && game.time > 0.9, p = invite ? game.first : game.aim;
    this.mk += ((p ? 1 : 0) - this.mk) * Math.min(1, dt * (p ? 14 : 6));
    this.mark.visible = this.mk > 0.02;
    if (p) this.mark.position.set(p.x, 0, p.z);
    this.mark.rotation.y = this.t * 0.9;
    const beat = invite ? (this.t * 0.8) % 1 : 0; // the invitation closes in like a target, again and again
    this.mark.scale.setScalar(invite ? 2.4 - 1.5 * Math.min(1, beat * 1.5) : 1.5 - 0.5 * this.mk + 0.06 * Math.sin(this.t * 6));
    this.markGain.value = this.mk * (invite ? 1.3 * Math.min(1, beat * 3) * (1 - beat * beat) : 0.9);
    this.markMat.uniforms.uTint.value.setRGB(...rgb(c.def.accent));
    // how long since anything was within reach
    this.dry = b.active > 0 || !r.wish ? Math.max(0, this.dry - dt * 4) : this.dry + dt;
    let goal = null, hue = P.white;
    const { cat } = game, away = ['run', 'dig', 'idle'].includes(cat.state);
    if (away) { goal = [cat.object.position.x, cat.object.position.z]; hue = P.eye; } // the cat is off on its own
    else if (c.state !== 'closed') { goal = [c.exitX, c.z1 - 0.5]; hue = c.def.accent; }
    else if (this.dry > 1.6) {
      this.scan = (this.scan ?? 0) - dt;
      if (this.scan <= 0) { this.scan = 0.5; this.patch = richest(b, r); }
      goal = this.patch;
    } else this.scan = 0;
    let show = 0;
    if (goal) {
      const dx = goal[0] - r.x, dz = goal[1] - r.z, d = Math.hypot(dx, dz);
      const a = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(a - this.a), Math.cos(a - this.a));
      this.a = this.k < 0.05 ? a : this.a + turn * Math.min(1, dt * 7);
      show = clamp((d - 4.5) / 2, 0, 1) * (away || c.state !== 'closed' ? 1 : 0.6);
    }
    this.k += (show - this.k) * Math.min(1, dt * 5);
    this.group.visible = this.k > 0.02;
    const bob = 2.15 + 0.22 * Math.sin(this.t * 5);
    this.group.position.set(r.x + Math.sin(this.a) * bob, 0.15, r.z + Math.cos(this.a) * bob);
    this.group.rotation.y = this.a;
    this.gain.value = this.k * (0.85 + 0.35 * Math.sin(this.t * 5));
    const col = rgb(hue);
    this.mat.uniforms.uTint.value.setRGB(...col);
  }
}

/** Centre of the 1 × 1 cell whose neighbourhood holds the most beans, nearer ones preferred. */
function richest(b, r) {
  let best = null, bs = 0;
  for (let j = 0; j < b.nz; j++) for (let i = 0; i < b.nx; i++) {
    let n = 0;
    for (let id = b.head[j * b.nx + i]; id >= 0; id = b.next[id]) n++;
    if (!n) continue;
    const x = b.x0 + i + 0.5, z = b.z0 + j + 0.5, s = n / (6 + Math.hypot(x - r.x, z - r.z));
    if (s > bs) { bs = s; best = [x, z]; }
  }
  return best;
}
