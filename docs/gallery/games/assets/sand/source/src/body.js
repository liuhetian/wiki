import * as THREE from 'three';
import { LAYER } from './config.js';
import { makeShape } from './shapes.js';
import { FieldColors } from './fields.js';
import { Segment } from './segment.js';
import { Slab } from './slab.js';

const MAX_SLITS = 5;
const POOL = 16;

/**
 * The block on the table: a row of segments separated by slits. A slit is a cut that has not gone
 * all the way down; it stays until a later cut removes the sand in front of it.
 *
 *   slits[i] lies between segs[i] and segs[i + 1]; segs[0] is the far end, the last one the front.
 */
export class Body {
  constructor(parent) {
    this.group = new THREE.Group();
    parent.add(this.group);
    // one uniform set, refilled per block, so materials are built once
    this.uniforms = {
      uField: { value: 0 }, uOuter: { value: new THREE.Color() }, uPal: { value: Array.from({ length: 8 }, () => new THREE.Color()) },
      uDims: { value: new THREE.Vector4(1, 1, -1, 1) }, uTower: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
      uPressY: { value: 99 }, uCrack: { value: 0 }, uSeeds: { value: Array.from({ length: 64 }, () => new THREE.Vector3()) }, uSeedN: { value: 0 }, uUnder: { value: new THREE.Vector2() }, uDeco: { value: 0 }, uRange: { value: new THREE.Vector2(-1, 1) },
    };
    this.pool = Array.from({ length: POOL }, () => new Segment(this));
    this.free = this.pool.slice();
    for (const s of this.pool) this.group.add(s.mesh);
    this.segs = []; this.slits = [];
    this.def = null; this.shape = null; this.gone = true;
  }

  load(def) {
    this.clear();
    this.def = def;
    const sh = this.shape = makeShape(def);
    def.H = sh.H;
    this.colors = new FieldColors(def, sh.dims, sh.towers);
    const src = this.colors.uniforms(), u = this.uniforms;
    u.uField.value = src.uField.value; u.uOuter.value.copy(src.uOuter.value); u.uDims.value.copy(src.uDims.value);
    src.uPal.value.forEach((c, i) => u.uPal.value[i].copy(c));
    src.uTower.value.forEach((c, i) => u.uTower.value[i].copy(c));
    this.front = sh.z1; this.frontWave = 0; this.frontCut = 0;
    this.pressY = sh.H; this.gone = false; this.uniforms.uSeedN.value = 0; this.uniforms.uDeco.value = { pyramid: 1, castle: 2 }[def.shape] ?? 0; this.uniforms.uUnder.value.set(...(sh.underRC ?? [0, 0]));
    const s = this._take();
    s.build(sh, sh.z0, sh.z1, { ca: 0, cb: 0 });
    this.segs = [s]; this.slits = [];
    this.setPress(sh.H);
    this._range();
  }

  _take() { const s = this.free.pop(); if (!s) throw new Error('segment pool empty'); s.reset(); this.group.add(s.mesh); return s; }
  release(s) { s.mesh.visible = false; this.group.add(s.mesh); this.free.push(s); }
  _range() { this.uniforms.uRange.value.set(this.shape.z0, this.front); }

  get length() { return this.gone ? 0 : this.front - this.shape.z0; }
  get squash() { return Math.min(1, this.pressY / this.shape.H); }

  /** Highest sand across the block at depth z, after any pressing. */
  ridge(z) { return this.gone || z > this.front || z < this.shape.z0 ? 0 : Math.min(this.shape.ridge(z), this.pressY); }
  topAt(x, z) { return this.gone || z > this.front || z < this.shape.z0 ? 0 : Math.min(this.shape.top(x, z), this.pressY); }
  covers(x, z) { return !this.gone && z < this.front && z > this.shape.z0 && this.shape.top(x, z) > 0.02; }

  setPress(y) {
    this.pressY = Math.min(y, this.shape.H);
    this.uniforms.uPressY.value = this.pressY >= this.shape.H ? 99 : this.pressY;
    this.uniforms.uCrack.value = THREE.MathUtils.clamp((1 - this.pressY / this.shape.H - 0.04) * 4, 0, 1);
  }

