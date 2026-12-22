import * as THREE from 'three';
import { block } from './geo.js';
import { D, RAINBOW } from './palette.js';
import { createDominoMaterial } from './materials.js';
import { makeObb, boxObb, overlap } from './obb.js';

const { W, H, T, LINK } = D;
export const TAU = 1 / D.RATE; // seconds from one domino's start to the next one's
export const CAP = 600;
export const ST = { FREE: 0, STAND: 1, FALL: 2, REST: 3, STUCK: 4, GONE: 5 };

const GRAVITY = 62; // toy-scale pull on a tipping domino, rad/s²
const FLAT = Math.PI / 2;
const EPS = 0.012; // overlap we call "touching"
const DROP = 0.15; // seconds from appearing to touching the floor
const LAP = 30; // dominoes per lap of the rainbow

const ramp = RAINBOW.map((h) => new THREE.Color(h));
const _c = new THREE.Color();
/** Rainbow colour at a fractional lap position. */
export function rainbow(t, out = _c) {
  const n = ramp.length, f = (((t % 1) + 1) % 1) * n, i = Math.floor(f);
  return out.copy(ramp[i]).lerp(ramp[(i + 1) % n], f - i);
}

/** Back paint: fallen blocks lie face up in full sun, so it is mixed deeper to still read as plain strong paint. */
const _hsl = {};
function deep(c) { c.getHSL(_hsl); return c.setHSL(_hsl.h, Math.min(1, _hsl.s * 1.18), _hsl.l * 0.64); }

/** Tip angle before contact, 0..1 → 0..1: a nudge, then faster and faster. */
const fallCurve = (u) => 0.22 * u + 0.78 * u ** 2.4;
const FALL_END = 0.22 + 0.78 * 2.4; // its slope on impact

const tmpA = makeObb();
const tmpB = makeObb();

/**
 * All dominoes: one InstancedMesh, no physics engine. A domino is a position, a yaw and a tip angle.
 * Until it touches the next one its angle follows a fixed curve lasting exactly TAU, so the wave
 * keeps its pace; after that it falls under gravity but never further than the boxes around it allow.
 */
