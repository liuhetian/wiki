import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { YARD, POOL, LOW, STEPS, DOOR, TILE, C } from '../config.js';
import { SURF, createSurfaceMaterial, createPlainMaterial } from '../mat/surface.js';
import { DirtField } from '../dirt/field.js';
import { SurfGeo } from './surfgeo.js';
import { Builder } from '../core/geo.js';
import { noiseLayers, sampleLayer } from '../core/noise.js';

const T8 = Math.tan(Math.PI / 8);
/** Octagon "radius" of a point: the largest apothem-direction distance. */
export const oct = (x, z) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * Math.SQRT1_2);

/** The floor dips gently toward the drain. */
export function groundY(x, z) {
  const r = Math.hypot(x - YARD.drain.x, z - YARD.drain.z);
  const k = Math.max(0, 1 - r / 10);
  return -YARD.drain.dip * k * k;
}

const inSteps = (x, z, m = 0) => x > STEPS.x0 - m && x < STEPS.x1 + m && z < STEPS.zFront + m;
const inLow = (x, z, m = 0) => x > LOW.x0 - m && x < LOW.x1 + m && z < LOW.z1 + m;
/** Places on the floor covered by something built. */
export const isBuilt = (x, z, m = 0) => inSteps(x, z, m) || inLow(x, z, m) || oct(x - POOL.x, z - POOL.z) < POOL.out + m;

function octShape(a) {
  const s = new THREE.Shape(), r = a / Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) { const t = Math.PI / 8 + (i * Math.PI) / 4; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); }
  s.closePath();
  return s;
}

/** Ring with a rounded edge lying flat, top at y. */
function octRing(outer, inner, thick, y, bevel = 0.05) {
  const s = octShape(outer - bevel);
  s.holes.push(octShape(inner + bevel));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y - thick + bevel, 0);
  return g;
}

function archShape(w, h) { // rectangle with a semicircular top, total height h, centred on x
  const r = w / 2, s = new THREE.Shape();
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.closePath();
  return s;
}

