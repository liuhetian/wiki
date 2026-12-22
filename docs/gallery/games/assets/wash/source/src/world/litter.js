import * as THREE from 'three';
import { POOL, STEPS, YARD } from '../config.js';
import { Rand } from '../core/rand.js';
import { Builder } from '../core/geo.js';
import { patch, createPlainMaterial } from '../mat/surface.js';
import { groundY, isBuilt, oct } from './yard.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

function tuftGeometry() { // a soft low cushion: short blunt blades leaning out from the middle, two triangles each
  const pos = [], nor = [], r = new Rand(3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r.float(-0.3, 0.3), l = r.float(0.45, 1), h = r.float(0.5, 1), w = 0.3, c = Math.cos(a), s = Math.sin(a), b = r.float(0, 0.4), tx = c * (b + l * 0.8), tz = s * (b + l * 0.8), tw = w * 0.55;
    const A = [c * b - s * w, -0.1, s * b + c * w], B = [c * b + s * w, -0.1, s * b - c * w], C2 = [tx + s * tw, h, tz - c * tw], D = [tx - s * tw, h * 0.94, tz + c * tw];
    pos.push(...A, ...B, ...C2, ...A, ...C2, ...D);
    for (let k = 0; k < 6; k++) nor.push(c * 0.35, 0.94, s * 0.35);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * Real thickness for the moss: thousands of tiny tufts whose size follows the dirt texture in the vertex shader,
 * so they go the moment the water takes the moss under them.
 */
export class Moss {
  constructor(scene, yard, density) {
    const r = new Rand(12), geo = tuftGeometry();
    this.meshes = [yard.ground, yard.field].map((field, fi) => {
      const list = [];
      for (const c of field.charts) {
        if (c.region < 0) continue;
        const up = c.N.y > 0.7, hh = up || c.weight ? c.h : Math.min(c.h, 2.6), n = Math.round(c.w * hh * density * (up ? (fi ? 1.5 : 1) : c.weight ? 0.75 : 0.45));
        for (let i = 0; i < n; i++) {
          const s = r.float(0, c.w), t = up ? r.float(0, hh) : hh * Math.pow(r.float(), 1.5);
          _p.copy(c.O).addScaledVector(c.U, s).addScaledVector(c.V, t);
          if (c.active && !c.active(_p.x, _p.y, _p.z, s, t)) continue;
          const uv = field.uv(c, _p.x, _p.y, _p.z, {});
          if (!fi) _p.y = groundY(_p.x, _p.z);
          list.push({ p: _p.clone(), n: c.N, uv: [uv.x, uv.y], up });
        }
      }
      const g = new THREE.InstancedBufferGeometry().copy(geo);
      const duv = new Float32Array(list.length * 2); list.forEach((o, i) => { duv[i * 2] = o.uv[0]; duv[i * 2 + 1] = o.uv[1]; });
      g.setAttribute('aDirt', new THREE.InstancedBufferAttribute(duv, 2));
      const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), {
        key: 'wash-moss', uniforms: { uDirt: { value: field.texture } },
        vertexDecl: 'attribute vec2 aDirt; uniform sampler2D uDirt; varying float vTip; varying float vWet;',
        vertexMain: 'vec4 dm = texture2D(uDirt, aDirt); float gr = smoothstep(0.42, 0.85, dm.r); vTip = max(0.0, position.y); vWet = dm.b; transformed *= vec3(0.4 + 0.6 * gr, gr, 0.4 + 0.6 * gr) * step(0.02, gr); transformed.y *= 1.0 - 0.4 * dm.b;',
        fragmentDecl: 'varying float vTip; varying float vWet;',
        fragmentColor: 'diffuseColor.rgb *= (0.62 + 0.72 * vTip) * (1.0 - 0.4 * vWet);', rough: '1.0 - 0.45 * vWet',
      }), list.length);
      list.forEach((o, i) => {
        const s = r.float(0.08, 0.165);
        _q.setFromUnitVectors(UP, o.n).multiply(_q2.setFromAxisAngle(UP, r.float(0, 6.28)));
        _m.compose(o.p, _q, _s.set(s * 1.15, s * r.float(0.4, 0.85) * (o.up ? 1 : 0.8), s * 1.15)); m.setMatrixAt(i, _m);
        m.setColorAt(i, _c.set(r.pick([0x5a6b33, 0x647438, 0x4d5d2c, 0x75853f, 0x566634, 0x5f6f3a])).offsetHSL(r.float(-0.02, 0.02), 0, r.float(-0.03, 0.03)));
      });
      m.receiveShadow = true; m.frustumCulled = false; m.userData.noAO = true;
      scene.add(m);
      return m;
    });
  }
  reset() { this.meshes[0].visible = this.meshes[1].visible = true; }
  /** Nothing left to draw once an area (0: the floor, 2: everything else) is clean. */
  bare(region) { if (region === 0) this.meshes[0].visible = false; if (region === 2) this.meshes[1].visible = false; }
  count() { return this.meshes.reduce((a, m) => a + m.count, 0); }
}

