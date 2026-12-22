import * as THREE from 'three';
import { matrix } from '../core/geo.js';
import { LampSet, createFacetMaterial, createRoadMaterial, createSnowMaterial, patch } from '../core/materials.js';
import { hash2 } from '../core/util.js';
import { CHUNK, SnowStrip, createRoadGeometry, createTerrain, hillside } from './terrain.js';
import { propLibrary } from './props.js';
import { ChunkLayout } from './chunkLayout.js';

const NEVER = 1e9;
const CLODS = 150;
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// Geometry shared by every chunk; created once, never freed.
let sharedGeo = null;
export function sharedGeometry() {
  if (!sharedGeo) {
    const paint = (g, c) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1).map((_, i) => c[i % 3]), 3)); return g; };
    const snow = new THREE.Color(0xe2e9fa).toArray();
    const clod = new THREE.IcosahedronGeometry(1, 0); // broken crust, not dice
    const q = clod.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const h = Math.round(q.getX(i) * 9) * 31 + Math.round(q.getY(i) * 9) * 57 + Math.round(q.getZ(i) * 9) * 13;
      const k = 0.72 + 0.5 * hash2(h, 3);
      q.setXYZ(i, q.getX(i) * k * 1.12, q.getY(i) * k * 0.86, q.getZ(i) * k);
    }
    sharedGeo = { clod: paint(clod, snow), slab: paint(new THREE.BoxGeometry(1, 1, 1, 3, 1, 2), snow) };
    const p = sharedGeo.slab.attributes.position; // ragged edges for the roof slab
    for (let i = 0; i < p.count; i++) {
      const h = Math.sin(p.getX(i) * 91 + p.getZ(i) * 47) * 0.5;
      p.setXYZ(i, p.getX(i) * (1 + h * 0.05), p.getY(i) * (1 + h * 0.3), p.getZ(i) * (1 + h * 0.06));
    }
  }
  return sharedGeo;
}

/** Puffs looping out of the chimneys, animated in the vertex shader. */
function createSmokeMaterial() {
  return patch(new THREE.MeshLambertMaterial({ color: 0xa9b9e2, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false }), {
    key: 'smoke',
    vertexDecl: 'attribute vec4 aPuff; attribute float aOn; varying float vFade;',
    vertexMain: /* glsl */ `
      {
        float t = uTime - aOn;
        float k = fract(t * 0.13 + aPuff.w);
        // a puff only shows once it has started from the chimney after the fire was lit
        float born = step(k, t * 0.13);
        float grow = mix(0.16, 0.82, sqrt(k)) * smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.72, k) * born;
        float a = aPuff.w * 40.0 + k * 2.0;
        float ca = cos(a), sa = sin(a);
        transformed.xz = mat2(ca, -sa, sa, ca) * transformed.xz;
        transformed = transformed * grow + aPuff.xyz + vec3(k * k * 1.9 + sin(k * 7.0 + aPuff.w * 9.0) * 0.16, k * 4.6, k * k * -1.1);
        vFade = k;
      }`,
    fragmentDecl: 'varying float vFade;',
    fragmentColor: 'diffuseColor.a *= 1.0 - smoothstep(0.55, 1.0, vFade);',
  });
}
let smokeMat = null;

/**
 * One 64-unit stretch: terrain, road, snow strip with its walls, everything standing beside it.
 * All of it is built here and freed in dispose(); lamps near an end are shared with the neighbour.
 */
export class Chunk extends ChunkLayout {
  constructor(world, index) {
    super(world, index);
    world.root.add(this.group);
    this.lamps = new LampSet();
    this.snowMat = createSnowMaterial(this.lamps);
    this.facetMat = createFacetMaterial(this.lamps);
    this.instMat = createSnowMaterial(this.lamps, 0.1); // loose snow: clods on the walls, slabs on the roofs
    this.roadMat = createRoadMaterial(this.lamps);
    this.trash = [this.snowMat, this.facetMat, this.instMat, this.roadMat]; // everything dispose() must free
    this.falling = [];
    // the layout is settled by now; the meshes follow in small steps
    this.steps = this.build();
    this.ready = false;
  }

  // ---------------------------------------------------------------- meshes
  /** Run one build step; true when there is nothing left to do. */
  work() {
    if (!this.ready && this.steps.next().done) this.ready = true;
    return this.ready;
  }
  finish() { while (!this.work()); }

