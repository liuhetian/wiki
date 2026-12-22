import * as THREE from 'three';
import { C } from './palette.js';
import { block } from './geo.js';

/**
 * "Not here": a see-through red domino that shakes its head where the pointer asks for one. Drawn over
 * everything, so it also shows on top of the contraption, behind an arch or at the wall.
 */
export class Refusal {
  constructor(scene) {
    const g = block(1, 2, 0.35, 0.08);
    g.translate(0, 1, 0);
    const m = new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.35, roughness: 0.6, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
    this.t = 9;
    this.held = false;
    scene.add(this.mesh);
  }
  /** Start (or restart) the shake at p. Without a point only the words and the thud are left. */
  show(p, yaw, size) { this.t = 0; this.held = true; this.yaw = yaw; this.size = size; this.move(p); }
  move(p) { if (p) this.mesh.position.set(p.x, p.y, p.z); this.mesh.visible = !!p; }
  /** The pointer let go or moved on to a good spot: finish the shake and fade. */
  drop(now = false) { this.held = false; if (now) this.t = Math.max(this.t, 0.75); }
  update(dt) {
    const { mesh } = this;
    if (!mesh.visible) return;
    this.t += dt;
    const a = this.held ? 1 : Math.min(1, Math.max(0, (1.0 - this.t) / 0.25));
    if (a <= 0) { mesh.visible = false; return; }
    const k = Math.min(1, this.t / 0.12), shake = Math.exp(-this.t * 4.2) * Math.sin(this.t * 36);
    mesh.material.opacity = 0.8 * a;
    mesh.rotation.set(0, this.yaw + shake * 0.5, shake * 0.2);
    mesh.scale.setScalar(this.size * (0.7 + 0.3 * k * (2 - k)));
  }
  clear() { this.held = false; this.t = 9; this.mesh.visible = false; }
}