/** Dead leaves and faded petals. Light enough for the jet to chase about; they leave with their area. */
export class Leaves {
  constructor(scene, game) {
    this.game = game; this.n = 130;
    const b = new Builder(), g = new THREE.PlaneGeometry(0.2, 0.34, 2, 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.17, x = p.getX(i); p.setX(i, x * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.2 * y)); p.setZ(i, 0.05 * y * y + Math.abs(x) * 0.35); }
    g.rotateX(-Math.PI / 2); g.computeVertexNormals(); b.add(g, 0xffffff);
    this.mesh = new THREE.InstancedMesh(b.build(), createPlainMaterial({ rough: 0.8, side: THREE.DoubleSide }), this.n);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.o = Array.from({ length: this.n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1, yaw: 0, tilt: 0, spin: 0, gone: 0, region: 0, y: 0 }));
  }

  reset(rnd) {
    const f = (a, b) => a + (b - a) * rnd();
    this.o.forEach((o, i) => {
      o.v.set(0, 0, 0); o.gone = 0; o.leave = null; o.s = f(0.75, 1.35); o.yaw = f(0, 6.28); o.tilt = f(-0.25, 0.25); o.spin = 0;
      if (i < 58) { o.region = 0; do o.p.set(f(YARD.x0 + 0.5, YARD.x1 - 0.5), 0, f(YARD.z0 + 0.5, YARD.z1 - 0.5)); while (isBuilt(o.p.x, o.p.z, 0.2)); o.y = groundY(o.p.x, o.p.z); }
      else if (i < 106) { o.region = 1; do o.p.set(POOL.x + f(-2.6, 2.6), 0, POOL.z + f(-2.6, 2.6)); while (oct(o.p.x - POOL.x, o.p.z - POOL.z) > POOL.inn - 0.2 || Math.hypot(o.p.x - POOL.x, o.p.z - POOL.z) < 0.7); o.y = POOL.floorY; }
      else { o.region = 2; const k = Math.floor(f(0, STEPS.n)), zf = STEPS.zFront - k * STEPS.tread; o.p.set(f(STEPS.x0 + 0.2, STEPS.x1 - 0.2), 0, zf - f(0.12, STEPS.tread - 0.1)); o.y = (k + 1) * STEPS.rise; }
      o.p.y = o.y + 0.03 + f(0, 0.03);
      this.mesh.setColorAt(i, _c.set([0x9a6a35, 0xb98443, 0x7f5a30, 0xc24f82, 0xa8863e][(rnd() * 5) | 0]));
      this._put(i);
    });
    this.mesh.visible = true; this.mesh.instanceColor.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }

  _put(i) { const o = this.o[i]; _q.setFromEuler(_e.set(o.tilt, o.yaw, o.tilt * 0.7, 'YXZ')); _m.compose(o.p, _q, _s.setScalar(Math.max(0.0001, o.s * (1 - o.gone)))); this.mesh.setMatrixAt(i, _m); }

  celebrate(region) { for (const o of this.o) if (o.region === region && o.gone < 1) o.leave = 0.2 + Math.random() * 1.6; }

  update(dt) {
    const g = this.game, h = g.hit, wet = g.power > 0.35 && g.reach > 0.9 && !h.air, dir = g.ray.ray.direction;
    let dirty = false;
    for (let i = 0; i < this.n; i++) {
      const o = this.o[i];
      if (o.gone >= 1) continue;
      if (o.leave != null && (o.leave -= dt) < 0) { o.gone = Math.min(1, o.gone + dt * 1.8); o.v.y = 2.4; o.p.y += o.v.y * dt; o.yaw += dt * 5; dirty = true; this._put(i); if (o.gone >= 1) o.leave = null; continue; }
      if (wet) {
        const dx = o.p.x - h.p.x, dz = o.p.z - h.p.z, dy = o.p.y - h.p.y, d = Math.sqrt(dx * dx + dz * dz + dy * dy), R = g.nz.ra + 0.35;
        if (d < R) { const k = (1 - d / R) * (g.nz.key === 'jet' ? 62 : 38) * dt; o.v.x += (dx / (d + 0.2) + dir.x * 0.9 + (Math.random() - 0.5) * 0.7) * k; o.v.z += (dz / (d + 0.2) + dir.z * 0.9 + (Math.random() - 0.5) * 0.7) * k; o.v.y = Math.min(3, o.v.y + k * 0.35); o.spin += (Math.random() - 0.5) * k * 6; }
      }
      const sp = Math.abs(o.v.x) + Math.abs(o.v.z) + Math.abs(o.v.y);
      if (sp < 0.01 && o.p.y <= o.y + 0.07) continue;
      dirty = true;
      o.v.y -= 9 * dt;
      const nx = o.p.x + o.v.x * dt, nz = o.p.z + o.v.z * dt;
      let ok = true;
      if (o.region === 1) { if (oct(nx - POOL.x, nz - POOL.z) > POOL.inn - 0.12 || Math.hypot(nx - POOL.x, nz - POOL.z) < 0.6) ok = false; }
      else if (o.region === 0) { if (isBuilt(nx, nz, 0.1) || nx < YARD.x0 + 0.15 || nx > YARD.x1 - 0.15 || nz < YARD.z0 + 0.15) ok = false; else if (nz > YARD.z1 - 0.1 && ok) o.gone = Math.min(1, o.gone + dt * 3); }
      else { // steps: tumble down and out onto the floor
        const k = Math.floor((STEPS.zFront - nz) / STEPS.tread);
        if (nx < STEPS.x0 + 0.1 || nx > STEPS.x1 - 0.1 || nz < YARD.z0 + 0.2) ok = false; else if (nz > STEPS.zFront) { o.region = 0; o.y = groundY(nx, nz); } else { const y = (Math.min(STEPS.n - 1, k) + 1) * STEPS.rise; if (y > o.p.y + 0.12) ok = false; else o.y = y; }
      }
      if (ok) { o.p.x = nx; o.p.z = nz; } else { o.v.x *= -0.3; o.v.z *= -0.3; }
      if (o.region === 0) { o.y = groundY(o.p.x, o.p.z); const dd = Math.hypot(o.p.x - YARD.drain.x, o.p.z - YARD.drain.z); if (dd < YARD.drain.r) o.gone = Math.min(1, o.gone + dt * 2.5); }
      o.p.y += o.v.y * dt; if (o.p.y < o.y + 0.04) { o.p.y = o.y + 0.04; o.v.y = 0; }
      const fr = Math.exp(-dt * (o.p.y > o.y + 0.06 ? 1 : 4.5)); o.v.x *= fr; o.v.z *= fr; o.spin *= fr; o.yaw += o.spin * dt;
      this._put(i);
    }
    if (dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = this.o.some((o) => o.gone < 1); }
  }
  count() { return this.n; }
}
