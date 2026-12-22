import * as THREE from 'three';
import { drawCover, drawScene } from '../art/scenes.js';
import { CELL_D, CELL_W } from '../config.js';
import { Cell } from './cell.js';
import { WrinkleField } from './wrinkles.js';

/**
 * The endless strip. Exactly three cells exist: the finished one on its way to the take-up roller,
 * the one being ironed, and the next one coming off the supply roller. While the strip moves, the
 * finished cell is thrown away as soon as it is out of sight and a new one is made at the far end.
 */
export class Strip {
  constructor({ scene, shared, quality, seed = 11 }) {
    Object.assign(this, { scene, shared, quality, seed });
    // relief is shaded per pixel, so the mesh only has to carry the outline of a crease
    const seg = { low: [96, 64], mid: [120, 80], high: [144, 96] }[quality] ?? [144, 96];
    this.geometry = new THREE.PlaneGeometry(CELL_W, CELL_D, seg[0], seg[1]);
    this.geometry.rotateX(-Math.PI / 2);
    this.res = { low: 12, mid: 16, high: 20 }[quality] ?? 20;
    this.start(0);
  }

  start(cur) {
    for (const c of this.cells?.values() ?? []) c.dispose();
    this.cells = new Map();
    this.cur = cur;
    this.roll = 0;
    this.next = null; // wrinkle field being prepared for the cell after next
    for (let i = cur - 1; i <= cur + 1; i++) this._make(i);
    this.cells.get(cur - 1).finish();
    this._place();
  }

  _field(i) {
    return new WrinkleField((this.seed * 7919 + (i + 7) * 104729) >>> 0, { folds: i <= 0 ? 2 : i === 1 ? 3 : 4 + (i % 3), gentle: i <= 0 ? 0.35 : 0 });
  }

  _make(i, field = this._field(i)) {
    while (!field.ready) field.step(240);
    const season = Math.max(0, Math.floor(i / 10));
    const c = new Cell({
      index: i, field, geometry: this.geometry, shared: this.shared, quality: this.quality, res: this.res,
      drawPicture: i < 0 ? drawCover : (f) => drawScene(i % 10, f, season, i),
    });
    this.cells.set(i, c);
    this.scene.add(c.mesh);
    return c;
  }

  /** Height of the cloth at a world position near the middle of the strip. */
  heightAt(x, z) {
    const u = x / CELL_W + this.cur + this.roll + 0.5, i = Math.floor(u);
    return this.cells.get(i)?.height((u - i - 0.5) * CELL_W, z) ?? 0;
  }

  get cell() { return this.cells.get(this.cur); }

  /** Work ahead on the wrinkles of the next new cell, a few rows per call. */
  prepare(rows = 8) {
    if (!this.next) this.next = this._field(this.cur + 2);
    this.next.step(rows);
  }

  /** 0..1 how far the strip has moved toward the next cell. */
  setRoll(k) {
    this.roll = k;
    if (k * CELL_W > 6 && this.cells.has(this.cur - 1)) {
      this.cells.get(this.cur - 1).dispose();
      this.cells.delete(this.cur - 1);
      this.prepare(240);
      this._make(this.cur + 2, this.next);
      this.next = null;
    }
    if (k >= 1) { this.cur++; this.roll = 0; }
    this._place();
  }

  _place() {
    for (const [i, c] of this.cells) c.uniforms.uCellX.value = (i - this.cur - this.roll) * CELL_W;
  }

  update(dt) { for (const c of this.cells.values()) c.cool(dt); }
  upload() { for (const c of this.cells.values()) if (c.stale) c.upload(); }
}
