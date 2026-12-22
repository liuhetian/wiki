import * as THREE from 'three';
import { bodyMaterial, hullMaterial, floorMaterial } from '../fx/materials.js';
import { lineMaterial } from '../fx/lines.js';
import { visibilityAt, CONE } from '../fx/light.js';
import { BeanField } from './beans.js';

const N = 40;

/**
 * Everything a room needs that is worth keeping: materials, the bean buffers and the "seen" mask.
 * Two slots take turns, so walking through rooms never allocates any of it again.
 */
export class Slot {
  constructor(reflUniforms) {
    this.accent = { value: new THREE.Color() };
    this.gain = { value: 1 };
    this.dark = { value: 0.02 }; // how bright outlines are where no light has been yet
    this.data = new Uint8Array(N * N);
    this.tex = new THREE.DataTexture(this.data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.seen = { uSeen: { value: this.tex }, uSeenRect: { value: new THREE.Vector4(0, 0, 1, 1) } };
    const { seen, accent, gain, dark } = this;
    this.mats = {
      body: bodyMaterial({ seen, accent, self: 1, rim: 0.07 }),
      glass: bodyMaterial({ seen, accent, transparent: true, opacity: 0.3, self: 0.9, rim: 0.05 }),
      hull: hullMaterial({ seen, gain, dark }),
      line: lineMaterial({ seen, gain, dark }),
    };
    this.floorMat = floorMaterial({ seen, accent, refl: reflUniforms });
    this.beans = new BeanField(seen);
    this.v = new Float32Array(N * N);
  }

  /** Cover a room rectangle and make it dark again. */
  start(x0, z0, w, d) {
    const pad = 1;
    this.x0 = x0 - pad; this.z0 = z0 - pad; this.w = w + pad * 2; this.d = d + pad * 2;
    this.seen.uSeenRect.value.set(this.x0, this.z0, 1 / this.w, 1 / this.d);
    this.v.fill(0);
    this.data.fill(0);
    this.tex.needsUpdate = true;
    this.full = false;
    this.gain.value = 1;
    this.dark.value = 0.02;
    this.soak = null;
  }

  /** From now on the dark also lifts by itself, in a circle growing from (x, z). */
  soakFrom(x, z, speed, delay = 0) { this.soak = { x, z, r: -speed * delay, speed }; }

  /** Light up what the headlight touches. `lamp` = { x, z, heading, k } */
  update(dt, lamp, here = true) {
    // the room one is in can be made out right away; the one behind the door stays dark
    this.dark.value += ((here ? 0.34 : 0.02) - this.dark.value) * Math.min(1, dt * 1.6);
    if (this.full) return;
    const s = this.soak;
    if (s) s.r += s.speed * dt;
    const { v, data } = this;
    const fx = Math.sin(lamp.heading), fz = Math.cos(lamp.heading);
    let min = 1;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      if (v[k] >= 1) continue;
      const x = this.x0 + (i + 0.5) / N * this.w, z = this.z0 + (j + 0.5) / N * this.d;
      let rate = 0;
      if (s && s.r > 0 && Math.hypot(x - s.x, z - s.z) < s.r) rate = 1.5;
      const dx = x - lamp.x, dz = z - lamp.z, d = Math.hypot(dx, dz);
      if (d < 2.4) rate = Math.max(rate, 5);
      else if (d < 17) {
        const rel = Math.atan2(fz * dx - fx * dz, dx * fx + dz * fz);
        if (Math.abs(rel) < 0.62 && Math.abs(rel) < CONE && d < visibilityAt(0, rel) + 1.6) rate = Math.max(rate, 6 * Math.exp(-d / 9) + 0.6);
      }
      if (rate) { v[k] = Math.min(1, v[k] + dt * rate); data[k] = v[k] * 255; }
      if (v[k] < min) min = v[k];
    }
    this.tex.needsUpdate = true;
    if (min >= 1) this.full = true;
  }

  /** How much of the place at (x, z) has been lit so far, 0..1. */
  litAt(x, z) {
    const i = Math.floor((x - this.x0) / this.w * N), j = Math.floor((z - this.z0) / this.d * N);
    return i < 0 || j < 0 || i >= N || j >= N ? 0 : this.v[j * N + i];
  }

  dispose() {
    for (const m of Object.values(this.mats)) m.dispose();
    this.floorMat.dispose(); this.tex.dispose();
    this.beans.mesh.geometry.dispose(); this.beans.mesh.material.dispose();
  }
}