export class Dominoes {
  constructor(scene, cb = {}, lacquer = false) {
    this.cb = cb;
    this.time = 0;
    const geo = block(W, H, T, 0.055, 2);
    this.front = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.back = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFront', this.front);
    geo.setAttribute('aBack', this.back);
    geo.setAttribute('aState', this.state);
    this.mesh = new THREE.InstancedMesh(geo, createDominoMaterial(lacquer), CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.list = Array.from({ length: CAP }, (_, i) => ({ i, st: ST.FREE, obb: makeObb() }));
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < CAP; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.count = 0;
    this.free = this.list.map((d) => d.i).reverse();
    this.live = []; // everything not FREE
    this.active = []; // tipping right now, oldest first
    this.moving = new Set(); // needs its matrix rewritten every step (dropping, wobbling, popping)
    this.waves = [];
    this.statics = []; // boxes of the current stretch that a falling domino can hit
    this.plate = null; // trigger paddle: { obb, hit(), x, z }
    this.dirty = false;
  }

  get used() { return CAP - this.free.length; }

  // ------------------------------------------------------------------ placing and removing
  /** Put a domino down. `delay` staggers the drop so a fast drag still lands one by one. */
  place({ x, y, z, yaw, seg, order, stroke, delay = 0, sign = 1 }) {
    if (!this.free.length) return null;
    const d = this.list[this.free.pop()];
    Object.assign(d, { st: ST.STAND, x, y, z, yaw, sign, th: 0, om: 0, seg, order, stroke, born: this.time + delay, landed: false, wave: null, support: null, still: 0, vis: 0, lift: 0, size: 0, quiet: false, stage: 0, t: 0, thc: 0, gone: 0 });
    this.live.push(d);
    this.mesh.count = Math.max(this.mesh.count, d.i + 1);
    this.moving.add(d);
    const k = order / LAP;
    rainbow(k).toArray(this.front.array, d.i * 3);
    deep(rainbow(k + 0.47)).toArray(this.back.array, d.i * 3);
    this.state.setXY(d.i, 0, (d.i * 0.618) % 1);
    this.front.needsUpdate = this.back.needsUpdate = true;
    this.write(d);
    return d;
  }

  /** Pop a domino away (undo, making room). */
  pop(d, delay = 0) {
    if (d.st === ST.FREE || d.st === ST.GONE) return;
    d.st = ST.GONE;
    d.gone = this.time + delay;
    d.lift = 0;
    this.active = this.active.filter((a) => a !== d);
    this.moving.add(d);
    for (const o of this.live) if (o.support === d && o.st === ST.REST) { o.quiet = true; this.wake(o); }
  }

  release(d) {
    if (d.st === ST.FREE) return;
    d.st = ST.FREE;
    this.mesh.setMatrixAt(d.i, _zero);
    this.dirty = true;
    this.moving.delete(d);
    this.live = this.live.filter((a) => a !== d);
    this.active = this.active.filter((a) => a !== d);
    this.free.push(d.i);
    this.free.sort((a, b) => b - a); // lowest slots first, so only the used front part is drawn
    this.mesh.count = this.live.reduce((m, o) => Math.max(m, o.i + 1), 0);
  }

  releaseSegment(seg) { for (const d of this.live.filter((o) => o.seg === seg)) this.release(d); }
  clear() { for (const d of [...this.live]) this.release(d); this.waves.length = 0; }

  standing(seg) { return this.live.filter((d) => d.seg === seg && (d.st === ST.STAND || d.st === ST.STUCK)); }

  // ------------------------------------------------------------------ geometry of one domino
  /** Box of domino d tipped by th in direction `sign` along its yaw. */
  obb(d, th = d.th, out = d.obb, sign = d.sign) {
    const sy = Math.sin(d.yaw), cy = Math.cos(d.yaw);
    const fx = sy * sign, fz = cy * sign;
    const s = Math.sin(th), c = Math.cos(th);
    // up and forward axes after tipping about the bottom front edge
    const ux = fx * s, uy = c, uz = fz * s;
    const gx = fx * c, gy = -s, gz = fz * c;
    out[0] = d.x + (fx * T) / 2 + (ux * H) / 2 - (gx * T) / 2;
    out[1] = d.y + (uy * H) / 2 - (gy * T) / 2;
    out[2] = d.z + (fz * T) / 2 + (uz * H) / 2 - (gz * T) / 2;
    out[3] = cy; out[4] = 0; out[5] = -sy;
    out[6] = ux; out[7] = uy; out[8] = uz;
    out[9] = gx * sign; out[10] = gy * sign; out[11] = gz * sign;
    out[12] = W / 2; out[13] = H / 2; out[14] = T / 2;
    return out;
  }

  /** Smallest tip angle at which d touches the given box, or null within `max`. */
  contact(d, sign, box, max = 1.22) {
    let lo = 0;
    for (let a = 0.06; ; a += 0.06) {
      const th = Math.min(a, max);
      if (overlap(this.obb(d, th, tmpA, sign), box, 0.002)) {
        let hi = th;
        for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (overlap(this.obb(d, m, tmpA, sign), box, 0.002)) hi = m; else lo = m; }
        return lo;
      }
      if (th >= max) return null;
      lo = th;
    }
  }

  /** Would a domino posed like n really reach one posed like m, or does it catch on something solid first? */
  linked(n, m, sign = 1) {
    const near = this.statics.filter((b) => reaches(b, n));
    if (!near.length) return true;
    Object.assign(_n, { x: n.x, y: n.y, z: n.z, yaw: n.yaw }); Object.assign(_o, { x: m.x, y: m.y, z: m.z, yaw: m.yaw });
    const thc = this.contact(_n, sign, this.obb(_o, 0, tmpB, 1));
    if (thc == null) return false;
    return !near.some((b) => { const t = this.contact(_n, sign, b, Math.min(1.22, thc + 0.02)); return t != null && t < thc - 0.01; });
  }

