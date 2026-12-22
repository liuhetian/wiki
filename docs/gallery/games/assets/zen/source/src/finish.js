import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SAND } from './config.js';
import { inkMaterial, outlineMaterial, shadowMaterial, hull } from './ink.js';
import { paintSeal, paintDate, dateText, canvasTexture, SEAL_RATIO } from './props/seal.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };

const SIZE = 2.5, HIT = 4.0;

/**
 * The end of a garden: the rake walks off, the camera rises until the sand is a picture, the seal
 * comes down, the date is written, leaves blow across. Runs on its own clock so it can be
 * fast-forwarded; after it, play goes on.
 */
export class Finish {
  constructor(game) {
    this.game = game;
    const { scene } = game.stage;
    this.group = new THREE.Group(); scene.add(this.group);

    const sealTex = canvasTexture(paintSeal());
    this.print = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE * SEAL_RATIO).rotateX(-Math.PI / 2), inkMaterial({
      transparent: true, depthWrite: false, uniforms: { uTex: { value: sealTex }, uShow: { value: 0 } },
      decl: 'uniform sampler2D uTex; uniform float uShow;',
      main: /* glsl */ `
        float v = texture2D(uTex, vUv).a;
        // the paste did not reach everywhere
        float miss = smoothstep(.70, .82, vnoise(vUv * 46.) * .6 + fbm(vUv * 9. + 3.) * .55);
        red = 1.; ink = .03 + .10 * fbm(vUv * 14.); wet = 0.;
        a = v * (1. - .72 * miss) * uShow;`,
    }));
    this.print.position.y = 0.014; this.print.renderOrder = -2;

    this.date = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), inkMaterial({
      transparent: true, depthWrite: false, depthTest: false, uniforms: { uTex: { value: null }, uShow: { value: 0 } },
      decl: 'uniform sampler2D uTex; uniform float uShow;',
      main: /* glsl */ `
        float v = texture2D(uTex, vUv).a;
        float front = uShow * 1.12 - (1. - vUv.y);
        float dry = fbm(vUv * vec2(20., 120.));
        ink = .56 + .16 * dry; wet = .9;
        a = v * smoothstep(0., .07, front) * (.80 + .2 * dry);`,
    }));
    this.date.renderOrder = -2;

    // the stone stamp: a squared block with a knob shaped like a hill, and the groove that says which
    // side is up
    this.block = new THREE.Group();
    const sx = SIZE * 1.03, sz = SIZE * SEAL_RATIO * 1.03;
    const body = new RoundedBoxGeometry(sx, 2.3, sz, 3, 0.1).translate(0, -0.3, 0);
    const knob = new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    { const p = knob.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.10 * Math.sin(x * 5 + 1) * Math.cos(z * 4); p.setXYZ(i, x * sx * 0.36 * k, 0.83 + Math.pow(y, 0.8) * 0.72 * (1 - 0.18 * Math.cos(z * 5)), z * sz * 0.38 * k); } knob.computeVertexNormals(); }
    const strip = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };
    const g = mergeGeometries([strip(body), strip(knob), strip(new RoundedBoxGeometry(sx * 0.86, 0.08, sz * 0.86, 2, 0.03).translate(0, 0.87, 0))]);
    const stone = inkMaterial({ main: `
      vec3 q = vP; float n = fbm3(q * 1.5), f = vnoise3(q * vec3(22., 4., 22.)), vein = 1. - ss(.012, .05, abs(fbm3(q * vec3(1.1, .8, 1.1) + 7.) - .5));
      float v = nl * .5 + .5 + (n - .5) * .20 + (f - .5) * .16;
      ink = mix(.94, .58, ss(.44, .50, v)); ink = mix(ink, .16, ss(.70, .76, v)); ink = mix(ink, .0, ss(.90, .95, v));
      ink = max(ink, vein * .55 * step(.3, f)); wet = .5;` });
    const shade = new THREE.Mesh(g, shadowMaterial({ ink: 0.26 })); shade.renderOrder = -1;
    this.block.add(new THREE.Mesh(g, stone), new THREE.Mesh(hull(g), outlineMaterial({ width: 0.05, ink: 0.97 })), shade);
    for (const c of this.block.children) c.frustumCulled = false;
    this.group.add(this.print, this.date, this.block);
    this.reset();
  }

  reset() {
    this.t = -1; this.fired = new Set(); this.done = false;
    this.print.visible = this.date.visible = this.block.visible = false;
    this.print.material.uniforms.uShow.value = 0; this.date.material.uniforms.uShow.value = 0;
    this.game.sand.uniforms.uRipple.value.w = 0;
  }

  get playing() { return this.t >= 0 && !this.done; }

  start() {
    const { stage, rake } = this.game;
    stage.still();
    this.t = 0; this.from = stage.getPose();
    stage.controls.enabled = false; stage.moved = false;
    rake.release(); rake.locked = true;
    // the shorter way round
    const d = stage.poses.top.az - this.from.az;
    this.from.az += Math.PI * 2 * Math.round(d / (Math.PI * 2));

    this.place();
  }

  /** Where the seal, the date and the wind go, seen from the side the player sits on. */
  place() {
    const { stage } = this.game;
    this.to = stage.poses.top;
    const az = stage.view.az;
    const right = { x: Math.cos(az), z: -Math.sin(az) }, down = { x: Math.sin(az), z: Math.cos(az) };
    this.right = right; this.down = down;
    const sx = stage.view.portrait ? SAND.d / 2 : SAND.w / 2, sy = stage.view.portrait ? SAND.w / 2 : SAND.d / 2;
    const px = sx - 2.1, py = sy - 2.0;
    this.seal = { x: right.x * px + down.x * py, z: right.z * px + down.z * py };
    for (const o of [this.print, this.block]) { o.position.x = this.seal.x; o.position.z = this.seal.z; o.rotation.y = az; }

    const text = dateText(), c = paintDate(text);
    const u = this.date.material.uniforms.uTex;
    u.value?.dispose(); u.value = canvasTexture(c);
    const h = text.length * (stage.view.portrait ? 0.78 : 0.80), w = (h * c.width) / c.height;
    const dx = stage.view.portrait ? -sx - 0.62 : -sx - 1.55;
    this.date.scale.set(w, 1, h);
    this.date.rotation.y = az;
    const dy = stage.view.portrait ? 1.2 : -0.6;
    this.date.position.set(right.x * dx + down.x * dy, 0.02, right.z * dx + down.z * dy);
  }

  _once(key, at, fn) { if (this.t >= at && !this.fired.has(key)) { this.fired.add(key); fn(); } }

  update(dt) {
    if (this.t < 0) return;
    const { stage, model, sfx, leaves, field, ui, sand, rake, tick } = this.game;
    if (this.done && this.t > 14) return;
    this.t += dt;
    const t = this.t;

    if (!this.done) {
      model.leave = clamp01((t - 0.15) / 1.5);
      const k = ease((t - 0.5) / 3.1), a = this.from, b = this.to;
      stage.setPose({
        az: a.az + (b.az - a.az) * k, polar: a.polar + (b.polar - a.polar) * k,
        dist: a.dist + (b.dist - a.dist) * k, target: a.target.clone().lerp(b.target, k),
      });
    }

    // seal
    const u = t - HIT;
    const b = this.block;
    b.visible = u > -0.62 && u < 1.6;
    if (b.visible) {
      const fall = u < 0 ? (-u / 0.62) ** 1.7 * 15 : 0;
      const up = u > 0.5 ? ((u - 0.5) / 1.1) ** 2 * 22 : 0;
      b.position.y = 1.45 + fall + up;
      b.rotation.z = up * 0.006;
    }
    this._once('hit', HIT, () => {
      field.stamp(this.seal.x, this.seal.z, this.right.x, this.right.z, SIZE / 2, (SIZE * SEAL_RATIO) / 2);
      this.print.visible = true; this.print.material.uniforms.uShow.value = 1;
      sfx.seal(); tick(35); leaves.hop();
    });
    if (u > 0 && u < 2.4) sand.uniforms.uRipple.value.set(this.seal.x, this.seal.z, 1.2 + u * 7.5, 1.1 * Math.exp(-u * 1.9) * (1 - clamp01((u - 1.6) / 0.8)));
    else sand.uniforms.uRipple.value.w = 0;

    this._once('gust', HIT + 0.9, () => { leaves.blow(this.right, { x: -this.down.x, z: -this.down.z }); sfx.breeze(); });
    this._once('rise', HIT + 1.25, () => sfx.rise());
    this._once('date', HIT + 0.9, () => { this.date.visible = true; });
    if (this.date.visible) this.date.material.uniforms.uShow.value = clamp01((t - HIT - 0.9) / 2.2);

    this._once('toast', HIT + 2.2, () => ui.toast('一庭已静', '可以接着耙，也可以按「重来」换一庭'));
    if (!this.done && t > HIT + 3.2) {
      this.done = true;
      rake.locked = false;
      stage.controls.minPolarAngle = 0.004;
      stage.controls.enabled = true;
    }
  }

  /** The board wipes the print away when it passes. */
  wipe(x) { if (this.print.visible && x > this.seal.x) this.print.visible = false; }
}
