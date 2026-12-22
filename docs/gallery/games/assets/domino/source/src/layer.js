import { D } from './palette.js';
import { ST } from './dominoes.js';
import { rect2, rectDisc, makeObb } from './obb.js';

const { W, T, S } = D;
const TURN = 0.47; // sharpest bend between neighbours, radians
const BEAT = 0.037; // shortest time between two landings
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a) => Math.min(a, Math.max(-a, v));
const DISTS = [S, 0.84, 0.96, 0.78, 1.02, 0.72, 1.1, 0.66, 1.18, 0.6, 1.26, 1.34]; // preferred spacing first; the others step over stair edges

const STEPS = [...DISTS.map((d) => [d, 0.24]), ...DISTS.map((d) => [d, 0.13])]; // [spacing, room before a riser]

/**
 * Turns a dragged finger (or the dashed route) into a legal line of dominoes: even spacing, bends no
 * sharper than TURN, nothing inside an obstacle or another line. Where the direct step is not
 * possible it searches for a way round, or leaves a gap if there is none.
 */
export class Layer {
  constructor(dom) {
    this.dom = dom;
    this.seg = null;
    this.strokes = [];
    this.id = 1;
    this.order = 0;
    this.nextBorn = 0;
    this.tip = null;
    this.changed = false;
  }

  bind(seg) {
    this.seg = seg;
    this.strokes = [];
    this.tip = null;
    this.stroke = null;
  }

  // ------------------------------------------------------------------ is this spot free?
  /**
   * Height a domino would stand at, or null if its feet would straddle an edge. Right in front of a step
   * up it also needs `room`, or it would lean on the step before reaching the next domino.
   */
  support(x, z, yaw, room = 0.13) {
    const c = Math.cos(yaw), s = Math.sin(yaw), g = this.seg;
    const y = g.ground(x, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const lx = a * (W / 2), lz = b * (T / 2 + 0.015);
      if (Math.abs(g.ground(x + lx * c + lz * s, z - lx * s + lz * c) - y) > 0.01) return null;
    }
    // the whole width needs that room, in front and (should the line get knocked from the other end) behind
    const f = T / 2 + room, b = -T / 2 - 0.13;
    for (const lx of [-W / 2, 0, W / 2]) for (const lz of [f, b]) if (g.ground(x + lx * c + lz * s, z - lx * s + lz * c) > y + 0.01) return null;
    return y;
  }

  /**
   * Can a domino stand at (x, z, yaw)? Returns its height or null; `this.why` says what was in the way.
   * opt.tip: domino or node it follows; opt.path: planned nodes not placed yet (last one first).
   */
  check(x, z, yaw, opt = {}) {
    this.why = 'edge';
    if (this.seg.outside(x, z)) return null;
    const y = this.support(x, z, yaw, opt.room);
    if (y == null) return null;
    const { tip, node, join } = opt;
    if (tip && Math.abs(y - tip.y) > 0.5) return null;
    this.why = 'solid';
    for (const s of this.seg.solids) {
      if (s.y1 < y + 0.05 || s.y0 > y + 2.1) continue;
      if (Math.abs(s.x - x) > 8 || Math.abs(s.z - z) > 8) continue;
      if (s.stand) { if (rect2(x, z, yaw, W / 2, T / 2, s.x, s.z, s.yaw, s.hx, s.hz)) { this.why = 'edge'; return null; } continue; } // the side of a higher step
      if (s.kind === 'disc' ? rectDisc(x, z, yaw, W / 2 + 0.08, T / 2 + 0.08, s.x, s.z, s.r) : rect2(x, z, yaw, W / 2 + 0.08, T / 2 + 0.08, s.x, s.z, s.yaw ?? 0, s.hx, s.hz)) return null;
    }
    this.why = 'domino';
    // the few dominoes the tip itself came from may be close; an older part of the line that was just crossed may not
    const ord = tip?.order ?? tip?.ord;
    const behind = (d) => tip && (ord == null || (d.order <= ord && d.order > ord - 4)) && (d.x - tip.x) * Math.sin(tip.h) + (d.z - tip.z) * Math.cos(tip.h) < 0.1 && (d.x - tip.x) ** 2 + (d.z - tip.z) ** 2 < 8.4;
    for (const d of this.dom.live) {
      if (d.st === ST.GONE || d === opt.self || Math.abs(d.x - x) > 3.2 || Math.abs(d.z - z) > 3.2) continue;
      const f = d.sign;
      if (d.st === ST.REST || d.st === ST.FALL) {
        if (d.th > 1.02 && !opt.strict) continue; // done its job: it makes way when something is put here
        const l = (Math.sin(d.th) * 2 + T) / 2;
        if (rect2(x, z, yaw, W / 2, T / 2, d.x + Math.sin(d.yaw) * f * (l - T / 2), d.z + Math.cos(d.yaw) * f * (l - T / 2), d.yaw, W / 2, l)) return null;
      } else if (d === tip || d === join || behind(d)) {
        if (rect2(x, z, yaw, W / 2 + 0.01, T / 2 + 0.02, d.x, d.z, d.yaw, W / 2, T / 2)) return null;
      } else if (rect2(x, z, yaw, W / 2 + 0.03, T / 2 + 0.03, d.x + Math.sin(d.yaw) * f * 0.75, d.z + Math.cos(d.yaw) * f * 0.75, d.yaw, W / 2, 0.98)) return null;
    }
    // nodes of the path being planned
    for (let n = node, k = 0; n; n = n.from, k++) {
      if (Math.abs(n.x - x) > 3 || Math.abs(n.z - z) > 3) continue;
      if (k < 4) { if (rect2(x, z, yaw, W / 2 + 0.01, T / 2 + 0.02, n.x, n.z, n.yaw, W / 2, T / 2)) return null; } else if (rect2(x, z, yaw, W / 2 + 0.03, T / 2 + 0.03, n.x + Math.sin(n.yaw) * 0.75, n.z + Math.cos(n.yaw) * 0.75, n.yaw, W / 2, 0.98)) return null;
    }
    this.why = '';
    return y;
  }