/** Floor, pool, steps, low wall and the white walls: geometry, charts and colliders. */
export class Yard {
  constructor(scene, { dens = 24 } = {}) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.colliders = [];       // invisible meshes for aiming, userData.kind = what it sounds like
    this.footprints = [];      // circles on the floor hidden under props: [x, z, r]
    this._charts(dens);
  }

  _charts(dens) {
    const g = (this.ground = new DirtField({ width: Math.ceil(26 * dens) + 4 }));
    const { x0, x1, z0, z1, drain } = YARD;
    this.cGround = g.add({
      name: 'ground', region: 0, origin: [x0, 0, z0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0], w: x1 - x0, h: z1 - z0, dens, flow: 'drain',
      active: (x, y, z) => !isBuilt(x, z, 0.03) && Math.hypot(x - drain.x, z - drain.z) > drain.r * 0.9 && !this.footprints.some(([a, b, r]) => Math.hypot(x - a, z - b) < r),
    });

    const f = (this.field = new DirtField({ width: 512 }));
    const up = [0, 1, 0], fine = dens * 1.25;
    this.cVoid = f.add({ name: 'void', region: -1, origin: [0, 60, 0], u: [1, 0, 0], v: [0, 0, 1], w: 0.3, h: 0.3, weight: 0, load: () => [0, 0] });

    // ---- region 1: pool
    const { x, z, out, inn, h, floorY } = POOL;
    this.cOuter = []; this.cInner = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, nx = Math.cos(a), nz = Math.sin(a);
      const Lo = 2 * out * T8, Li = 2 * inn * T8;
      // u = up x n, so that u x up = n
      const uo = [nz, 0, -nx];
      this.cOuter.push(f.add({
        name: `poolOut${i}`, region: 1, origin: [x + nx * out - (uo[0] * Lo) / 2, 0, z + nz * out - (uo[2] * Lo) / 2], u: uo, v: up, w: Lo, h: h - 0.14, dens: fine, weight: i >= 5 ? 0.3 : 1,   // 5..7 face the back wall
        load: (px, py, pz, s, t) => [1.12 - t * 0.5, 1],
      }));
      const ui = [-nz, 0, nx];
      this.cInner.push(f.add({
        name: `poolIn${i}`, region: 1, origin: [x + nx * inn - (ui[0] * Li) / 2, floorY, z + nz * inn - (ui[2] * Li) / 2], u: ui, v: up, w: Li, h: h - 0.14 - floorY, dens: fine,
      }));
    }
    const o2 = out + 0.1;
    this.cRim = f.add({ name: 'poolRim', region: 1, origin: [x - o2, h, z - o2], u: [1, 0, 0], v: [0, 0, 1], n: up, w: o2 * 2, h: o2 * 2, dens, flow: 'still', active: (px, py, pz) => { const d = oct(px - x, pz - z); return d > inn - 0.08 && d < out + 0.08; } });
    this.cFloor = f.add({ name: 'poolFloor', region: 1, origin: [x - inn, floorY, z - inn], u: [1, 0, 0], v: [0, 0, 1], n: up, w: inn * 2, h: inn * 2, dens, flow: 'pool', active: (px, py, pz) => { const d = oct(px - x, pz - z); return d < inn && Math.hypot(px - x, pz - z) > 0.52; }, load: () => [0.8, 1] });

    // ---- region 2: steps, low wall, door
    this.cTread = []; this.cRiser = [];
    const { x0: sx0, x1: sx1, n, rise, tread, zFront } = STEPS, sw = sx1 - sx0;
    for (let i = 0; i < n; i++) {
      const zf = zFront - i * tread, y = (i + 1) * rise, depth = i < n - 1 ? tread : zf - z0;
      this.cRiser.push(f.add({ name: `riser${i}`, region: 2, origin: [sx0, i * rise, zf], u: [1, 0, 0], v: up, w: sw, h: rise, dens: dens * 1.5 }));
      this.cTread.push(f.add({ name: `tread${i}`, region: 2, origin: [sx0, y, zf - depth], u: [1, 0, 0], v: [0, 0, 1], n: up, w: sw, h: depth, dens, flow: 'front' }));
    }
    const under = (px, y, pz) => pz < zFront && y < Math.min(n, Math.floor((zFront - pz) / tread) + 1) * rise;
    this.cCheekL = f.add({ name: 'cheekL', region: 2, weight: 0, origin: [sx0, 0, z0], u: [0, 0, 1], v: up, n: [-1, 0, 0], w: zFront - z0, h: STEPS.top, dens: 16, active: under });
    this.cCheekR = f.add({ name: 'cheekR', region: 2, weight: 0, origin: [sx1, 0, z0], u: [0, 0, 1], v: up, n: [1, 0, 0], w: zFront - z0, h: STEPS.top, dens: 16, active: under });
    const lw = LOW.x1 - LOW.x0;
    this.cLowF = f.add({ name: 'lowFront', region: 2, origin: [LOW.x0, 0, LOW.z1], u: [1, 0, 0], v: up, w: lw, h: LOW.h - 0.14, dens: fine, load: (a, b, c, s, t) => [1.12 - t * 0.5, 1] });
    this.cLowT = f.add({ name: 'lowTop', region: 2, origin: [LOW.x0 - 0.08, LOW.h, LOW.z0], u: [1, 0, 0], v: [0, 0, 1], n: up, w: lw + 0.08, h: LOW.z1 - LOW.z0 + 0.08, dens, flow: 'front' });
    this.cLowE = f.add({ name: 'lowEnd', region: 2, origin: [LOW.x0, 0, z0], u: [0, 0, 1], v: up, n: [-1, 0, 0], w: LOW.z1 - z0, h: LOW.h, dens, weight: 0 });
    const inArch = (x, y, m) => { const dx = Math.abs(x - DOOR.x), r = DOOR.w / 2 + m, cy = STEPS.top + DOOR.h - DOOR.w / 2; return dx < r && (y < cy || Math.hypot(dx, y - cy) < r); };
    this.cDoor = f.add({ name: 'door', active: (x, y) => inArch(x, y, -0.03), region: 2, origin: [DOOR.x - DOOR.w / 2, STEPS.top, z0], u: [1, 0, 0], v: up, w: DOOR.w, h: DOOR.h, dens: 28, load: (a, b, c, s, t) => [0.9 - t * 0.28, 1] });

    // ---- bonus: damp stains creeping up the white walls. Washable any time, melt away with the floor.
    const band = 3.0, { low, mid } = noiseLayers();
    const stain = (s, t) => { const k = 1 - t / band + (sampleLayer(low, s * 0.03 + 0.2, 0.37) - 0.5) * 0.85 + (sampleLayer(mid, s * 0.06, t * 0.02) - 0.5) * 0.5, e = Math.max(0, Math.min(1, (band - t) * 1.6)); return [e * Math.max(0, k * 1.55 - 0.5), e * Math.max(0, k * 1.75 - 0.38)]; };
    const wall = (name, origin, u, n, w) => f.add({ name, active: (x, y, z) => !isBuilt(x, z + (n[2] ? 0.05 : 0), 0) || y > 2.2, region: 0, weight: 0, origin, u, v: up, n, w, h: YARD.wallH, dens: 12, load: (a, b, c, s, t) => stain(s, t) });
    this.cWallB = wall('wallBack', [x0, 0, z0], [1, 0, 0], [0, 0, 1], x1 - x0);
    this.cWallL = wall('wallLeft', [x0, 0, z0], [0, 0, 1], [1, 0, 0], z1 - z0);
    this.cWallR = wall('wallRight', [x1, 0, z0], [0, 0, 1], [-1, 0, 0], z1 - z0);
    this.cPortal = f.add({ name: 'portal', active: (x, y) => !inArch(x, y, 0.05), region: 2, weight: 0, origin: [DOOR.x - DOOR.portalW / 2, STEPS.top, z0 + 0.3], u: [1, 0, 0], v: up, w: DOOR.portalW, h: DOOR.portalH - STEPS.top, dens: 14, load: (a, b, c, s, t) => { const k = Math.max(0, 1 - t / 2.2); return [Math.max(0, k * 1.4 - 0.5), Math.max(0, k * 1.6 - 0.3)]; } });
  }

  /** Smaller areas hold on a little harder, so each takes about a minute. */
  _harden() { for (const c of this.field.charts) c.hard = c.region === 1 ? 2.2 : c.region === 2 ? 1.6 : 1; }

  /** Call after props registered their footprints. */
  build() {
    this._harden(); this.ground.seal(); this.field.seal();
    this._ground(); this._pool(); this._stepsAndWall(); this._walls(); this._door(); this._drain();
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
    this.groundMesh = mk(this.sgGround.build(), createSurfaceMaterial(this.ground, { ground: true }));
    this.groundMesh.castShadow = false;
    this.mat = createSurfaceMaterial(this.field);
    this.mesh = mk(this.sg.build(), this.mat);
    this.doorMesh = new THREE.Mesh(this.sgDoor.build(), this.mat);
    this.doorMesh.castShadow = this.doorMesh.receiveShadow = true;
    this.doorPivot.add(this.doorMesh);
  }

  collider(geo, kind, pos = [0, 0, 0]) {
    const m = new THREE.Mesh(geo, HIDDEN);
    m.position.set(...pos);
    m.updateMatrixWorld(true);
    m.userData.kind = kind;
    this.colliders.push(m);
    return m;
  }

  _ground() {
    const sg = (this.sgGround = new SurfGeo(this.ground));
    const { x0, x1, z0, z1 } = YARD;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 40, 28);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    sg.add(g, { chart: this.cGround, kind: SURF.tile, region: 0, tile: (v) => [(v.x - x0) / TILE, (v.z - z0) / TILE] });
    const col = new THREE.PlaneGeometry(x1 - x0, z1 - z0); col.rotateX(-Math.PI / 2);
    this.collider(col, 'ground');
    const front = new THREE.PlaneGeometry(90, 24); front.rotateX(-Math.PI / 2); this.collider(front, 'ground', [0, 0.0, z1 + 12]);   // the paving outside
    this.sg = new SurfGeo(this.field);
  }

  _pool() {
    const { x, z, out, inn, h, floorY } = POOL, sg = this.sg, R = 1;
    for (let i = 0; i < 8; i++) {
      const co = this.cOuter[i], ci = this.cInner[i];
      const tile = (c, k) => (p) => [((p.x - c.O.x) * c.U.x + (p.z - c.O.z) * c.U.z) / (c.w / 3), (p.y - c.O.y) / (c.w / 3) + k];
      // corners overlap by a hair: faces that only just meet let pin-pricks of light through
      const wide = (c) => c.O.clone().addScaledVector(c.U, -0.006).toArray();
      sg.quad(wide(co), co.U.toArray(), [0, 1, 0], co.w + 0.012, h - 0.1, { chart: co, kind: SURF.tile, region: R, tile: tile(co, 0) }, 3, 1);
      sg.quad(wide(ci), ci.U.toArray(), [0, 1, 0], ci.w + 0.012, h - 0.1 - floorY, { chart: ci, kind: SURF.tile, region: R, tile: tile(ci, 0.2) }, 3, 1);
    }
    const ring = octRing(out + 0.09, inn - 0.07, 0.15, h);
    ring.translate(x, 0, z);
    sg.add(ring, { chart: this.cRim, kind: SURF.stone, region: R });
    const fl = new THREE.ShapeGeometry(octShape(inn)); fl.rotateX(-Math.PI / 2); fl.translate(x, floorY, z);
    sg.add(fl, { chart: this.cFloor, kind: SURF.tile, region: R, tile: (p) => [(p.x - x) / 0.92 + 0.5, (p.z - z) / 0.92 + 0.5] });

    const ringC = octRing(out + 0.06, inn, h, h, 0.01); this.collider(ringC, 'ground', [x, 0, z]).userData.over = true;
    const flC = fl.clone(); this.collider(flC, 'ground').userData.over = true;
    const wt = fl.clone(); this.waterTop = this.collider(wt, 'water', [0, POOL.water - floorY, 0]); this.waterTop.userData.over = true; this.waterTop.layers.set(1);   // layer 0 once the pool is full
  }

  _stepsAndWall() {
    const sg = this.sg, R = 2;
    const { x0, x1, n, rise, tread, zFront } = STEPS, w = x1 - x0, z0 = YARD.z0;
    const tw = w / 15;
    for (let i = 0; i < n; i++) {
      const zf = zFront - i * tread, y = (i + 1) * rise, depth = i < n - 1 ? tread : zf - z0;
      sg.quad([x0, i * rise, zf], [1, 0, 0], [0, 1, 0], w, rise - 0.05, { chart: this.cRiser[i], kind: SURF.tile, region: R, tile: (p) => [(p.x - x0) / tw, (p.y - i * rise + 0.03) / tw] }, 4, 1);
      const slab = new RoundedBoxGeometry(w + 0.06, 0.1, depth + 0.14, 3, 0.035);   // overhangs in front, tucks under the next riser behind
      slab.translate((x0 + x1) / 2, y - 0.05, zf - depth / 2);
      const ch = this.cTread[i];
      sg.add(slab, { chart: ch, kind: SURF.terra, region: R, tile: (p) => [(p.x - x0) / (w / 7), (p.z - z0) / 0.86 + 0.02] });
      for (const [c, sx] of [[this.cCheekL, -1], [this.cCheekR, 1]]) {
        sg.quad([sx < 0 ? x0 : x1, 0, zf - depth], [0, 0, 1], [0, 1, 0], depth, y - 0.02, { chart: c, kind: SURF.stucco, region: R, n: [sx, 0, 0] });
      }
      const b = new THREE.BoxGeometry(w, y, depth);
      this.collider(b, 'ground', [(x0 + x1) / 2, y / 2, zf - depth / 2]);
    }
    const lw = LOW.x1 - LOW.x0, ld = LOW.z1 - LOW.z0;
    sg.quad([LOW.x0 - 0.008, 0, LOW.z1], [1, 0, 0], [0, 1, 0], lw + 0.068, LOW.h - 0.1, { chart: this.cLowF, kind: SURF.tile, region: R, tile: (p) => [(p.x - LOW.x0) / (lw / 10), p.y / 0.605] }, 6, 1);
    sg.quad([LOW.x0, 0, z0], [0, 0, 1], [0, 1, 0], LOW.z1 - z0 + 0.008, LOW.h - 0.1, { chart: this.cLowE, kind: SURF.stucco, region: R, n: [-1, 0, 0] });
    const cap = new RoundedBoxGeometry(lw + 0.1, 0.14, ld + 0.12, 4, 0.05);
    cap.translate((LOW.x0 + LOW.x1) / 2 - 0.03, LOW.h - 0.07, (LOW.z0 + LOW.z1) / 2 + 0.03);
    sg.add(cap, { chart: this.cLowT, kind: SURF.stone, region: R });
    const back = new THREE.BoxGeometry(lw - 0.06, LOW.h - 0.1, ld - 0.02);
    back.translate((LOW.x0 + LOW.x1) / 2, (LOW.h - 0.1) / 2, (LOW.z0 + LOW.z1) / 2 - 0.01);
    sg.add(back, { chart: this.cVoid, kind: SURF.plaster, region: R });
    const endCap = new RoundedBoxGeometry(0.3, 0.14, LOW.z0 - z0, 3, 0.05);
    endCap.translate(LOW.x0 + 0.1, LOW.h - 0.07, (LOW.z0 + z0) / 2);
    sg.add(endCap, { chart: this.cLowE, kind: SURF.stone, region: R });
    this.collider(new THREE.BoxGeometry(lw, LOW.h, LOW.z1 - z0), 'ground', [(LOW.x0 + LOW.x1) / 2, LOW.h / 2, (LOW.z1 + z0) / 2]);
  }

  _walls() {
    const sg = this.sg, { x0, x1, z0, z1, wallH: H, wallT: T } = YARD, B = 3.0;
    const face = (chart, o, u, n, w) => {
      const opt = { chart, kind: SURF.stucco, region: 0, n };
      sg.quad(o, u, [0, 1, 0], w, B, opt, 8, 2);
      sg.quad([o[0], B, o[2]], u, [0, 1, 0], w, H - B, opt, 8, 1);
    };
    const dl = DOOR.x - DOOR.w / 2 - 0.05, dr = DOOR.x + DOOR.w / 2 + 0.05; // the back wall leaves a gap for the door
    face(this.cWallB, [x0, 0, z0], [1, 0, 0], [0, 0, 1], dl - x0);
    face(this.cWallB, [dr, 0, z0], [1, 0, 0], [0, 0, 1], x1 - dr);
    face(this.cWallL, [x0, 0, z0], [0, 0, 1], [1, 0, 0], z1 - z0);
    face(this.cWallR, [x1, 0, z0], [0, 0, 1], [-1, 0, 0], z1 - z0);
    const solid = (w, h, d, x, y, z) => {
      const g = new RoundedBoxGeometry(w, h, d, 3, 0.08); g.translate(x, y, z);
      sg.add(g, { chart: this.cVoid, kind: SURF.plaster, region: 0 });
      this.collider(new THREE.BoxGeometry(w, h, d), 'ground', [x, y, z]);
    };
    const e = 0.02;
    solid(dl - x0 + T, H + 0.02, T, (x0 - T + dl) / 2, H / 2, z0 - T / 2 - e);
    solid(x1 + T - dr, H + 0.02, T, (x1 + T + dr) / 2, H / 2, z0 - T / 2 - e);
    solid(T, H + 0.02, z1 - z0 + T, x0 - T / 2 - e, H / 2, (z0 + z1) / 2 - T / 2);
    solid(T, H + 0.02, z1 - z0 + T, x1 + T / 2 + e, H / 2, (z0 + z1) / 2 - T / 2);
    // end pillars where the yard opens
    for (const s of [-1, 1]) {
      const g = new RoundedBoxGeometry(T + 0.5, H + 0.5, 1.0, 3, 0.1); g.translate(s * (x1 + T / 2 + 0.05), (H + 0.5) / 2, z1 + 0.35);
      sg.add(g, { chart: this.cVoid, kind: SURF.plaster, region: 0 });
      const c = new RoundedBoxGeometry(T + 0.8, 0.2, 1.3, 3, 0.07); c.translate(s * (x1 + T / 2 + 0.05), H + 0.6, z1 + 0.35);
      sg.add(c, { chart: this.cVoid, kind: SURF.stone, region: 0 });
    }

    // portal around the door: thick white block with a curved gable and an arched opening
    const { x, w, h, portalW: pw, portalH: ph } = DOOR, y0 = STEPS.top;
    const s = new THREE.Shape(), hw = pw / 2, top = ph - y0;
    s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, top - 1.25);
    s.bezierCurveTo(hw - 0.5, top - 1.25, hw - 0.75, top, 0, top);
    s.bezierCurveTo(-hw + 0.75, top, -hw + 0.5, top - 1.25, -hw, top - 1.25);
    s.closePath();
    s.holes.push(archShape(w, h));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.95, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 20 });
    g.translate(x, y0, z0 - 0.7);
    sg.add(g, { chart: (p, n) => (n.z > 0.5 ? this.cPortal : this.cVoid), kind: SURF.stucco, region: 2 });
    this.collider(new THREE.BoxGeometry(pw, top, 0.3), 'ground', [x, y0 + top / 2, z0 + 0.15]);

    this._coping(pw, x);
  }

  /** Terracotta barrel tiles in two sloping rows with a ridge, along all three walls. */
  _coping(pw, px0) {
    const { x0, x1, z0, z1, wallH: H, wallT: T } = YARD, rnd = mulberry(31), clay = createPlainMaterial({ rough: 0.82 });
    // one tile: the outer half round, the thickness at its lower end, and the dark inside
    const barrel = (r, th, len, n = 6) => {
      const pos = [], at = (i, q, z) => { const t = (i / n) * Math.PI; return [Math.cos(t) * q, Math.sin(t) * q, z]; }, quad = (p, q, u, v) => pos.push(...p, ...q, ...u, ...p, ...u, ...v), h = len / 2, ri = r - th;
      for (let i = 0; i < n; i++) { quad(at(i, r, h), at(i, r, -h), at(i + 1, r, -h), at(i + 1, r, h)); quad(at(i, r, h), at(i + 1, r, h), at(i + 1, ri, h), at(i, ri, h)); quad(at(i, ri, h), at(i + 1, ri, h), at(i + 1, ri, 0), at(i, ri, 0)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i++) if ((i % 18) < 6) { const d = Math.hypot(p.getX(i), p.getY(i)); m.setXYZ(i, p.getX(i) / d, p.getY(i) / d, 0); }   // smooth outside
      return new Builder().add(g, 0xffffff).build();
    };
    const rows = [], ridge = [], base = new Builder();
    const run = (ax, az, dx, dz, len, skip) => {
      const cnt = Math.round(len / 0.44), yaw = Math.atan2(dx, dz);
      for (let i = 0; i < cnt; i++) {
        const t = (i + 0.5) * (len / cnt), cx = ax + dx * t, cz = az + dz * t;
        if (skip?.(cx)) continue;
        for (const s of [-1, 1]) rows.push({ p: [cx + dz * s * 0.3, H + 0.1, cz - dx * s * 0.3], r: [0.4 + (rnd() - 0.5) * 0.05, Math.atan2(dz * s, -dx * s) + (rnd() - 0.5) * 0.05, 0], j: rnd() });
      }
      const rc = Math.round(len / 0.62);
      for (let i = 0; i < rc; i++) { const t = (i + 0.5) * (len / rc), cx = ax + dx * t; if (!skip?.(cx)) ridge.push({ p: [cx, H + 0.22 + (i % 2) * 0.012, az + dz * t], r: [0.03, yaw, 0], j: rnd() }); }
      const seg = (from, to) => { const s = new THREE.Shape(); s.moveTo(-T / 2 - 0.27, -0.02); s.lineTo(T / 2 + 0.27, -0.02); s.lineTo(0, 0.26); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: to - from, bevelEnabled: false }); base.add(g, 0xa9502f, { pos: [ax + dx * from, H, az + dz * from], rot: [0, yaw, 0] }); };
      if (skip) { seg(0, px0 - pw / 2 - ax); seg(px0 + pw / 2 - ax, len); } else seg(0, len);
    };
    run(x0 - T, z0 - T / 2, 1, 0, x1 - x0 + T * 2, (cx) => Math.abs(cx - px0) < pw / 2 + 0.12);
    run(x0 - T / 2, z0, 0, 1, z1 - z0 - 0.1); run(x1 + T / 2, z0, 0, 1, z1 - z0 - 0.1);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    {
      const list = [...rows, ...ridge], geo = barrel(0.2, 0.04, 0.67);
      const inst = new THREE.InstancedMesh(geo, clay, list.length);
      list.forEach((o, i) => { m.compose(new THREE.Vector3(...o.p), q.setFromEuler(e.set(...o.r, 'YXZ')), one); inst.setMatrixAt(i, m); inst.setColorAt(i, col.set(C.terracotta).offsetHSL((o.j - 0.5) * 0.025, (o.j - 0.5) * 0.1, (((o.j * 7) % 1) - 0.5) * 0.13)); });
      inst.castShadow = inst.receiveShadow = true; this.group.add(inst);
    }
    const bm = new THREE.Mesh(base.build(), clay); bm.castShadow = bm.receiveShadow = true; this.group.add(bm);
  }

  _door() {
    const { x, w, h } = DOOR, y0 = STEPS.top, z = YARD.z0 - 0.12;
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(x - w / 2 + 0.04, y0, z);
    this.group.add(this.doorPivot);
    const g = new THREE.ExtrudeGeometry(archShape(w - 0.08, h - 0.04), { depth: 0.1, bevelEnabled: false, curveSegments: 20 });
    g.translate(x, y0, z - 0.05);
    const sg = (this.sgDoor = new SurfGeo(this.field));
    const opt = { chart: this.cDoor, kind: SURF.wood, region: 2, tile: (p) => [(p.x - x + w / 2) / 1.3, (p.y - y0) / 1.3] };
    sg.add(g, opt);
    for (const [cy, cw, ch] of [[0.35, w - 0.16, 0.24], [1.5, w - 0.16, 0.2], [2.45, w - 0.16, 0.2]]) {
      const r = new RoundedBoxGeometry(cw, ch, 0.09, 2, 0.025); r.translate(x, y0 + cy, z + 0.08); sg.add(r, { ...opt, tile: (p) => [0.11, (p.y - y0) / 1.3] });
    }
    // the door is built in world space; shift it into the pivot's frame after its charts are resolved
    const build = sg.build.bind(sg);
    sg.build = () => { const out = build(); out.translate(-this.doorPivot.position.x, -this.doorPivot.position.y, -this.doorPivot.position.z); return out; };

    const sill = new Builder(); sill.add(new RoundedBoxGeometry(w + 0.04, 0.09, 0.62, 3, 0.03), 0x9a8468, { pos: [x, y0 + 0.02, YARD.z0 + 0.02] });
    const sm = new THREE.Mesh(sill.build(), createPlainMaterial({ rough: 0.8 })); sm.receiveShadow = true; this.group.add(sm);

    const b = new Builder();
    b.add(new THREE.TorusGeometry(0.1, 0.022, 8, 20), 0xb98a3a, { pos: [w - 0.42, 1.5, 0.2] });
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 14), 0xb98a3a, { pos: [w - 0.42, 1.6, 0.16], rot: [Math.PI / 2, 0, 0] });
    for (const yy of [0.35, 2.45]) for (let i = 0; i < 4; i++) b.add(new THREE.SphereGeometry(0.03, 8, 6), 0x2a2a2c, { pos: [0.3 + i * 0.48, yy, 0.135] });
    const hw = new THREE.Mesh(b.build(), createPlainMaterial({ rough: 0.35, metal: 0.6 }));
    hw.userData.keep = true; this.doorPivot.add(hw);

    // dim cool hallway behind it
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.2, 1.05), new THREE.MeshBasicMaterial({ color: 0x2c3440, side: THREE.BackSide }));
    hall.position.set(x, y0 + h / 2, YARD.z0 - 0.66);
    this.group.add(hall);
  }

  _drain() {
    const { x, z, r } = YARD.drain, y = groundY(x, z), b = new Builder();
    b.add(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.02, 32), 0x0b0d10, { pos: [x, y + 0.02, z] });
    b.add(new THREE.TorusGeometry(r * 0.92, 0.055, 8, 40), 0x4a4e54, { pos: [x, y + 0.045, z], rot: [Math.PI / 2, 0, 0] });
    for (let i = -4; i <= 4; i++) {
      const o = i * r * 0.19, half = Math.sqrt(Math.max(0, (r * 0.88) ** 2 - o * o));
      b.add(new RoundedBoxGeometry(half * 2, 0.05, 0.055, 1, 0.012), 0x565b62, { pos: [x, y + 0.05, z + o] });
    }
    b.add(new RoundedBoxGeometry(0.07, 0.055, r * 1.75, 2, 0.015), 0x565b62, { pos: [x, y + 0.052, z] });
    // the pool has a slotted ring round the foot of its column
    b.add(new THREE.RingGeometry(0.6, 0.72, 40), 0x16191d, { pos: [POOL.x, POOL.floorY + 0.012, POOL.z], rot: [-Math.PI / 2, 0, 0] });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.add(new THREE.BoxGeometry(0.12, 0.02, 0.028), 0x6a7077, { pos: [POOL.x + Math.cos(a) * 0.66, POOL.floorY + 0.014, POOL.z + Math.sin(a) * 0.66], rot: [0, -a, 0] }); }
    b.add(new THREE.TorusGeometry(0.72, 0.016, 6, 48), 0x6a7077, { pos: [POOL.x, POOL.floorY + 0.014, POOL.z], rot: [Math.PI / 2, 0, 0] });
    const m = new THREE.Mesh(b.build(), createPlainMaterial({ rough: 0.45, metal: 0.55 }));
    m.receiveShadow = true;
    this.group.add(m);
  }
}

const HIDDEN = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
