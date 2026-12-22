import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HEADS } from '../config.js';
import { shared, inkMaterial, outlineMaterial, shadowMaterial, hull } from '../ink.js';

const MAXT = 9, LENGTH = 8.2;
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const clean = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };

/** Wooden rake in middle ink. Follows a Rake body; owns no logic beyond looking alive. */
export class RakeModel {
  constructor(scene, garden) {
    this.garden = garden;
    this.root = new THREE.Group();
    scene.add(this.root);
    // wood in middle ink: bristle marks along the grain, a worn light edge, dense in the shade
    const timber = (along, across, extra = {}) => inkMaterial({
      ...extra,
      main: /* glsl */ `
        float al = ${along}; vec2 ac = ${across};
        float g1 = vnoise3(vec3(ac * 15., al * .9)), g2 = vnoise3(vec3(ac * 44., al * 2.6 + 9.));
        float grain = g1 * .6 + g2 * .4;
        float v = nl * .5 + .5 + (grain - .5) * .20;
        float lit = ss(.70, .80, v), dark = 1. - ss(.40, .47, v);
        ink = mix(.70, .45, lit);
        ink = mix(ink, .92, dark);
        // the brush runs dry on the light side
        ink -= lit * smoothstep(.58, .70, g2) * .22;
        ink += (1. - dark) * smoothstep(.60, .72, g1) * .14;
        wet = .25;`,
    });
    const wood = timber('vP.x * 2.6', 'vP.yz'), woodY = timber('vP.y', 'vP.xz');
    // the pole is a spring: the far end lags behind or swings past, the same in wood, outline and shadow
    this.flex = { value: new THREE.Vector2() };
    const spring = { uniforms: { uFlex: this.flex }, vDecl: 'uniform vec2 uFlex;', vMain: `p.xy += uFlex * pow(max(p.z, 0.) / ${LENGTH.toFixed(1)}, 1.8);` };
    const woodZ = timber('vP.z', 'vP.xy', spring);
    const line = outlineMaterial({ width: 0.026, ink: 0.97, wobble: 0.5 });
    const fine = outlineMaterial({ width: 0.015, ink: 0.97, wobble: 0.4 });
    const shade = shadowMaterial({ ink: 0.22 });
    const trio = (g, parent, mat = wood, edge = line, cast = shade) => {
      const s = new THREE.Mesh(g, cast); s.renderOrder = -4; s.frustumCulled = false;
      const m = new THREE.Group();
      m.add(new THREE.Mesh(g, mat), new THREE.Mesh(hull(g), edge), s);
      parent.add(m);
      return m;
    };

    // head: a board, its ends slightly rounded; unit width along x
    this.headG = new THREE.Group();
    this.root.add(this.headG);
    const bar = new RoundedBoxGeometry(1, 0.2, 0.17, 3, 0.045);
    this.bar = trio(bar, this.headG);
    this.bar.position.y = 0.36;

    // teeth: tapered pegs, bevelled in the direction of travel
    const peg = new THREE.CylinderGeometry(0.062, 0.028, 0.44, 8, 3);
    peg.translate(0, -0.22, 0);
    { const p = peg.attributes.position; for (let i = 0; i < p.count; i++) { const y = -p.getY(i) / 0.44; p.setZ(i, p.getZ(i) * (1 - 0.3 * y) + 0.07 * y * y); } peg.computeVertexNormals(); }
    const pegHull = hull(peg);
    this.teeth = [woodY, fine, shade].map((m) => {
      const i = new THREE.InstancedMesh(m === fine ? pegHull : peg, m, MAXT);
      i.frustumCulled = false; if (m === shade) i.renderOrder = -4;
      this.headG.add(i);
      return i;
    });

    // handle, tied to the head with cord
    this.arm = new THREE.Group();
    this.arm.rotation.order = 'YXZ';
    this.arm.position.y = 0.4;
    this.root.add(this.arm);
    const L = LENGTH, seg = 90;
    const pole = new THREE.CylinderGeometry(0.078, 0.064, L, 14, seg);
    { // a pole cut from a branch: faint bow, faint knots
      const p = pole.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / L + 0.5, k = 1 + 0.04 * Math.sin(y * 23) + [0.16, 0.39, 0.6, 0.8].reduce((a, n) => a + 0.2 * Math.exp(-(((y - n) / 0.009) ** 2)), 0) + (y > 0.985 ? 0.1 : 0);
        p.setXYZ(i, p.getX(i) * k + 0.09 * Math.sin(y * 3.1), p.getY(i), p.getZ(i) * k - 0.1 * Math.sin(y * 3.1));
      }
      pole.computeVertexNormals();
    }
    pole.rotateX(Math.PI / 2); pole.translate(0, 0, L / 2 - 0.12);
    trio(clean(pole), this.arm, woodZ, outlineMaterial({ width: 0.026, ink: 0.97, wobble: 0.5, ...spring }), shadowMaterial({ ink: 0.22, ...spring }));
    const cords = [];
    for (let i = 0; i < 5; i++) cords.push(clean(new THREE.TorusGeometry(0.085, 0.024, 6, 14).translate(0, 0, 0.16 + i * 0.045)));
    const cord = mergeGeometries(cords);
    const tie = inkMaterial({ main: 'ink = .97 - .5 * ss(.55, .8, nl); wet = .2;' });
    this.arm.add(new THREE.Mesh(cord, tie));
    const collar = clean(new RoundedBoxGeometry(0.26, 0.2, 0.28, 2, 0.05));
    trio(collar, this.arm);