  /** What occupies this point of the floor: the tag of a solid, or null. */
  taken(x, z) {
    const y = this.seg.ground(x, z);
    for (const s of this.seg.solids) {
      if (s.stand || s.y1 < y + 0.05 || s.y0 > y + 2.1) continue;
      if (s.kind === 'disc' ? Math.hypot(s.x - x, s.z - z) < s.r + 0.2 : rect2(x, z, 0, 0.2, 0.2, s.x, s.z, s.yaw ?? 0, s.hx, s.hz)) return s.tag;
    }
    return null;
  }

  // ------------------------------------------------------------------ putting dominoes down
  put(n, stroke = this.stroke) {
    const { dom } = this;
    // spent dominoes lying here hop out of the way
    for (const d of dom.live) {
      if ((d.st !== ST.REST && d.st !== ST.FALL) || d.th <= 1.02 || Math.abs(d.x - n.x) > 3.2 || Math.abs(d.z - n.z) > 3.2) continue;
      if (rect2(n.x, n.z, n.yaw, W / 2 + 0.05, T / 2 + 0.1, d.x + Math.sin(d.yaw) * d.sign * 0.95, d.z + Math.cos(d.yaw) * d.sign * 0.95, d.yaw, W / 2, 1.15)) dom.pop(d, Math.random() * 0.08);
    }
    if (!dom.free.length) dom.releaseSegment(this.seg.index - 1); // the last stretch gives its wood back early
    const now = dom.time;
    this.nextBorn = Math.max(now, this.nextBorn);
    const d = dom.place({ x: n.x, y: n.y, z: n.z, yaw: n.yaw, seg: this.seg.index, order: n.order ?? this.order, stroke: stroke.id, delay: this.nextBorn - now });
    if (!d) { this.full = true; return null; }
    this.nextBorn += stroke.beat ?? BEAT;
    d.h = n.h;
    this.onPut?.(d);
    this.order = (n.order ?? this.order) + 1;
    stroke.list.push(d);
    this.changed = true;
    return d;
  }

  /** Add a node after the current tip, and turn the tip to face halfway into the bend. */
  extend(n) {
    const t = this.tip;
    if (t && t.st === ST.STAND && this.stroke.list.includes(t)) {
      const yaw = t.h + wrap(n.h - t.h) / 2, old = t.yaw, l = this.stroke.list, prev = l[l.indexOf(t) - 1], turned = { x: t.x, y: t.y, z: t.z, yaw };
      // … unless it would no longer fit there, be hit, or hit the next one
      if (Math.abs(wrap(yaw - old)) > 0.01 && this.check(t.x, t.z, yaw, { tip: { ...turned, h: t.h, ord: t.order }, self: t, room: 0.13 }) === t.y
        && this.dom.linked(turned, n) && (!prev || this.dom.linked(prev, turned))) t.yaw = yaw;
    }
    const d = this.put({ ...n, order: t ? t.order + 1 : undefined });
    if (d) this.tip = d;
    return d;
  }

