import * as THREE from 'three';
import { Chart } from '../art/chart.js';
import { CELL_D, CELL_W, CLOTHS, DONE_R, MASK_H, MASK_W, SOLE } from '../config.js';
import { createClothMaterial } from './clothMaterial.js';

const N = MASK_W * MASK_H;
const CW = CELL_W / MASK_W, CH = CELL_D / MASK_H;
const B = (SOLE.r1 - SOLE.r2) / SOLE.h;
const A = Math.sqrt(1 - B * B);

/** Signed distance to the sole outline in the iron's own frame (x forward). Mirrors the GLSL. */
export function soleSdf(lx, lz, grow = 0) {
  const x = Math.abs(lz), y = lx - SOLE.back;
  const k = y * A - x * B;
  if (k < 0) return Math.hypot(x, y) - SOLE.r1 - grow;
  if (k > A * SOLE.h) return Math.hypot(x, y - SOLE.h) - SOLE.r2 - grow;
  return x * A + y * B - SOLE.r1 - grow;
}

const score = (r) => (r <= DONE_R ? 1 : ((1 - r) / (1 - DONE_R)) * 0.7);

/**
 * One cell of the cloth strip: its wrinkles, how far each spot has been ironed, its embroidery.
 * Owns every texture it creates; `dispose` gives them all back.
 */
export class Cell {
  constructor({ index, field, geometry, shared, quality, drawPicture, res }) {
    this.index = index;
    const round = Math.max(0, Math.floor(index / 10));
    const cloth = CLOTHS[round % CLOTHS.length];
    this.cloth = cloth;
    this.deep = field.deep;
    this.high = field.high;
    this.drawPicture = drawPicture; // (frame) → Grid
    this.frame = -1;

    this.r = new Float32Array(N).fill(1);
    this.floor = new Float32Array(N).fill(1); // where the current pass will bottom out
    this.base = new Float32Array(N).fill(1); // what it was when the pass began
    this.mark = new Int32Array(N).fill(-1); // which stroke that pass belongs to
    this.last = new Float32Array(N).fill(-9); // when the sole was last here
    this.heat = new Float32Array(N);
    this.active = new Uint8Array(N);
    this.n = 0;
    for (let j = 0; j < MASK_H; j++) {
      for (let i = 0; i < MASK_W; i++) {
        const on = i >= 3 && i < MASK_W - 3 && j >= 4 && j < MASK_H - 4;
        this.active[j * MASK_W + i] = on ? 1 : 0;
        this.n += on ? 1 : 0;
      }
    }
    this.owner = field.owner;
    this.foldLeft = field.folds.map(() => 0); // spots of each deep fold not yet flat
    for (let o = 0; o < N; o++) if (this.active[o] && this.owner[o] >= 0) this.foldLeft[this.owner[o]]++;
    this.foldSize = [...this.foldLeft];
    this.freed = []; // folds that have just come out, for the game to celebrate
    this.sum = 0;
    this.hot = false;

    this.mkData = new Uint8Array(N * 2);
    this.mk = new THREE.DataTexture(this.mkData, MASK_W, MASK_H, THREE.RGFormat);
    this.mk.magFilter = this.mk.minFilter = THREE.LinearFilter;
    this.wr = field.texture();
    this.chart = new Chart(res);
    const col = (h) => ({ value: new THREE.Color(h) });
    this.uniforms = {
      ...shared,
      uWr: { value: this.wr }, uMk: { value: this.mk }, uPat: { value: this.chart.pat }, uLin: { value: this.chart.lin },
      uCellX: { value: 0 }, uWrinkle: { value: 1 }, uDye: { value: 0 }, uLoop: { value: 0 }, uFlash: { value: 0 },
      uBase: col(cloth.base), uDark: col(cloth.dark), uThread: col(cloth.thread), uRaw: col(cloth.raw), uRawLine: col(cloth.rawLine), uCheck: col(cloth.check ?? cloth.base), uStyle: { value: cloth.style },
    };
    this.material = createClothMaterial(this.uniforms, quality);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.setFrame(0);
    this.upload();
  }

  setFrame(f) {
    if (f === this.frame || !this.drawPicture) return;
    this.frame = f;
    this.chart.draw(this.drawPicture(f), { number: this.index + 1, thread: this.cloth.thread });
  }

  get progress() { return this.n ? this.sum / this.n : 0; }

