import * as THREE from 'three';
import { C, D } from './palette.js';
import { Builder, ball } from './geo.js';
import { Train, mainLine } from './train.js';

const MAX = 4;
const CORD = 15; // beads in the duck's string
const SPACE = 3.7; // room for a rocking horse and a duck one behind the other
let bead = null;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();

/** Dolls that are awake: they trot along the lane at the far edge, oldest in front, four at most. */
export class Followers {
  constructor(scene, mat, sfx) {
    Object.assign(this, { scene, mat, sfx });
    this.list = []; // { doll, train?, cord? }
    this.look = null;
    this.frontX = null;
    this.x0 = 0;
  }

  /** A freshly woken doll joins; returns the one that has to say goodbye, if any. */
  add(doll) {
    const f = { doll };
    if (doll.key === 'duck') f.cord = this.makeCord();
    this.list.push(f);
    this.sfx?.pop(1.2);
    return this.list.length > MAX ? this.list.shift() : null;
  }

  makeCord() {
    if (!bead) { const b = new Builder(); b.add(ball(0.07, 10, 8), C.red); bead = b.build(); }
    const m = new THREE.InstancedMesh(bead, this.mat, CORD);
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  /** Where follower i waits while the player lays stretch x0. */
  slot(i) { return this.x0 + 2.6 + (this.list.length - 1 - i) * SPACE; }

  update(dt) {
    const n = this.list.length;
    this.list.forEach((f, i) => {
      const { doll } = f;
      doll.look = this.look;
      const rest = this.slot(i);
      const gap = (n - 1 - i) * SPACE;
      const x = this.frontX == null ? rest : Math.min(Math.max(rest, this.frontX - 11 + gap), this.x0 + 27 + gap);
      if (f.train) this.drive(f, x + 1.5, dt);
      else if (!f.busy && doll.mode !== 'wake' && doll.mode !== 'ride') {
        const p = doll.object.position;
        if (Math.hypot(p.x - x, p.z - D.LANE) > 0.5) {
          // back to the lane first, then along it
          const out = Math.abs(p.z - D.LANE) > 1.2 && Math.abs(p.x - x) > 4;
          const far = Math.abs(x - p.x);
          doll.goal = { x: out ? p.x + Math.sign(x - p.x) * 3 : x, z: D.LANE, speed: Math.min(13, 4 + far * 0.45) };
          if (doll.mode === 'idle' || doll.mode === 'wave') doll.set('go');
        } else if (doll.mode === 'idle') doll.face(p.x + 2.2, 4);
      }
      doll.update(dt);
      if (f.cord) this.string(f, this.list[i - 1]);
    });
  }

  /** The driver's train eases along the main line to s. */
  drive(f, s, dt) {
    const t = f.train, left = s - t.s;
    f.v ??= 0;
    const want = Math.sign(left) * Math.min(13, Math.abs(left) * 1.3);
    f.v += THREE.MathUtils.clamp(want - f.v, -14 * dt, 9 * dt);
    if (Math.abs(left) > 0.02) t.place(t.s + f.v * dt);
  }

  string(f, ahead) {
    const m = f.cord, o = f.doll.object;
    o.updateWorldMatrix(true, false);
    _a.set(0, 0.52, 1.15).applyMatrix4(o.matrixWorld);
    let ok = !!ahead;
    if (ok) {
      const q = ahead.train ? ahead.train.cars[2].o : ahead.doll.object;
      q.updateWorldMatrix(true, false);
      _b.set(0, 0.7, ahead.train ? -1.2 : -0.75).applyMatrix4(q.matrixWorld);
      ok = _a.distanceTo(_b) < 9;
    }
    if (!ok) _b.copy(_a).add(new THREE.Vector3(Math.sin(o.rotation.y) * 1.2, -0.46, Math.cos(o.rotation.y) * 1.2)); // lies on the floor
    const sag = ok ? Math.max(0.05, 0.55 - _a.distanceTo(_b) * 0.06) : 0;
    for (let i = 0; i < CORD; i++) {
      const k = i / (CORD - 1);
      _m.makeTranslation(_a.x + (_b.x - _a.x) * k, Math.max(0.06, _a.y + (_b.y - _a.y) * k - sag * 4 * k * (1 - k)), _a.z + (_b.z - _a.z) * k);
      m.setMatrixAt(i, _m);
    }
    m.instanceMatrix.needsUpdate = true;
  }

  /** Give the driver a seat. */
  board(doll, train) {
    const f = this.list.find((q) => q.doll === doll);
    if (!f) return;
    f.train = train;
    train.seat.add(doll.object);
    doll.object.position.set(0, 0.72, 0);
    doll.object.rotation.set(0, 0, 0);
    doll.object.scale.setScalar(0.86);
    doll.goal = null;
    doll.set('ride');
  }
  spawnTrain(s) { return new Train(this.scene, this.mat, mainLine, s); }

  free(f) { f.doll.dispose(); f.train?.dispose(); if (f.cord) { f.cord.dispose(); f.cord.removeFromParent(); } }
  clear() { for (const f of this.list) this.free(f); this.list.length = 0; this.look = null; this.frontX = null; }
}
