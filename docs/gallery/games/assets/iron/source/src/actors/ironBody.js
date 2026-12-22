// How the iron moves: a heavy body pulled toward the pointer by a spring of limited strength.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const FEEL = {
  pull: 44, // spring toward the pointer
  damp: 6.0, // below critical, so it overshoots a little when the pointer stops
  force: 120, // strongest pull: slow to start and to turn round
  coast: 4.4, // friction after letting go
  wet: 0.25, // extra drag on cloth that is still wrinkled
  climb: 4.5, // a standing fold holds it back for a moment
  turn: 50, // heading spring
  turnDamp: 7.0, // low: the tail swings past and settles
  swing: 0.3, // sideways acceleration throws the tail out
  limX: 9.15,
  limZ: 6.0,
};

export class IronBody {
  constructor() { this.reset(); }

  reset(x = -6.4, z = 1.6, heading = -0.12) {
    Object.assign(this, {
      x, z, vx: 0, vz: 0, heading, spin: 0, tx: x, tz: z, held: false, grip: 0, reverse: false,
      lift: 1, liftV: 0, pitch: 0, bank: 0, speed: 0, still: 0, wave: 0, waveV: 0, thump: 9, wx: 1, wz: 0, ax: 0, az: 0, stroke: 0, sx: 1, sz: 0,
      dx: 0, dz: 0, dvx: 0, dvz: 0, // how far the cloth under the sole has been pulled along
    });
  }

  aim(x, z) {
    this.tx = clamp(x, -FEEL.limX, FEEL.limX);
    this.tz = clamp(z, -FEEL.limZ, FEEL.limZ);
  }

  /** @param ahead residual wrinkle 0..1 in front of the sole; @param under below it; @param snag a deep fold under the front edge */
  step(dt, ahead, under, snag = 0) {
    let ax = 0, az = 0;
    if (this.held) {
      this.grip = Math.min(1, this.grip + dt * 3.2);
      ax = (this.tx - this.x) * FEEL.pull;
      az = (this.tz - this.z) * FEEL.pull;
      const f = Math.hypot(ax, az), m = FEEL.force * (0.35 + 0.65 * this.grip);
      if (f > m) { ax *= m / f; az *= m / f; }
      const d = FEEL.damp * (1 + FEEL.wet * Math.max(ahead, under)) + FEEL.climb * snag;
      ax -= this.vx * d; az -= this.vz * d;
    } else {
      this.grip = 0;
      const d = FEEL.coast * (1 + FEEL.wet * under) + FEEL.climb * snag;
      ax = -this.vx * d; az = -this.vz * d;
    }
    this.vx += ax * dt; this.vz += az * dt;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (Math.abs(this.x) > FEEL.limX + 0.25) { this.x = Math.sign(this.x) * (FEEL.limX + 0.25); this.vx *= -0.15; }
    if (Math.abs(this.z) > FEEL.limZ + 0.25) { this.z = Math.sign(this.z) * (FEEL.limZ + 0.25); this.vz *= -0.15; }
    this.ax += (ax - this.ax) * Math.min(1, dt * 14);
    this.az += (az - this.az) * Math.min(1, dt * 14);
    const sp = this.speed = Math.hypot(this.vx, this.vz);

    // the nose leads whenever it can; only a stroke straight back is done heel first, and a slow
    // drift (settling after a stop) does not count as a change of mind
    let want = 0;
    if (sp > 0.6) {
      const dir = Math.atan2(this.vz, this.vx);
      let diff = wrap(dir - this.heading);
      if (!this.reverse && Math.abs(diff) > 2.0 && sp > 3.5) this.reverse = true;
      else if (this.reverse && Math.abs(diff) < 1.7) this.reverse = false;
      if (!this.reverse && Math.abs(diff) > 2.0) diff = 0;
      if (this.reverse) diff = wrap(diff - Math.PI);
      want = diff * Math.min(1, sp / 6);
    }
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    const side = -this.ax * s + this.az * c, along = this.ax * c + this.az * s;
    const kick = this.held ? side * FEEL.swing * (this.reverse ? -0.5 : 1) : side * 0.25;
    this.spin += (want * FEEL.turn + kick - this.spin * FEEL.turnDamp) * dt;
    this.spin = clamp(this.spin, -9, 9);
    this.heading = wrap(this.heading + this.spin * dt);

    // body language: nose dips when braking, leans in turns
    const k = 1 - Math.exp(-dt * 12);
    this.pitch += (clamp(-along * 0.0011, -0.07, 0.07) + snag * 0.06 * (this.reverse ? -1 : 1) - this.pitch) * k;
    this.bank += (clamp(side * 0.0012 + this.spin * 0.006, -0.08, 0.08) - this.bank) * k;

    // pressed down while held or still sliding, otherwise resting a little above the cloth
    const up = this.held || sp > 0.7 ? 0 : 1;
    this.liftV += ((up - this.lift) * (up ? 60 : 320) - this.liftV * (up ? 13 : 26)) * dt;
    this.lift = Math.max(0, this.lift + this.liftV * dt);
    if (this.lift === 0 && this.liftV < 0) this.liftV = 0;

    const pull = 0.013 * (1 - Math.min(1, this.lift));
    this.dvx += ((this.vx * pull - this.dx) * 260 - this.dvx * 13) * dt;
    this.dvz += ((this.vz * pull - this.dz) * 260 - this.dvz * 13) * dt;
    this.dx += this.dvx * dt; this.dz += this.dvz * dt;

    this.still = this.held && sp < 0.5 ? this.still + dt : 0;

    // rubbing back and forth: every reversal is a new stroke, and a new pass for the cloth below
    if (sp > 1.2) {
      const ux = this.vx / sp, uz = this.vz / sp;
      if (ux * this.sx + uz * this.sz < -0.2) { this.stroke++; this.sx = ux; this.sz = uz; }
      const q = 1 - Math.exp(-dt * 6);
      this.sx += (ux - this.sx) * q; this.sz += (uz - this.sz) * q;
    }

    // the crest of cloth piled up in front
    const goal = (0.08 + 0.66 * ahead) * clamp((sp - 0.4) / 6, 0, 1) * (1 - Math.min(1, this.lift));
    // springy: it piles up a touch too high when the iron sets off and wobbles flat when it stops
    this.waveV += ((goal - this.wave) * 120 - this.waveV * (goal > this.wave ? 15 : 9)) * dt;
    this.wave = Math.max(0, this.wave + this.waveV * dt);
    this.thump += dt;
    if (sp > 0.5) {
      const q = 1 - Math.exp(-dt * 13);
      const ux = this.vx / sp, uz = this.vz / sp;
      const mx = this.wx + (ux - this.wx) * q, mz = this.wz + (uz - this.wz) * q;
      const l = Math.hypot(mx, mz);
      if (l > 0.2) { this.wx = mx / l; this.wz = mz / l; } else { this.wx = ux; this.wz = uz; }
    }
  }
}