  /**
   * One step under the sole. x, z in cell coordinates; c, s heading. Each time the sole comes back
   * to a spot it gets one pass: shallow wrinkles drop to almost nothing, deep folds only by half.
   * Returns how much deep fold was pressed, for sound.
   */
  press(x, z, c, s, now, dt, { still = 0, grow = 0, stroke = 0 } = {}) {
    const R = 2.9 + grow;
    const i0 = Math.max(0, Math.floor((x - R + CELL_W / 2) / CW)), i1 = Math.min(MASK_W - 1, Math.ceil((x + R + CELL_W / 2) / CW));
    const j0 = Math.max(0, Math.floor((z - R + CELL_D / 2) / CH)), j1 = Math.min(MASK_H - 1, Math.ceil((z + R + CELL_D / 2) / CH));
    const k = 1 - Math.exp(-dt * 26);
    const soak = Math.exp(-dt * 1.1 * still);
    let crunch = 0;
    for (let j = j0; j <= j1; j++) {
      const dz = (j + 0.5) * CH - CELL_D / 2 - z;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * CW - CELL_W / 2 - x;
        const sd = soleSdf(dx * c + dz * s, -dx * s + dz * c, grow);
        if (sd > 0) continue;
        const o = j * MASK_W + i;
        const r = this.r[o];
        if (now - this.last[o] > 0.22 || this.mark[o] !== stroke) { this.base[o] = this.floor[o] = r; this.mark[o] = stroke; }
        this.last[o] = now;
        // full pressure a little inside the rim, easing off toward it, so a pass has soft edges
        const soft = sd < -0.34 ? 1 : (sd / -0.34) ** 0.7;
        const low = this.base[o] * (1 - soft * (0.84 - 0.35 * this.deep[o]));
        if (low < this.floor[o]) this.floor[o] = low;
        this.heat[o] = 1;
        if (still > 0) this.floor[o] *= soak; // standing still with steam works a fold loose
        const v = r + (this.floor[o] - r) * k;
        if (this.active[o]) {
          this.sum += score(v) - score(r);
          const f = this.owner[o];
          if (f >= 0 && r > DONE_R && v <= DONE_R && --this.foldLeft[f] < this.foldSize[f] * 0.14 && this.foldSize[f] > 0) { this.foldSize[f] = 0; this.freed.push(f); }
        }
        crunch += (r - v) * this.deep[o];
        this.r[o] = v;
      }
    }
    this.hot = true;
    return crunch;
  }

  /** Everything settles flat by itself (after the cell counts as done). */
  relax(k) {
    for (let o = 0; o < N; o++) this.r[o] *= k;
    this.sum = this.n;
    this.hot = true;
  }

  /** A few points along fold f, in cell coordinates. */
  foldSpots(f, n = 5) {
    const at = [];
    for (let o = 0; o < N; o++) if (this.owner[o] === f && this.active[o]) at.push(o);
    return Array.from({ length: Math.min(n, at.length) }, (_, i) => at[Math.floor(((i + 0.5) / n) * at.length)])
      .map((o) => [((o % MASK_W) + 0.5) * CW - CELL_W / 2, (Math.floor(o / MASK_W) + 0.5) * CH - CELL_D / 2]);
  }

  /** Residual at a cell position, 0 outside. */
  sample(x, z) {
    const i = Math.floor((x + CELL_W / 2) / CW), j = Math.floor((z + CELL_D / 2) / CH);
    if (i < 0 || j < 0 || i >= MASK_W || j >= MASK_H) return 0;
    return this.r[j * MASK_W + i];
  }

  /** How much of a deep fold is still standing at a spot: the iron has to climb it. */
  snag(x, z) {
    const i = Math.floor((x + CELL_W / 2) / CW), j = Math.floor((z + CELL_D / 2) / CH);
    if (i < 0 || j < 0 || i >= MASK_W || j >= MASK_H) return 0;
    const o = j * MASK_W + i;
    return this.deep[o] * Math.max(0, this.r[o] - 0.2) * 1.25;
  }

  /** Rough height of the cloth, for the cord. */
  height(x, z) {
    const i = Math.floor((x + CELL_W / 2) / CW), j = Math.floor((z + CELL_D / 2) / CH);
    if (i < 0 || j < 0 || i >= MASK_W || j >= MASK_H) return 0;
    const o = j * MASK_W + i;
    return Math.max(0, this.high[o]) * Math.max(0, this.r[o] * 1.2 - 0.2);
  }

  /** Nearest spot that still counts as not ironed, or null. */
  nearestLeft(x, z) {
    let best = null, bd = Infinity;
    for (let o = 0; o < N; o++) {
      if (!this.active[o] || this.r[o] <= DONE_R) continue;
      const cx = ((o % MASK_W) + 0.5) * CW - CELL_W / 2, cz = (Math.floor(o / MASK_W) + 0.5) * CH - CELL_D / 2;
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bd) { bd = d; best = { x: cx, z: cz }; }
    }
    return best;
  }

  cool(dt) {
    if (!this.hot) return;
    const k = Math.exp(-dt * 1.6);
    let any = false;
    for (let o = 0; o < N; o++) if (this.heat[o] > 0.01) { this.heat[o] *= k; any = true; }
    this.hot = any;
    this.stale = true;
  }

  /** Send the ironing state to the GPU. Called once per rendered frame, only if it changed. */
  upload() {
    const d = this.mkData;
    for (let o = 0; o < N; o++) { d[o * 2] = this.r[o] * 255; d[o * 2 + 1] = this.heat[o] * 255; }
    this.mk.needsUpdate = true;
    this.stale = false;
  }

  /** Debug and round start: set the whole cell to one residual value. */
  fill(v) {
    this.r.fill(v);
    this.floor.fill(v);
    this.base.fill(v);
    this.sum = this.n * score(v);
    this.stale = true;
  }

  finish() { this.fill(0); this.uniforms.uDye.value = 99; this.uniforms.uLoop.value = 1; this.heat.fill(0); }

  dispose() {
    this.mesh.removeFromParent();
    this.material.dispose();
    this.mk.dispose();
    this.wr.dispose();
    this.chart.dispose();
  }
}
