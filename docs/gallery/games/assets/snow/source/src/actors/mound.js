import * as THREE from 'three';
import { hash2, clamp, lerp } from '../core/util.js';
import { C } from '../core/palette.js';
import { createClue } from './characters.js';

const SIZES = { postman: [3.3, 3.2, 2.9], dog: [3.2, 2.9, 2.7], van: [3.4, 3.35, 3.4], kid: [3.25, 3.1, 2.8], deer: [3.3, 3.3, 3.0] };
const LUMPS = 40;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(0, 1, 0);

/**
 * A big heap across the road with somebody inside. A faceted core dome plus loose lumps all over
 * it; `setProgress` knocks the lumps off one by one, nearest to the blade first.
 */
export class Mound {
  constructor({ world, n, kind, cycle, actorMat, snowMat, lumpGeo, lumpMat, lumps }) {
    this.n = n; this.kind = kind; this.cycle = cycle;
    this.world = world;
    this.lumpPool = lumps;
    this.s = world.moundS(n);
    this.progress = 0;
    this.fallen = 0;
    const [W, H, L] = (this.size = SIZES[kind]);
    this.group = new THREE.Group();
    world.path.toWorld(this.s, 0, 0, this.group.position);
    this.group.rotation.y = world.path.heading(this.s);
    world.scene.add(this.group);

    // core
    let g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color(C.snow);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const h = Math.round(x * 50) * 7 + Math.round(y * 50) * 131 + Math.round(z * 50) * 17;
      const k = 0.94 + 0.12 * hash2(h, n + 3);
      p.setXYZ(i, x * W * 0.95 * k, Math.max(-0.2, y) ** 1 * H * 0.93 * k, z * L * 0.95 * k);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.core = new THREE.Mesh(g, snowMat);
    this.core.castShadow = true; this.core.receiveShadow = true;
    this.group.add(this.core);

    // lumps on a spiral over the dome, sorted so the blade side comes off first
    this.lumps = [];
    for (let i = 0; i < LUMPS; i++) {
      const y = 0.06 + 0.9 * ((i + 0.5) / LUMPS), a = i * 2.39996 + n;
      const r = Math.sqrt(1 - y * y);
      const s = lerp(1.0, 0.55, y) * (0.7 + 0.6 * hash2(i, n + 11));
      this.lumps.push({ x: Math.cos(a) * r * W * 0.84, y: y * H * 0.8, z: Math.sin(a) * r * L * 0.84, s, ry: hash2(i, 5) * 6, key: 0 });
    }
    for (const l of this.lumps) l.key = l.z / L + l.y * 0.18 + hash2(Math.round(l.x * 90), 3) * 0.5;
    this.lumps.sort((a, b) => a.key - b.key);
    this.mesh = new THREE.InstancedMesh(lumpGeo, lumpMat, LUMPS);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.place(0);

    this.clue = createClue(actorMat, kind, cycle);
    this.clue.object.position.set(kind === 'dog' ? 0.5 : 0, H * 0.93 + 0.06, kind === 'dog' ? -0.9 : -0.1);
    if (kind === 'dog') this.clue.object.position.y = H * 0.86;
    if (kind === 'van') this.clue.object.position.y = H * 0.9;
    this.clueY = this.clue.object.position.y;
    this.group.add(this.clue.object);
  }

  /** Blade tip position at which the truck is stopped for a given progress. */
  get contactS() { return this.s - this.size[2] - 0.15; }
  stopS() { return this.contactS + 1.5 * this.progress; }

  place(shake) {
    const left = LUMPS - this.fallen;
    for (let i = 0; i < LUMPS; i++) {
      const l = this.lumps[i];
      const on = i >= this.fallen ? 1 : 0;
      const push = this.progress * 0.55;
      _p.set(l.x + shake * (hash2(i, this.fallen) - 0.5) * 0.12, l.y - push * 0.2 * l.y, l.z + push);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q.setFromAxisAngle(_a.set(Math.sin(i * 3.1), 1, Math.cos(i * 5.7)).normalize(), l.ry), _s.set(l.s * on, l.s * 0.85 * on, l.s * on)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    return left;
  }

  /** Returns how many lumps broke off since the last call. */
  setProgress(p) {
    this.progress = clamp(p);
    const want = Math.floor(LUMPS * 0.8 * this.progress);
    const broke = want - this.fallen;
    while (this.fallen < want) this.knock(this.lumps[this.fallen++], 1);
    return broke;
  }

  knock(l, power) {
    const w = _p.set(l.x, l.y, l.z).applyMatrix4(this.group.matrixWorld.compose(this.group.position, this.group.quaternion, this.group.scale));
    const f = this.world.path.frame(this.s);
    const side = l.x >= 0 ? 1 : -1;
    const out = (2.2 + Math.random() * 2.6) * power, up = (2.5 + Math.random() * 3) * power, along = (Math.random() - 0.35) * 2.5;
    const floor = f.y + (Math.abs(l.x) > 1.6 ? 1.2 : 0.7);
    for (let i = 0; i < 4; i++) { // one crust and the crumbs it breaks into
      const k = i ? 0.8 + Math.random() * 0.9 : 1;
      this.lumpPool.emit({
        pos: [w.x + (Math.random() - 0.5) * l.s, w.y + (Math.random() - 0.5) * l.s, w.z + (Math.random() - 0.5) * l.s],
        size: l.s * (i ? 0.14 + Math.random() * 0.22 : 0.58), life: 1.5, floor,
        vel: [f.nx * side * out * k + f.tx * along * k, up * k, f.nz * side * out * k + f.tz * along * k],
      });
    }
  }

  update(dt, shaking) {
    this.clue.update(dt, 0);
    const sh = shaking ? 1 : 0;
    if (shaking) this.place(sh);
    const p = this.progress;
    this.core.position.set(sh * Math.sin(this.clue.t * 60) * 0.03, 0, p * 0.4);
    this.core.scale.set(1 - p * 0.16, 1 - p * 0.3, 1 - p * 0.2);
    // whoever is inside works loose: the clue sinks with the snow but sticks out further and shakes
    this.clue.object.position.y = this.clueY * (1 - p * 0.24);
    this.clue.body.position.x = sh * Math.sin(this.clue.t * 47) * 0.07;
    this.clue.object.rotation.z = sh * Math.sin(this.clue.t * 31) * 0.06 * (0.4 + p);
  }

  /** Everything that is left flies apart. */
  explode() {
    for (let i = this.fallen; i < LUMPS; i++) this.knock(this.lumps[i], 1.9);
    this.fallen = LUMPS;
  }

  dispose() {
    this.clue.dispose();
    this.group.removeFromParent();
    this.core.geometry.dispose();
    this.mesh.dispose();
  }
}