  /** Generator: each yield is a place to stop for this frame, so a new chunk never causes a hitch. */
  *build() {
    const { world, group, s0, origin } = this;
    const surf = (s, d) => this.surface(s, d);
    const mesh = (g, m, o = {}) => {
      const x = new THREE.Mesh(g, m);
      x.castShadow = !!o.cast; x.receiveShadow = o.receive !== false;
      group.add(x);
      this.trash.push(g);
      return x;
    };
    mesh(createTerrain(world.path, s0, origin, surf), this.snowMat);
    yield;
    mesh(createRoadGeometry(world.path, s0, origin), this.roadMat);
    this.strip = new SnowStrip(world.path, s0, origin, surf);
    mesh(this.strip.geometry, this.snowMat, { cast: true });
    yield;
    if (this.pylon) this.addPylon();
    if (this.sails) this.sails.material = this.facetMat;
    mesh(this.bag.build(), this.facetMat, { cast: true });
    yield;
    const gg = this.glow.build({ extra: 'aOn', fill: NEVER });
    this.glowMesh = mesh(gg, world.glowMat, { receive: false });
    this.on = gg.attributes.aOn;

    yield;
    const geo = sharedGeometry();
    const inst = (g, n) => {
      const x = new THREE.InstancedMesh(g, this.instMat, n);
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      x.castShadow = true; x.receiveShadow = true;
      x.frustumCulled = false;
      for (let i = 0; i < n; i++) x.setMatrixAt(i, ZERO);
      group.add(x);
      this.trash.push(x);
      return x;
    };
    const slabs = [];
    for (const h of this.houses) { h.slabAt = slabs.length; for (const s of h.slabs) slabs.push(h.m.clone().multiply(s.m)); }
    if (slabs.length) {
      this.slabs = inst(geo.slab, slabs.length);
      slabs.forEach((m, i) => this.slabs.setMatrixAt(i, m));
    }
    this.clods = inst(geo.clod, CLODS);
    this.clods.count = 0;
    this.clodI = 0;

    // chimney smoke
    const smokers = this.houses.filter((h) => h.smoke);
    if (smokers.length) {
      const PER = 6;
      const g = new THREE.InstancedBufferGeometry();
      const ico = new THREE.IcosahedronGeometry(1, 0);
      g.setAttribute('position', ico.attributes.position.clone());
      g.setAttribute('normal', ico.attributes.normal.clone());
      ico.dispose();
      const puff = new Float32Array(smokers.length * PER * 4), on = new Float32Array(smokers.length * PER).fill(NEVER);
      smokers.forEach((h, i) => {
        h.puffAt = i * PER;
        for (let j = 0; j < PER; j++) puff.set([h.smoke.x, h.smoke.y, h.smoke.z, (j + (i % 3) * 0.33) / PER], (i * PER + j) * 4);
      });
      g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puff, 4));
      this.puffOn = new THREE.InstancedBufferAttribute(on, 1);
      g.setAttribute('aOn', this.puffOn);
      g.instanceCount = smokers.length * PER;
      smokeMat ??= createSmokeMaterial();
      const m = mesh(g, smokeMat, { receive: false });
      m.frustumCulled = false;
      m.renderOrder = 4;
      this.PUFFS = PER;
    }

    yield;
    // wires between the poles (and the cable line)
    const wire = [...(this.lines ?? [])];
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    for (const a of [s0, s0 + 32]) {
      for (const off of [-0.75, 0, 0.75]) {
        const A = world.path.toWorld(a, 8.1 + off, hillside(a, 8.1) + 6.5).sub(origin);
        const B = world.path.toWorld(a + 32, 8.1 + off, hillside(a + 32, 8.1) + 6.5).sub(origin);
        for (let i = 0; i < 8; i++) {
          p0.lerpVectors(A, B, i / 8); p1.lerpVectors(A, B, (i + 1) / 8);
          p0.y -= Math.sin((i / 8) * Math.PI) * 1.1; p1.y -= Math.sin(((i + 1) / 8) * Math.PI) * 1.1;
          wire.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        }
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    group.add(new THREE.LineSegments(wg, world.wireMat));
    this.trash.push(wg);
  }

  addPylon() {
    const { base, top, across } = this.pylon;
    const lib = propLibrary();
    const h = top.y - base.y;
    const a = base.clone(), dir = across.clone().normalize();
    const yaw = Math.atan2(dir.x, dir.z) + Math.PI / 2;
    // reuse the pole template, stretched, plus its crossbar doubles as the saddle
    this.bag.add(lib.pole, matrix({ pos: [a.x, a.y, a.z], rot: [0, yaw, 0], scale: [2.0, h / 6.35, 2.0] }));
  }

  // ---------------------------------------------------------------- waking up
  /** Light a home: windows one by one, lamp light, smoke, the roof snow slides, someone waves. */
  lightHouse(h, instant = false) {
    if (h.lit) return;
    h.lit = true;
    const { world } = this;
    const now = world.time;
    const arr = this.on.array;
    h.panes.forEach((p, i) => arr.fill(instant ? -10 : now + Math.min(1.5, i * 0.15), p.at, p.at + p.n));
    this.on.needsUpdate = true;
    if (h.puffAt != null) {
      for (let j = 0; j < this.PUFFS; j++) this.puffOn.array[h.puffAt + j] = instant ? -60 : now + 0.7 + j * 0.01;
      this.puffOn.needsUpdate = true;
    }
    if (instant) { h.lamp.w = h.power; return; }
    world.tasks.tween(1.5, (k) => { h.lamp.w = h.power * k; }, { owner: this });
    h.slabs.forEach((s, i) => world.tasks.after(0.55 + i * 0.4, () => this.dropSlab(h, h.slabAt + i, s), this));
  }

  lightPost(p, instant = false) {
    if (p.lit) return;
    p.lit = true;
    const now = this.world.time;
    this.on.array.fill(instant ? -10 : now, p.at, p.at + p.n);
    this.on.needsUpdate = true;
    if (instant) p.lamp.w = p.power;
    else this.world.tasks.tween(0.7, (k) => { p.lamp.w = p.power * k; }, { owner: this });
  }

  dropSlab(h, i, slab) {
    const m = new THREE.Matrix4();
    this.slabs.getMatrixAt(i, m);
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    m.decompose(pos, q, sc);
    const dir = slab.dir.clone().transformDirection(h.m);
    const ground = h.m.elements[13];
    this.falling.push({ i, pos, q, sc, dir, left: slab.len, v: 0.2, vy: 0, t: 0, ground, axis: new THREE.Vector3(dir.z, 0, -dir.x).normalize() });
  }

  updateSlabs(dt) {
    if (!this.falling.length) return;
    for (let n = this.falling.length - 1; n >= 0; n--) {
      const f = this.falling[n];
      f.t += dt;
      if (f.left > 0) {
        f.v += 7 * dt * Math.min(1, f.t * 1.6);
        f.pos.addScaledVector(f.dir, f.v * dt);
        f.left -= f.v * dt;
        f.vy = f.dir.y * f.v;
      } else {
        f.vy -= 16 * dt;
        const k = f.v * 0.75 * dt;
        f.pos.x += f.dir.x * k; f.pos.z += f.dir.z * k; f.pos.y += f.vy * dt;
        f.q.premultiply(_q.setFromAxisAngle(f.axis, dt * 1.3));
      }
      if (f.pos.y < f.ground + 0.25) {
        this.slabs.setMatrixAt(f.i, ZERO);
        this.falling.splice(n, 1);
        _p.copy(f.pos).add(this.origin);
        this.world.onSlab?.(_p, f);
        for (let k = 0; k < 5; k++) { // what is left is a heap under the eaves
          const u = (k / 4 - 0.5) * f.sc.x * 0.8, s = 0.28 + this.r.next() * 0.22;
          _s.set(f.axis.x, 0, f.axis.z).multiplyScalar(u).add(f.pos);
          this.putClod(_s.x, f.ground + 0.02, _s.z, s);
        }
      } else this.slabs.setMatrixAt(f.i, _m.compose(f.pos, f.q, f.sc));
      this.slabs.instanceMatrix.needsUpdate = true;
    }
  }

  /** Leave a lump of snow lying (chunk-relative position). The oldest is recycled when full. */
  putClod(x, y, z, size) {
    const i = this.clodI++ % CLODS;
    this.clods.count = Math.min(CLODS, this.clodI);
    _q.setFromAxisAngle(_p.set(Math.sin(i * 7), 1, Math.cos(i * 3)).normalize(), i * 2.4);
    // no two alike: slabs, wedges and crumbs, half sunk in
    const a = hash2(i, 3), b = hash2(i, 9);
    this.clods.setMatrixAt(i, _m2.compose(_p.set(x, y - size * 0.52, z), _q, _s.set(size * (0.8 + 0.55 * a), size * (0.5 + 0.35 * b), size * (0.7 + 0.45 * hash2(i, 17)))));
    this.clods.instanceMatrix.needsUpdate = true;
  }

  update(dt, t) {
    if (!this.ready) return;
    for (const f of this.movers) f(t);
    this.updateSlabs(dt);
    this.strip.update(dt, this.world.plowS, this.world.from);
  }

  dispose() {
    this.world.tasks.kill(this);
    this.group.removeFromParent();
    for (const t of this.trash) t.dispose();
    this.trash.length = 0;
    this.houses.length = 0;
    this.movers.length = 0;
    this.falling.length = 0;
  }
}
