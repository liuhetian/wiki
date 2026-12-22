import * as THREE from 'three';
import { TIP } from '../actors/plow.js';
import { clamp, damp, lerp, smoothstep, wrapAngle } from './util.js';

// dist, az(imuth off straight-behind), el(evation), and where to look: ahead of the blade, side (+ = uphill)
export const VIEWS = {
  wide: {
    solo: { dist: 23.5, az: 1.0, el: 0.42, ahead: 4.8, side: 1 },
    line: { dist: 30.5, az: 0.94, el: 0.42, ahead: -2.6, side: 2 },
    dig: { dist: 18.5, az: 1.1, el: 0.42, ahead: 1.5, side: 0.8 },
  },
  tall: {
    solo: { dist: 31, az: 0.8, el: 0.52, ahead: 0.6, side: 1 },
    line: { dist: 37, az: 0.5, el: 0.62, ahead: -4, side: 0.5 },
    dig: { dist: 28.5, az: 0.84, el: 0.46, ahead: -1.1, side: 0.8 },
  },
};

/** Critically damped follower: starts and stops without a jerk. */
class Ease {
  constructor(w) { this.w = w; this.x = 0; this.v = 0; }
  to(goal, dt) { const w = this.w; this.v += ((goal - this.x) * w * w - 2 * w * this.v) * dt; this.x += this.v * dt; return this.x; }
  set(x) { this.x = x; this.v = 0; }
}

const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3();

