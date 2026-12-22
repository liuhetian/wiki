// The needle that seems to stitch the colour in: it dances along the row being coloured,
// pulling a thread of that row's colour behind it.
import * as THREE from 'three';
import { Builder } from '../core/geo.js';

const TAIL = 34, SIDES = 5, RAD = 0.035;
const _t = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class Needle {
  constructor(scene, mats) {
    const b = new Builder();
    b.add(new THREE.CylinderGeometry(0.052, 0.012, 1.5, 10), 0xe9ecef, { pos: [0.75, 0, 0], rot: [0, 0, Math.PI / 2] });
    b.add(new THREE.SphereGeometry(0.052, 10, 8), 0xe9ecef, { pos: [1.5, 0, 0] });
    b.add(new THREE.TorusGeometry(0.062, 0.02, 6, 16), 0xe9ecef, { pos: [1.56, 0, 0], rot: [Math.PI / 2, 0, 0], scale: [1.7, 0.75, 1] });
    this.mesh = new THREE.Mesh(b.build(), mats.metal);
    this.mesh.castShadow = true;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(TAIL * SIDES * 3);
    this.nor = new Float32Array(TAIL * SIDES * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < TAIL - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, c = i * SIDES + ((j + 1) % SIDES); idx.push(a, a + SIDES, c, c, a + SIDES, c + SIDES); }
    g.setIndex(idx);
    this.thread = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }));
    this.thread.frustumCulled = this.mesh.frustumCulled = false;
    this.thread.castShadow = true;
    scene.add(this.mesh, this.thread);
    this.p = Array.from({ length: TAIL }, () => new THREE.Vector3());
    this.at = new THREE.Vector3();
    this.hide();
  }

  hide() { this.mesh.visible = this.thread.visible = this.on = false; }

  /** k 0..1 how far it has come in or gone out (scales in), x z tip position, color of the thread */
  step(dt, x, z, k, color) {
    if (!this.on) {
      this.on = this.mesh.visible = this.thread.visible = true;
      this.at.set(x, 0.2, z);
      for (const q of this.p) q.set(x + 1.6, 0.5, z);
      this.px = x;
      this.dir = 1;
    }
    const v = (x - this.px) / Math.max(dt, 1e-4);
    this.px = x;
    this.dir += (Math.max(-1, Math.min(1, v / 12)) - this.dir) * (1 - Math.exp(-dt * 10));
    const dip = Math.abs(Math.sin(x * 2.3)); // in and out of the cloth
    this.at.set(x, 0.12 + 0.34 * dip, z);
    this.mesh.position.copy(this.at);
    // the point leads: the body trails opposite to the travel direction
    this.mesh.rotation.set(0, this.dir >= 0 ? Math.PI - 0.25 * (1 - this.dir) * 3 : 0.25 * (1 + this.dir) * 3, 0, 'YXZ');
    this.mesh.rotateZ(0.18 + 0.2 * dip);
    const s = Math.max(0.001, k);
    this.mesh.scale.setScalar(s);
    this.mesh.updateMatrixWorld();
    _a.set(1.62, 0, 0).applyMatrix4(this.mesh.matrixWorld);
    this.p[0].copy(_a);
    const seg = 0.17 * s;
    for (let i = 1; i < TAIL; i++) {
      const q = this.p[i], u = this.p[i - 1];
      q.y = Math.max(0.05, q.y - dt * 2.2);
      _t.subVectors(q, u);
      const l = _t.length();
      if (l > seg) q.copy(u).addScaledVector(_t, seg / l);
    }
    this.k = s;
    this.thread.material.color.lerp(_c.set(color), 1 - Math.exp(-dt * 9));
  }

  draw() {
    if (!this.warm) { // shown for the very first frame, too small to see, so its shader and buffers are ready
      this.warm = this.mesh.visible = this.thread.visible = true;
      this.mesh.scale.setScalar(0.001);
      return;
    }
    if (!this.on) { this.mesh.visible = this.thread.visible = false; return; }
    for (let i = 0; i < TAIL; i++) {
      const c = this.p[i], u = this.p[Math.max(0, i - 1)], v = this.p[Math.min(TAIL - 1, i + 1)];
      _t.subVectors(v, u);
      if (_t.lengthSq() < 1e-8) _t.set(1, 0, 0);
      _t.normalize();
      _a.crossVectors(_t, _up).normalize();
      _b.crossVectors(_a, _t);
      const r = RAD * this.k * (1 - 0.5 * (i / TAIL) ** 3);
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), o = (i * SIDES + j) * 3;
        const nx = _a.x * cs + _b.x * sn, ny = _a.y * cs + _b.y * sn, nz = _a.z * cs + _b.z * sn;
        this.pos[o] = c.x + nx * r; this.pos[o + 1] = c.y + ny * r; this.pos[o + 2] = c.z + nz * r;
        this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}
const _c = new THREE.Color();
