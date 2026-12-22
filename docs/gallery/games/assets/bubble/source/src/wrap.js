import * as THREE from 'three';
import { crumple } from './textures.js';
import { WINDOW_DIR } from './env.js';
import { BUBBLE_VERT, BUBBLE_FRAG, SHEET_VERT, SHEET_FRAG } from './wrapShader.js';

const FW = 112, FH = 88; // resolution of the press / clarity field over the sheet
const hf = THREE.DataUtils.toHalfFloat;
/** Half-float bits of v in [-1, 3], from a table: the field is converted whole, every frame it changes. */
const HALF = Uint16Array.from({ length: 4097 }, (_, i) => hf(i / 1024 - 1));
const half = (v) => HALF[Math.max(0, Math.min(4096, (v + 1) * 1024 + 0.5 | 0))];
const _q = new THREE.Quaternion(), FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

/** Unit disc, denser towards the wall; y is filled in by the vertex shader. */
function discGeometry(seg, rings) {
  const pos = [0, 0, 0], idx = [];
  rings.forEach((r, j) => {
    for (let i = 0; i < seg; i++) { const a = ((i + (j % 2) * 0.5) / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  });
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < seg; i++) {
    const a = 1 + (j - 1) * seg + i, b = 1 + (j - 1) * seg + ((i + 1) % seg), c = 1 + j * seg + i, d = 1 + j * seg + ((i + 1) % seg);
    if (j % 2) idx.push(a, b, c, b, d, c); else idx.push(a, d, c, a, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Bubble centres in sheet cm. `kind`: 'big' | 'small' | 'mixed'. Spacing is tuned to land near `count`.
 * `flip` shifts every other row the other way, `turn` runs the rows front to back instead of across.
 */
export function layoutBubbles(w, d, kind, count, { flip = 0, turn = false } = {}) {
  if (turn) return layoutBubbles(d, w, kind, count, { flip }).map((b) => ({ ...b, x: b.z, z: b.x }));
  const margin = 0.35;
  const lay = (s) => {
    const list = [], r = kind === 'mixed' ? s * 0.365 : s * 0.452;
    const row = s * Math.sqrt(3) / 2;
    const rows = Math.floor((d - 2 * (margin + r)) / row) + 1;
    const z0 = -((rows - 1) * row) / 2;
    const half = w / 2 - margin - r;
    for (let j = 0; j < rows; j++) {
      const odd = (j + flip) % 2;
      const m = Math.floor((half + (odd ? s / 2 : 0)) / s);
      for (let i = -m - 1; i <= m + 1; i++) {
        const x = i * s + (odd ? s / 2 : 0);
        if (Math.abs(x) <= half) list.push({ x, z: z0 + j * row, r, big: true });
      }
    }
    if (kind === 'mixed') { // small ones fill the hollows between three big ones
      const rs = s / Math.sqrt(3) - r - s * 0.022;
      const bigs = list.slice(), seen = new Set();
      for (const b of bigs) for (const sg of [1, -1]) {
        const x = b.x, z = b.z + sg * (s / Math.sqrt(3));
        if (Math.abs(x) > w / 2 - margin - rs || Math.abs(z) > d / 2 - margin - rs) continue;
        const key = `${Math.round(x * 20)},${Math.round(z * 20)}`;
        if (seen.has(key)) continue;
        seen.add(key); list.push({ x, z, r: rs, big: false });
      }
    }
    return list;
  };
  let best = null;
  for (let s = 1.1; s < 4.2; s += 0.02) { const l = lay(s); if (!best || Math.abs(l.length - count) < Math.abs(best.length - count)) best = l; }
  return best;
}

/** Uniforms every wrap shares; the main loop fills in the screen copies and the camera matrix. */
export const optics = {
  tBg: { value: null }, tBlur: { value: null }, tEnv: { value: null }, tCrumple: { value: null },
  uVP: { value: new THREE.Matrix4() }, uLight: { value: WINDOW_DIR.clone() },
  uVeil: { value: new THREE.Color(0.64, 0.685, 0.70) }, uDay: { value: 1 },
};

/** One sheet of bubble wrap: film mesh, one InstancedMesh of bubbles, and the field both read. */
export class Wrap {
  constructor({ drape, kind, count, turn = false, rand, quality = 'high' }) {
    optics.tCrumple.value ??= crumple();
    this.w = drape.w; this.d = drape.d;
    const fine = quality === 'high' ? 3.0 : 2.4;
    const nu = Math.round(this.w * fine), nv = Math.round(this.d * fine);
    const grid = drape.relax(nu, nv);
    this.grid = grid;
    this.drape = drape;
    this.group = new THREE.Group();

    this.bubbles = layoutBubbles(this.w, this.d, kind, count, { flip: rand.int(0, 1), turn });
    const N = this.bubbles.length;
    const rnd = rand;

    // --- fields
    this.press = new Float32Array(FW * FH); this.clear = new Float32Array(FW * FH);
    this.fieldData = new Uint16Array(FW * FH * 2);
    this.field = new THREE.DataTexture(this.fieldData, FW, FH, THREE.RGFormat, THREE.HalfFloatType);
    this.field.minFilter = this.field.magFilter = THREE.LinearFilter; this.field.needsUpdate = true;
    const CW = 384, CH = Math.round(384 * this.d / this.w), cell = new Uint16Array(CW * CH * 2);
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) cell[(j * CW + i) * 2] = hf(1);
    const dist = new Float32Array(CW * CH).fill(2);
    for (const b of this.bubbles) {
      const cx = (b.x / this.w + 0.5) * CW, cz = (b.z / this.d + 0.5) * CH, rr = b.r * 2 * CW / this.w;
      for (let j = Math.max(0, Math.floor(cz - rr)); j <= Math.min(CH - 1, cz + rr); j++) for (let i = Math.max(0, Math.floor(cx - rr)); i <= Math.min(CW - 1, cx + rr); i++) {
        const dd = Math.hypot((i + 0.5 - cx), (j + 0.5 - cz)) * this.w / CW / b.r, k = j * CW + i;
        if (dd < dist[k]) { dist[k] = dd; cell[k * 2] = hf(dd / 2); }
      }
    }
    this.cell = new THREE.DataTexture(cell, CW, CH, THREE.RGFormat, THREE.HalfFloatType);
    this.cell.minFilter = this.cell.magFilter = THREE.LinearFilter; this.cell.needsUpdate = true;

    this.uniforms = {
      ...optics, tField: { value: this.field }, tCell: { value: this.cell },
      uFieldPx: { value: new THREE.Vector2(1.5 / FW, 1.5 / FH) }, uCellPx: { value: new THREE.Vector2(1.5 / CW, 1.5 / CH) },
      uSheet: { value: new THREE.Vector2(this.w, this.d) },
      uCurl: { value: new THREE.Vector4(1, 0, 1e4, 2) }, uCurl2: { value: new THREE.Vector2(1, 0.3) },
    };

    // --- film
    const sg = new THREE.BufferGeometry();
    const uv = new Float32Array(nu * nv * 2), tan = new Float32Array(nu * nv * 3), idx = [];
    const P = grid.pos;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i;
      uv[k * 2] = i / (nu - 1); uv[k * 2 + 1] = j / (nv - 1);
      const a = (j * nu + Math.min(nu - 1, i + 1)) * 3, b = (j * nu + Math.max(0, i - 1)) * 3;
      const tx = P[a] - P[b], ty = P[a + 1] - P[b + 1], tz = P[a + 2] - P[b + 2], l = Math.hypot(tx, ty, tz) || 1;
      tan[k * 3] = tx / l; tan[k * 3 + 1] = ty / l; tan[k * 3 + 2] = tz / l;
      if (i + 1 < nu && j + 1 < nv) idx.push(k, k + nu, k + 1, k + 1, k + nu, k + nu + 1);
    }
    sg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    sg.setAttribute('normal', new THREE.BufferAttribute(grid.nor, 3));
    sg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    sg.setAttribute('tangentU', new THREE.BufferAttribute(tan, 3));
    sg.setIndex(idx);
    this.sheet = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, side: THREE.DoubleSide, toneMapped: false }));
    this.sheet.frustumCulled = false; this.sheet.renderOrder = 1; this.sheet.layers.set(1);

    // --- bubbles
    const geo = quality === 'high'
      ? discGeometry(26, [0.28, 0.52, 0.69, 0.80, 0.88, 0.94, 0.98, 1])
      : discGeometry(20, [0.25, 0.5, 0.7, 0.83, 0.92, 0.975, 1]);
    const st = new Float32Array(N * 4), ur = new Float32Array(N * 3);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG, side: THREE.DoubleSide, toneMapped: false }), N);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.layers.set(1);
    const m = new THREE.Matrix4(), T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(), C = new THREE.Vector3();
    this.bubbles.forEach((b, i) => {
      b.i = i; b.u = b.x / this.w + 0.5; b.v = b.z / this.d + 0.5;
      this._sample(b.u, b.v, C, Nn, T);
      T.addScaledVector(Nn, -T.dot(Nn)).normalize(); B.crossVectors(T, Nn).normalize();
      m.makeBasis(T, Nn, B).setPosition(C);
      this.mesh.setMatrixAt(i, m);
      b.pos = C.clone(); b.nor = Nn.clone(); b.seed = rnd.float(0.01, 0.99);
      b.tall = (b.big ? 0.60 : 0.72) * rnd.float(0.93, 1.06);
      st.set([0, 0, b.seed, b.tall], i * 4); ur.set([b.u, b.v, b.r], i * 3);
    });
    this.state = new THREE.InstancedBufferAttribute(st, 4).setUsage(THREE.DynamicDrawUsage);
    const uvR = new THREE.InstancedBufferAttribute(ur, 3);
    this.near = geo; this.far = discGeometry(12, [0.45, 0.78, 0.95, 1]); // the far one for the parcel waiting in the box
    for (const g of [this.near, this.far]) { g.setAttribute('iState', this.state); g.setAttribute('iUvR', uvR); }
    this.group.add(this.sheet, this.mesh);

    // what the sheet takes from the daylight on the mat: a soft print, pushed away from the window
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(this.w + 5, this.d + 5), new THREE.ShaderMaterial({
      uniforms: { uCurl: this.uniforms.uCurl, uSheet: this.uniforms.uSheet, uAmt: { value: 0.34 } }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec4 uCurl; uniform vec2 uSheet; uniform float uAmt; varying vec2 vP;
        void main() {
          vec2 p = vP - vec2(0.55, 0.22);
          vec2 q = abs(p) - uSheet * 0.485 + 0.6;
          float d = length(max(q, 0.0)) - 0.6;
          float near = 1.0 - smoothstep(-0.25, 0.30, d), far = 1.0 - smoothstep(-0.9, 1.7, d);
          float a = (0.62 * near + 0.38 * far) * smoothstep(1.5, -1.5, dot(vP, uCurl.xy) - uCurl.z);
          gl_FragColor = vec4(0.02, 0.035, 0.03, a * uAmt);
        }` }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; sh.renderOrder = -1; sh.userData.noDrape = true;
    this.shade = sh; this.group.add(sh); // moved by groundShade()

    // neighbours, nearest first
    for (const b of this.bubbles) {
      b.near = this.bubbles.filter((o) => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < (o.r + b.r) * 1.35);
    }
    this.fieldDirty = true;
  }

  _sample(u, v, P, N, T) {
    const { nu, nv, pos, nor } = this.grid;
    const fx = Math.min(nu - 1.001, u * (nu - 1)), fz = Math.min(nv - 1.001, v * (nv - 1));
    const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j * nu + i;
    const w = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], K = [k, k + 1, k + nu, k + nu + 1];
    P.set(0, 0, 0); N.set(0, 0, 0);
    for (let q = 0; q < 4; q++) { P.x += pos[K[q] * 3] * w[q]; P.y += pos[K[q] * 3 + 1] * w[q]; P.z += pos[K[q] * 3 + 2] * w[q]; N.x += nor[K[q] * 3] * w[q]; N.y += nor[K[q] * 3 + 1] * w[q]; N.z += nor[K[q] * 3 + 2] * w[q]; }
    N.normalize();
    T.set(pos[(k + 1) * 3] - pos[k * 3], pos[(k + 1) * 3 + 1] - pos[k * 3 + 1], pos[(k + 1) * 3 + 2] - pos[k * 3 + 2]).normalize();
  }

  _splat(field, b, reach, amount, power) {
    const cx = b.u * FW - 0.5, cz = b.v * FH - 0.5, rx = reach / this.w * FW, rz = reach / this.d * FH;
    for (let j = Math.max(0, Math.ceil(cz - rz)); j <= Math.min(FH - 1, cz + rz); j++) for (let i = Math.max(0, Math.ceil(cx - rx)); i <= Math.min(FW - 1, cx + rx); i++) {
      const q = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2;
      if (q < 1) field[j * FW + i] += amount * (power === 1 ? (1 - q) * (1 - q) : Math.min(1, 1.9 * (1 - q)));
    }
  }

  /** Coarse domes while the parcel lies out of focus in the box; the shader does their shading per pixel either way. */
  setFar(far) { this.mesh.geometry = far ? this.far : this.near; }

  setState(b, squash, pop) {
    const a = this.state.array, k = b.i * 4;
    a[k] = squash; a[k + 1] = pop;
    this.state.needsUpdate = true;
  }

  /** Clarity spreads as a bubble bursts; called with the change in its burst progress. */
  addClear(b, delta) { this._splat(this.clear, b, b.r * 1.75, delta, 2); this.fieldDirty = true; }

  /**
   * active: every bubble pushing its surroundings down this frame (by b.sink cm);
   * waves: [{ x, z, r, a }] rings running over the sheet (centre and radius in cm, height a).
   */
  setPress(active, waves = []) {
    if (!active.length && !waves.length && !this.pressed) return;
    this.press.fill(0);
    for (const b of active) this._splat(this.press, b, b.r * 4.3, b.sink, 1);
    for (const w of waves) {
      const lo = Math.max(0, w.r - 2.2) ** 2, hi = (w.r + 2.2) ** 2, sx = this.w / FW, sz = this.d / FH;
      for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
        const x = (i + 0.5 - FW / 2) * sx - w.x, z = (j + 0.5 - FH / 2) * sz - w.z, dd = x * x + z * z;
        if (dd < lo || dd > hi) continue;
        const q = (Math.sqrt(dd) - w.r) / 2.2;
        this.press[j * FW + i] -= w.a * Math.sin(q * Math.PI) * (1 - q * q);
      }
    }
    this.pressed = active.length > 0 || waves.length > 0;
    this.fieldDirty = true;
  }

  flush() {
    if (!this.fieldDirty) return;
    this.fieldDirty = false;
    const d = this.fieldData;
    for (let k = 0; k < this.press.length; k++) { d[k * 2] = half(this.press[k]); d[k * 2 + 1] = half(Math.min(1.2, this.clear[k])); }
    this.field.needsUpdate = true;
  }

  /** Keeps the soft shade on the mat while the parcel is in the air: further off, fainter. */
  groundShade() {
    const r = this.group.parent, s = this.shade, y = Math.max(0, r.position.y);
    _q.copy(r.quaternion).invert();
    s.position.set(y * 0.89, 0.04 - r.position.y, y * 0.19).applyQuaternion(_q).divideScalar(r.scale.x);
    s.quaternion.copy(_q).multiply(FLAT);
    s.material.uniforms.uAmt.value = 0.34 * Math.max(0, 1 - y / 15);
  }

  /** k 0..1: roll the film up from one corner. */
  peel(k, dir = [0.83, -0.56]) {
    const l = Math.hypot(...dir), dx = dir[0] / l, dz = dir[1] / l;
    const ext = Math.abs(dx) * this.w / 2 + Math.abs(dz) * this.d / 2 + 0.5;
    const L = ext - k * ext * 2.05, rolled = Math.max(0, ext - L), th = 1.0;
    const R = Math.sqrt(2.3 * 2.3 + rolled * th / Math.PI);
    this.uniforms.uCurl.value.set(dx, dz, k <= 0 ? 1e4 : L, R);
    // clear whatever is under the line
    let top = 0.3;
    for (let q = -10; q <= 10; q++) for (const a of [-3, -1.5, 0, 1.5]) top = Math.max(top, this.drape.height(dx * (L + a) - dz * q, dz * (L + a) + dx * q));
    this.uniforms.uCurl2.value.set(th, top + Math.min(1, k * 5) * 0.6);
  }

  dispose() {
    this.group.removeFromParent();
    this.sheet.geometry.dispose(); this.sheet.material.dispose(); this.shade.geometry.dispose(); this.shade.material.dispose();
    this.near.dispose(); this.far.dispose(); this.mesh.material.dispose(); this.mesh.dispose();
    this.field.dispose(); this.cell.dispose();
  }
}
