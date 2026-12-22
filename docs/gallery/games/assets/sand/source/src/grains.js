import * as THREE from 'three';
import { studioMaterial, GLSL_COMMON, GLSL_STUDIO, GLSL_SAND, OCC_HALF } from './lib.js';
import { mulberry32 } from './rand.js';

const DEAD = 0, FLY = 1, REST = 2, PUSH = 3, STUCK = 4;
const G = 17;
const ON_BLOCK = 9;
const FINE = 0.085; // below this a grain is not missed once it has sunk in

/** An irregular lump: an icosahedron with its corners pushed about. */
function lumpGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position, r = mulberry32(3);
  const seen = new Map(), n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(k)) seen.set(k, 0.76 + r() * 0.40);
    const s = seen.get(k), x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z);
    n[i * 3] = x / l; n[i * 3 + 1] = y / l; n[i * 3 + 2] = z / l;
    p.setXYZ(i, x * s, y * s, z * s);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.deleteAttribute('uv');
  return g;
}

/**
 * All loose grains and crumbs: one InstancedMesh. Only grains in motion cost CPU; landed ones stay
 * where they are until they are swept away. They hand their volume to the pile when they land.
 */
export class Grains {
  constructor(parent, pile, capacity = 6000) {
    this.cap = capacity; this.pile = pile; this.rnd = mulberry32(11);
    this.st = new Uint8Array(capacity);
    const f = () => new Float32Array(capacity);
    this.x = f(); this.y = f(); this.z = f(); this.vx = f(); this.vy = f(); this.vz = f();
    this.s = f(); this.sq = f(); this.ax = f(); this.ay = f(); this.spin = f(); this.vol = f(); this.life = f(); this.off = f();
    this.n = new Uint8Array(capacity);
    this.active = []; this.head = 0; this.high = 0; this.alive = 0; this.scan = 0;
    this.body = null; // set by the game: { topAt(x,z), front, ... }
    this.landed = 0;
    this.mat = studioMaterial({
      height: false,
      side: THREE.FrontSide,
      vertex: /* glsl */ `
        uniform sampler2D uOcc; uniform vec2 uOccC; uniform vec3 uKeyDir;
        varying vec3 vP, vN, vO, vC; varying vec2 vL;
        float occ(vec2 xz, float lod) { return textureLod(uOcc, (xz - uOccC) / ${(OCC_HALF * 2).toFixed(1)} + 0.5, lod).r; }
        void main() {
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vP = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vO = position * length(instanceMatrix[0].xyz) + fract(vec3(instanceColor.r, instanceColor.g, instanceColor.b) * 91.7); vC = instanceColor; // same grain size as the block
          // shade per lump: how deep it sits among its neighbours, and the soft shadow
          float y = c.y + 0.06;
          float ao = 1.0 - clamp((occ(c.xz, 2.6) - y) * 1.5, 0.0, 0.55) - clamp((occ(c.xz, 4.2) - y) * 0.35, 0.0, 0.35);
          vec2 sl = uKeyDir.xz / uKeyDir.y; float s = 1.0;
          for (int i = 0; i < 4; i++) { float t = 0.25 + 0.55 * float(i); s = min(s, 1.0 - smoothstep(-0.3 * t - 0.1, 0.5 * t + 0.1, occ(c.xz + sl * t, 1.5 + float(i)) - y - t)); }
          vL = vec2(max(ao, 0.45), max(s, 0.25)); // a speck under a slice is still coloured sand, never a black dot
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragment: /* glsl */ `
        ${GLSL_COMMON}${GLSL_STUDIO}${GLSL_SAND}
        varying vec3 vP, vN, vO, vC; varying vec2 vL;
        void main() {
          float tone, gl; vec3 n = normalize(vN), m = sandNormal(n, vO, 0.95, tone, gl);
          // the underside of a lump is darker: it touches its neighbours
          float under = 0.80 + 0.20 * smoothstep(-0.7, 0.4, n.y);
          float hv = hoverShade(vP);
          // flatten the shading of each lump a little towards straight up: a heap of sand, not a heap of beads
          m = normalize(m + vec3(0.0, 0.55, 0.15));
          vec3 c = studio(vC * tone, m, vP, vL.x * under, vL.y * hv);
          gl_FragColor = vec4(c + gl * 0.12, 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(lumpGeometry(), this.mat, capacity);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
    this.lo = capacity; this.hi = -1; this.clo = capacity; this.chi = -1;
  }

  _slot() {
    // free slots first, then the oldest grain at rest (by then it is usually buried)
    for (let k = 0; k < this.cap; k++) {
      const i = this.head; this.head = (this.head + 1) % this.cap;
      if (this.st[i] === DEAD) { this.alive++; return i; }
      if (this.alive >= this.cap * 0.97 && this.st[i] === REST) return i;
    }
    return -1;
  }

  /** size in units, vol = share of sand handed to the pile on landing, col = linear THREE.Color */
  emit(x, y, z, vx, vy, vz, size, col, vol = size * size * size * 0.5, life = 0) {
    const i = this._slot(); if (i < 0) return -1;
    const r = this.rnd;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.s[i] = size; this.sq[i] = 0.72 + r() * 0.5; this.ax[i] = r() * 6.28; this.ay[i] = r() * 6.28; this.spin[i] = (r() - 0.5) * 10;
    this.vol[i] = vol; this.n[i] = 0; this.st[i] = FLY; this.life[i] = life;
    const tint = 0.95 + r() * 0.09, c = this.mesh.instanceColor.array, o = i * 3;
    c[o] = col.r * tint; c[o + 1] = col.g * tint; c[o + 2] = col.b * tint;
    this.clo = Math.min(this.clo, i); this.chi = Math.max(this.chi, i);
    this.active.push(i); this.high = Math.max(this.high, i + 1);
    this._write(i);
    return i;
  }

  _write(i) {
    const m = this.mesh.instanceMatrix.array, o = i * 16, s = this.s[i], q = this.sq[i];
    const ca = Math.cos(this.ax[i]), sa = Math.sin(this.ax[i]), cb = Math.cos(this.ay[i]), sb = Math.sin(this.ay[i]);
    const sx = s, sy = s * q, sz = s * (1.7 - q) * 0.95;
    // R = Ry(b) * Rx(a), columns scaled
    m[o] = cb * sx; m[o + 1] = 0; m[o + 2] = -sb * sx; m[o + 3] = 0;
    m[o + 4] = sb * sa * sy; m[o + 5] = ca * sy; m[o + 6] = cb * sa * sy; m[o + 7] = 0;
    m[o + 8] = sb * ca * sz; m[o + 9] = -sa * sz; m[o + 10] = cb * ca * sz; m[o + 11] = 0;
    m[o + 12] = this.x[i]; m[o + 13] = this.y[i]; m[o + 14] = this.z[i]; m[o + 15] = 1;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  _kill(i) { this.st[i] = DEAD; this.alive--; this.s[i] = 0; this._write(i); }

  update(dt) {
    const { active, pile, body } = this;
    let w = 0;
    this.landed = 0;
    for (let a = 0; a < active.length; a++) {
      const i = active[a], st = this.st[i];
      if (st === STUCK) { // a few crumbs on top of the block: rest a moment, then sink in
        if (this.n[i] === ON_BLOCK && body && body.topAt(this.x[i], this.z[i]) < this.y[i] - 0.15) { // the slice it lay on is gone
          this.st[i] = FLY; this.n[i] = 0; this.vx[i] *= 0.2; this.vy[i] = 0; this.vz[i] = 0.4 + this.rnd() * 0.6; active[w++] = i; continue;
        }
        this.life[i] -= dt;
        if (this.life[i] <= 0) { this._kill(i); continue; }
        if (this.life[i] < 0.4) { this.s[i] *= Math.exp(-dt * 6); this._write(i); }
        active[w++] = i; continue;
      }
      if (st !== FLY) { if (st === PUSH) active[w++] = i; continue; }
      let { x, y, z } = { x: this.x[i], y: this.y[i], z: this.z[i] };
      this.vy[i] -= G * dt;
      const k = Math.exp(-dt * 0.6);
      this.vx[i] *= k; this.vz[i] *= k;
      x += this.vx[i] * dt; y += this.vy[i] * dt; z += this.vz[i] * dt;
      const r = this.s[i] * 0.4;
      let floor = pile.heightAt(x, z), onBlock = false;
      if (body) {
        const t = body.topAt(x, z);
        if (t > 0.02) {
          if (y > t - 0.3) { floor = t; onBlock = true; } else { // ran into a side: slide down along it
            if (z > body.front - 0.45) { z = body.front + r + 0.01; this.vz[i] = Math.abs(this.vz[i]) * 0.2; } else { x = this.x[i]; this.vx[i] *= -0.2; }
            if (body.topAt(x, z) > 0.02) { x += Math.sign(x) * 0.12; }
          }
        }
      }
      if (y < floor + r) {
        y = floor + r;
        if (onBlock) { this.st[i] = STUCK; this.n[i] = ON_BLOCK; this.life[i] = 0.5 + this.rnd() * 0.8; }
        else if (this.n[i] < 2 && (this.vy[i] < -1.2 || this.n[i] === 0)) {
          // one lazy bounce, and roll downhill
          this.n[i]++;
          const gx = pile.heightAt(x - 0.12, z) - pile.heightAt(x + 0.12, z), gz = pile.heightAt(x, z - 0.12) - pile.heightAt(x, z + 0.12);
          this.vy[i] *= -0.14 - this.rnd() * 0.1;
          this.vx[i] = this.vx[i] * 0.45 + gx * 4.5; this.vz[i] = this.vz[i] * 0.45 + gz * 4.5;
          this.spin[i] *= 0.7;
        } else {
          y = floor + r * 0.55;
          // the finest grains become part of the heap after a moment, so the pool is free for the next slice
          if (this.s[i] < FINE && this.rnd() < 0.88) { this.st[i] = STUCK; this.life[i] = 0.5 + this.rnd() * 1.6; } else this.st[i] = REST;
          this.landed++;
          const c = this.mesh.instanceColor.array, o = i * 3;
          if (this.vol[i] > 0) { pile.deposit(x, z, this.vol[i], c[o], c[o + 1], c[o + 2]); this.vol[i] = 0; }
        }
      }
      this.ax[i] += this.spin[i] * dt; this.ay[i] += this.spin[i] * 0.6 * dt;
      this.x[i] = x; this.y[i] = y; this.z[i] = z;
      this._write(i);
      if (this.st[i] !== REST) active[w++] = i;
    }
    active.length = w;
    // sand that slumped away leaves grains hanging: let a share of them down every step
    if (pile.awake > 0 && this.high) {
      const n = Math.min(this.high, 600);
      for (let k = 0; k < n; k++) {
        const i = this.scan = (this.scan + 1) % this.high;
        if (this.st[i] !== REST) continue;
        const f = pile.heightAt(this.x[i], this.z[i]) + this.s[i] * 0.24;
        if (this.y[i] > f + 0.01) { this.y[i] += (f - this.y[i]) * 0.5; this._write(i); }
      }
    }
  }

  /** Plate with its underside at `lid`: clods beneath it are pushed into the packed sand. */
  pack(lid, r) {
    for (let i = 0; i < this.high; i++) {
      if (this.st[i] !== REST || Math.abs(this.x[i] - r.x) > r.hx || Math.abs(this.z[i] - r.z) > r.hz) continue;
      const top = lid - this.s[i] * 0.34; if (this.y[i] > top) { this.y[i] = top; this._write(i); }
    }
  }

  /** Scraper at x: resting grains it has reached travel along in the ridge in front of it. */
  sweep(x, dx, z0, z1, kill) {
    const { pile } = this;
    for (let i = 0; i < this.high; i++) {
      const st = this.st[i];
      if (st === DEAD || st === FLY) continue;
      if (st !== PUSH) {
        if (this.x[i] > x + 0.1 || this.z[i] < z0 || this.z[i] > z1) continue;
        if (st === REST) this.active.push(i);
        this.st[i] = PUSH; this.off[i] = 0.1 + this.rnd() * this.rnd() * 1.3;
      }
      const tx = x + this.off[i];
      this.x[i] += (tx - this.x[i]) * 0.35;
      const near = x + 0.09 + this.s[i] * 0.45; if (this.x[i] < near) this.x[i] = near;
      this.y[i] = pile.heightAt(this.x[i], this.z[i]) + this.s[i] * 0.25;
      this.ax[i] += dx * 3 / (this.s[i] + 0.1);
      if (x > 10.6) this.s[i] *= 0.90;
      if (this.x[i] > kill) this._kill(i); else this._write(i);
    }
    this.active = this.active.filter((i) => this.st[i] !== DEAD);
  }

  clear() {
    for (let i = 0; i < this.high; i++) if (this.st[i] !== DEAD) { this.st[i] = DEAD; this.s[i] = 0; this._write(i); }
    this.active.length = 0; this.alive = 0; this.head = 0; this.high = 0;
  }

  sync() {
    const m = this.mesh;
    m.count = this.high;
    if (this.hi >= this.lo) { const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(this.lo * 16, (this.hi - this.lo + 1) * 16); a.needsUpdate = true; this.lo = this.cap; this.hi = -1; }
    if (this.chi >= this.clo) { const a = m.instanceColor; a.clearUpdateRanges(); a.addUpdateRange(this.clo * 3, (this.chi - this.clo + 1) * 3); a.needsUpdate = true; this.clo = this.cap; this.chi = -1; }
  }
}
