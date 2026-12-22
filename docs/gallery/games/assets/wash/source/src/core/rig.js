import * as THREE from 'three';

const { clamp, degToRad: rad, lerp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector2();

/**
 * One home view per area. yaw 0 looks along -z; pan is how far the look-at point may slide (world x, z) so the whole
 * area is reachable even when it does not fit (phones, zoomed in).
 */
export const VIEWS = [
  { target: [0, 1.9, 1.0], yaw: 0, pitch: 23.5, dist: 21.2, fov: 52, yawR: [-36, 36], pitchR: [14, 62], half: [13.2, 8.2] },
  { target: [-7.1, 0.7, -3.3], yaw: 20, pitch: 39, dist: 12.8, fov: 46, yawR: [-38, 64], pitchR: [14, 66], half: [4.3, 3.4] },
  { target: [3.1, 1.75, -6.3], yaw: -3, pitch: 17.5, dist: 14.6, fov: 46, yawR: [-48, 46], pitchR: [7, 52], half: [6.7, 2.4] },
];
/** Closer looks at what each area gives back when it is done; `at` seconds into the celebration. */
export const REWARDS = [
  { at: 0.9, dur: 1.9, target: [8.1, 1.35, 3.2], yaw: -24, pitch: 24, dist: 9.6, fov: 42, yawR: [-60, 20], pitchR: [12, 50], half: [2, 2] },
  { at: 0.7, dur: 2.4, target: [-7.0, 1.1, -3.4], yaw: 26, pitch: 27, dist: 10.6, fov: 44, yawR: [-38, 64], pitchR: [14, 66], half: [4, 3] },
  { at: 1.0, dur: 3.2, target: [4.4, 1.05, -5.0], yaw: -7, pitch: 18, dist: 12.6, fov: 44, yawR: [-48, 46], pitchR: [7, 52], half: [6, 2.4] },
];
export const FREE = { target: [0, 0.9, -1], yaw: 16, pitch: 27, dist: 31, fov: 46, yawR: [-92, 92], pitchR: [8, 72], half: [9, 6] };

/** Camera: home views with eased moves between them, limited orbit and zoom, and a pan that follows the aim. */
export class Rig {
  constructor(camera) {
    this.cam = camera;
    this.view = VIEWS[0];
    this.a = this._state(VIEWS[0]); this.b = this._state(VIEWS[0]); this.k = 1; this.dur = 2; this.arc = 0;
    this.yaw = 0; this.pitch = 0; this.zoom = 1;            // what the player asked for (offsets)
    this.sy = 0; this.sp = 0; this.sz = 1;                  // smoothed
    this.pan = new THREE.Vector2(); this.panTo = new THREE.Vector2();
    this.lean = new THREE.Vector2(); this.leanTo = new THREE.Vector2();   // degrees; the head turns a little after the hand
    this.shake = 0; this.orbiting = null;
    this.target = new THREE.Vector3(); this.cur = this._state(VIEWS[0]);
  }

  get narrow() { return this.cam.aspect < 0.85; }

  _state(v) { return { t: new THREE.Vector3(...v.target), yaw: v.yaw, pitch: v.pitch, dist: v.dist, fov: v.fov }; }

  /** Portrait screens: taller lens, a bit further back, steeper, so floor fills the frame. */
  _fit(v) {
    const s = this._state(v);
    if (this.narrow) {
      s.fov = v.fov + 12;
      if (v === VIEWS[0]) s.t.z -= 1.9;
      s.pitch = v.pitch + (v === VIEWS[0] ? 13 : 7);
      s.dist = v.dist * (v === VIEWS[0] ? 1.02 : v === FREE ? 1.3 : 1.18);
    }
    return s;
  }

  jump(v) { this.view = v; this.a = this._fit(v); this.b = this._fit(v); this.cur = this._fit(v); this.k = 1; this._zero(); this.sy = this.sp = 0; this.sz = 1; this.pan.set(0, 0); this.orbiting = null; }

  go(v, dur = 2) {
    this.a = { t: this.cur.t.clone(), yaw: this.cur.yaw, pitch: this.cur.pitch, dist: this.cur.dist, fov: this.cur.fov };
    this.view = v; this.b = this._fit(v); this.k = 0; this.dur = dur; this._zero(); this.sy = this.sp = 0; this.sz = 1; this.pan.set(0, 0); this.orbiting = null;
  }

  /** Slow half circle around the finished yard. */
  orbit(from, to, dur, v = FREE) { this.view = v; this.orbiting = { from, to, t: 0, dur, v }; this._zero(); }

  /** Keep the view exactly where it is and hand it to the player. */
  release() {
    const c = this.cur; this.orbiting = null; this.view = FREE;
    this.b = { t: c.t.clone(), yaw: c.yaw, pitch: c.pitch, dist: c.dist, fov: c.fov }; this.k = 1; this._zero(); this.sy = this.sp = 0; this.sz = 1; this.pan.set(0, 0);
  }

  _zero() { this.yaw = this.pitch = 0; this.zoom = 1; this.panTo.set(0, 0); this.leanTo.set(0, 0); }

  rotate(dx, dy) {
    const b = this.b, [y0, y1] = this.view.yawR, [p0, p1] = this.view.pitchR;
    this.yaw = clamp(this.yaw - dx * 0.22, y0 - b.yaw, y1 - b.yaw);
    this.pitch = clamp(this.pitch + dy * 0.18, p0 - b.pitch, p1 - b.pitch);
  }
  dolly(f) { this.zoom = clamp(this.zoom * f, this.view === FREE ? 0.35 : 0.5, 1.22); }

  /** Slide toward where the player is working. ndc -1..1. */
  follow(nx, ny) {
    const [hx, hz] = this.view.half, c = this.cur, d = c.dist;
    const vis = Math.tan(rad(c.fov / 2)) * d;
    // the near edge is the narrowest part of the picture: working down there needs a longer slide
    const pr = rad(c.pitch), nearW = Math.tan(rad(c.fov / 2)) * Math.max(1, d + c.t.y * Math.sin(pr) - hz * Math.cos(pr)) * this.cam.aspect;
    const mid = Math.max(0, hx - vis * this.cam.aspect * 0.8), px = lerp(mid, Math.max(mid, hx - nearW * 0.86), clamp(0.15 - ny * 1.5, 0, 1)), pz = Math.max(0, hz - (vis * 0.82) / Math.sin(rad(clamp(c.pitch, 20, 80))));
    // how far toward the player the floor is still in the picture; slide until the area's near edge is
    const p = rad(c.pitch), near = d * Math.cos(p) - (d * Math.sin(p) + c.t.y) / Math.tan(Math.min(1.5, p + rad(c.fov * 0.4))), pf = Math.max(0, hz - near);
    const ease = (v) => Math.sign(v) * smoothstep(Math.abs(v), 0.04, 0.9);
    this.panTo.set(ease(nx) * px, -ease(ny) * (ny < 0 ? pf : pz));
    this.leanTo.set(-nx * 1.7, -ny * 1.0);
  }

  update(dt) {
    const c = this.cur;
    if (this.orbiting) {
      const o = this.orbiting, s = this._fit(o.v);
      o.t = Math.min(o.dur, o.t + dt);
      const lead = 4.6, e = smoothstep(o.t, 0, lead), u = clamp((o.t - lead * 0.55) / (o.dur - lead * 0.55), 0, 1), su = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
      const k = 1 - Math.exp(-dt * (0.12 + 2.6 * e * e));
      c.t.lerp(s.t, k); c.dist = lerp(c.dist, s.dist, k); c.pitch = lerp(c.pitch, s.pitch + 10 - 14 * Math.sin(u * Math.PI), k); c.fov = lerp(c.fov, s.fov, k);
      c.yaw = lerp(c.yaw, lerp(o.from, o.to, su), k);
      if (o.t >= o.dur) { this.orbiting = null; o.done?.(); }
    } else {
      if (this.k < 1) this.k = Math.min(1, this.k + dt / this.dur);
      const k = this.k, e = k * k * k * (k * (k * 6 - 15) + 10), { a, b } = this, f = 1 - Math.exp(-dt * 9);
      this.sy += (this.yaw - this.sy) * f; this.sp += (this.pitch - this.sp) * f; this.sz += (this.zoom - this.sz) * f;
      if (k < 1) this.pan.set(0, 0); else this.pan.lerp(this.panTo, 1 - Math.exp(-dt * 2.6));
      c.yaw = lerp(a.yaw, b.yaw, e) + this.sy; c.pitch = lerp(a.pitch, b.pitch, e) + this.sp + Math.sin(e * Math.PI) * 3;
      c.dist = lerp(a.dist, b.dist, e) * this.sz + Math.sin(e * Math.PI) * 1.6; c.fov = lerp(a.fov, b.fov, e);
      c.t.lerpVectors(a.t, b.t, e);
      const yw = rad(c.yaw);
      { c.t.x += Math.cos(yw) * this.pan.x + Math.sin(yw) * this.pan.y; c.t.z += -Math.sin(yw) * this.pan.x + Math.cos(yw) * this.pan.y; }
    }
    // from the sides the wall is in the way: look over it, not at it
    if (this.view === FREE && !this.orbiting) c.pitch = Math.max(c.pitch, lerp(8, 27, smoothstep(Math.abs(c.yaw), 48, 78)));
    this.shake *= Math.exp(-dt * 8);
    const y = rad(c.yaw), p = rad(c.pitch), cam = this.cam;
    const dx = Math.sin(y) * Math.cos(p), dy = Math.sin(p), dz = Math.cos(y) * Math.cos(p);
    let d = c.dist;
    if (this.view !== FREE) { // stay inside the side walls: come closer instead of passing through
      const lim = 12.1 * Math.sign(dx), far = c.t.x + dx * d;
      if (Math.abs(far) > 12.1 && c.t.y + dy * d < 7 && c.t.z + dz * d < 10.5) d = Math.max(2.5, (lim - c.t.x) / dx);
    }
    cam.position.set(c.t.x + dx * d, c.t.y + dy * d, c.t.z + dz * d);
    cam.lookAt(c.t);
    this.lean.lerp(this.orbiting ? ZERO : this.leanTo, 1 - Math.exp(-dt * 2.2));
    cam.rotateOnWorldAxis(UP, rad(this.lean.x)); cam.rotateX(-rad(this.lean.y));
    if (this.shake > 0.0005) { cam.rotateX((Math.random() - 0.5) * this.shake); cam.rotateY((Math.random() - 0.5) * this.shake); }
    if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
  }

  /** Aspect changed: refit the current view. */
  refit() { if (!this.orbiting && this.view !== FREE) { const s = this._fit(this.view); this.b = s; if (this.k >= 1) this.a = s; } }
}

