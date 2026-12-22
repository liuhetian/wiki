import * as THREE from 'three';
import gsap from 'gsap';
import { C } from '../config.js';
import { Builder } from '../core/geo.js';
import { rigid } from '../core/rigid.js';
import { createPlainMaterial } from '../mat/surface.js';
import { TABLE } from '../world/props.js';

const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** A jug of lemonade and two glasses that appear on the table when the floor is clean. */
export class Lemonade {
  constructor(scene, game) {
    this.game = game; this.group = new THREE.Group(); this.group.position.set(TABLE.x, 1.55, TABLE.z); scene.add(this.group);
    const glass = new THREE.MeshStandardMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, envMapIntensity: 3, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true });
    const solid = createPlainMaterial({ rough: 0.25, glow: 0.3, side: THREE.DoubleSide }), full = [], clear = [];
    const item = (x, z, fill, shell, extra) => {
      const g = new THREE.Bone(); g.position.set(x, 0, z); this.group.add(g);
      extra.add(fill, 0xffd23a); full.push([g, extra.build()]);
      const s = new Builder(); for (const q of shell) s.add(q, 0xffffff); clear.push([g, s.build()]);
      return g;
    };
    const slice = (b, x, y, z, r, rot) => { b.add(new THREE.CylinderGeometry(r, r, 0.022, 20), 0xf2c21e, { pos: [x, y, z], rot }); b.add(new THREE.CylinderGeometry(r * 0.84, r * 0.84, 0.026, 20), 0xfff3b0, { pos: [x, y, z], rot }); };
    const j = new Builder();
    slice(j, 0.08, 0.5, 0.12, 0.1, [1.2, 0.3, 0]); slice(j, -0.1, 0.34, 0.1, 0.1, [1.4, -0.5, 0.3]); slice(j, 0.02, 0.62, -0.04, 0.1, [0.25, 0, 0.2]);
    for (const [x, z, r] of [[0.07, 0.05, 0.4], [-0.08, -0.04, 1.1], [-0.02, 0.1, 2]]) j.add(new THREE.BoxGeometry(0.075, 0.075, 0.075), 0xf4fbff, { pos: [x, 0.63, z], rot: [r, r * 0.7, 0.3] });
    for (let i = 0; i < 4; i++) j.add(new THREE.SphereGeometry(0.06, 8, 6), 0x5fa544, { pos: [0.06 - i * 0.035, 0.7 + (i % 2) * 0.03, -0.05 + i * 0.03], scale: [1, 0.3, 0.6], rot: [0, i * 1.4, 0.4] });
    this.jug = item(-0.12, -0.18, lathe([[0, 0.03], [0.17, 0.03], [0.215, 0.2], [0.2, 0.46], [0.165, 0.62], [0, 0.62]]), [lathe([[0, 0], [0.2, 0], [0.24, 0.2], [0.225, 0.46], [0.17, 0.68], [0.16, 0.78], [0.2, 0.88]]), new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.17, 0.76, 0], [0.36, 0.72, 0], [0.38, 0.45, 0], [0.22, 0.26, 0]].map((p) => new THREE.Vector3(...p))), 20, 0.026, 10)], j); this.jug.rotation.y = -0.5;
    this.cups = [[0.34, 0.12, 0x1f4fa8], [0.0, 0.42, C.magenta]].map(([x, z, col]) => {
      const b = new Builder(); b.bar([-0.03, 0.05, 0], [0.1, 0.5, 0.02], 0.014, col, { seg: 8 }); b.bar([0.1, 0.5, 0.02], [0.2, 0.55, 0.03], 0.014, col, { seg: 8 });
      slice(b, -0.1, 0.35, 0, 0.075, [1.57, 0, 0.2]);
      b.add(new THREE.BoxGeometry(0.06, 0.06, 0.06), 0xf4fbff, { pos: [0.02, 0.28, 0.03], rot: [0.4, 0.6, 0.2] });
      return item(x, z, lathe([[0, 0.02], [0.085, 0.02], [0.105, 0.28], [0, 0.28]]), [lathe([[0, 0], [0.095, 0], [0.122, 0.36]])], b);
    });
    this.full = rigid(full, solid); this.full.castShadow = true; this.clear = rigid(clear, glass); this.clear.renderOrder = 6; scene.add(this.full, this.clear);
  }
  reset() { this.all = [this.jug, ...this.cups]; for (const g of this.all) { gsap.killTweensOf(g.scale); gsap.killTweensOf(g.position); g.visible = false; g.scale.setScalar(1e-4); g.position.y = 0; } this.full.visible = this.clear.visible = false; }
  celebrate(region) {
    if (region !== 0) return;
    const s = this.game.sfx;
    this.all.forEach((g, i) => {
      const t = 2.5 + i * 0.28;
      gsap.delayedCall(t, () => {
        g.visible = this.full.visible = this.clear.visible = true; s.pop(1 + i * 0.22); if (!i) s.pour();
        const p = new THREE.Vector3(); g.getWorldPosition(p);
        for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.28; this.game.drops.emit(p.x, p.y + 0.35, p.z, Math.cos(a) * 1.7, 1.2 + Math.random() * 2, Math.sin(a) * 1.7, 0.034, k % 2 ? 0xffffff : C.lemon, { life: 0.7, gravity: 6, floor: -9 }); }
      });
      gsap.to(g.scale, { x: 1.2, y: 1.2, z: 1.2, duration: 0.95, delay: t, ease: 'elastic.out(1, 0.5)' });
      gsap.fromTo(g.position, { y: 0.7 }, { y: 0, duration: 0.5, delay: t, ease: 'bounce.out' });
    });
  }
}
