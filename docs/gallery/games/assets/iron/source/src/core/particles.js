import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * Pooled debris: little boxes (or any geometry) flung with gravity, bouncing once on y = floor and
 * shrinking away. One InstancedMesh, one draw call. Good for clippings, snow, droplets, crumbs.
 */
export class Particles {
  constructor(scene, { count = 600, geometry, material, floor = 0, castShadow = false } = {}) {
    this.count = count;
    this.floor = floor;
    const geo = geometry ?? new THREE.BoxGeometry(1, 1, 1);
    const mat = material ?? new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = castShadow;
    this.p = Array.from({ length: count }, () => ({ life: 0 }));
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) { this.mesh.setMatrixAt(i, _m); this.mesh.setColorAt(i, _c.set(0xffffff)); }
    this.i = 0;
    scene.add(this.mesh);
  }

  /** pos/vel: [x,y,z]; color hex; size world units; life seconds; gravity units/s²; drag 0..; bounce 0..1 */
  emit({ pos, vel = [0, 0, 0], color = 0xffffff, size = 0.15, life = 1, gravity = 18, drag = 0.5, bounce = 0.25, spin = 6 }) {
    const i = this.i++ % this.count;
    const o = this.p[i];
    o.x = pos[0]; o.y = pos[1]; o.z = pos[2];
    o.vx = vel[0]; o.vy = vel[1]; o.vz = vel[2];
    o.size = size; o.life = life; o.max = life; o.g = gravity; o.drag = drag; o.bounce = bounce;
    o.rx = Math.random() * 6; o.ry = Math.random() * 6; o.spin = (Math.random() - 0.5) * 2 * spin;
    this.mesh.setColorAt(i, _c.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    let dirty = false;
    this.age = (this.age ?? 0) + 1;
    // costs nothing while nothing flies; the first moments are drawn anyway to get shader and buffers ready
    this.mesh.visible = this.age < 30 || this.p.some((o) => o.life > 0);
    for (let i = 0; i < this.count; i++) {
      const o = this.p[i];
      if (o.life <= 0) continue;
      dirty = true;
      o.life -= dt;
      if (o.life <= 0) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); continue; }
      o.vy -= o.g * dt;
      const k = Math.exp(-o.drag * dt);
      o.vx *= k; o.vz *= k;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const lo = this.floor + o.size * 0.5;
      if (o.y < lo) { o.y = lo; o.vy = -o.vy * o.bounce; o.vx *= 0.6; o.vz *= 0.6; o.spin *= 0.5; }
      o.rx += o.spin * dt; o.ry += o.spin * 0.7 * dt;
      const s = o.size * Math.min(1, (o.life / o.max) * 3);
      _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.rx, o.ry, 0)), _s.set(s, s, s));
      this.mesh.setMatrixAt(i, _m);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < this.count; i++) { this.p[i].life = 0; this.mesh.setMatrixAt(i, _m); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
