import * as THREE from 'three';
import { noiseLayers, sampleLayer } from '../core/noise.js';
import { angle64 } from './spray.js';

const S = 22;               // voxels per axis and prop
const NX = 6, NY = 5;       // slots in the 3D atlas
const SNAP = 0.12;

const _v = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/**
 * Dirt on props of any shape (chairs, jars, the dolphin): each gets a small voxel box in one shared 3D texture,
 * sampled by object position, so no uv unwrapping. Same channels as DirtField.
 */
export class DirtVolumes {
  constructor() {
    this.W = NX * S; this.H = NY * S; this.D = S;
    this.data = new Uint8Array(this.W * this.H * this.D * 4);
    const t = (this.texture = new THREE.Data3DTexture(this.data, this.W, this.H, this.D));
    t.format = THREE.RGBAFormat;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.props = [];
    this.dirty = false;
  }

  /**
   * Register a prop. `geo` is in object space and gets an aVol attribute (atlas uvw). `matrix` is the rest pose.
   * o: name, region, weight, moss (0..1 how mossy), material ('iron' | 'clay' | 'stone' | ... for the sound)
   */
  add(geo, matrix, o) {
    const slot = this.props.length;
    if (slot >= NX * NY) throw new Error('prop atlas is full');
    geo.computeBoundingBox();
    const bb = geo.boundingBox, size = bb.getSize(new THREE.Vector3()), min = bb.min.clone();
    const sc = new THREE.Vector3((S - 4) / Math.max(size.x, 0.05), (S - 4) / Math.max(size.y, 0.05), (S - 4) / Math.max(size.z, 0.05));
    const ox = (slot % NX) * S, oy = Math.floor(slot / NX) * S;
    const pos = geo.attributes.position, vol = new Float32Array(pos.count * 3);
    const toVox = (p, out) => out.set((p.x - min.x) * sc.x + 2, (p.y - min.y) * sc.y + 2, (p.z - min.z) * sc.z + 2);
    for (let i = 0; i < pos.count; i++) {
      toVox(_v.fromBufferAttribute(pos, i), _v);
      vol[i * 3] = (ox + _v.x) / this.W; vol[i * 3 + 1] = (oy + _v.y) / this.H; vol[i * 3 + 2] = _v.z / this.D;
    }
    geo.setAttribute('aVol', new THREE.BufferAttribute(vol, 3));

    // mark the voxels the surface touches (the eight a trilinear lookup would read)
    const mark = new Uint8Array(S * S * S);
    let surface = 0;
    const idx = geo.index, tri = (idx ? idx.count : pos.count) / 3;
    const step = 0.7 / Math.max(sc.x, sc.y, sc.z), p = new THREE.Vector3();
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      _a.fromBufferAttribute(pos, i0); _b.fromBufferAttribute(pos, i1); _c.fromBufferAttribute(pos, i2);
      const e1 = _b.clone().sub(_a), e2 = _c.clone().sub(_a);
      surface += e1.clone().cross(e2).length() * 0.5;
      const n = Math.min(24, Math.max(1, Math.ceil(Math.max(e1.length(), e2.length(), _b.distanceTo(_c)) / step)));
      for (let u = 0; u <= n; u++) for (let w = 0; w <= n - u; w++) {
        p.copy(_a).addScaledVector(e1, u / n).addScaledVector(e2, w / n);
        toVox(p, p);
        const x = Math.floor(p.x - 0.5), y = Math.floor(p.y - 0.5), z = Math.floor(p.z - 0.5);
        for (let q = 0; q < 8; q++) mark[((z + (q >> 2)) * S + y + ((q >> 1) & 1)) * S + x + (q & 1)] = 1;
      }
    }
    const list = [];
    for (let k = 0; k < mark.length; k++) if (mark[k]) list.push(k);
    const n = list.length;
    const prop = {
      slot, ...o, weight: o.weight ?? 1, surface, n,
      world: new Float32Array(n * 3), local: new Float32Array(n * 3), at: new Uint32Array(n),
      moss: new Float32Array(n), mud: new Float32Array(n), tough: new Float32Array(n), bared: new Float32Array(n),
      wet: 0, sum: 0, base: 0, clean: false, melting: false, center: new THREE.Vector3(), radius: 0,
    };
    const box = new THREE.Box3();
    list.forEach((k, i) => {
      const x = k % S, y = Math.floor(k / S) % S, z = Math.floor(k / (S * S));
      _v.set((x + 0.5 - 2) / sc.x + min.x, (y + 0.5 - 2) / sc.y + min.y, (z + 0.5 - 2) / sc.z + min.z);
      _v.toArray(prop.local, i * 3);
      _v.applyMatrix4(matrix); box.expandByPoint(_v);
      _v.toArray(prop.world, i * 3);
      prop.at[i] = ((z * this.H + oy + y) * this.W + ox + x) * 4;
    });
    box.getCenter(prop.center);
    prop.radius = box.getSize(_v).length() / 2;
    this.props.push(prop);
    return prop;
  }

  fill(rnd) {
    const { low, mid, fine } = noiseLayers();
    this.data.fill(0);
    for (const p of this.props) {
      const a = rnd() * 9, b = rnd() * 9, grow = p.moss0 ?? 0.75;
      p.sum = 0; p.clean = false; p.melting = false; p.wet = 0; p.bared.fill(0);
      for (let i = 0; i < p.n; i++) {
        const x = p.world[i * 3], y = p.world[i * 3 + 1], z = p.world[i * 3 + 2];
        const u = x * 0.13 + y * 0.07 + a, v = z * 0.13 + y * 0.11 + b;
        const n = sampleLayer(low, u, v) * 0.6 + sampleLayer(mid, u, v) * 0.5;
        p.moss[i] = THREE.MathUtils.smoothstep(n, 0.75 - grow * 0.6, 1.05 - grow * 0.6);
        p.mud[i] = 0.9 + 0.1 * sampleLayer(mid, v, u);
        p.tough[i] = (0.6 + 0.8 * sampleLayer(fine, u * 2, v * 2)) * (p.region ? 1.5 : 1);
        p.sum += 1 - 0.3 * p.moss[i] - 0.7 * p.mud[i];
        this._write(p, i);
      }
      p.base = p.sum;
    }
    this.dirty = true;
  }

  _write(p, i) { const q = p.at[i]; this.data[q] = p.moss[i] * 255; this.data[q + 1] = p.mud[i] * 255; }

  coverageOf(p) { return p.clean ? 1 : (p.sum - p.base) / (p.n - p.base); }

  stamp(sp, out) {
    const { p: c, m, nz, dt, now, gain, spikes, R, only } = sp;
    const rateMoss = nz.moss * dt * gain, rateMud = nz.mud * dt * gain, { core, lock, leak } = nz;
    for (const p of this.props) {
      if ((only >= 0 && p.region !== only) || c.distanceTo(p.center) > R + p.radius) continue;
      const { world, moss, mud, tough, bared, at, n } = p;
      const area = p.surface / n, later = p.region > sp.region ? 0.3 : 1;
      let hit = false, gm = 0, gd = 0;
      for (let i = 0; i < n; i++) {
        const x = world[i * 3] - c.x, y = world[i * 3 + 1] - c.y, z = world[i * 3 + 2] - c.z;
        const a = m[0] * x + m[1] * y + m[2] * z, b = m[3] * x + m[4] * y + m[5] * z, e = m[6] * x + m[7] * y + m[8] * z;
        const q2 = a * a + b * b + e * e;
        if (q2 > 2) continue;
        const q = Math.sqrt(q2) / spikes[angle64(b, a) & 63];
        if (q >= 1.15) continue;
        this.data[at[i] + 2] = 255; hit = true;
        if (q >= 1) continue;
        const f = ((q < core ? 1 : 1 - (q - core) / (1 - core)) / tough[i]) * later;
        let mo = moss[i], mu = mud[i];
        if (mo <= 0 && mu <= 0) continue;
        const before = 0.3 * mo + 0.7 * mu;
        if (mo > 0) { const g = Math.min(mo, rateMoss * f); mo -= g; gm += g; if (mo < 0.05) mo = 0; moss[i] = mo; }
        if (mu > 0 && mo < 0.3) {
          if (bared[i] === 0) bared[i] = now;
          const open = now - bared[i] > lock ? 1 : leak;
          const g = Math.min(mu, rateMud * f * open * (1 - mo * 2.5));
          mu -= g; gd += g; if (mu < SNAP) mu = 0; mud[i] = mu;
        }
        if (!p.clean) p.sum += before - 0.3 * mo - 0.7 * mu;
        this._write(p, i);
      }
      if (hit) { p.wet = 255; this.dirty = true; out.moss += gm * area; out.mud += gd * area; }
    }
  }

  /** Water that hits a prop also wraps round it and runs down: everything near and below that height gets some. */
  wrap(p, y, sp, out) {
    const { nz, dt, now, gain } = sp, { world, moss, mud, bared, at, tough, n } = p, area = p.surface / n;
    const k = gain * dt * (nz.key === 'jet' ? 0.2 : 0.5) * (p.region > sp.region ? 0.3 : 1);
    let gm = 0, gd = 0;
    for (let i = 0; i < n; i++) {
      const dy = world[i * 3 + 1] - y, f = dy > 0 ? 1 - dy / 0.75 : 1 + dy / 2.4;
      if (f <= 0) continue;
      const q = at[i] + 2; if (this.data[q] < 200 * f) this.data[q] = 200 * f;
      let mo = moss[i], mu = mud[i];
      if (mo <= 0 && mu <= 0) continue;
      const before = 0.3 * mo + 0.7 * mu, t = (k * f) / tough[i];
      if (mo > 0) { const g = Math.min(mo, t * nz.moss); mo -= g; gm += g; if (mo < 0.05) mo = 0; moss[i] = mo; }
      if (mo < 0.3 && mu > 0) { if (bared[i] === 0) bared[i] = now; if (now - bared[i] > nz.lock) { const g = Math.min(mu, t * nz.mud); mu -= g; gd += g; if (mu < SNAP) mu = 0; mud[i] = mu; } }
      if (!p.clean) p.sum += before - 0.3 * mo - 0.7 * mu;
      this._write(p, i);
    }
    p.wet = 255; this.dirty = true; out.moss += gm * area; out.mud += gd * area;
  }

  /** Dry every wet prop; melt the ones that are done. */
  update(dt) {
    this._acc = (this._acc ?? 0) + dt;
    if (this._acc < 0.1) return;
    const el = this._acc; this._acc = 0;
    const dec = Math.floor(el * 20 + Math.random());
    for (const p of this.props) {
      if (p.wet > 0) {
        p.wet = Math.max(0, p.wet - dec);
        for (let i = 0; i < p.n; i++) { const q = p.at[i] + 2, w = this.data[q]; if (w) this.data[q] = w > dec ? w - dec : 0; }
        this.dirty = true;
      }
      if (p.melting) {
        let rest = 0;
        for (let i = 0; i < p.n; i++) {
          if (p.moss[i] <= 0 && p.mud[i] <= 0) continue;
          p.moss[i] = Math.max(0, p.moss[i] - el * 5);
          if (p.moss[i] < 0.4) p.mud[i] = Math.max(0, p.mud[i] - el * 3);
          if (p.moss[i] > 0 || p.mud[i] > 0) rest++;
          this._write(p, i);
        }
        if (!rest) p.melting = false;
        this.dirty = true;
      }
    }
  }

  finish(p) { p.clean = true; p.melting = true; p.sum = p.n; }

  tally(region, out) {
    for (const p of this.props) {
      if (p.region !== region) continue;
      const k = (p.surface * p.weight) / (p.n - p.base);
      out.got += (p.sum - p.base) * k; out.all += p.surface * p.weight;
    }
    return out;
  }

  /** Dirty voxels of an area's props, as [name, x, y, z]. */
  leftovers(region, max = 400) {
    const list = [];
    for (const p of this.props) if (p.region === region && !p.clean) for (let i = 0; i < p.n; i++) if (p.moss[i] + p.mud[i] > 0) list.push([p.name, p.world[i * 3], p.world[i * 3 + 1], p.world[i * 3 + 2]]);
    const step = Math.max(1, list.length / max);
    return Array.from({ length: Math.min(max, list.length) }, (_, i) => list[Math.floor(i * step)]);
  }

  upload() { if (this.dirty) { this.texture.needsUpdate = true; this.dirty = false; } }
}
