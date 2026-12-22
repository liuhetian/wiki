import * as THREE from 'three';
import { RoadPath, ROAD } from './roadPath.js';
import { CHUNK, S_ROWS, S_STEP, hillside } from './terrain.js';
import { Chunk } from './chunk.js';
import { Rand } from '../core/rand.js';
import { createGlowMaterial } from '../core/materials.js';
import { clamp, hash2 } from '../core/util.js';

export const AHEAD = 4 * CHUNK; // kept in front of the plow
export const BEHIND = 4 * CHUNK; // chunks that end further back than this are destroyed
const FIRST_MOUND = 98; // distance from the start to the first buried character
const MOUND_EVERY = 3 * CHUNK;
const WALL_CAP = 1.75;

let glowMat = null, wireMat = null; // shared by every world, never freed

/**
 * The endless road: path + a sliding window of chunks, who lights up when, and the snow walls.
 * `plowS` is the arc length of the blade tip and only ever grows; everything behind it (down to
 * `from`, where the trip began) is scraped road.
 */
export class World {
  constructor({ scene, tasks, actorMat, work, detail = 1, seed = 7, startS }) {
    Object.assign(this, { scene, tasks, actorMat, work, detail, seed, from: startS - 17, startS });
    this.path = new RoadPath(seed);
    this.root = new THREE.Group();
    scene.add(this.root);
    this.glowMat = glowMat ??= createGlowMaterial();
    this.wireMat = wireMat ??= new THREE.LineBasicMaterial({ color: 0x1c2545 });
    this.chunks = new Map();
    this.first = 0;
    this.next = 0;
    this.plowS = this.from;
    this.time = 0;
    this.lit = 0;
    this.pending = []; // { s, fire } sorted by s
    this.plans = this.makePlans();
    this.onHouse = null;
    this.onSlab = null;
  }

  /** A repeating rhythm of hamlets, farms, woods and landmarks, shuffled by the seed. */
  makePlans() {
    const r = new Rand(this.seed + 11);
    const marks = ['church', 'lake', 'windmill', 'gas', 'cable'];
    for (let i = marks.length - 1; i > 0; i--) { const j = r.int(0, i); [marks[i], marks[j]] = [marks[j], marks[i]]; }
    return { marks, beat: [
      { homes: 0.85, trees: 0.75 }, { homes: 0.5, trees: 0.9, mark: true }, { homes: 0.42, trees: 1.4 },
      { homes: 0.95, trees: 0.6 }, { homes: 0.55, trees: 1.0 }, { homes: 0.45, trees: 0.85, mark: true },
    ] };
  }

  planFor(index) {
    const i = index - Math.floor(this.startS / CHUNK);
    const n = this.plans.beat.length;
    const b = this.plans.beat[((i % n) + n) % n];
    const cyc = Math.floor(i / n);
    const m = b.mark ? this.plans.marks[(((cyc * 2 + (i - cyc * n > 2 ? 1 : 0)) % 5) + 5) % 5] : null;
    return { homes: b.homes, trees: b.trees, landmark: m };
  }

  /** Arc lengths of buried characters: n = 0, 1, 2… */
  moundS(n) { return this.startS + FIRST_MOUND + n * MOUND_EVERY; }

  ensure(s) {
    const want = Math.floor((s + AHEAD) / CHUNK);
    this.path.ensure((want + 2) * CHUNK);
    let added = false;
    const fresh = this.next === 0;
    if (this.next === 0) { // the window starts where the trip starts, not at s = 0
      this.first = this.next = Math.max(0, Math.floor((s - BEHIND) / CHUNK));
    }
    while (this.next <= want) { this.addChunk(this.next++); added = true; }
    if (added) this.pending.sort((a, b) => a.s - b.s);
    // chunks appear far away in the haze: build them a step per frame, all at once only at the start
    for (let k = this.first; k < this.next; k++) {
      const c = this.chunks.get(k);
      if (c.ready) continue;
      if (fresh || c.s0 < s + CHUNK) c.finish(); else { c.work(); break; }
    }
    let dropped = false;
    while (this.first < this.next - 1 && (this.first + 1) * CHUNK < s - BEHIND) {
      this.chunks.get(this.first).dispose();
      this.chunks.delete(this.first++);
      dropped = true;
    }
    if (dropped) {
      this.path.discardBefore(this.first * CHUNK - 16);
      const min = this.first * CHUNK;
      this.pending = this.pending.filter((p) => p.s > min);
    }
  }

  addChunk(k) {
    const c = new Chunk(this, k);
    this.chunks.set(k, c);
    // lamps: the near row first, then posts, then whatever is further out
    const prev = this.chunks.get(k - 1);
    const own = [...c.houses.filter((h) => h.row === 1), ...c.posts, ...c.houses.filter((h) => h.row !== 1)];
    for (const w of this.work) c.lamps.add(w); // the truck's own lights
    for (const o of own) c.lamps.add(o.lamp);
    if (prev) {
      for (const o of own) if (o.s < c.s0 + 13) prev.lamps.add(o.lamp);
      for (const o of [...prev.houses, ...prev.posts]) if (o.s > c.s0 - 13) c.lamps.add(o.lamp);
    }
    if (c.s1 < this.from) return; // the dark road behind the starting point stays dark
    for (const h of c.houses) {
      if (h.s < this.from) continue;
      // the windows take about a second to come on one by one, so start a little before the blade gets there
      const at = h.s - (h.row === 1 ? 8 : 3);
      this.pending.push({ s: at > this.startS ? at : this.startS + 2.5 + (h.s - this.from) * 0.22, fire: () => { this.lit++; c.lightHouse(h); this.onHouse?.(h); } });
    }
    for (const p of c.posts) if (p.s >= this.from) this.pending.push({ s: p.s - 12, fire: () => c.lightPost(p) });
  }