    this.w = 1; this.n = 7; this.hop = 0; this.yaw = 0; this.tilt = 0.5; this.idle = 0; this.mime = 0; this.over = 0;
    this.jolt = 0; // 0..1: crossing old grooves
    this.aside = false; // held up out of the way while the board passes
    this.spring = new THREE.Vector2(); this.last = new THREE.Vector3();
    this.leave = 0; // 0 in play … 1 walked out of the picture
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(1, 1, 1); this.E = new THREE.Euler();
    this.setHead('normal', true);
  }

  setHead(key, now = false) {
    const h = HEADS[key];
    this.n = h.n; this.goal = (h.n - 1) * h.sp;
    if (now) { this.w = this.goal; this.hop = 0; } else this.hop = 1;
  }

  /** @param azimuth camera angle around y: the handle always points back to the player */
  update(dt, rake, azimuth, t, beckon = false) {
    this.w += (this.goal - this.w) * (1 - Math.exp(-dt * 14));
    this.hop *= Math.exp(-dt * 5);
    const speed = rake.speed, pull = Math.min(1, speed / 5.6);
    const half = this.w / 2;
    const bob = rake.lift * 0.05 * Math.sin(t * 1.6);
    // gravel makes the wood tremble, old ridges knock it about
    const buzz = pull * (0.011 + 0.014 * this.jolt) + (speed > 0.02 ? 0.004 : 0);
    // nobody has touched it yet: now and then it mimes a stroke in the air
    this.idle = beckon ? this.idle + dt : 0;
    const m = (this.idle - 2.2) % 5.2, mime = beckon && this.idle > 2.2 && m < 2.1 ? Math.sin((m / 2.1) * Math.PI) ** 2 : 0;
    this.mime += (mime - this.mime) * (1 - Math.exp(-dt * 12));
    // carried over a stone it is held higher
    // (rising before it gets there: the way to where the hand points is known)
    const air = rake.state === 'idle' || rake.state === 'landing' || rake.state === 'hop', aim = rake.state === 'idle' ? rake.hoverAt : rake.land;
    let top = 0, ahead = 0;
    if (air) {
      top = this._under(rake.x, rake.z, rake.th, half);
      if (aim) { const dx = aim.x - rake.x, dz = aim.z - rake.z, d = Math.hypot(dx, dz), far = Math.min(1, 3.5 / (d || 1)); for (let i = 1; i <= 8; i++) ahead = Math.max(ahead, this._under(rake.x + (dx * far * i) / 8, rake.z + (dz * far * i) / 8, rake.th, half)); }
    }
    const carry = rake.lift * (0.75 - 0.45 * this.mime), need = Math.max(top > 0 ? top + 0.4 - carry : 0, ahead > 0 ? ahead + 0.4 - carry : 0, this.aside ? 1.5 : 0);
    this.over += (need - this.over) * (1 - Math.exp(-dt * (need > this.over ? 16 : 7)));
    if (top > 0) this.over = Math.max(this.over, top + 0.24 - carry); // whatever happens, not through it
    const vx = Math.sin(azimuth), vz = Math.cos(azimuth);
    // walking out: first up, above everything on the way to the player, then off
    const L = this.leave, ease = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); }, out = ease((L - 0.2) / 0.8);
    let way = 0;
    if (L > 0) for (let d = 0; d < 20; d += 0.4) for (let i = -2; i <= 2; i++) { const l = (i / 2) * (half + 0.2); way = Math.max(way, this.garden.tallAt(rake.x + vx * d + vz * l, rake.z + vz * d - vx * l)); }
    const y = carry + this.over + bob + this.hop * 0.35 + (way > 0 ? ease(L / 0.34) * (way + 0.3) : 0);
    this.root.position.set(
      rake.x + Math.cos(azimuth) * this.mime * 1.7 + vx * out * 26 + (Math.random() - 0.5) * buzz,
      y - 0.045 * (1 - rake.lift) + out * 2.5 + (Math.random() - 0.3) * pull * this.jolt * 0.03,
      rake.z - Math.sin(azimuth) * this.mime * 1.7 + vz * out * 26 + (Math.random() - 0.5) * buzz,
    );
    this.root.visible = L < 1;

    const c = Math.cos(rake.th), s = Math.sin(rake.th);
    this.headG.rotation.set(0, Math.atan2(c, s), 0);
    this.bar.scale.x = this.w + 0.34;
    for (let i = 0; i < this.n; i++) {
      const u = (i / (this.n - 1)) * 2 - 1;
      // the same spread the grooves get
      const lat = half * (u + (rake.bend * (u * u - 1)) / 2);
      this.P.set(-lat, 0.3, 0);
      this.E.set(0.12 * pull + (Math.random() - 0.5) * 0.05 * pull, 0, -rake.bend * u * 0.2);
      this.Q.setFromEuler(this.E);
      this.M.compose(this.P, this.Q, this.S);
      for (const m of this.teeth) m.setMatrixAt(i, this.M);
    }
    for (const m of this.teeth) { m.count = this.n; m.instanceMatrix.needsUpdate = true; }

    // handle: towards the player, leaning a little into the way the head faces…
    const phi = Math.atan2(c, s) - azimuth;
    const base = 0.43 + 0.07 * rake.lift - 0.05 * pull;
    const px = rake.x + vx * out * 26, pz = rake.z + vz * out * 26, hy = y + 0.4 + out * 2.5;
    const home = azimuth + 0.34 * Math.sin(2 * phi);
    // …and never through a stone: swing aside or lift, whichever is less trouble
    // (looking up to half a second ahead, so the hands start before the stone is there)
    const free = (yaw) => { let m = 0; for (const t of speed > 0.3 ? [0, 0.16, 0.34, 0.52] : [0]) m = Math.max(m, this._clear(px + c * speed * t, pz + s * speed * t, hy, yaw)); return m; };
    let best = home, cost = 1e9;
    for (let o = -7; o <= 7; o++) {
      const yaw = home + o * 0.2, e = Math.abs(o) * 0.13 + Math.max(0, free(yaw) - base) * 1.5 + Math.abs(wrap(yaw - this.yaw)) * 0.12;
      if (e < cost) { cost = e; best = yaw; }
    }
    this.yaw += wrap(best - this.yaw) * (1 - Math.exp(-dt * 8));
    const now = this._clear(px, pz, hy, this.yaw), wish = Math.max(base, free(this.yaw)) + out * 0.9;
    this.tilt += (wish - this.tilt) * (1 - Math.exp(-dt * (wish > this.tilt ? 14 : 5)));
    if (this.tilt < now - 0.01) this.tilt = now - 0.01; // whatever happens, not through it

    // spring of the pole. Raking, the hand pulls ahead of the head; in the air the far end trails
    const R = this.root.position, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), idt = 1 / Math.max(dt, 1e-3);
    const ax = THREE.MathUtils.clamp((R.x - this.last.x) * idt, -30, 30), az = THREE.MathUtils.clamp((R.z - this.last.z) * idt, -30, 30);
    this.last.copy(R);
    const along = rake.lift < 0.3 ? 0.062 * Math.min(speed, 6) : 0, trail = rake.lift < 0.3 ? 0 : -0.022;
    const gx = (c * cy - s * sy) * along + (ax * cy - az * sy) * trail, gy = 0.3 * pull - 0.10 * rake.lift;
    const F = this.flex.value, V = this.spring, W = 15, Z = 0.32, h = Math.min(dt, 1 / 30);
    V.x += ((gx - F.x) * W * W - 2 * Z * W * V.x) * h; V.y += ((gy - F.y) * W * W - 2 * Z * W * V.y) * h;
    F.x += V.x * h; F.y += V.y * h;
    // last word: the pole as it is bent right now stays off the stones
    for (let n = 0; n < 5; n++) { const up = this._touching(R, F); if (up <= 0) break; this.tilt += up; }
    this.arm.rotation.set(-this.tilt, this.yaw, 0);

    // tell the stones where the head is
    const h2 = half + 0.17, g = this.root.position;
    shared.uSeeA.value.set(g.x - s * h2, g.y + 0.3, g.z + c * h2);
    shared.uSeeB.value.set(g.x + s * h2, g.y + 0.3, g.z - c * h2);
  }

  /** Highest thing under the head at a place. */
  _under(x, z, th, half) {
    let top = 0;
    const s = Math.sin(th), c = Math.cos(th), n = 8;
    for (let i = -n; i <= n; i++) { const l = (i / n) * (half + 0.22); for (let a = -0.1; a < 0.15; a += 0.1) top = Math.max(top, this.garden.tallAt(x - s * l + c * a, z + c * l + s * a)); }
    return top;
  }

  /** By how much the tilt is short of clearing the stones, following the bent pole. 0 = clear. */
  _touching(R, F) {
    const ct = Math.cos(this.tilt), st = Math.sin(this.tilt), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    let up = 0;
    for (let z = 0.2; z < LENGTH; z += 0.055) {
      const k = Math.pow(z / LENGTH, 1.8), ly = F.y * k, f = -ly * st + z * ct, y = R.y + 0.4 + ly * ct + z * st;
      for (let e = -0.09; e < 0.1; e += 0.09) { // centre and both flanks
        const lx = F.x * k + e, h = this.garden.tallAt(R.x + lx * cy + f * sy, R.z - lx * sy + f * cy);
        if (h > y - 0.12) up = Math.max(up, (h - y + 0.13) / z);
      }
    }
    return up;
  }

  /** Lowest tilt at which a handle in direction `yaw` passes over everything below it. */
  _clear(x, z, y, yaw) {
    const sx = Math.sin(yaw), sz = Math.cos(yaw);
    let t = 0;
    for (let d = 0.45; d < LENGTH; d += 0.16) {
      const h = this.garden.tallAt(x + sx * d, z + sz * d);
      if (h > 0) t = Math.max(t, Math.atan2(h + 0.22 - y, d));
    }
    return t;
  }
}
