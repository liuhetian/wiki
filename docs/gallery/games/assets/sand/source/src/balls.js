import * as THREE from 'three';
import { matteMaterial } from './lib.js';
import { mulberry32 } from './rand.js';
import { TABLE_R } from './pile.js';

const MAX = 64;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _at = {};

/** Coloured beads buried in the dome. Cut past one and it drops out, bounces and rolls off. */
export class Balls {
  constructor(parent, pile, sfx) {
    this.pile = pile; this.sfx = sfx; this.list = [];
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), matteMaterial({ grain: 0.035, instanced: true }), MAX);
    this.mesh.setColorAt(0, _c.set(0xffffff));
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    parent.add(this.mesh);
  }

  fill(body, colors) {
    this.clear();
    if (body.def.shape !== 'dome') return;
    const r = mulberry32(41), sh = body.shape;
    let guard = 4000;
    while (this.list.length < 62 && guard-- > 0) {
      const R = 0.135 + r() * 0.095, x = (r() * 2 - 1) * sh.hw, y = R + 0.05 + r() * (sh.H - 0.5), z = (r() * 2 - 1) * sh.L / 2 * 0.95;
      const k = Math.hypot(x / (sh.hw - R - 0.14), y / (sh.H - R - 0.14), z / (sh.L / 2 - R - 0.1));
      if (k > 1 || this.list.some((b) => Math.hypot(b.x - x, b.y - y, b.z - z) < b.r + R + 0.07)) continue;
      this.list.push({ x, y, z, r: R, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), state: 0, wait: 0, hits: 0, pitch: 0.85 + (0.24 - R) * 6 });
      this.mesh.setColorAt(this.list.length - 1, _c.set(colors[this.list.length % colors.length]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = this.list.length;
    this._write();
  }

  /** A cut went through at z: beads in front of it leave with the slice, beads the blade met stay seated. */
  cutAt(z, front, slab) {
    let n = 0;
    for (const b of this.list) {
      if (b.state) continue;
      if (b.z > z && b.z <= front + 0.3) { b.state = 1; b.slab = slab; n++; b.z = Math.max(b.z, z + b.r * 0.6); b.home = [b.x, b.y, b.z]; }
      else if (b.z > z - b.r) b.z = z - b.r * 0.45; // nudged back so it shows as a half bead in the face
    }
    return n;
  }
  releaseAll() { for (const b of this.list) if (!b.state) { b.state = 1; b.slab = null; b.wait = Math.random() * 0.3; } }

  update(dt, body) {
    let dirty = false;
    for (const b of this.list) {
      if (b.state === 0 || b.state === 3) continue;
      dirty = true;
      if (b.state === 1) { // riding in the slice until it tips
        if (b.slab) {
          b.slab.locate(...b.home, _at); b.x = _at.x; b.y = Math.max(b.r, _at.y); b.z = _at.z;
          if (b.slab.loose(b.home[1])) { b.state = 2; b.vx = (Math.random() - 0.5) * 1.8 + b.x * 0.4; b.vy = _at.vy * 0.7 + 0.5; b.vz = Math.max(0.8, _at.vz * 0.6) + Math.random() * 1.8; b.slab = null; }
          continue;
        }
        b.wait -= dt;
        if (b.wait <= 0) { b.state = 2; b.vx = (Math.random() - 0.5) * 1.6 + b.x * 0.5; b.vy = 0.4 + Math.random() * 0.8; b.vz = 1.7 + Math.random() * 2.0; }
        continue;
      }
      b.vy -= 17 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const g = this.pile.heightAt(b.x, b.z), d = Math.hypot(b.x, b.z);
      const floor = g + b.r * 0.94;
      if (b.y < floor) {
        b.y = floor;
        if (b.vy < -0.9) { const v = -b.vy; b.vy = v * (g > 0.04 ? 0.30 : 0.56); b.hits++; this.sfx?.ball(Math.min(1, v / 5) * (g > 0.04 ? 0.45 : 1), b.pitch); } else b.vy = 0;
        // rolls down the sand, slows on it, runs freely on the bare table
        const e = 0.1, gx = this.pile.heightAt(b.x - e, b.z) - this.pile.heightAt(b.x + e, b.z), gz = this.pile.heightAt(b.x, b.z - e) - this.pile.heightAt(b.x, b.z + e);
        const lim = (v) => Math.max(-0.12, Math.min(0.12, v));
        b.vx += lim(gx) * 42 * dt; b.vz += lim(gz) * 42 * dt;
        const f = Math.exp(-dt * (g > 0.03 ? 1.5 : 0.42)); b.vx *= f; b.vz *= f;
      }
      if (body.covers(b.x, b.z - b.r * 0.5) && b.y < body.topAt(b.x, b.z) ) { b.z = Math.max(b.z, body.front + b.r * 0.5); b.vz = Math.abs(b.vz) * 0.5 + 0.2; }
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 1e-3) { _a.set(b.vz / sp, 0, -b.vx / sp); _q.setFromAxisAngle(_a, sp * dt / b.r); b.q.premultiply(_q); }
      if (d > TABLE_R + 9 || b.y < -3) b.state = 3;
      else if (sp < 0.05 && b.vy === 0 && d < TABLE_R - b.r) { b.vx = b.vz = 0; }
    }
    // beads do not pass through each other
    const L = this.list;
    for (let i = 0; i < L.length; i++) if (L[i].state === 2) for (let j = 0; j < i; j++) if (L[j].state === 2) {
      const a = L[i], b = L[j], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, d2 = dx * dx + dy * dy + dz * dz, R = a.r + b.r;
      if (d2 < R * R && d2 > 1e-6) { const l = Math.sqrt(d2), o = (R - l) / 2 / l; a.x += dx * o; a.z += dz * o; b.x -= dx * o; b.z -= dz * o; const k = 0.6 / l; a.vx += dx * k * 0.4; b.vx -= dx * k * 0.4; a.vz += dz * k * 0.4; b.vz -= dz * k * 0.4; }
    }
    if (dirty) this._write();
  }

  sweep(x) { let hit = false; for (const b of this.list) if (b.state !== 3 && b.x < x + b.r) { b.x = x + b.r; b.vx = Math.max(b.vx, 4); b.state = 2; hit = true; } if (hit) this._write(); }

  _write() {
    this.list.forEach((b, i) => { const s = b.state === 3 ? 0 : b.r; this.mesh.setMatrixAt(i, _m.compose(_p.set(b.x, b.y, b.z), b.q, _s.set(s, s, s))); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.list = []; this.mesh.count = 0; }
}
