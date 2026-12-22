import * as THREE from 'three';
import { D } from './palette.js';
import { boxObb, rayObb } from './obb.js';

const V = () => new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

/** Goal poses for the rig: { x, y, z, az, el, dist }. az 0 looks from +z; −π/2 from −x. */
export class Shots {
  constructor(camera, dom) { this.camera = camera; this.dom = dom; }
  get tall() { return this.camera.aspect < 0.95; }

  /** Slanted view down on the whole stretch: pad, route, contraption and sleeping doll all in frame. */
  lay(seg, pan = { x: 0, z: 0 }) {
    const w = innerWidth, h = innerHeight, key = `${w}x${h}`;
    if (seg.frameKey !== key) {
      const M = seg.machine, p = seg.route.pad, pts = [[p.x - 2, 0, p.z - 2], [p.x - 2, 0, p.z + 2], [M.x + M.view.x, M.tall ?? 5.5, M.z], [M.x + 7.4, 0.5, M.z - 1], [M.x + M.doll.x + 1, 2.6, M.z + M.doll.z], [M.x + (M.view.right ?? 7), 1, M.z], [seg.x0 + 20, 0, -11.5], [seg.x0 + 14, 0, 8.4], [seg.x0 + 34, 0, 8.4]];
      seg.frame = this.tall
        ? this.fit(pts.map(([x, y, z]) => [x, y, Math.max(-9.6, z)]), -Math.PI / 2, 1.0, { l: 6, r: 6, t: 92, b: 132 })
        : this.fit(pts, -0.12, 0.86, { l: 14, r: 14, t: 20, b: 76 });
      seg.frameKey = key;
    }
    const f = seg.frame;
    return { ...f, x: f.x + pan.x, z: f.z + pan.z };
  }