  /** The yard the truck starts in is already cleared, with old snow heaped along both sides. */
  clearYard() {
    this.advanceTo(this.startS);
    for (let s = this.from + 1; s < this.startS - 2; s += 2.6) for (const side of [1, -1]) this.addWall(s, side, 0.35 + 0.5 * hash2(Math.round(s), side), 1.3);
    for (const c of this.chunks.values()) {
      const st = c.strip;
      if (!st.active) continue;
      for (const w of st.wall) { w.h.set(w.goal); w.v.fill(0); }
      st.setRows(0, S_ROWS, this.plowS, this.from);
    }
  }

  chunkAt(s) { return this.chunks.get(Math.floor(s / CHUNK)); }

  /** Move the blade: cut the snow, wake up what it passes. */
  advanceTo(s) {
    const old = this.plowS;
    this.plowS = s;
    const k0 = Math.floor((old - 3) / CHUNK), k1 = Math.floor((s + 2) / CHUNK);
    for (let k = k0; k <= k1; k++) {
      const c = this.chunks.get(k);
      if (c) c.strip.setRows(Math.floor((old - 3 - c.s0) / S_STEP), Math.ceil((s + 2 - c.s0) / S_STEP), s, this.from);
    }
    let n = 0;
    while (n < this.pending.length && this.pending[n].s <= s) this.pending[n++].fire();
    if (n) this.pending.splice(0, n);
  }

  /** Heap snow on one wall around s. side: +1 left, -1 right. */
  addWall(s, side, amount, sigma = 1.5) {
    const g0 = Math.floor((s - sigma * 2.4) / S_STEP), g1 = Math.ceil((s + sigma * 2.4) / S_STEP);
    const si = side > 0 ? 0 : 1;
    for (let g = g0; g <= g1; g++) {
      const a = amount * Math.exp(-(((g * S_STEP - s) / sigma) ** 2));
      const k = Math.floor(g / S_ROWS);
      const row = g - k * S_ROWS;
      this.chunks.get(k)?.strip.raise(si, row, a, WALL_CAP);
      if (row === 0) this.chunks.get(k - 1)?.strip.raise(si, S_ROWS, a, WALL_CAP); // shared row
    }
  }

  /** Current wall height above the fresh snow. */
  wallAt(s, side) {
    const c = this.chunkAt(s);
    return c ? c.strip.wall[side > 0 ? 0 : 1].h[clamp(Math.round((s - c.s0) / S_STEP), 0, S_ROWS)] : 0;
  }

  /** Walkable height above the road surface at (s, d), as drawn now. */
  surface(s, d) {
    const c = this.chunkAt(s);
    if (!c?.strip) return 0;
    const ad = Math.abs(d);
    if (ad > 6.6) return c.surface(s, d);
    return Math.max(0, c.strip.heightAt(s, d));
  }

  world(s, d, h = 0, out) { return this.path.toWorld(s, d, h, out); }

  /** Next front door ahead of s on the uphill side, the one the camera can see. */
  nextHome(s) {
    let best = null;
    for (const c of this.chunks.values()) for (const h of c.houses) {
      if (h.row === 1 && h.kind === 'home' && h.side > 0 && h.s > s && (!best || h.s < best.s)) best = h;
    }
    return best;
  }

  /** The n lamps nearest to s that are on, for the trucks and characters. */
  lampsNear(s, n) {
    const out = [];
    const k = Math.floor(s / CHUNK);
    for (let i = k - 1; i <= k + 1; i++) {
      const c = this.chunks.get(i);
      if (!c) continue;
      for (const o of [...c.houses, ...c.posts]) if (o.lamp.w > 0.001 && (o.far ?? 6) < 18) out.push([Math.abs(o.s - s), o.lamp]);
    }
    out.sort((a, b) => a[0] - b[0]);
    return [...this.work, ...out.slice(0, n).map((x) => x[1])];
  }

  update(dt, t) {
    this.time = t;
    for (const c of this.chunks.values()) c.update(dt, t);
  }

  flush() { for (const c of this.chunks.values()) c.strip?.flush(); }

  counts() {
    let clods = 0;
    for (const c of this.chunks.values()) clods += c.clods?.count ?? 0;
    return { chunks: this.chunks.size, clods, pending: this.pending.length, pathBlocks: this.path.blocks.size };
  }

  dispose() {
    for (const c of this.chunks.values()) c.dispose();
    this.chunks.clear();
    this.pending.length = 0;
    this.root.removeFromParent();
  }
}
export { hillside, ROAD };