  // ------------------------------------------------------------------ finding the chain
  /**
   * What domino d hits when tipped in `sign`: { d, sign, thc } or { plate: true, thc }, or null.
   * Blocks in `seen` have fallen by then; the ones lying in the way come back as `clears`.
   */
  nextOf(d, sign, seen) {
    const fx = Math.sin(d.yaw) * sign, fz = Math.cos(d.yaw) * sign;
    let best = null;
    const blockers = [];
    const down = [];
    for (const m of this.live) {
      if (m === d || m.st === ST.GONE || m.st === ST.FREE) continue;
      const dx = m.x - d.x, dz = m.z - d.z, dist = Math.hypot(dx, dz);
      if (dist > 3.4) continue;
      const fwd = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      const fallen = m.st === ST.REST || m.st === ST.FALL || seen.has(m);
      if (fallen) { down.push(m); continue; }
      const ali = Math.sin(m.yaw) * fx + Math.cos(m.yaw) * fz;
      const thc = this.contact(d, sign, this.obb(m, 0, tmpB, 1));
      if (thc == null) continue;
      if (fwd > 0.1 && dist <= LINK + 1e-3 && lat < 1.0 && Math.abs(ali) > 0.45) {
        if (!best || thc < best.thc) best = { d: m, sign: ali > 0 ? 1 : -1, thc, dist };
      } else blockers.push(thc);
    }
    if (this.plate && !this.plate.down) {
      const thc = this.contact(d, sign, this.plate.obb);
      const ali = this.plate.fx * fx + this.plate.fz * fz;
      if (thc != null && ali > 0.45 && (!best || thc < best.thc)) best = { plate: true, thc, dist: 0 };
    }
    if (!best) return null;
    for (const b of this.statics) {
      if (!reaches(b, d)) continue;
      const thc = this.contact(d, sign, b);
      if (thc != null && thc < best.thc - 0.02) return null;
    }
    if (blockers.some((b) => b < best.thc - 0.02)) return null;
    // Spent dominoes that would stop this one short hop away in time. Over a long gap (another line is
    // being crossed) that is everything lying there; otherwise only what it would really run into.
    best.clears = down.filter((m) => {
      if (seen.recent?.includes(m) || m.support === d) return false;
      if (best.dist > 1.3) return this.lies(m, seen, d, sign);
      const c = this.contact(d, sign, this.obb(m, Math.max(m.th, 1.17), tmpB, seen.get?.(m) ?? m.sign), best.thc + 0.03);
      return c != null;
    });
    return best;
  }

  /** Does fallen block m, lying flat at worst, cover the ground that d sweeps while tipping? */
  lies(m, seen, d, sign) {
    const ms = seen.get?.(m) ?? m.sign;
    boxObb(m.x + Math.sin(m.yaw) * ms * 0.95, m.z + Math.cos(m.yaw) * ms * 0.95, W / 2, 1.12, m.yaw, 0, 1, tmpA);
    boxObb(d.x + Math.sin(d.yaw) * sign * 0.95, d.z + Math.cos(d.yaw) * sign * 0.95, W / 2, 0.8, d.yaw, 0, 1, tmpB);
    return overlap(tmpA, tmpB, 0.03);
  }

  /** Follow the chain from d: { chain: [{ d, sign, thc, clears }], end: 'plate' | 'gap' }. */
  trace(d, sign) {
    const seen = new Map([[d, sign]]);
    const chain = [{ d, sign }];
    for (;;) {
      const cur = chain[chain.length - 1];
      seen.recent = chain.slice(-4).map((c) => c.d);
      const n = this.nextOf(cur.d, cur.sign, seen);
      if (!n) return { chain, end: 'gap' };
      cur.thc = n.thc;
      cur.clears = n.clears;
      if (n.plate) return { chain, end: 'plate' };
      seen.set(n.d, n.sign);
      chain.push({ d: n.d, sign: n.sign });
    }
  }

  // ------------------------------------------------------------------ waves
  /** Start a wave along a traced plan after `delay` seconds. */
  launch(plan, { delay = 0, side = false, note = 0 } = {}) {
    const w = { ...plan, t0: this.time + delay, i: 0, side, note, done: false, pops: [] };
    if (!side) for (const c of plan.chain) c.d.wave = w;
    plan.chain.forEach((c, i) => { if (c.clears?.length) w.pops.push({ at: w.t0 + i * TAU - 0.55, list: c.clears }); });
    this.waves.push(w);
    return w;
  }