/**
 * Follow camera: behind the truck on the downhill side, looking up the road past it, turning
 * slowly with the bends. Blends to a close-up while digging somebody out and to the overview, which
 * flies up ahead of the truck and looks back down the lit road. The player's orbit and zoom are
 * offsets on top, relative to the road, so the view never ends up on the wrong side after a bend.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.user = { yaw: 0, pitch: 0, zoom: 1 };
    this.goal = { yaw: 0, pitch: 0, zoom: 1 };
    this.shake = 0;
    this.hop = 0; this.hopV = 0;
    this.near = new Ease(2.6); this.line = new Ease(1.3); this.look = new Ease(2.1); this.turn = new Ease(1.7);
    this.focus = new THREE.Vector3();
    this.guestAt = new THREE.Vector3();
    this.reset();
  }

  reset() {
    Object.assign(this.user, { yaw: 0, pitch: 0, zoom: 1 });
    Object.assign(this.goal, { yaw: 0, pitch: 0, zoom: 1 });
    this.over = 0; this.overGoal = 0;
    this.near.set(0); this.line.set(0); this.look.set(0); this.turn.set(0);
    this.heading = null;
    this.shake = 0; this.hop = 0; this.hopV = 0;
    this.pace = 0;
    this.t = 0;
  }

  /** A heap has just been thrown: one soft knock, the same way every time. */
  knock(p) { this.hopV = Math.min(9, this.hopV + 5.5 * p); }

  orbit(dx, dy) {
    this.goal.yaw = clamp(this.goal.yaw - dx, -2.6, 2.6);
    this.goal.pitch = clamp(this.goal.pitch + dy, -0.32, 0.75);
  }
  zoom(f) { this.goal.zoom = clamp(this.goal.zoom * f, 0.5, 2.1); }
  setOverview(on) { this.overGoal = on ? 1 : 0; this.goal.yaw = 0; this.goal.pitch = 0; this.goal.zoom = 1; }

  /** Vertical fov that keeps a useful width in view on tall screens. */
  fov() {
    const a = this.camera.aspect;
    const base = 45;
    const need = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21)) / a) * (180 / Math.PI) * 1.02;
    return clamp(Math.max(base, need), base, 62);
  }

  /**
   * @param {object} g world, s (blade tip), v, dig 0..1 close-up weight, digS, line (convoy length)
   */
  update(dt, g) {
    const { world } = g;
    const { path } = world;
    this.t += dt;
    const snap = this.heading == null;
    const D = (r) => (snap ? 1 : damp(r, dt));
    const h = path.heading(g.s + 3);
    if (snap) { this.heading = h; this.line.set(g.line); }
    // follow the bends: an eased turn rate, so S curves feel like one slow pan
    this.heading += this.turn.to(clamp(wrapAngle(h - this.heading) * 1.5, -0.6, 0.6), dt) * dt;
    this.near.to(g.dig, dt);
    this.line.to(g.line, dt);
    for (const k of ['yaw', 'pitch', 'zoom']) this.user[k] += (this.goal[k] - this.user[k]) * D(9);
    // overview glides on its own clock: constant duration, eased
    const step = dt / 2.3;
    this.over = clamp(this.over + clamp(this.overGoal - this.over, -step, step));
    const o = smoothstep(0, 1, this.over);
    const n = this.near.x;
    const tall = this.camera.aspect < 0.8;

    // ---- follow pose, in road-heading space: alone → with a long line behind → digging
    const long = smoothstep(4, 17, this.line.x);
    const V = tall ? VIEWS.tall : VIEWS.wide;
    const mix = (k) => lerp(lerp(V.solo[k], V.line[k], long), V.dig[k], n);
    this.pace += (clamp(g.v / 7.4) - this.pace) * D(1.3);
    const dist = mix('dist') * this.user.zoom * (1 + (this.pace - 0.85) * 0.07); // leans in at rest, gives room at speed
    const az = mix('az') + this.user.yaw; // swing to the downhill (right) side
    const el = clamp(mix('el') + this.user.pitch, 0.1, 1.35);
    const back = this.heading + az;
    path.toWorld(g.s - TIP + 1.6 - long * 2.5, 0, 1.2, _t); // between cab and heap
    const ch = Math.cos(el) * dist;
    // heading yaw turns +Z to the tangent; behind = minus that; +az rotates toward the right side
    const px = _t.x - Math.sin(back) * ch, pz = _t.z - Math.cos(back) * ch, py = _t.y + Math.sin(el) * dist;
    // look past the truck up the road, and a little to the uphill side where the homes light up
    path.toWorld(g.s + mix('ahead'), mix('side'), 1.4, _u);
    const orbiting = clamp(Math.abs(this.user.yaw) * 1.2 + Math.abs(this.user.pitch) * 0.8);
    _u.lerp(_t, orbiting * 0.75);

    // turn toward somebody saying goodbye behind the truck
    const lk = clamp(this.look.to(g.guest ? 1 : 0, dt));
    if (g.guest) this.guestAt.copy(g.guest);
    if (lk > 0.005) _u.lerp(_v.copy(this.guestAt).lerp(_t, 0.4), lk * (1 - orbiting));

    // ---- overview pose: up in front, looking back along the road
    if (o > 0) {
      const hb = path.heading(g.s - 40);
      const a = hb - (tall ? 0.16 : 0.34) + this.user.yaw; // from over the valley: the lit fronts on the uphill side face us
      const R = (tall ? 118 : 94) * this.user.zoom, eb = clamp(0.36 + this.user.pitch, 0.15, 1.3);
      path.toWorld(g.s - 30, 0, 0, _v);
      const ox = _v.x + Math.sin(a) * R * Math.cos(eb), oz = _v.z + Math.cos(a) * R * Math.cos(eb), oy = _v.y + R * Math.sin(eb);
      const arc = Math.sin(o * Math.PI) * 16;
      this.camera.position.set(lerp(px, ox, o), lerp(py, oy, o) + arc, lerp(pz, oz, o));
      path.toWorld(g.s - 50, 0, tall ? -4 : 2.5, _v);
      _u.lerp(_v, o);
    } else this.camera.position.set(px, py, pz);

    // keep above the hillside when the player orbits low
    const cam = this.camera.position;
    if (o < 0.5) {
      const f = path.frame(path.project(cam.x, cam.z, g.s - 50, g.s + 50));
      const d = (cam.x - f.x) * f.nx + (cam.z - f.z) * f.nz;
      const sNear = path.project(cam.x, cam.z, g.s - 50, g.s + 50);
      const min = f.y + world.surface(sNear, d) + 2.2;
      if (cam.y < min) cam.y = min;
    }

    // shakes: short knock on a throw, steady rumble while digging
    this.hopV += (-this.hop * 190 - this.hopV * 13) * dt;
    this.hop += this.hopV * dt;
    this.shake += ((g.strain ?? 0) - this.shake) * D(8);
    const amp = this.shake * 0.05;
    cam.y -= this.hop * (1 - o); // the view dips as the nose comes up
    cam.x += Math.sin(this.t * 43) * amp * 0.6; cam.y += Math.sin(this.t * 37 + 1) * amp; cam.z += Math.sin(this.t * 51 + 2) * amp * 0.6;
    this.camera.lookAt(_u);
    const fov = lerp(this.fov(), this.fov() - 2, o) - n * 2;
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.focus.copy(_t).lerp(_u, 0.35 + 0.5 * o);
    this.o = o;
  }
}
