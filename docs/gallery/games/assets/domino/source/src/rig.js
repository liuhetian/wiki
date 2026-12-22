import * as THREE from 'three';

/** Critically damped follow: keeps velocity continuous however the goal jumps. */
function damp(cur, goal, vel, time, dt) {
  const w = 2 / Math.max(time, 1e-3), x = w * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const d = cur - goal, t = (vel + w * d) * dt;
  return [goal + (d + t) * e, (vel - w * t) * e];
}
const _p = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Camera as a pose: target point, azimuth (0 = looking from +z), elevation, distance. The game feeds
 * a goal pose every frame; the player's own turning and zooming rides on top as an offset.
 */
export class Rig {
  constructor(camera) {
    this.camera = camera;
    this.pose = { x: 0, y: 0, z: 0, az: 0, el: 0.9, dist: 50 };
    this.vel = { x: 0, y: 0, z: 0, az: 0, el: 0, dist: 0 };
    this.user = { az: 0, el: 0, zoom: 1 };
    this.relax = false; // ease the player's offset away
    this.idle = 9; // seconds since the player last moved the view
    this.target = new THREE.Vector3();
    this.zoomMin = 0.35;
    this.avoid = []; // solids of the current stretch
    this.jolt = 0; this.joltT = 0; // small dip when something heavy lands
  }

  snap(goal) {
    Object.assign(this.pose, goal);
    for (const k in this.vel) this.vel[k] = 0;
    this.apply();
  }

  kick(a) { this.jolt = a; this.joltT = 0; }

  update(dt, goal, time) {
    this.joltT += dt;
    const p = this.pose, v = this.vel;
    for (const k of ['x', 'y', 'z', 'el', 'dist']) [p[k], v[k]] = damp(p[k], goal[k], v[k], time, dt);
    [p.az, v.az] = damp(p.az, p.az + wrap(goal.az - p.az), v.az, time * 1.1, dt);
    this.idle += dt;
    if (this.relax && this.idle > 1.8) { // a while after the player let go
      const k = 1 - Math.exp(-dt * 1.1), u = this.user;
      u.az -= u.az * k; u.el -= u.el * k; u.zoom += (1 - u.zoom) * k;
    }
    this.apply();
  }

  apply() {
    const p = this.pose, u = this.user;
    const el = THREE.MathUtils.clamp(p.el + u.el, 0.12, 1.5), az = p.az + u.az, d = p.dist * u.zoom;
    this.target.set(p.x, p.y, p.z);
    this.camera.position.set(p.x + Math.sin(az) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z + Math.cos(az) * Math.cos(el) * d);
    this.camera.position.y = Math.max(0.8, this.camera.position.y);
    this.clear(this.camera.position);
    if (this.jolt && this.joltT < 1) this.camera.position.y -= this.jolt * Math.exp(-this.joltT * 7) * Math.sin(this.joltT * 24);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    this.dist = d;
  }

  /** Soft leash: slide sideways when a point drifts past `limit` (0…1 of the half screen width). */
  hold(point, limit, dt) {
    const c = this.camera;
    _p.copy(point).project(c);
    const over = Math.abs(_p.x) - limit;
    if (over <= 0 || _p.z > 1) return;
    const half = Math.tan((c.fov * Math.PI) / 360) * c.aspect * c.position.distanceTo(point);
    const d = Math.sign(_p.x) * over * half * (1 - Math.exp(-dt * 14)), az = this.pose.az + this.user.az;
    this.pose.x += Math.cos(az) * d; this.pose.z -= Math.sin(az) * d;
    this.apply();
  }

  /** Rise over tall toys instead of flying through them; fades in over a few units. */
  clear(p) {
    let y = p.y;
    for (const s of this.avoid) {
      const need = s.y1 + 2.2;
      if (p.y >= need || s.y1 < 2.6) continue;
      const dx = p.x - s.x, dz = p.z - s.z, c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0);
      const ex = Math.max(0, Math.abs(dx * c - dz * n) - (s.hx ?? s.r)), ez = Math.max(0, Math.abs(dx * n + dz * c) - (s.hz ?? s.r));
      const k = Math.max(0, 1 - Math.hypot(ex, ez) / 3.6), w = Math.min(1, k * k * (3 - 2 * k) * 1.25);
      y = Math.max(y, p.y + (need - p.y) * w);
    }
    p.y = y;
  }

  turn(dx, dy) {
    this.idle = 0;
    this.user.az -= dx;
    this.user.el = THREE.MathUtils.clamp(this.user.el + dy, 0.14 - this.pose.el, 1.48 - this.pose.el);
  }
  zoom(k) { this.idle = 0; this.user.zoom = THREE.MathUtils.clamp(this.user.zoom * k, this.zoomMin, 1.8); }
}