  /** Position of the wave's front at fractional block index k. */
  frontAt(w, k, out) {
    const c = w.chain, n = c.length;
    const f = Math.min(Math.max(k, 0), n - 1), i = Math.min(Math.floor(f), n - 1), j = Math.min(i + 1, n - 1), u = f - i;
    const a = c[i].d, b = c[j].d;
    return out.set(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
  }
  waveIndex(w) { return (this.time - w.t0) / TAU; }

  topple(link, w, at) {
    const { d, sign, thc } = link;
    if (d.st !== ST.STAND && d.st !== ST.STUCK) return false;
    const wasStuck = d.st === ST.STUCK;
    const last = w.i === w.chain.length - 1 && w.end === 'gap';
    if (last && !w.side) { // nothing in reach: rock twice and stay standing
      d.st = ST.STUCK; d.sign = sign; d.t = at; d.th = 0;
      this.moving.add(d);
      this.cb.onStuck?.(d, w);
      return true;
    }
    d.st = ST.FALL;
    d.sign = sign;
    d.vis = 0; d.lift = 0; d.size = 1;
    d.t = at; d.still = 0;
    d.thc = last ? 0 : thc;
    d.stage = last ? 2 : 1;
    d.om = last ? 1.6 : 0;
    this.moving.delete(d);
    this.active.push(d);
    if (wasStuck) for (const o of this.live) if (o.support === d) this.wake(o);
    this.cb.onTopple?.(d, w.note + w.i, w, this.time - at);
    return true;
  }

  /** A resting block lost its support or the support moves again. */
  wake(d) {
    if (d.st !== ST.REST) return;
    d.st = ST.FALL; d.stage = 2; d.still = 0; d.om = 0;
    this.active.unshift(d);
    for (const o of this.live) if (o.support === d && o !== d) this.wake(o);
  }

  // ------------------------------------------------------------------ stepping
  update(dt) {
    this.time += dt;
    const now = this.time;
    for (const w of this.waves) {
      while (w.pops.length && now >= w.pops[0].at) for (const d of w.pops.shift().list) this.pop(d, Math.random() * 0.12);
      while (!w.done && now >= w.t0 + w.i * TAU) {
        this.topple(w.chain[w.i], w, w.t0 + w.i * TAU);
        if (++w.i >= w.chain.length) w.done = true;
      }
      if (w.done && !w.closed && w.end === 'plate') {
        const tHit = w.t0 + w.chain.length * TAU;
        if (now >= tHit) { w.closed = true; this.hitPlate(w); }
      }
    }
    this.waves = this.waves.filter((w) => !w.done || (w.end === 'plate' && !w.closed) || now < w.t0 + w.chain.length * TAU + 2);

    // newest first: every block is limited by the one in front, which has already moved this step
    for (let k = this.active.length - 1; k >= 0; k--) if (this.active[k]) this.tip(this.active[k], dt);
    this.active = this.active.filter((d) => d.st === ST.FALL);

    for (const d of this.moving) this.animate(d, now);
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.state.needsUpdate = true;
      this.dirty = false;
    }
  }

  hitPlate(w) {
    if (!this.plate || this.plate.down) return;
    this.plate.down = true;
    this.cb.onPlate?.(w);
  }

