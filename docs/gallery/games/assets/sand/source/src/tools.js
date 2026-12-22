import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { studioMaterial, matteMaterial, GLSL_COMMON, waveZ, waveD } from './lib.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;

/** Merge primitives, each with its own linear vertex colour. */
export function assemble(parts) {
  const list = parts.map(({ geo, color = 0xffffff, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] }) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return out;
}

/** Wind every triangle the way its normals point, so hidden back sides can be culled. */
function orient(g) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); b.cross(d);
    m.set(0, 0, 0); for (let k = 0; k < 3; k++) m.add(a.fromBufferAttribute(n, i + k));
    if (b.dot(m) < 0) for (const at of [p, n, c]) { const x = at.array, o = (i + 1) * 3, q = (i + 2) * 3; for (let k = 0; k < 3; k++) { const t = x[o + k]; x[o + k] = x[q + k]; x[q + k] = t; } }
  }
  return g;
}

// ------------------------------------------------------------------ polished steel
/**
 * The only mirror in the picture. Reflections are computed, not looked up: the overhead softbox, a
 * strip light, a black flag and the sand table are placed in the room, so highlights slide over the
 * blade as it moves.
 */
export function steelMaterial(wavy = false) {
  return studioMaterial({
    height: false, side: THREE.FrontSide,
    uniforms: { uSand: { value: new THREE.Color(1, 1, 1) }, uWavy: { value: wavy ? 1 : 0 }, uDust: { value: 0 }, uDustCol: { value: new THREE.Color(1, 1, 1) } },
    vertex: /* glsl */ `
      varying vec3 vP, vN, vO;
      void main() { vO = position; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragment: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uBg, uSand, uDustCol; uniform float uWavy, uDust;
      varying vec3 vP, vN, vO;
      float win(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
      vec3 room(vec3 p, vec3 d) {
        // most of the lighting kit travels with the camera, so the blade keeps its contrast from any side
        float az = atan(d.x, d.z) + 0.75 * (atan(cameraPosition.x, cameraPosition.z) + 0.43), el = asin(clamp(d.y, -1.0, 1.0));
        vec3 wall = mix(uBg * 0.74, vec3(0.36, 0.38, 0.42), smoothstep(0.02, 0.60, el));
        wall = mix(wall, uBg * 0.98, smoothstep(0.1, -0.45, d.z)); // behind the knife hangs the lit backdrop
        vec3 ground = uBg * 0.80;
        if (d.y < -0.01) {
          vec3 h = p + d * ((p.y - 0.4) / -d.y);
          ground = mix(ground, uSand * 0.66, smoothstep(5.5, 2.2, length((h.xz - vec2(0.0, 1.2)) * vec2(1.0, 0.8))));
        }
        vec3 c = mix(ground, wall, smoothstep(-0.05, 0.06, el));
        if (d.y > 0.02) {
          vec2 h = p.xz + d.xz * ((10.0 - p.y) / d.y);
          float m = win(h.x, -9.0, 6.0, 0.8) * win(h.y, -5.0, 11.0, 0.9);
          c = mix(c, vec3(1.18), m);
        }
        // what stands around the camera: a broad grey card, a black flag, two strip lights
        float tall = win(el, -0.55, 0.55, 0.10);
        if (uWavy > 0.5) { // on the corrugated blade every ridge mirrors the whole room: broad, soft shapes only
          tall = win(el, -0.75, 0.70, 0.20);
          c = mix(c, vec3(0.62, 0.64, 0.68), 0.45 * tall);
          c = mix(c, vec3(0.94, 0.95, 0.97), win(az, 0.30, 1.25, 0.28) * tall * 0.92);
          c = mix(c, vec3(0.20, 0.21, 0.25), win(az, -1.15, -0.30, 0.30) * tall * 0.62);
          return c;
        }
        c = mix(c, vec3(0.50, 0.52, 0.56), win(az, -0.10, 0.90, 0.12) * tall * 0.55);
        c = mix(c, vec3(0.10, 0.105, 0.13), win(az, 0.47, 0.60, 0.055) * tall * 0.80);
        c = mix(c, vec3(1.20), win(az, 0.25, 0.375, 0.030) * tall * 0.95);
        c = mix(c, vec3(0.16, 0.17, 0.20), win(az, 0.13, 0.19, 0.05) * tall * 0.55);
        c = mix(c, vec3(1.05), win(az, 0.655, 0.70, 0.020) * tall * 0.85);
        return c;
      }
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
        // grinding lines run from spine to edge
        float g1 = texture(uGrain, vec3(vO.x * 0.9, vO.y * 0.012, 0.3)).r - 0.5, g2 = texture(uGrain, vec3(vO.x * 0.31, vO.y * 0.006, 0.7)).r - 0.5;
        n = normalize(n + vec3(g1 * 0.018 + g2 * 0.020, g2 * 0.008, 0.0));
        vec3 r = reflect(-v, n);
        vec3 c = room(vP, r) * 0.6 + 0.2 * room(vP, normalize(r + vec3(0.05, 0.03, 0.0))) + 0.2 * room(vP, normalize(r - vec3(0.05, 0.03, 0.0)));
        c *= vec3(0.955, 0.97, 0.99);
        float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
        c = mix(c, vec3(1.0), f * 0.5);
        c = mix(c, uBg * 1.02, smoothstep(0.42, 0.10, dot(n, v))); // at a grazing angle steel mirrors the backdrop behind it
        // a little sand stays on the steel near the edge, thinning out upwards
        if (uDust > 0.0 && vO.x < 2.2) {
          float k = texture(uGrain, vO * vec3(1.7, 1.5, 1.0)).a * 0.75 + texture(uGrain, vO * vec3(0.12, 0.10, 1.0) + 0.4).a * 0.40;
          float d = smoothstep(0.0, 0.10, k - (0.86 - 0.20 * uDust + vO.y * 0.85));
          c = mix(c, uDustCol * (0.80 + 0.45 * (k - 0.6)), d * 0.85);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

const HEEL = 2.75, TIP = -2.95, BLADE_H = 1.5;
const spineY = (x) => {
  if (x > -1.5) return BLADE_H - 0.05 * smooth(-x, -1, 1.5);
  const t = clamp((-1.5 - x) / (-1.5 - TIP), 0, 1);
  return lerp(BLADE_H - 0.05, 0.12, 1 - Math.sqrt(1 - t * t));
};

/** Blade in the XY plane, edge on y = 0. `wavy` gives the crinkle cutter. */
function bladeGeometry(wavy) {
  const nx = wavy ? 300 : 110, ny = 18, pos = [], nor = [], idx = [];
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, x = lerp(TIP, HEEL, wavy ? u : 1 - (1 - u) ** 1.0);
      const top = spineY(x), wz = wavy ? 1 : 0;
      for (let j = 0; j <= ny; j++) {
        // rows: edge bevel, flank, rounded spine
        const v = j / ny, y = v < 0.2 ? (v / 0.2) * 0.17 * (top / BLADE_H) : v < 0.85 ? lerp(0.17 * (top / BLADE_H), top - 0.03, (v - 0.2) / 0.65) : top - 0.03 + 0.03 * Math.sin((v - 0.85) / 0.15 * Math.PI / 2);
        const body = clamp(y / (0.17 * (top / BLADE_H)), 0, 1);
        let th = 0.030 * body + 0.018 * clamp(y / BLADE_H, 0, 1), n;
        if (v < 0.2) n = [0, -0.17, 1]; else if (v < 0.85) n = [0, (y / top - 0.45) * 0.20, 1];
        else { const a = (v - 0.85) / 0.15 * Math.PI / 2; th *= Math.cos(a) * 0.999 + 0.001; n = [0, Math.sin(a), Math.cos(a)]; }
        n[0] += (x - 0.2) * 0.022; // a breath of curvature along the blade stretches the highlights
        const fade = wz * (1 - smooth(y, 1.05, 1.42)) * (1 - smooth(x, 2.25, 2.68)); // smooth steel along the spine and at the heel
        n[0] -= waveD(x) * fade * side;
        const l = Math.hypot(...n);
        pos.push(x, y, side * th + waveZ(x) * fade); nor.push(n[0] / l, n[1] / l, side * n[2] / l);
      }
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = start + i * (ny + 1) + j, b = a + ny + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Tapered, slightly bellied grip swept along a gentle curve. */
function gripGeometry(path, radius, seg = 40, around = 28) {
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = path(t), q = path(Math.min(1, t + 0.01)), o = path(Math.max(0, t - 0.01));
    let dx = q[0] - o[0], dy = q[1] - o[1]; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    const [ry, rz] = radius(t), [ry2] = radius(Math.min(1, t + 0.01));
    const sl = -(ry2 - ry) / 0.01 / 2.8;
    for (let k = 0; k <= around; k++) {
      const a = k / around * Math.PI * 2, e = 0.82; // superellipse: flat cheeks, soft corners
      const c = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, s = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e;
      pos.push(p[0] - dy * c * ry, p[1] + dx * c * ry, s * rz);
      let nu = c / Math.max(ry, 0.02), nz = s / Math.max(rz, 0.02); const m = Math.hypot(nu, nz) || 1; nu /= m; nz /= m;
      const n = [-dy * nu + dx * sl, dx * nu + dy * sl, nz], ln = Math.hypot(...n);
      nor.push(n[0] / ln, n[1] / ln, n[2] / ln);
    }
  }
  for (let i = 0; i < seg; i++) for (let k = 0; k < around; k++) {
    const a = i * (around + 1) + k, b = a + around + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Handle rises to the upper right, as if held from there. */
const gripPath = (t) => [3.02 + t * 2.75, 0.98 + t * 0.92 + 0.10 * Math.sin(t * Math.PI) - 0.12 * t * t];
const gripRadius = (t) => {
  const cap = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.94) / 0.06) ** 2)) * Math.min(1, Math.sqrt(t / 0.012 + 0.15));
  const belly = 0.27 + 0.055 * Math.sin(t * Math.PI * 1.15 + 0.2) + 0.05 * smooth(t, 0.75, 0.98);
  return [belly * cap, (0.17 + 0.035 * Math.sin(t * Math.PI)) * cap];
};

/** Steel between blade and grip, and the cap at the end of the grip: short sections of the same sweep. */
const bolsterPath = (t) => gripPath(-0.165 + 0.195 * t);
const bolsterRadius = (t) => [lerp(0.46, 0.292, smooth(t, 0, 0.7)) + 0.018 * smooth(t, 0.72, 0.80), lerp(0.030, 0.196, smooth(t, 0.04, 0.72)) + 0.014 * smooth(t, 0.72, 0.80)];
const capPath = (t) => gripPath(0.945 + 0.062 * t);
const capRadius = (t) => { const k = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.35) / 0.65) ** 2)) * Math.min(1, 0.6 + t * 8), [a, b] = gripRadius(0.93); return [a * 1.035 * k, b * 1.05 * k]; };

export class Knife {
  constructor(parent, wavy) {
    this.wavy = wavy;
    this.group = new THREE.Group();
    this.steel = steelMaterial(wavy);
    const rivets = [0.2, 0.47, 0.74].map((t) => { const p = gripPath(t); return { geo: new THREE.SphereGeometry(0.075, 18, 12), pos: [p[0], p[1] + 0.01, 0.185], scale: [1, 1, 0.35] }; });
    const metal = orient(assemble([
      { geo: bladeGeometry(wavy) },
      { geo: gripGeometry(bolsterPath, bolsterRadius, 26, 36) },
      { geo: gripGeometry(capPath, capRadius, 16, 32) },
      ...rivets,
    ]));
    this.blade = new THREE.Mesh(metal, this.steel);
    this.gripMat = matteMaterial({ color: 0xee8fa8, grain: 0.05, sheen: 0.10, height: false });
    this.grip = new THREE.Mesh(gripGeometry(gripPath, gripRadius), this.gripMat);
    this.group.add(this.blade, this.grip);
    for (const m of [this.blade, this.grip]) m.frustumCulled = false;
    parent.add(this.group);
  }
  /** Sand sticking to the blade: 0 clean .. 1. */
  setDust(k, color) { this.steel.uniforms.uDust.value = k; if (color) this.steel.uniforms.uDustCol.value.copy(color); }
  setColors(handle, sand) { this.gripMat.uniforms.uColor.value.copy(handle); this.steel.uniforms.uSand.value.copy(sand); }
}

export class Plate {
  constructor(parent) {
    this.group = new THREE.Group();
    this.mat = matteMaterial({ color: 0xffffff, vertexColors: true, grain: 0.06, height: false });
    this.mesh = null; this.hx = 2; this.hz = 2;
    parent.add(this.group);
  }
  /** Board big enough for a footprint of w × l. */
  build(w, l, handle) {
    if (this.mesh) { this.mesh.geometry.dispose(); this.group.remove(this.mesh); }
    const c = handle.getHex(), light = handle.clone().lerp(new THREE.Color(1, 1, 1), 0.62).getHex();
    // a slab with a soft edge, a shallow frame set into its top, and one turned knob
    const iw = w - 0.75, il = l - 0.75, bar = 0.13, y = 0.285;
    const knob = new THREE.SplineCurve([[0.001, 1.98], [0.22, 1.95], [0.42, 1.78], [0.485, 1.55], [0.40, 1.30], [0.245, 1.08], [0.20, 0.86], [0.23, 0.64], [0.40, 0.46], [0.70, 0.375], [0.84, 0.33], [0.85, 0.27]].map(([r, h]) => new THREE.Vector2(r, h))).getPoints(60).reverse();
    const ring = new THREE.TorusGeometry(0.225, 0.035, 12, 40);
    this.mesh = new THREE.Mesh(assemble([
      { geo: new RoundedBoxGeometry(w, 0.28, l, 6, 0.13), color: light, pos: [0, 0.14, 0] },
      { geo: new RoundedBoxGeometry(iw + bar, 0.06, bar, 3, 0.028), color: c, pos: [0, y, il / 2] }, { geo: new RoundedBoxGeometry(iw + bar, 0.06, bar, 3, 0.028), color: c, pos: [0, y, -il / 2] },
      { geo: new RoundedBoxGeometry(bar, 0.06, il, 3, 0.028), color: c, pos: [iw / 2, y, 0] }, { geo: new RoundedBoxGeometry(bar, 0.06, il, 3, 0.028), color: c, pos: [-iw / 2, y, 0] },
      { geo: new THREE.LatheGeometry(knob, 56), color: c },
      { geo: ring, color: light, pos: [0, 0.80, 0], rot: [Math.PI / 2, 0, 0] },
    ]), this.mat);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.hx = w / 2; this.hz = l / 2;
  }
}

/** Wide rubber scraper used to clear the table. */
export class Scraper {
  constructor(parent) {
    this.group = new THREE.Group();
    this.mat = matteMaterial({ color: 0xffffff, vertexColors: true, grain: 0.06 });
    this.len = 9.6;
    this.mesh = null;
    this.group.visible = false;
    parent.add(this.group);
  }
  build(handle) {
    if (this.mesh) { this.mesh.geometry.dispose(); this.group.remove(this.mesh); }
    const c = handle.getHex(), light = handle.clone().lerp(new THREE.Color(1, 1, 1), 0.6).getHex(), L = this.len;
    this.mesh = new THREE.Mesh(assemble([
      { geo: new RoundedBoxGeometry(0.09, 0.56, L, 3, 0.04), color: light, pos: [0.0, 0.28, 0] },
      { geo: new RoundedBoxGeometry(0.26, 0.24, L + 0.1, 5, 0.10), color: c, pos: [-0.04, 0.60, 0] },
      { geo: new THREE.CylinderGeometry(0.13, 0.15, 0.5, 24), color: light, pos: [-0.16, 0.86, 0], rot: [0, 0, 0.5] },
      { geo: new THREE.CapsuleGeometry(0.20, 1.25, 10, 24), color: c, pos: [-0.66, 1.78, 0], rot: [0, 0, 0.5] },
    ]), this.mat);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }
}