  open(beat) {
    const s = { id: this.id++, list: [], beat };
    this.strokes.push(s);
    this.stroke = s;
    return s;
  }

  // ------------------------------------------------------------------ dragging
  /** Standing domino near a point whose far side is free to continue from. */
  endNear(x, z, r = 2.3) {
    let best = null, bd = r;
    for (const d of this.dom.standing(this.seg.index)) {
      const dist = Math.hypot(d.x - x, d.z - z);
      if (dist >= bd) continue;
      const ahead = this.dom.live.some((o) => o !== d && (o.st === ST.STAND || o.st === ST.STUCK) && Math.hypot(o.x - d.x, o.z - d.z) < D.LINK && (o.x - d.x) * Math.sin(d.h) + (o.z - d.z) * Math.cos(d.h) > 0.4);
      if (ahead) continue;
      bd = dist; best = d;
    }
    return best;
  }

  begin(p) {
    this.full = false;
    this.done = false;
    this.failAt = null;
    this.brush = { x: p.x, z: p.z };
    this.from = { x: p.x, z: p.z };
    this.last = { x: p.x, z: p.z };
    this.dirX = this.dirZ = 0;
    this.onS = null;
    this.tip = this.endNear(p.x, p.z);
    this.open();
  }

  /**
   * The dashed route pulls gently: tracing it roughly still threads the arches and climbs the steps.
   * Only when the drag runs along it, so crossing or leaving it stays easy. `reach` is in world units.
   */
  magnet(p, reach) {
    const dx = p.x - this.last.x, dz = p.z - this.last.z, l = Math.hypot(dx, dz);
    if (l > 0.25) { const k = Math.min(1, l / 1.2); this.dirX += (dx / l - this.dirX) * k; this.dirZ += (dz / l - this.dirZ) * k; this.last = { x: p.x, z: p.z }; }
    const r = this.seg.route;
    // once the line is on the route a shaky hand does not throw it off; joining takes a clearer direction
    const along = this.onS != null ? 0.05 : 0.55;
    let best = null, bd = reach;
    for (const q of r.samples) {
      if (this.onS != null && (q.s < this.onS - 2.5 || q.s > this.onS + 6)) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z) * (q.firm ? 0.7 : 1);
      if (d < bd && Math.abs(Math.sin(q.yaw) * this.dirX + Math.cos(q.yaw) * this.dirZ) > along) { bd = d; best = q; }
    }
    if (!best) { this.onS = null; return p; }
    this.onS = best.s;
    const u = best.firm ? 1 : Math.min(1, Math.max(0, (reach - bd) / (reach * 0.4)));
    return { x: p.x + (best.x - p.x) * u, z: p.z + (best.z - p.z) * u };
  }

  /** The line trails the finger on a short leash, which rounds off corners and hand shake. */
  move(p, leash = 0.9, reach = 1.25) {
    if (!this.stroke || this.done) return;
    p = this.magnet(p, reach);
    const b = this.brush;
    let d = Math.hypot(p.x - b.x, p.z - b.z);
    const n = Math.ceil((d - leash) / 0.3);
    for (let i = 0; i < n && !this.done; i++) {
      d = Math.hypot(p.x - b.x, p.z - b.z);
      const st = Math.min(0.3, d - leash);
      if (st <= 0) break;
      b.x += ((p.x - b.x) / d) * st; b.z += ((p.z - b.z) / d) * st;
      this.follow(b);
    }
  }

  /** Finger lifted: the line catches up with it; a plain tap puts down one domino. */
  end(p, tap = false, reach) {
    if (!this.stroke) return;
    if (tap && !this.tip && !this.stroke.list.length) {
      const { yaw } = this.seg.route.nearest(p.x, p.z);
      for (const o of [0, 0.3, -0.3, 0.6, -0.6]) { // a little to either side when it would stand on an edge
        const x = p.x + Math.sin(yaw) * o, z = p.z + Math.cos(yaw) * o, y = this.check(x, z, yaw);
        if (y != null) { this.put({ x, z, y, yaw, h: yaw }); break; }
      }
    } else if (tap && this.tip) this.reach(p);
    else this.move(p, 0.15, reach);
    if (!tap) this.finish();
    if (!this.stroke.list.length) this.strokes = this.strokes.filter((s) => s !== this.stroke);
    this.stroke = null;
    this.tip = null;
  }

  /** Let go just short of the paddle: the last few dominoes put themselves down. */
  finish() {
    const M = this.seg.machine, t = this.tip;
    if (this.done || !t || Math.hypot(M.x - t.x, M.z - t.z) > 6.5 || t.x > M.x) return;
    const path = this.search(t, { x: M.x - 0.95, z: M.z, link: { plate: M.plate } }, { budget: 700, max: 12 });
    if (path) { for (const n of path) if (!this.extend(n)) return; this.done = true; }
  }

  /** Tap near the end of a line: continue it that far, by one domino at least. */
  reach(p) {
    const n = this.stroke.list.length, t = this.tip;
    this.follow(p);
    if (this.stroke.list.length > n || this.done) return;
    const q = this.step(t, clamp(wrap(Math.atan2(p.x - t.x, p.z - t.z) - t.h), TURN));
    if (q) this.extend(q);
  }

  /** Lay towards point p until the tip is within one spacing of it. */
  follow(p) {
    if (!this.tip && !this.first(p)) return;
    for (let guard = 0; guard < 80 && !this.done; guard++) {
      const t = this.tip, dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
      if (this.dock(p, d)) return;
      if (d < S) return;
      const want = Math.atan2(dx, dz), turn = wrap(want - t.h);
      const n = Math.abs(turn) < 1.35 ? this.step(t, turn, p, d) : null;
      if (n) { if (!this.extend(n)) return; continue; }
      // look for a way round, but not over and over for the same spot
      if (this.failAt && Math.hypot(this.failAt.x - p.x, this.failAt.z - p.z) < 0.45) return;
      const path = this.search(t, { x: p.x, z: p.z, tol: 0.6 }, { budget: 260, max: d * 2.4 + 7 });
      if (path) { for (const q of path) if (!this.extend(q)) return; this.failAt = null; continue; }
      this.failAt = { x: p.x, z: p.z };
      if (d > 3.3) {
        const yaw = want, y = this.check(p.x, p.z, yaw);
        if (y == null) return;
        // look harder once (a hairpin swings wide of its own line, a cornered tip backs out) …
        const wide = this.around(p, d);
        if (wide) { for (const q of wide) if (!this.extend(q)) return; this.failAt = null; continue; }
        // … then give up: carry on from here and leave a gap
        const o = t.order + 2, q = this.put({ x: p.x, z: p.z, y, yaw, h: yaw, order: o });
        if (q) { this.tip = q; this.failAt = null; }
      }
      return;
    }
  }

  /** A longer way to p, if need be from a few dominoes further back; those are taken up again. */
  around(p, d) {
    const { list } = this.stroke;
    for (const [back, budget] of [[0, 1000], [2, 500], [4, 500], [6, 500]]) {
      if (back && (back >= list.length || list[list.length - 1] !== this.tip)) break;
      const t = back ? list[list.length - 1 - back] : this.tip, off = back ? list.slice(-back) : [], was = off.map((o) => o.st);
      if (back && t.st !== ST.STAND) break;
      for (const o of off) o.st = ST.GONE;
      const path = this.search(t, { x: p.x, z: p.z, tol: 0.7 }, { budget, max: d * 3 + 16 });
      off.forEach((o, i) => { o.st = was[i]; });
      if (!path) continue;
      for (const o of off) this.dom.pop(o);
      list.length -= back;
      this.tip = t;
      return path;
    }
    return null;
  }

  /** First domino of a new line: needs a direction, so it waits for the finger to move a little. */
  first(p) {
    const r = this.seg.route, st = r.start;
    const near = Math.hypot(this.from.x - st.x, this.from.z - st.z) < 3.2 || Math.hypot(this.from.x - r.pad.x, this.from.z - r.pad.z) < 2.6;
    let n = null;
    if (near && this.check(st.x, st.z, st.yaw) != null) n = { x: st.x, z: st.z, y: 0, yaw: st.yaw, h: st.yaw };
    else {
      const dx = p.x - this.from.x, dz = p.z - this.from.z;
      if (Math.hypot(dx, dz) < 0.3) return false;
      const yaw = Math.atan2(dx, dz);
      for (const q of [this.from, p]) { const y = this.check(q.x, q.z, yaw); if (y != null) { n = { x: q.x, z: q.z, y, yaw, h: yaw }; break; } }
      if (!n) { this.from = { x: p.x, z: p.z }; return false; }
    }
    this.tip = this.put(n);
    return !!this.tip;
  }

  /** One legal step from t, as close to the wanted turn as possible. */
  step(t, turn, p, d) {
    const base = clamp(turn, TURN);
    for (const off of [0, 0.12, -0.12, 0.24, -0.24, 0.4, -0.4, 0.6, -0.6, 0.85, -0.85]) {
      const a = base + off;
      if (Math.abs(a) > TURN + 1e-6) continue;
      const h = t.h + a, yaw = h + a * 0.5 * (Math.abs(turn) > 0.3 ? 1 : 0.6);
      for (const [s, room] of STEPS) {
        const x = t.x + Math.sin(h) * s, z = t.z + Math.cos(h) * s;
        if (p && Math.hypot(p.x - x, p.z - z) > d - 0.1) continue;
        const y = this.check(x, z, yaw, { tip: t, room });
        if (y != null && this.dom.linked(t, { x, z, y, yaw })) return { x, z, y, h: wrap(h), yaw };
        if (y == null && this.why !== 'edge') break;
      }
    }
    return null;
  }

  /** Near the paddle, or near the start of another line: finish the job neatly. */
  dock(p, d) {
    const M = this.seg.machine, t = this.tip;
    if (d > 4 || (this.dockTry && Math.hypot(this.dockTry.x - p.x, this.dockTry.z - p.z) < 0.4 && this.dockTry.t === t)) return false;
    const tryLink = (link, x, z) => {
      const q = this.search(t, { x, z, link }, { budget: 300, max: 9 });
      this.dockTry = { x: p.x, z: p.z, t };
      if (!q) return false;
      for (const n of q) if (!this.extend(n)) return false;
      this.done = true;
      return true;
    };
    if (Math.hypot(p.x - (M.x - 0.7), p.z - M.z) < 2.2 && p.x < M.x + 1) { if (tryLink({ plate: M.plate }, M.x - 0.95, M.z)) return true; }
    for (const e of this.dom.standing(this.seg.index)) {
      if (e === t || e.st === ST.STUCK || this.stroke.list.includes(e) || Math.hypot(e.x - p.x, e.z - p.z) > 1.9) continue;
      if (!this.isStart(e) || !this.ahead(t, e)) continue;
      if (tryLink({ domino: e }, e.x - Math.sin(e.h) * S, e.z - Math.cos(e.h) * S)) return true;
    }
    return false;
  }
  /** Nothing stands right behind e. */
  isStart(e) {
    return !this.dom.live.some((o) => o !== e && (o.st === ST.STAND || o.st === ST.STUCK) && Math.hypot(o.x - e.x, o.z - e.z) < 1.35 && (o.x - e.x) * Math.sin(e.h) + (o.z - e.z) * Math.cos(e.h) < -0.3);
  }
  ahead(t, e) {
    // not the line we are laying ourselves, traced back through its neighbours
    return e.stroke !== t.stroke || Math.hypot(e.x - t.x, e.z - t.z) > 1.4;
  }

  // ------------------------------------------------------------------ path search
  /**
   * A* over domino poses (place and heading). goal: { x, z, tol, yaw? } or { x, z, link }, where link is
   * the paddle or the standing domino the last one has to knock. Returns the new nodes or null.
   */
  search(t, goal, { budget = 600, max = 60 } = {}) {
    const key = (n) => `${Math.round(n.x / 0.45)},${Math.round(n.z / 0.45)},${Math.round(wrap(n.h) / 0.24)}`;
    const est = (x, z) => Math.hypot(goal.x - x, goal.z - z) * 1.25;
    // t is a domino on the floor, or the last node of a path that is still being planned
    const planned = t.st == null;
    const ord = t.order ?? t.ord;
    const root = { x: t.x, z: t.z, y: t.y, h: t.h, yaw: t.yaw, g: 0, ord, from: planned ? t.from : null, root: true };
    const open = new Heap();
    open.push(est(t.x, t.z), root);
    const seen = new Set([key(root)]);
    const join = goal.link?.domino;
    while (open.size && budget-- > 0) {
      const n = open.pop();
      if (!n.root && this.arrived(n, goal)) { const out = []; for (let k = n; !k.root; k = k.from) out.unshift(k); return out; }
      if (n.g > max) continue;
      const tip = n.root ? t : n, node = n.root && !planned ? null : n;
      const add = (m, h, yaw, cost) => {
        if (!this.dom.linked(n, { ...m, yaw })) return;
        const q = { ...m, h: wrap(h), yaw, ord, from: n, g: n.g + Math.hypot(m.x - n.x, m.z - n.z) + cost }, k = key(q);
        if (seen.has(k)) return;
        seen.add(k);
        open.push(q.g + est(q.x, q.z), q);
      };
      for (const a of [0, 0.22, -0.22, TURN, -TURN]) {
        const h = n.h + a, yaw = h + a * 0.5, sh = Math.sin(h), ch = Math.cos(h);
        let m = null, hop = false;
        for (const [s, room] of STEPS) {
          const x = n.x + sh * s, z = n.z + ch * s, y = this.check(x, z, yaw, { tip, node, join, room });
          if (y != null) { m = { x, z, y }; break; }
          if (this.why === 'domino') { hop = true; break; }
          if (this.why !== 'edge') break;
        }
        // closing in on another line: one shorter step may still fit in front of it
        if (!m && hop && Math.abs(a) < 0.3) for (const s of [0.76, 0.68, 0.6]) { const x = n.x + sh * s, z = n.z + ch * s, y = this.check(x, z, yaw, { tip, node, join }); if (y != null) { m = { x, z, y }; hop = a === 0; break; } }
        // straight over another line, where the blocks in between will be down and gone by then
        if (hop && a === 0) for (const s of [1.42, 1.5, 1.58, 1.66]) { const x = n.x + sh * s, z = n.z + ch * s, y = this.check(x, z, h, { tip, node, join }); if (y != null && y === n.y) { add({ x, z, y, hop: true }, h, h, 2.5); break; } }
        if (m) add(m, h, yaw, Math.abs(a) * 0.5);
      }
    }
    return null;
  }

  arrived(n, g) {
    if (g.link?.plate) {
      const p = g.link.plate, dx = (p.x - n.x) * p.fx + (p.z - n.z) * p.fz;
      return dx > 0.5 && dx < 1.4 && Math.abs(n.z - p.z) < 0.5 && Math.sin(n.h) * p.fx + Math.cos(n.h) * p.fz > 0.86;
    }
    if (g.link?.domino) {
      const e = g.link.domino, dx = e.x - n.x, dz = e.z - n.z, d = Math.hypot(dx, dz);
      if (d < 0.5 || d > 1.45) return false;
      const f = (dx * Math.sin(n.h) + dz * Math.cos(n.h)) / d, al = Math.sin(n.h) * Math.sin(e.h) + Math.cos(n.h) * Math.cos(e.h);
      if (f < 0.9 || al < 0.7) return false;
      const thc = this.dom.contact(Object.assign(_probe, { x: n.x, y: n.y, z: n.z, yaw: n.yaw }), 1, this.dom.obb(e, 0, _box));
      return thc != null && thc < 0.95;
    }
    return Math.hypot(n.x - g.x, n.z - g.z) < (g.tol ?? 0.6) && (g.yaw == null || Math.abs(wrap(n.h - g.yaw)) < 0.45);
  }

  // ------------------------------------------------------------------ "lay it for me"
  /** Walk the dashed route from arc length s, detouring where something is in the way. */
  alongRoute(start, s) {
    const r = this.seg.route, nodes = [];
    let last = start;
    const node = (p, y) => ({ x: p.x, z: p.z, y, h: p.yaw, yaw: p.yaw, ord: start.order ?? start.ord, from: last.st == null ? last : null });
    for (let guard = 0; guard < 400; guard++) {
      const left = r.length - s;
      if (left < 1.38) return nodes;
      let next = null;
      for (const [ds, room] of STEPS) {
        const p = r.at(s + ds), y = this.check(p.x, p.z, p.yaw, { tip: last, node: last.st == null ? last : null, room });
        if (y != null && this.dom.linked(last, { ...p, y })) { next = node(p, y); s += ds; break; }
      }
      if (next) { nodes.push(next); last = next; continue; }
      const back = this.rejoin(last, s + 1.5);
      if (!back) return null;
      for (const q of back.path) { nodes.push(q); last = q; }
      if (back.docked) return nodes;
      s = back.s;
    }
    return null;
  }

  /** Path from a pose back onto the route somewhere after arc length s (or straight to the paddle). */
  rejoin(t, s, far = false) {
    const r = this.seg.route, M = this.seg.machine;
    for (const k of [1.5, 3, 4.5, 6, 8, 10.5, 13, 16, 20, 25]) {
      if (s + k > r.length - 1.4) break;
      const p = r.at(s + k);
      if (this.check(p.x, p.z, p.yaw, { tip: { ...p, h: p.yaw, y: this.seg.ground(p.x, p.z) } }) == null) continue;
      const path = this.search(t, { x: p.x, z: p.z, tol: 0.5, yaw: p.yaw }, { budget: 700, max: 40 });
      if (path) return { path, s: r.nearest(path[path.length - 1].x, path[path.length - 1].z, s).s };
    }
    const home = (budget) => { const path = this.search(t, { x: M.x - 0.95, z: M.z, link: { plate: M.plate } }, { budget, max: 110 }); return path && { path, docked: true }; };
    if (!far) return home(3500);
    // a line that wandered off along the edge of the floor: straight to the paddle, or to the last part of the route
    const straight = home(3000);
    if (straight) return straight;
    for (const left of [5, 12, 23]) {
      const p = r.at(r.length - left);
      if (this.check(p.x, p.z, p.yaw, { tip: { ...p, h: p.yaw, y: this.seg.ground(p.x, p.z) } }) == null) continue;
      const path = this.search(t, { x: p.x, z: p.z, tol: 0.5, yaw: p.yaw }, { budget: 1500, max: 120 });
      if (path) return { path, s: r.nearest(path[path.length - 1].x, path[path.length - 1].z, r.length - left - 1.5).s };
    }
    return null;
  }

  /**
   * Fill everything that is missing between `tip` (or the pad) and the paddle. Returns true when a
   * complete line was laid. far: take the trouble to look for long ways round.
   */
  auto(tip, far = false) {
    const r = this.seg.route;
    this.full = false;
    let nodes = null, start = tip;
    if (!tip) {
      const st = r.start;
      if (this.check(st.x, st.z, st.yaw) == null) return false;
      const first = { x: st.x, z: st.z, y: 0, h: st.yaw, yaw: st.yaw, from: null, root: true };
      nodes = this.alongRoute(first, 0);
      if (!nodes) return false;
      nodes.unshift(first);
    } else {
      const near = r.nearest(tip.x, tip.z);
      if (near.dist < 0.35 && Math.abs(wrap(near.yaw - tip.h)) < 0.35) nodes = this.alongRoute(tip, near.s);
      if (!nodes) {
        const back = this.rejoin(tip, near.s, far);
        if (!back) return false;
        nodes = back.path;
        if (!back.docked) { const rest = this.alongRoute(nodes[nodes.length - 1], back.s); if (!rest) return false; nodes = nodes.concat(rest); }
      }
    }
    this.commit(nodes, start);
    return !this.full;
  }

  /** Join `tip` to the start of another standing line. */
  bridge(tip, e) {
    const path = this.search(tip, { x: e.x - Math.sin(e.h) * S, z: e.z - Math.cos(e.h) * S, link: { domino: e } }, { budget: 2500, max: 70 });
    if (!path) return false;
    this.commit(path, tip);
    return !this.full;
  }

  commit(nodes, tip) {
    const s = this.open(0.046);
    let order = tip ? tip.order + 1 : this.order;
    for (const n of nodes) if (!this.put({ ...n, order: order++ }, s)) break;
    this.stroke = null;
    this.tip = null;
  }

  /** Take back the last stroke that still has standing dominoes. */
  undo() {
    while (this.strokes.length) {
      const s = this.strokes.pop();
      const l = s.list.filter((d) => d.st === ST.STAND && d.stroke === s.id);
      if (!l.length) continue;
      const step = Math.min(0.018, 0.6 / l.length);
      l.reverse().forEach((d, i) => this.dom.pop(d, i * step));
      this.order = l[l.length - 1].order;
      this.nextBorn = 0;
      this.changed = true;
      return l.length;
    }
    return 0;
  }
}
const _probe = { x: 0, y: 0, z: 0, yaw: 0, sign: 1, th: 0 };
const _box = makeObb();

/** Binary min-heap of [priority, value]. */
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(p, v) {
    const a = this.a; let i = a.length;
    a.push([p, v]);
    while (i) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; }
  }
  pop() {
    const a = this.a, top = a[0][1], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let m = i; const l = 2 * i + 1, r = l + 1;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}