  /** Advance one tipping block. */
  tip(d, dt) {
    if (d.stage === 1) {
      const u = (this.time - d.t) / TAU;
      if (u < 1) {
        const th = d.thc * fallCurve(Math.max(0, u));
        // something else may have tumbled into the way since the chain was planned
        { const box = this.obb(d, th, tmpA); if (this.near(d).some((b) => overlap(box, b.box, EPS))) { d.stage = 2; d.om = 0; return; } }
        d.th = th;
        this.write(d);
        return;
      }
      // contact: most of the speed goes into the next block
      d.stage = 2;
      d.th = d.thc;
      d.om = (d.thc * FALL_END / TAU) * 0.2;
      dt = Math.min(dt, this.time - d.t - TAU);
      this.cb.onKnock?.(d);
    }
    d.om += (GRAVITY * Math.sin(Math.max(d.th, 0.12)) - 1.5 * d.om) * dt;
    let goal = Math.min(FLAT, d.th + Math.min(d.om * dt, 0.16));
    const from = d.th;
    let hit = null;
    // boxes within reach
    const boxes = this.near(d);
    const touching = (th) => {
      const box = this.obb(d, th, tmpA);
      for (const b of boxes) if (overlap(box, b.box, EPS)) return b;
      return null;
    };
    hit = touching(goal);
    if (hit) {
      let lo = from, hi = goal;
      if (touching(from)) { goal = from; } else {
        for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2, t = touching(m); if (t) { hi = m; hit = t; } else lo = m; }
        goal = lo;
      }
      d.support = hit.d ?? hit;
      const m = hit.d;
      if (m && m.st === ST.STAND && !m.wave && !d.quiet && !m.quiet && m.landed) this.sideHit(d, m);
    }
    d.th = goal;
    const v = (goal - from) / Math.max(dt, 1e-4);
    if (hit) d.om = Math.max(0, Math.min(d.om, v));
    if (goal >= FLAT - 1e-4) {
      if (d.om > 2) this.cb.onFlat?.(d);
      d.om = 0; d.support = null;
    }
    d.still = goal - from < 2.5e-4 ? d.still + dt : 0;
    if (d.still > 0.45) { d.st = ST.REST; d.quiet = false; }
    this.write(d);
  }

  near(d) {
    const out = [];
    for (const m of this.live) {
      if (m === d || m.st === ST.GONE || m.st === ST.FREE) continue;
      const dx = m.x - d.x, dz = m.z - d.z;
      if (dx * dx + dz * dz > 15) continue;
      // ignore whatever is clearly behind
      out.push({ d: m, box: this.obb(m, m.th, m.obb) });
    }
    for (const b of this.statics) if (reaches(b, d)) out.push({ box: b });
    if (this.plate) { const p = this.plate; if (Math.hypot(p.x - d.x, p.z - d.z) < 4) out.push({ box: p.obb }); }
    return out;
  }

  /** A falling block brushed a standing one outside the planned chain: that one starts its own wave. */
  sideHit(d, m) {
    const ali = Math.sin(m.yaw) * Math.sin(d.yaw) * d.sign + Math.cos(m.yaw) * Math.cos(d.yaw) * d.sign;
    if (Math.abs(ali) < 0.4) return;
    this.launch(this.trace(m, ali > 0 ? 1 : -1), { side: true, note: 7 });
  }

  // ------------------------------------------------------------------ small animations
  animate(d, now) {
    if (d.st === ST.GONE) {
      const u = (now - d.gone) / 0.3;
      if (u < 0) return;
      if (u >= 1) { this.release(d); return; }
      d.lift = 1.7 * (1 - (1 - u) * (1 - u));
      d.size = 1 - u * u * u;
      d.vis = u * 1.4;
      this.write(d);
      return;
    }
    if (!d.landed || now < d.born + 0.55) {
      const t = now - d.born;
      if (t < 0) { d.size = 0; this.write(d); return; }
      d.size = Math.min(1, 0.7 + t * 5);
      if (t < DROP) { d.lift = 1.5 * (1 - (t / DROP) ** 2); d.vis = 0.1 * (1 - t / DROP); } else {
        if (!d.landed) { d.landed = true; this.cb.onLand?.(d, t - DROP); }
        // two tiny hops, and a rock that dies away
        const b = t - DROP;
        d.lift = b < 0.13 ? 0.2 * 4 * (b / 0.13) * (1 - b / 0.13) : b < 0.21 ? 0.05 * 4 * ((b - 0.13) / 0.08) * (1 - (b - 0.13) / 0.08) : 0;
        d.vis = 0.075 * Math.sin(b * 30) * Math.exp(-b * 9);
      }
      this.write(d);
      return;
    }
    if (d.st === ST.STUCK) {
      const t = now - d.t;
      const beat = t < 1 ? t : (t - 1) % 2.4;
      const amp = t < 1 ? 0.2 * Math.exp(-t * 1.6) : beat < 0.84 ? 0.085 * Math.exp(-beat) : 0;
      d.vis = amp * Math.abs(Math.sin((beat / 0.42) * Math.PI));
      this.write(d);
      return;
    }
    d.vis = 0; d.lift = 0; d.size = 1;
    this.write(d);
    this.moving.delete(d);
  }

  write(d) {
    const th = d.th + d.vis;
    // a negative tilt rocks back on the rear edge
    const b = this.obb(d, Math.abs(th), tmpB, th < 0 ? -d.sign : d.sign);
    const s = d.size ?? 1;
    const e = _m.elements;
    e[0] = b[3] * s; e[1] = b[4] * s; e[2] = b[5] * s; e[3] = 0;
    e[4] = b[6] * s; e[5] = b[7] * s; e[6] = b[8] * s; e[7] = 0;
    e[8] = b[9] * s; e[9] = b[10] * s; e[10] = b[11] * s; e[11] = 0;
    e[12] = b[0]; e[13] = b[1] + d.lift; e[14] = b[2]; e[15] = 1;
    this.mesh.setMatrixAt(d.i, _m);
    const k = Math.min(1, Math.max(0, (d.th - 0.16) / 0.55));
    this.state.setX(d.i, d.st === ST.GONE ? this.state.getX(d.i) : k * k * (3 - 2 * k));
    this.dirty = true;
  }

  /** Deepest overlap between any two neighbouring blocks, for tests. */
  worstOverlap(seg) {
    let worst = 0, pair = null;
    const l = this.live.filter((d) => d.st !== ST.GONE && d.st !== ST.FREE && d.seg === seg && d.size > 0.99 && d.landed);
    for (const d of l) this.obb(d);
    for (let i = 0; i < l.length; i++) {
      for (let j = i + 1; j < l.length; j++) {
        if (Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z) > 4) continue;
        while (overlap(l[i].obb, l[j].obb, worst + 0.002)) { worst += 0.002; pair = [l[i].i, l[j].i]; }
      }
    }
    return { worst, pair, n: l.length };
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
const _n = { th: 0, sign: 1 }, _o = { th: 0, sign: 1 };
/** Could a domino standing at d touch box b while tipping? */
const reaches = (b, d) => Math.hypot(b[0] - d.x, b[2] - d.z) < Math.hypot(b[12], b[14]) + 2.4;
const _m = new THREE.Matrix4();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