  /** Closest pose with the given angles that keeps every point inside the screen minus pixel insets. */
  fit(pts, az, el, inset) {
    const w = innerWidth, h = innerHeight, tan = Math.tan((this.camera.fov * Math.PI) / 360), asp = w / h;
    const sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el);
    const rx = ca, rz = -sa, bx = sa * ce, by = se, bz = ca * ce, ux = -sa * se, uy = ce, uz = -ca * se; // right, back, up
    const L = -1 + (2 * inset.l) / w, R = 1 - (2 * inset.r) / w, B = -1 + (2 * inset.b) / h, T = 1 - (2 * inset.t) / h;
    const low = el < 0.5; // near the floor, aim up and down instead of sliding along it
    let x = pts[0][0] + (low ? 4 : 20), y = low ? 2 : 0, z = low ? pts[0][2] : 0, dist = low ? 20 : 60;
    for (let i = 0; i < 40; i++) {
      let l = 9, r = -9, b = 9, t = -9;
      for (const p of pts) {
        const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z, depth = dist - (dx * bx + dy * by + dz * bz);
        const sx = (dx * rx + dz * rz) / (depth * tan * asp), sy = (dx * ux + dy * uy + dz * uz) / (depth * tan);
        l = Math.min(l, sx); r = Math.max(r, sx); b = Math.min(b, sy); t = Math.max(t, sy);
      }
      const k = Math.max((r - l) / (R - L), (t - b) / (T - B));
      dist *= 1 + (k - 1) * 0.7;
      const ox = ((l + r) / 2 - (L + R) / 2) * dist * tan * asp * 0.8, oy = ((b + t) / 2 - (B + T) / 2) * dist * tan * 0.8;
      x += rx * ox; z += rz * ox;
      if (low) y += oy / ce; else { x -= (sa * oy) / se; z -= (ca * oy) / se; }
    }
    return { x, y, z, az, el, dist };
  }

  /**
   * Plan the follow shot for a traced wave. At every third block try a few heights and side-steps and
   * pick the smoothest sequence that keeps the wave front in view (shortest path over those choices).
   */
  plan(w, seg) {
    const n = w.chain.length, steps = Math.ceil((n + 8) / 3) + 1;
    const cam = V(), tgt = V(), dir = V();
    const blocks = seg.solids.filter((s) => !s.stand && s.y1 > 1.2).map((s) => (s.kind === 'disc' ? boxObb(s.x, s.z, s.r + 0.2, s.r + 0.2, 0, 0, s.y1 + 0.2) : boxObb(s.x, s.z, s.hx + 0.25, s.hz + 0.25, s.yaw ?? 0, s.y0 - 0.1, s.y1 + 0.3)));
    const opts = [];
    for (const lift of [0, 0.1, 0.2, 0.32, 0.46]) for (const swing of [0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7]) opts.push({ lift, swing });
    let cost = opts.map((o) => o.lift * 4 + Math.abs(o.swing) * 4);
    const back = [];
    for (let i = 0; i < steps; i++) {
      this.dom.frontAt(w, i * 3, tgt).y += 1.2;
      const here = opts.map((o) => {
        this.place(this.chase(w, i * 3, o), cam);
        const hid = blocks.some((b) => rayObb(b, cam, dir.subVectors(tgt, cam)) <= 1);
        const near = blocks.some((b) => cam.y < b[1] + b[13] + 1.9 && Math.hypot(cam.x - b[0], cam.z - b[2]) < Math.hypot(b[12], b[14]) + 1.4);
        return o.lift * 0.9 + Math.abs(o.swing) * 0.5 + (hid ? 4 : 0) + (near ? 6 : 0);
      });
      const from = [], next = [];
      opts.forEach((o, a) => {
        let best = Infinity, arg = 0;
        opts.forEach((p, b) => { const c = cost[b] + Math.abs(o.lift - p.lift) * 4 + Math.abs(o.swing - p.swing) * 2.5; if (c < best) { best = c; arg = b; } });
        from.push(arg); next.push(best + here[a]);
      });
      back.push(from); cost = next;
    }
    let k = cost.indexOf(Math.min(...cost));
    const path = [];
    for (let i = steps - 1; i >= 0; i--) { path.unshift(opts[k]); k = back[i][k]; }
    // soften the steps between choices
    const soft = (key) => path.map((_, i) => { let s = 0, c = 0; for (let j = -2; j <= 2; j++) { const q = 3 - Math.abs(j); s += q * path[clamp(i + j, 0, steps - 1)][key]; c += q; } return s / c; });
    w.lift = soft('lift'); w.swing = soft('swing');
  }
  planned(w, k) {
    if (!w.lift) return { lift: 0, swing: 0 };
    const f = clamp(k / 3, 0, w.lift.length - 1.001), i = Math.floor(f), u = f - i;
    return { lift: w.lift[i] + (w.lift[i + 1] - w.lift[i]) * u, swing: w.swing[i] + (w.swing[i + 1] - w.swing[i]) * u };
  }

  /** Low shot from behind and to the side of the wave front, k blocks into the chain. */
  chase(w, k, opt = this.planned(w, k)) {
    const { dom } = this, n = w.chain.length, tall = this.tall;
    const p = dom.frontAt(w, k, _p), x = p.x, y = p.y, z = p.z;
    // where the line is heading, averaged over about two seconds so bends turn into slow pans
    let hx = 0, hz = 0, fx = 0, fz = 0;
    for (const [o, c] of [[6, 0.2], [12, 0.4], [19, 0.4]]) {
      const a = dom.frontAt(w, Math.min(n - 1, k + o), _p), ax = a.x, az = a.z, b = dom.frontAt(w, Math.max(0, k - o), _p);
      const len = (Math.min(n - 1, k + o) - Math.max(0, k - o)) * D.S || 1;
      hx += (c * (ax - b.x)) / len; hz += (c * (az - b.z)) / len;
      if (o === 6) { fx = ax - x; fz = az - z; }
    }
    const az = tall ? -0.85 - 0.45 * clamp(hx * 1.2, -1, 1) : -0.98 * clamp(hx * 1.15, -1, 1);
    const L = opt.lift;
    const look = tall ? 0.1 : 0.36; // a tall screen has no width to spare for looking ahead
    return {
      x: x + fx * look, y: y * 0.6 + (tall ? 0.9 : 1.75), z: z + fz * look + hz * 0.4, az: az + opt.swing,
      el: (tall ? 0.42 : 0.33) + L, dist: (tall ? 23 : 14) + L * 5,
    };
  }

  place(p, out) { return out.set(p.x + Math.sin(p.az) * Math.cos(p.el) * p.dist, p.y + Math.sin(p.el) * p.dist, p.z + Math.cos(p.az) * Math.cos(p.el) * p.dist); }

  /** The contraption with the last dominoes on one side and the sleeping doll on the other. */
  machine(M) {
    const v = M.view, key = `${innerWidth}x${innerHeight}`;
    if (M.frameKey !== key) {
      const at = (x, y, z) => [M.x + x, y, M.z + z], d = M.doll;
      const pts = [at(v.left ?? -1.6, 0, 1), at(v.x, M.tall ?? 5, 0), at(d.x + 1.1, 3.4, d.z), at(d.x + 1.1, 0, d.z + 0.8), at(v.right ?? d.x + 1.1, 1, 0)];
      M.frame = this.fit(pts, v.az, v.el, this.tall ? { l: 10, r: 10, t: 112, b: 150 } : { l: innerWidth * 0.14, r: innerWidth * 0.12, t: innerHeight * 0.09, b: innerHeight * 0.13 });
      M.frameKey = key;
    }
    return M.frame;
  }
  doll(o) { const p = o.position; return { x: p.x - 0.8, y: 1.7, z: p.z - 0.2, az: -0.3, el: 0.2, dist: this.tall ? 16 : 12 }; }

  /** Where the chain broke: close enough to see the rocking block, wide enough to lay the missing ones. */
  gap(d, pan) {
    const fx = Math.sin(d.yaw) * d.sign, fz = Math.cos(d.yaw) * d.sign;
    return { x: d.x + fx * 3 + pan.x, y: 0.4, z: d.z - Math.min(9, Math.max(-9, d.z)) * 0.2 + fz * 2 + pan.z, az: this.tall ? -1.25 : -0.2, el: 0.82, dist: this.tall ? 46 : 31 };
  }
}
const _p = V();
