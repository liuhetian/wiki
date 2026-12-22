// The pale wooden table, the two rollers, and the sewing things lying around the cloth.
import * as THREE from 'three';
import { CLOTHS, COLORS, ROLL } from '../config.js';
import { Builder } from '../core/geo.js';
import { GLSL_NOISE } from '../core/glsl.js';
import { PROPS } from './props.js';

function tableMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: COLORS.table, roughness: 0.62, envMapIntensity: 0.6 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vT;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          const float PW = 4.6;
          float row = floor((vT.y + 1.1) / PW);
          float x = vT.x + row * 7.3;
          float y = fract((vT.y + 1.1) / PW);
          float seed = hash11(row + 3.0);
          float g = fbm(vec2(x * 0.22 + seed * 40.0, (vT.y + seed * 9.0) * 2.1));
          float fine = fbm(vec2(x * 0.9, vT.y * 22.0 + seed * 50.0));
          float ring = 0.5 + 0.5 * sin((g * 9.0 + vT.y * 1.3 + x * 0.05) * 3.1);
          vec3 c = diffuseColor.rgb * (0.90 + 0.10 * seed);
          c *= 0.90 + 0.12 * ring * g + 0.13 * fine;
          c = mix(c, c * vec3(0.90, 0.82, 0.72), smoothstep(0.55, 0.85, g) * 0.5);
          float gap = min(y, 1.0 - y) * PW;
          c *= 1.0 - 0.42 * smoothstep(0.035, 0.0, gap);
          // the cloth lies here: soft contact shade along its edges
          vec2 d = abs(vT + vec2(-0.12, -0.14)) - vec2(11.2, 6.0);
          float e = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
          c *= 1.0 - 0.34 * smoothstep(0.75, 0.0, e);
          diffuseColor.rgb = c;
        }`);
  };
  m.customProgramCacheKey = () => 'iron-table';
  return m;
}

export class Table {
  constructor(scene, mats) {
    const g = new THREE.PlaneGeometry(110, 110);
    g.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(g, tableMaterial());
    top.position.y = -0.015;
    top.receiveShadow = true;
    scene.add(top);
    this.mats = mats;

    // rollers: turned dowel with end discs, cloth wound round the middle
    this.rollers = [-1, 1].map((side) => {
      const spin = new THREE.Group();
      spin.position.set(side * ROLL.centerX, ROLL.R, 0);
      const wound = new THREE.Mesh(new THREE.CylinderGeometry(ROLL.R - 0.015, ROLL.R - 0.015, 11.96, 48, 1, true), new THREE.MeshStandardMaterial({ roughness: 0.95 }));
      wound.rotation.x = Math.PI / 2;
      wound.castShadow = true; wound.receiveShadow = true;
      const b = new Builder();
      for (const e of [-1, 1]) {
        b.add(new THREE.CylinderGeometry(0.86, 0.86, 0.2, 40), COLORS.wood, { pos: [0, 0, e * 6.14], rot: [Math.PI / 2, 0, 0], pattern: 1 });
        b.add(new THREE.CylinderGeometry(0.24, 0.24, 1.1, 20), 0xb98a5c, { pos: [0, 0, e * 6.75], rot: [Math.PI / 2, 0, 0], pattern: 4 });
        b.add(new THREE.SphereGeometry(0.34, 20, 14), COLORS.wood, { pos: [0, 0, e * 7.35], pattern: 1 });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 10), 0x7b5436, { pos: [Math.cos(a) * 0.58, Math.sin(a) * 0.58, e * 6.2], rot: [Math.PI / 2, 0, 0] }); }
      }
      const wood = new THREE.Mesh(b.build(), mats.matte);
      wood.castShadow = true; wood.receiveShadow = true;
      spin.add(wound, wood);
      scene.add(spin);
      const c = new Builder();
      for (const e of [-1, 1]) c.add(new THREE.BoxGeometry(1.1, 0.5, 0.34), 0x8f6a48, { pos: [side * ROLL.centerX, 0.25, e * 6.75], pattern: 4 });
      const cradle = new THREE.Mesh(c.build(), mats.matte);
      cradle.castShadow = true; cradle.receiveShadow = true;
      scene.add(cradle);
      return { side, spin, wound };
    });

    this.props = new THREE.Group();
    scene.add(this.props);
    this.round = -1;
  }

  /** Lay the sewing things out for a round. Animated: the old ones shrink away, the new ones pop up one by one. */
  arrange(round, animate = false) {
    if (round === this.round) return;
    this.round = round;
    this.swap = null;
    if (animate) this.swap = { t: 0, built: false };
    else this._build();
  }

  _build() {
    for (const o of this.props.children) o.traverse((m) => m.geometry?.dispose());
    this.props.clear();
    PROPS(this.props, this.mats, this.round);
  }

  update(dt, onLand) {
    const w = this.swap;
    if (!w) return;
    w.t += dt;
    const OUT = 0.42, IN = 0.55;
    if (!w.built) {
      const k = Math.max(0.001, 1 - (w.t / OUT) ** 2);
      for (const o of this.props.children) if (!o.userData.fixed) o.scale.setScalar(o.userData.s * k);
      if (w.t < OUT) return;
      this._build();
      w.built = true;
    }
    let busy = false;
    this.props.children.forEach((o, i) => {
      if (o.userData.fixed) return;
      const k = (w.t - OUT - i * 0.045) / IN;
      if (k < 1) busy = true;
      const c = Math.min(1, Math.max(0, k)), q = 1 + 2.4 * (c - 1) ** 3 + 1.4 * (c - 1) ** 2; // overshoots a little
      o.scale.setScalar(Math.max(0.001, o.userData.s * q));
      if (k > 0 && !o.userData.landed) { o.userData.landed = true; if (i % 3 === 1) onLand?.(i); }
    });
    if (!busy) this.swap = null;
  }

  /** Height of whatever lies on the table at a point (rounded over toward its rim). */
  heightAt(x, z) {
    let h = 0;
    for (const [bx, bz, rx, rz, y] of this.props.userData.bumps) {
      const d = ((x - bx) / (rx + 0.1)) ** 4 + ((z - bz) / (rz + 0.1)) ** 4;
      if (d < 1) h = Math.max(h, y * Math.min(1, (1 - d) * 3));
    }
    return h;
  }

  /** moved: distance the strip has travelled; colours of the cloth on each roller */
  turn(moved, left, right) {
    for (const r of this.rollers) {
      r.spin.rotation.z = moved / ROLL.R; // the strip runs to the left over the top of both rollers
      r.wound.material.color.set(CLOTHS[r.side < 0 ? left : right].base);
    }
  }
}
