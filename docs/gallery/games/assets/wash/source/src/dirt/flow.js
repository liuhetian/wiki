import * as THREE from 'three';
import { YARD, POOL } from '../config.js';
import { isBuilt } from '../world/yard.js';
import { noiseLayers, sampleLayer } from '../core/noise.js';

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();

/**
 * Run-off. Little rivulets that start where dirt comes off, follow the slope of whatever they are on (down a
 * wall, over a step, across the floor) and end in the drain, painting a muddy trail into the dirt textures.
 */
export class RunOff {
  constructor(yard, max = 90) {
    this.yard = yard;
    this.list = Array.from({ length: max }, () => ({ on: false }));
    this.i = 0;
    this.gurgle = 0;     // how much is going down the drain right now, for the sound
    this.active = 0;
  }

  clear() { for (const r of this.list) r.on = false; this.gurgle = 0; }

  /** p on a surface with normal n. silt 0..1 how muddy, size 0..1. */
  spawn(p, n, silt, size) {
    const f = this._find(p, n);
    if (!f) return;
    const r = this.list[this.i++ % this.list.length];
    const c = f.c;
    Object.assign(r, {
      on: true, f: f.field, c, silt, w: 0.085 + 0.1 * size, life: 9, age: 0, v: 1 + Math.random(), seed: Math.random() * 9, dir: 0,
      s: (p.x - c.O.x) * c.U.x + (p.y - c.O.y) * c.U.y + (p.z - c.O.z) * c.U.z,
      t: (p.x - c.O.x) * c.V.x + (p.y - c.O.y) * c.V.y + (p.z - c.O.z) * c.V.z,
      turn: Math.random() < 0.5 ? -1 : 1, stuck: 0,
    });
  }

  _find(p, n) {
    const y = this.yard;
    const g = n.y > 0.7 ? y.ground.chartAt(p, n, 0.3) : null;
    if (g) return { field: y.ground, c: g };
    const c = y.field.chartAt(p, n, 0.16);
    return c && c.region >= 0 ? { field: y.field, c } : null;
  }

  update(dt) {
    const { low } = noiseLayers(), { drain } = YARD;
    this.gurgle *= Math.exp(-dt * 2.4);
    this.active = 0;
    for (const r of this.list) {
      if (!r.on) continue;
      r.age += dt; r.life -= dt;
      if (r.life <= 0) { r.on = false; continue; }
      this.active++;
      const c = r.c;
      let ds = 0, dt2 = 0, sp = 3;
      if (c.flow === 'drain') {
        const x = c.O.x + r.s, z = c.O.z + r.t, dx = drain.x - x, dz = drain.z - z, d = Math.hypot(dx, dz);
        if (d < drain.r * 0.8) { r.on = false; this.gurgle = Math.min(1, this.gurgle + 0.12 + r.silt * 0.1); continue; }
        // neighbours read the same noise, so they join into shared channels
        const wob = (sampleLayer(low, x * 0.05 + 3.1, z * 0.05) - 0.5) * 2.6 * Math.min(1, d / 4);
        const a = Math.atan2(dz, dx) + wob + r.dir;
        ds = Math.cos(a); dt2 = Math.sin(a);
        sp = 2.6 + 2.2 * Math.max(0, 1 - d / 5);
        const ahead = 0.35;
        if (isBuilt(x + ds * ahead, z + dt2 * ahead, 0.08)) { r.dir += r.turn * dt * 12; if ((r.stuck += dt) > 0.7) { r.turn *= -1; r.stuck = -0.6; } if (isBuilt(x + ds * 0.1, z + dt2 * 0.1, 0.02)) { ds = -ds * 0.1; dt2 = 1; } } else { r.dir *= Math.exp(-dt * 2.2); r.stuck = 0; }
      } else if (c.flow === 'pool') {
        const x = c.O.x + r.s - POOL.x, z = c.O.z + r.t - POOL.z, d = Math.hypot(x, z) || 1;
        if (d < 0.66) { r.on = false; this.gurgle = Math.min(1, this.gurgle + 0.1); continue; }
        const a = Math.atan2(-z, -x) + (sampleLayer(low, x * 0.12, z * 0.12) - 0.5) * 1.8;
        ds = Math.cos(a); dt2 = Math.sin(a); sp = 1.7;
      } else if (c.flow === 'front') { ds = (sampleLayer(low, r.s * 0.2, r.seed) - 0.5) * 0.8; dt2 = 1; sp = 1.8; }
      else if (c.flow === 'still') {
        const x = c.O.x + r.s - POOL.x, z = c.O.z + r.t - POOL.z, d = Math.hypot(x, z) || 1, o = r.turn;
        ds = (x / d) * o; dt2 = (z / d) * o; sp = 1.1;
      } else { ds = (sampleLayer(low, r.s * 0.35 + r.seed, r.t * 0.3) - 0.5) * 0.7; dt2 = -1; sp = 2.9; }
      r.v += (sp - r.v) * Math.min(1, dt * 5);
      r.s += ds * r.v * dt; r.t += dt2 * r.v * dt;
      r.silt *= 1 - 0.1 * dt;
      const swell = 0.55 + 0.9 * sampleLayer(low, r.seed + r.age * 0.16, r.seed * 0.7) * Math.min(1, 0.35 + r.age * 2.5);
      r.f.trickle(c, r.s, r.t, r.w * swell * (c.flow === 'down' ? 0.7 : 1), r.silt * Math.min(1, 0.3 + r.age * 2));
      const out = r.s < 0 || r.t < 0 || r.s > c.w || r.t > c.h;
      let gone = out;
      if (c.flow === 'still' && !out) { const x = c.O.x + r.s - POOL.x, z = c.O.z + r.t - POOL.z, d = Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * Math.SQRT1_2); gone = d > POOL.out + 0.08 || d < POOL.inn - 0.06; }
      if (gone) this._handOver(r);
    }
  }

  /** Over an edge: continue on the surface below, or stop. */
  _handOver(r) {
    const c = r.c;
    _p.copy(c.O).addScaledVector(c.U, r.s).addScaledVector(c.V, r.t);
    const keep = { silt: r.silt, w: r.w, life: r.life };
    r.on = false;
    let next = null;
    if (c.flow === 'down') { _p.addScaledVector(c.N, 0.12); _p.y = Math.max(_p.y, 0.0); for (const dy of [0, 0.1]) { _p.y += dy; next = this._find(_p, UP); if (next) break; } }
    else {
      // look for a wall face just under this edge
      _p.y -= 0.2;
      if (c.flow === 'still') {
        _n.set(_p.x - POOL.x, 0, _p.z - POOL.z).normalize().multiplyScalar(r.turn);
        for (const set of [this.yard.cOuter, this.yard.cInner]) for (const q of set) if (!next && q.N.dot(_n) > 0.92 && Math.abs(_p.clone().sub(q.O).dot(q.N)) < 0.3) next = { field: this.yard.field, c: q };
      } else { _n.set(0, 0, 1); next = this._find(_p, _n); }
    }
    if (!next || keep.life < 0.3) return;
    const q = next.c;
    r.f = next.field; r.c = q; r.on = true;
    const x = _p.x - q.O.x, y = _p.y - q.O.y, z = _p.z - q.O.z;
    r.s = THREE.MathUtils.clamp(x * q.U.x + y * q.U.y + z * q.U.z, 0.02, q.w - 0.02); r.t = THREE.MathUtils.clamp(x * q.V.x + y * q.V.y + z * q.V.z, 0.02, q.h - 0.02);
    r.dir = 0;
  }
}
