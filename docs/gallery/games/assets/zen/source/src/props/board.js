import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SAND } from '../config.js';
import { inkMaterial, outlineMaterial, shadowMaterial, hull } from '../ink.js';

const SPAN = SAND.d + 1.7, FROM = -SAND.w / 2 - 1.6, TO = SAND.w / 2 + 1.6;

/** The long board that levels the sand: crosses the garden in three seconds behind a wave of sand. */
export class Board {
  constructor(scene, field, sand, obstacles) {
    this.field = field; this.u = sand.uniforms.uBoard.value;
    this.group = new THREE.Group();
    // the board slides around the stones: where a stone stands there is no board
    const notch = 'vec2 sq = (vW.xz - uSdfRect.xy) * uSdfRect.zw; if (texture2D(uSdf, sq).r < .10 + .12 * vnoise(vW.zy * 5.)) discard;';
    const g = new RoundedBoxGeometry(0.2, 0.62, SPAN, 3, 0.06);
    const decl = 'uniform sampler2D uSdf; uniform vec4 uSdfRect;';
    const wood = inkMaterial({
      uniforms: obstacles.uniforms, decl,
      main: `${notch}
        float grain = vnoise(vec2(vP.z * .9, vP.y * 22. + vP.x * 22.)) * .6 + vnoise(vec2(vP.z * 2.6, vP.y * 50.)) * .4;
        float seam = 1. - smoothstep(.012, .03, abs(abs(vP.z) - ${(SPAN / 4).toFixed(2)}));
        float v = nl * .5 + .5 + (grain - .5) * .24;
        ink = mix(.88, .64, ss(.40, .50, v)); ink = mix(ink, .40, ss(.72, .82, v)); ink += (grain - .5) * .16 + seam * .3; wet = .25;`,
    });
    const line = outlineMaterial({ width: 0.032, ink: 0.97, wobble: 0.6, uniforms: obstacles.uniforms, decl, cut: notch });
    const shade = this.shade = shadowMaterial({ ink: 0.2 });
    const sm = new THREE.Mesh(g, shade); sm.renderOrder = -4;
    const lm = new THREE.Mesh(hull(g), line);
    this.group.add(new THREE.Mesh(g, wood), sm, lm);
    for (const c of this.group.children) c.frustumCulled = false;
    this.group.visible = false;
    scene.add(this.group);
    this.t = -1; this.x = FROM;
  }

  get busy() { return this.t >= 0; }
  start() { if (!this.busy) { this.t = 0; this.x = FROM; } }
  cancel() { this.t = -1; this.group.visible = false; this.u.z = 0; }

  /** Returns speed 0..1 for the sound. */
  update(dt) {
    if (!this.busy) return 0;
    this.t += dt;
    const D = 3, k = Math.min(1, this.t / D);
    // leans in, pushes steadily, eases out at the far side
    const a = 0.12, b = 0.1, A = 1 - (a + b) / 2;
    const e1 = k < a ? (k * k) / (2 * a * A) : k > 1 - b ? 1 - (1 - k) ** 2 / (2 * b * A) : (k - a / 2) / A;
    const x = FROM + (TO - FROM) * e1;
    if (x > this.x) this.field.level(this.x - 0.02, x);
    const v = (x - this.x) / dt;
    this.x = x;
    const on = Math.min(1, this.t / 0.18) * Math.min(1, Math.max(0, (D + 0.35 - this.t) / 0.35));
    const grow = Math.min(1, 0.25 + e1 * 2.6);
    this.u.set(x + 0.12, 1, grow * on * (k < 1 ? 1 : on), this.t);
    this.group.visible = true;
    const out = 1 - on;
    this.shade.uniforms.uInk.value = 0.2 * out; // on the sand its shadow is lost in the wave
    this.group.position.set(x, 0.3 + out * 1.6 + 0.015 * Math.sin(this.t * 31), 0);
    this.group.rotation.set(0.006 * Math.sin(this.t * 7), 0.012 * Math.sin(this.t * 2.3), -0.22 - 0.05 * Math.sin(this.t * 9) * 0.3);
    if (this.t >= D + 0.35) { this.cancel(); }
    return Math.min(1, Math.max(0, v / 10));
  }
}
