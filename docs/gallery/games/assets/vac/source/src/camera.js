import * as THREE from 'three';

const RAD = Math.PI / 180;
const FOLLOW = { pitch: 55 * RAD, fov: 34 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

/** Follows the robot from above and behind; blends to a straight-down view of the whole room. */
export class Rig {
  constructor(camera) {
    this.camera = camera;
    camera.fov = FOLLOW.fov;
    camera.rotation.order = 'YXZ';
    this.target = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.zoom = 1; // what the player added
    this.over = 0; this.overGoal = 0;
    this.kick = new THREE.Vector3(); this.kickV = new THREE.Vector3();
    this.box = { x0: 0, x1: 0, z0: 0, z1: 0 };
    this.lead = new THREE.Vector2();
    this.glance = null; // { x, z, w }: something worth leaning toward
    this.gx = this.gz = 0;
    this.tilt = 0; this.tiltGoal = 0; // lowers the view near the far wall, to see what stands there
  }

  get dist() { const a = this.camera.aspect; return (a < 1 ? 33 * Math.min(1.35, Math.max(1, 0.62 / a)) : 30) * this.zoom; }

  reset(robot, box) {
    this.yaw = this.pitch = 0; this.zoom = 1; this.over = this.overGoal = 0;
    this.kick.set(0, 0, 0); this.kickV.set(0, 0, 0); this.lead.set(0, 0); this.gx = this.gz = 0; this.glance = null; this.tilt = this.tiltGoal = 0;
    Object.assign(this.box, box);
    this.aim(robot, this.target);
    this.place();
  }

  rotate(dx, dy) { this.yaw = clamp(this.yaw - dx, -1.25, 1.25); this.pitch = clamp(this.pitch + dy, -0.5, 0.45); }
  zoomBy(f) { this.zoom = clamp(this.zoom * f, 0.5, 1.6); }
  /** Little shove of the camera, e.g. on a bump. */
  push(x, y, z) { this.kickV.x += x; this.kickV.y += y; this.kickV.z += z; }

  /** Where the camera wants to look: a bit ahead of the robot, but not far past the walls. */
  aim(robot, out) {
    const b = this.box, half = Math.tan(this.camera.fov * RAD / 2) * this.dist, hw = half * this.camera.aspect, hh = half / Math.sin(FOLLOW.pitch);
    let x = robot.x + this.lead.x + this.gx, z = robot.z + this.lead.y + this.gz;
    const px = Math.max(0, (b.x1 - b.x0) / 2 + 1.5 - hw), pz = Math.max(0, (b.z1 - b.z0) / 2 + 1.5 - hh);
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const soft = (v, c, p) => { const d = v - c; return c + clamp(d, -p, p) + (d - clamp(d, -p, p)) * 0.28; };
    x = soft(x, cx, px); z = soft(z, cz, pz);
    return out.set(x, 0.3, z);
  }

  update(dt, robot, box) {
    const s = 1 - Math.exp(-dt * 1.8);
    for (const k of ['x0', 'x1', 'z0', 'z1']) this.box[k] += (box[k] - this.box[k]) * s;
    const l = 1 - Math.exp(-dt * 2.0);
    // a narrow screen shows little to the sides, so it looks further ahead that way
    const side = this.camera.aspect < 1 ? 1.6 : 1;
    this.lead.x += (clamp(robot.vx * 0.3 * side, -2.6 * side, 2.6 * side) - this.lead.x) * l;
    this.lead.y += (clamp(robot.vz * 0.34, -3.2, 3.2) - this.lead.y) * l;
    // never more than a few units, or the pointer would drag the robot off course
    this.tilt += (this.tiltGoal - this.tilt) * (1 - Math.exp(-dt * 1.5));
    const g = this.glance, k = 1 - Math.exp(-dt * 2.2);
    let tx = 0, tz = 0;
    if (g) { tx = (g.x - robot.x) * g.w; tz = (g.z - robot.z) * g.w; const L = Math.hypot(tx, tz); if (L > 3.2) { tx *= 3.2 / L; tz *= 3.2 / L; } }
    this.gx += (tx - this.gx) * k; this.gz += (tz - this.gz) * k;
    this.aim(robot, _t);
    this.target.lerp(_t, 1 - Math.exp(-dt * 3.4));
    this.over += clamp(this.overGoal - this.over, -dt * 1.1, dt * 1.1);
    this.kickV.addScaledVector(this.kick, -220 * dt).multiplyScalar(Math.exp(-dt * 13));
    this.kick.addScaledVector(this.kickV, dt);
    this.place();
  }

  place() {
    const { camera, box: b } = this, o = ease(this.over);
    const tan = Math.tan(camera.fov * RAD / 2);
    const fit = Math.max((b.x1 - b.x0 + 3) / 2 / (tan * camera.aspect), (b.z1 - b.z0 + 4) / 2 / tan);
    const dist = THREE.MathUtils.lerp(this.dist, fit, o);
    const pitch = THREE.MathUtils.lerp(clamp(FOLLOW.pitch + this.pitch - this.tilt, 0.42, 1.5), Math.PI / 2 - 0.001, o);
    const yaw = this.yaw * (1 - o);
    _t.copy(this.target).lerp(_c.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2), o);
    camera.position.set(_t.x + Math.sin(yaw) * Math.cos(pitch) * dist, _t.y + Math.sin(pitch) * dist, _t.z + Math.cos(yaw) * Math.cos(pitch) * dist).add(this.kick);
    camera.rotation.set(-pitch, yaw, 0);
    camera.updateMatrixWorld();
  }
}

const _t = new THREE.Vector3(), _c = new THREE.Vector3();