  nearSlit(z, d = LAYER * 0.6) { return this.slits.find((s) => Math.abs(s.z - z) < d); }

  /** Start (or resume) a cut at z. Splits the piece it falls into. */
  open(z, wave) {
    const old = this.nearSlit(z);
    if (old) return old;
    if (this.slits.length >= MAX_SLITS) this._heal();
    let i = this.segs.findIndex((s) => z > s.a && z < s.b);
    if (i < 0) i = this.segs.length - 1;
    const s = this.segs[i], b = s.b, o = { wa: s.wa, wb: s.wb, ca: s.ca ?? (i ? 1 : 0), cb: s.cb ?? (i === this.segs.length - 1 ? this.frontCut : 1) };
    const n = this._take();
    const slit = { z, wave: wave ? 1 : 0, tip: this.ridge(z), width: 0, bulge: 0, t: 0 };
    n.build(this.shape, z, b, { wa: slit.wave, wb: o.wb, ca: 1, cb: o.cb }); n.ca = 1; n.cb = o.cb;
    s.build(this.shape, s.a, z, { wa: o.wa, wb: slit.wave, ca: o.ca, cb: 1 }); s.ca = o.ca; s.cb = 1;
    this.segs.splice(i + 1, 0, n);
    this.slits.splice(i, 0, slit);
    this._syncSlits();
    return slit;
  }

  // too many open slits: the shallowest one closes up, sand sticks to itself
  _heal() {
    let k = 0;
    this.slits.forEach((s, i) => { if (s.tip > this.slits[k].tip) k = i; });
    const a = this.segs[k], b = this.segs[k + 1];
    a.build(this.shape, a.a, b.b, { wa: a.wa, wb: b.wb, ca: a.ca, cb: b.cb }); a.cb = b.cb;
    this.release(b);
    this.segs.splice(k + 1, 1); this.slits.splice(k, 1);
  }

  _syncSlits() {
    this.segs.forEach((s, i) => {
      const f = this.slits[i], b = this.slits[i - 1];
      if (f) s.u.uSlitF.value.set(f.z, f.tip, f.width, f.bulge); else s.u.uSlitF.value.set(0, 0, 0, 0);
      if (b) s.u.uSlitB.value.set(b.z, b.tip, b.width, b.bulge); else s.u.uSlitB.value.set(0, 0, 0, 0);
    });
  }

  /** The slit has reached the table: everything in front of it comes off as one slab. */
  detach(slit, chip) {
    const i = this.slits.indexOf(slit);
    const segs = this.segs.splice(i + 1), inner = this.slits.splice(i);
    const slab = new Slab(this, segs, { back: slit.z, front: this.front, backWave: slit.wave, frontWave: this.frontWave, slits: inner.slice(1), chip, pressY: this.pressY });
    this.front = slit.z; this.frontWave = slit.wave; this.frontCut = 1;
    this._range(); this._syncSlits();
    return slab;
  }

  /** Whatever is left comes off in one go (the last stub, or a block the plate has broken). */
  detachAll(chip = false) {
    const slab = new Slab(this, this.segs.splice(0), { back: this.shape.z0, front: this.front, backWave: 0, frontWave: this.frontWave, slits: this.slits.splice(0), chip, pressY: this.pressY, stub: true });
    this.gone = true;
    return slab;
  }

  hide() { for (const s of this.segs) this.release(s); this.segs = []; this.slits = []; this.gone = true; }

  update(dt) {
    for (const s of this.slits) {
      s.t += dt;
      const held = s.held ? 1 : 0;
      const w = held ? 0.19 : 0.145; // without the blade the gap closes a little but stays visible
      const k = 1 - Math.exp(-dt * 14);
      s.width += ((s.tip < this.ridge(s.z) - 0.02 ? w : 0) - s.width) * k;
      s.bulge += ((held ? s.push : 0) - s.bulge) * (1 - Math.exp(-dt * 9));
    }
    if (this.slits.length) this._syncSlits();
  }

  clear() { this.hide(); this.free = this.pool.slice(); for (const s of this.pool) { s.mesh.visible = false; this.group.add(s.mesh); } }
}
