import * as THREE from 'three';
import { shared, GLSL_SEEN } from '../fx/light.js';
import { BEAN_RGB } from '../palette.js';
import { sdf } from './collide.js';

export const CAP = 2700; // beans one room can hold
export const BEAN_R = 0.108; // a 22nd of the robot's width across: beads, not balls

// life of a bean
export const REST = 0, TUG = 1, SWIRL = 2, FLY = 3, CARRY = 4, GONE = 5;

const CELL = 1;
const SLIP = 2.2; // pulled for this long and still caught behind something: let it slip through
const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

/**
 * One room's beans: a single instanced quad whose shader draws a bead when the bean rests and
 * stretches it into a thread of light along `stretch` when it is being pulled.
 *
 * Every bean has an id (index into the CPU arrays) and a slot (index into the GPU buffers).
 * Beans that move live in slots [0, active), resting ones behind them, eaten ones are dropped off
 * the end, so each frame only the front of the buffers is simulated and uploaded.
 */
export class BeanField {
  constructor(seen) {
    const n = CAP;
    for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 't', 'a', 'b', 'c', 'size', 'seed', 'lx', 'lz', 'ly', 'shade']) this[k] = new Float32Array(n);
    this.state = new Uint8Array(n);
    this.color = new Uint8Array(n);
    this.owner = new Uint8Array(n);
    this.slotOf = new Int16Array(n);
    this.idAt = new Int16Array(n);
    this.next = new Int16Array(n);
    this.prev = new Int16Array(n);
    this.cellOf = new Int32Array(n);

    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (k, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    };
    this.aPos = attr('iPos', 4); // xyz, radius
    this.aStr = attr('iStr', 4); // stretch vector, glow
    this.aCol = attr('iCol', 4); // rgb, phase
    g.instanceCount = 0;
    this.uPing = { value: new THREE.Vector4(0, 0, -1, 0) }; // x, z, wave radius, strength
    this.uGain = { value: 1 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uRes: shared.uRes, ...seen, uPing: this.uPing, uGain: this.uGain },
      alphaToCoverage: true,
      vertexShader: /* glsl */ `
        attribute vec4 iPos, iStr, iCol;
        uniform float uTime, uGain;
        uniform vec2 uRes;
        uniform vec4 uPing;
        ${GLSL_SEEN}
        varying vec2 vQ;
        varying vec3 vCol;
        varying float vLen, vGlow, vAA, vWhite;
        void main() {
          vec3 head = (viewMatrix * vec4(iPos.xyz, 1.0)).xyz;
          vec3 tail = (viewMatrix * vec4(iPos.xyz - iStr.xyz, 1.0)).xyz;
          vec2 d = head.xy - tail.xy;
          float L = length(d);
          vec2 t = L > 1e-4 ? d / L : vec2(1.0, 0.0);
          vec2 n = vec2(-t.y, t.x);
          float r = iPos.w;
          float ppu = projectionMatrix[1][1] * 0.5 * uRes.y / max(-head.z, 0.1);
          float rr = max(r, 1.1 / ppu); // at least about two pixels across, so far beans do not sparkle
          float pad = rr + 1.0 / ppu;
          vec2 q = vec2(position.x < 0.0 ? -L - pad : pad, position.y * pad);
          vec3 p = position.x < 0.0 ? tail : head;
          p.xy += t * (position.x < 0.0 ? -pad : pad) + n * q.y;
          vQ = q / rr;
          vLen = L / rr;
          vAA = 1.0 / (ppu * rr);
          float seen = seenAt(iPos.xz);
          float tw = 0.86 + 0.14 * sin(uTime * (1.3 + iCol.a * 1.7) + iCol.a * 40.0);
          float ping = 0.0;
          if (uPing.w > 0.0) { float w = distance(iPos.xz, uPing.xy) - uPing.z; ping = uPing.w * exp(-w * w * 0.35); }
          vGlow = uGain * 1.14 * (0.12 + 0.88 * seen) * tw * (1.0 + 0.4 * iStr.w) * (1.0 + 1.7 * ping);
          vWhite = iStr.w;
          vCol = iCol.rgb;
          gl_Position = projectionMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ;
        varying vec3 vCol;
        varying float vLen, vGlow, vAA, vWhite;
        void main() {
          // a bead at the origin and, when it is pulled, a tapering thread back to (-len, 0)
          float d = length(vQ);
          float bead = 1.0 - smoothstep(1.0 - vAA * 1.2, 1.0 + vAA * 1.2, d);
          float th = 0.0, k = 0.0;
          if (vLen > 0.05) {
            k = clamp(-vQ.x / vLen, 0.0, 1.0);
            float w = mix(0.5, 0.1, sqrt(k));
            float aa = max(vAA, 0.08);
            th = (1.0 - smoothstep(w - aa, w + aa, abs(vQ.y))) * step(-vLen, vQ.x) * step(vQ.x, 0.0);
          }
          float a = max(bead, th);
          if (a < 0.02) discard;
          float nz = sqrt(max(0.0, 1.0 - d * d));
          // a lit glass bead: deeper colour at the rim, bright heart, one small highlight
          vec3 deep = vCol * vCol * 0.75 + vCol * 0.12;
          vec3 c = mix(deep, vCol * 1.15, smoothstep(0.1, 0.95, nz));
          float spec = smoothstep(0.42, 0.12, length(vQ - vec2(-0.28, 0.34)));
          c += (vCol * 0.5 + 0.35) * spec * 0.55 * step(vLen, 0.6);
          c = mix(c, vCol * (0.72 - 0.5 * k), th * (1.0 - bead)); // dimmer than the bead, so a stream keeps its grain
          gl_FragColor = vec4(c * vGlow, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.clear(0, 0, 1, 1);
  }

  /** Forget everything and cover the rectangle x0, z0, w, d. */
  clear(x0, z0, w, d) {
    this.x0 = x0; this.z0 = z0; this.w = w; this.d = d;
    this.nx = Math.max(1, Math.ceil(w / CELL)); this.nz = Math.max(1, Math.ceil(d / CELL));
    if (!this.head || this.head.length < this.nx * this.nz) this.head = new Int16Array(this.nx * this.nz);
    this.head.fill(-1);
    this.ids = 0; // ids handed out
    this.count = 0; // alive
    this.active = 0;
    this.carried = 0; // beans still to come, counted in the room's total
    this.dirtyAll = true;
    this.dirty = [];
    this.free = [];
    this.mesh.geometry.instanceCount = 0;
    this.uPing.value.w = 0;
  }

  // ------------------------------------------------------------ bookkeeping
  cell(x, z) {
    const i = Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / CELL)));
    const j = Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.z0) / CELL)));
    return j * this.nx + i;
  }

  link(id) {
    const c = this.cell(this.x[id], this.z[id]);
    this.cellOf[id] = c;
    this.prev[id] = -1;
    this.next[id] = this.head[c];
    if (this.head[c] >= 0) this.prev[this.head[c]] = id;
    this.head[c] = id;
  }

  unlink(id) {
    const p = this.prev[id], n = this.next[id];
    if (p >= 0) this.next[p] = n; else this.head[this.cellOf[id]] = n;
    if (n >= 0) this.prev[n] = p;
  }

  swap(s, t) {
    if (s === t) return;
    const a = this.idAt[s], b = this.idAt[t];
    for (const at of [this.aPos, this.aStr, this.aCol]) {
      const d = at.array;
      for (let k = 0; k < 4; k++) { const v = d[s * 4 + k]; d[s * 4 + k] = d[t * 4 + k]; d[t * 4 + k] = v; }
    }
    this.idAt[s] = b; this.idAt[t] = a;
    this.slotOf[b] = s; this.slotOf[a] = t;
    this.dirty.push(s, t);
  }

  /** Add a bean; state REST puts it on the floor grid, FLY / CARRY make it active. */
  add(x, y, z, color, { state = REST, size = BEAN_R, seed = Math.random(), shade = 1 } = {}) {
    const id = this.free.length ? this.free.pop() : this.ids < CAP ? this.ids++ : -1;
    if (id < 0) return -1;
    this.x[id] = x; this.y[id] = y; this.z[id] = z;
    this.vx[id] = this.vy[id] = this.vz[id] = 0;
    this.t[id] = 0; this.size[id] = size; this.seed[id] = seed; this.color[id] = color;
    this.state[id] = REST;
    const s = this.count++;
    this.slotOf[id] = s; this.idAt[s] = id;
    const c = BEAN_RGB[color], o = s * 4;
    this.aCol.array.set([c[0] * shade, c[1] * shade, c[2] * shade, seed], o);
    this.shade[id] = shade;
    this.aPos.array.set([x, y, z, size], o);
    this.aStr.array.set([0, 0, 0, 0], o);
    this.dirty.push(s);
    this.link(id);
    if (state !== REST) this.wake(id, state);
    return id;
  }

  wake(id, state) {
    this.unlink(id);
    this.swap(this.slotOf[id], this.active++);
    this.state[id] = state;
    this.t[id] = 0;
    if (this.shade[id] < 1) { // out of the shadow of the heap: full colour again
      this.shade[id] = 1;
      this.aCol.array.set(BEAN_RGB[this.color[id]], this.slotOf[id] * 4);
    }
  }

  settle(id) {
    this.vx[id] = this.vy[id] = this.vz[id] = 0;
    this.write(id, 0, 0, 0, 0);
    this.swap(this.slotOf[id], --this.active);
    this.dirty.push(this.slotOf[id]);
    this.state[id] = REST;
    this.link(id);
  }

  remove(id) {
    this.swap(this.slotOf[id], --this.active);
    this.swap(this.slotOf[id], --this.count);
    this.state[id] = GONE;
    this.free.push(id);
  }

  write(id, sx, sy, sz, glow, size = this.size[id]) {
    const o = this.slotOf[id] * 4;
    const p = this.aPos.array, s = this.aStr.array;
    p[o] = this.x[id]; p[o + 1] = this.y[id]; p[o + 2] = this.z[id]; p[o + 3] = size;
    s[o] = sx; s[o + 1] = sy; s[o + 2] = sz; s[o + 3] = glow;
  }

  /** Push changed slots to the GPU; call once per rendered frame. */
  upload() {
    // at most two pieces per buffer: the moving front, and one stretch that covers every other change.
    // A call per bean would be hundreds of tiny uploads in a busy frame, which drivers hate.
    const n = this.active;
    let lo = this.count, hi = 0, low = this.count; // changed slots behind the front; lowest of all
    for (const s of this.dirty) { if (s >= this.count) continue; low = Math.min(low, s); if (s >= n) { lo = Math.min(lo, s); hi = Math.max(hi, s + 1); } }
    if (this.dirtyAll) { lo = low = 0; hi = this.count; }
    for (const at of [this.aPos, this.aStr, this.aCol]) {
      at.clearUpdateRanges();
      // colours only travel when slots change hands
      const front = at === this.aCol ? (low < n ? n : 0) : n;
      if (front && lo < hi && lo - front < 256) at.addUpdateRange(0, Math.max(front, hi) * 4);
      else { if (front) at.addUpdateRange(0, front * 4); if (lo < hi) at.addUpdateRange(lo * 4, (hi - lo) * 4); }
      if (at.updateRanges.length) at.needsUpdate = true;
    }
    this.dirtyAll = false;
    this.dirty.length = 0;
    this.mesh.geometry.instanceCount = this.count;
  }

  // ------------------------------------------------------------ simulation
  /**
   * @param {object[]} suckers  robots: { x, z, vx, vz, heading, R, reach, power, mouth, on(id, color) }
   * @param {object[]} obstacles
   */
  update(dt, suckers, obstacles) {
    for (let si = 0; si < suckers.length; si++) this.grab(suckers[si], si);
    const n = { nx: 0, nz: 0 };
    if (this.active) { // a thousand beans can be under way: only hold them against what could touch them
      obstacles = obstacles.filter((o) => !o.leg && !o.soft);
      for (const k of suckers) { const R = k.reach * 1.2 + k.ahead + 0.5; k.close = obstacles.filter((o) => o.wall || sdf(o, k.x, k.z) < R); }
    }
    for (let s = this.active - 1; s >= 0; s--) {
      const id = this.idAt[s];
      switch (this.state[id]) {
        case TUG: this.tug(id, dt, suckers[this.owner[id]], obstacles, n); break;
        case SWIRL: this.swirl(id, dt, suckers[this.owner[id]]); break;
        case FLY: this.fly(id, dt, obstacles, n); break;
        default: break;
      }
    }
  }

  /** Wake resting beans inside a robot's reach. */
  grab(k, si) {
    if (k.power <= 0.01) return;
    const f = k.heading, fx = Math.sin(f), fz = Math.cos(f);
    const vx = k.x + fx * k.ahead, vz = k.z + fz * k.ahead;
    const R = k.reach * k.power;
    const i0 = Math.max(0, Math.floor((vx - R - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.floor((vx + R - this.x0) / CELL));
    const j0 = Math.max(0, Math.floor((vz - R - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.floor((vz + R - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let id = this.head[j * this.nx + i];
      while (id >= 0) {
        const nx = this.next[id];
        const dx = this.x[id] - vx, dz = this.z[id] - vz;
        const d = Math.hypot(dx, dz);
        if (d < R) {
          const c = d > 1e-4 ? (dx * fx + dz * fz) / d : 1;
          if (d < R * (0.66 + 0.34 * c)) { this.wake(id, TUG); this.owner[id] = si; }
        }
        id = nx;
      }
    }
  }

  /**
   * Phase 1. The bean sticks to the floor while a thread grows out of it toward the robot, then it
   * breaks loose and is carried by a flow field: inward, faster the closer, and bent toward one
   * curved arm, so a whole pile leaves as a single river instead of a shrinking ring.
   */
  tug(id, dt, k, obstacles, n) {
    const f = k.heading, fx = Math.sin(f), fz = Math.cos(f);
    const cx = k.x + fx * k.ahead, cz = k.z + fz * k.ahead;
    let dx = cx - this.x[id], dz = cz - this.z[id];
    const r = Math.hypot(dx, dz) + 1e-5;
    dx /= r; dz /= r;
    const R = k.reach * Math.max(k.power, 0.2);
    const front = -(dx * fx + dz * fz);
    const lim = R * (0.7 + 0.36 * front);
    const near = Math.max(0, 1 - r / R);
    const sd = this.seed[id];
    const t = (this.t[id] += dt);
    k.load++;

    const free = t > SLIP;
    if (r > lim * 1.12 && !free) { // the robot went away: slide to a stop where it is
      const e = Math.exp(-dt * 7);
      this.vx[id] *= e; this.vz[id] *= e;
      const sp = Math.hypot(this.vx[id], this.vz[id]);
      this.move(id, dt, obstacles, n, k);
      this.y[id] += (BEAN_R - this.y[id]) * Math.min(1, dt * 9);
      if (sp < 0.35 && this.y[id] < BEAN_R + 0.03) { this.y[id] = BEAN_R; this.settle(id); return; }
      this.write(id, this.vx[id] * 0.05, 0, this.vz[id] * 0.05, 0.1);
      return;
    }

    const hold = (0.1 + 0.22 * sd) * (1 - near * 0.8);
    if (t < hold) { // still stuck: a thread of light is drawn out of it toward the robot
      const u = t / hold;
      const len = u * u * (0.5 + 0.9 * (1 - near) * (0.4 + sd));
      const creep = dt * 1.2 * u;
      this.x[id] += dx * creep; this.z[id] += dz * creep;
      this.vx[id] = dx * 1.5; this.vz[id] = dz * 1.5;
      this.write(id, -dx * len, -0.12 * len, -dz * len, 0.5 * u); // negative: the thread runs ahead
      return;
    }

    // angle around the eddy, measured from straight ahead, and the arm everything is herded onto
    const phi = Math.atan2(-dx * fz + dz * fx, front); // + to the robot's left
    const arm = k.spin * (3.6 * Math.pow(near, 1.35) - 0.25);
    const off = wrap(arm - phi);
    const inward = (2.6 + 9.5 * near + (free ? 6 : 0)) * (0.85 + 0.3 * sd);
    const herd = Math.sin(off * 0.5) * 2 * (3.2 + 6.5 * near) * Math.min(r, 2.4) * (0.75 + 0.5 * sd);
    const turn = k.spin * (0.6 + 8.5 * near * near) + herd;
    // tangent for growing phi: the left of the outward direction
    const tx = -dz, tz = dx;
    const carry = 0.3 + 0.7 * Math.min(1, near * 2.0);
    const ux = dx * inward + tx * turn + k.vx * carry;
    const uz = dz * inward + tz * turn + k.vz * carry;
    const grip = 1 - Math.exp(-dt * (4.5 + 13 * near));
    this.vx[id] += (ux - this.vx[id]) * grip;
    this.vz[id] += (uz - this.vz[id]) * grip;
    this.move(id, dt, k.close, n, k);
    const wob = Math.sin(t * (9 + sd * 6) + sd * 40);
    const lift = BEAN_R + near * (0.35 + 0.35 * sd) + near * wob * 0.14;
    this.y[id] += (lift - this.y[id]) * Math.min(1, dt * 8);

    const rvx = this.vx[id] - k.vx * 0.35, rvz = this.vz[id] - k.vz * 0.35;
    const sp = Math.hypot(rvx, rvz) + 1e-5;
    const len = Math.min(1.5, 0.15 + sp * 0.1) * (1 - 0.42 * near); // long threads outside, short ones in the crush at the mouth
    this.write(id, rvx / sp * len, 0, rvz / sp * len, 0.35 + near * 0.5);

    if (r < k.eddy && k.gate > 0) {
      k.gate--;
      this.state[id] = SWIRL;
      this.t[id] = 0;
      this.a[id] = phi; // entry angle
      this.b[id] = 0.42 + 0.22 * sd; // seconds in the eddy
      this.c[id] = r;
      this.ly[id] = this.y[id];
      this.lx[id] = this.x[id]; this.lz[id] = this.z[id];
    }
  }

  move(id, dt, obstacles, n, k) {
    let x = this.x[id] + this.vx[id] * dt, z = this.z[id] + this.vz[id] * dt;
    const free = this.state[id] === TUG && this.t[id] > SLIP;
    for (const o of obstacles) {
      if (o.leg || o.soft || (free && !o.wall)) continue;
      const d = sdf(o, x, z, n);
      if (d < BEAN_R) { x += n.nx * (BEAN_R - d); z += n.nz * (BEAN_R - d); }
    }
    if (k) { // slide around the robot's rim toward its front
      const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz) + 1e-5, m = k.R + 0.1;
      if (d < m) { x = k.x + dx / d * m; z = k.z + dz / d * m; }
    }
    // whatever pushed it, a bean never leaves its room through a wall
    const b = BEAN_R + 0.02;
    this.x[id] = Math.min(this.x0 + this.w - b, Math.max(this.x0 + b, x));
    this.z[id] = Math.min(this.z0 + this.d - b, Math.max(this.z0 + b, z));
  }

  /**
   * Phases 2 and 3, in the robot's own frame: around a tilted funnel in front of the intake, tighter
   * and faster each turn, then straight into the mouth.
   */
  swirl(id, dt, k) {
    const T = this.b[id];
    const t = (this.t[id] += dt);
    const u = t / T;
    const f = k.heading, fx = Math.sin(f), fz = Math.cos(f);
    if (u >= 1) { const c = this.color[id]; this.remove(id); k.eat(c); return; }
    const sd = this.seed[id];
    const ang = this.a[id] + k.spin * TAU * (1.25 + 0.5 * sd) * Math.pow(u, 1.2);
    const w = Math.max(0, 1 - u * 1.12);
    const rho = this.c[id] * Math.pow(w, 0.8) * (1 - 0.25 * Math.sin(u * Math.PI));
    const go = u < 0.5 ? 0 : (u - 0.5) * 2;
    const g2 = go * go;
    const fwd = k.ahead + (k.mouth - k.ahead) * g2 + Math.cos(ang) * rho * 0.92;
    const left = Math.sin(ang) * rho;
    const hy = this.ly[id] + (0.34 - this.ly[id]) * Math.min(1, u * 1.6) + (0.28 * Math.cos(ang) + 0.3) * rho * Math.min(1, u * 3);
    const y = hy * (1 - g2) + 0.22 * g2;
    // robot frame → world: forward (fx, fz), left (fz, -fx)
    // nose against a wall, the eddy is squeezed flat instead of spinning outside the room
    const x = Math.min(this.x0 + this.w - BEAN_R, Math.max(this.x0 + BEAN_R, k.x + fx * fwd + fz * left));
    const z = k.z + fz * fwd - fx * left;
    let sx = (x - this.lx[id]) / dt - k.vx * 0.8, sy = (y - this.y[id]) / dt, sz = (z - this.lz[id]) / dt - k.vz * 0.8;
    const sp = Math.hypot(sx, sy, sz) + 1e-5, len = Math.min(1.15, sp * 0.058, 0.16 + rho * 0.75); // a tail longer than the turn is wide would stick out like a spike
    sx *= len / sp; sy *= len / sp; sz *= len / sp;
    this.x[id] = this.lx[id] = x; this.z[id] = this.lz[id] = z; this.y[id] = y;
    this.write(id, sx, sy, sz, 0.75, this.size[id] * (1 - 0.32 * Math.min(1, u * 3) - 0.28 * g2));
  }

  /** Thrown beans: a bounce or two, then they join the floor. */
  fly(id, dt, obstacles, n) {
    this.t[id] += dt;
    this.vy[id] -= 22 * dt;
    this.move(id, dt, obstacles, n, null);
    this.y[id] += this.vy[id] * dt;
    if (this.y[id] < BEAN_R) {
      this.y[id] = BEAN_R;
      if (this.vy[id] < -2.2) { this.vy[id] *= -0.42; this.vx[id] *= 0.72; this.vz[id] *= 0.72; }
      else {
        this.vy[id] = 0;
        const e = Math.exp(-dt * 6);
        this.vx[id] *= e; this.vz[id] *= e;
        if (Math.hypot(this.vx[id], this.vz[id]) < 0.25) { this.settle(id); return; }
      }
    }
    this.write(id, this.vx[id] * 0.03, this.vy[id] * 0.03, this.vz[id] * 0.03, 0.3);
  }

  /** Throw a bean that is carried (or resting) into the air. */
  launch(id, vx, vy, vz) {
    if (this.state[id] === REST) this.wake(id, FLY);
    this.state[id] = FLY;
    this.t[id] = 0;
    this.vx[id] = vx; this.vy[id] = vy; this.vz[id] = vz;
  }
}
