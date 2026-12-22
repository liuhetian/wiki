import * as THREE from 'three';
import gsap from 'gsap';
import { POOL } from '../config.js';
import { shared } from '../mat/surface.js';
import { v3 } from '../mat/glsl.js';
import { GLSL_SKY } from '../core/stage.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const STREAM = /* glsl */ `
  varying vec2 vST; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime, uGrow;
  void main() {
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW);
    float rim = 1.0 - abs(dot(n, v));
    float s = texture2D(uNoise, vec2(vST.y * 1.3, vST.x * 0.42 - uTime * 0.85)).g * 0.6 + texture2D(uNoise, vec2(vST.y * 3.0, vST.x * 1.1 - uTime * 1.5)).b * 0.4;
    float a = (0.42 + 0.5 * rim + 0.55 * smoothstep(0.45, 0.7, s)) * smoothstep(uGrow, uGrow - 0.06, vST.x);
    a *= smoothstep(0.18, 0.4, s + (1.0 - vST.x) * 0.45);
    if (a < 0.02) discard;
    gl_FragColor = vec4(mix(${v3(0x9fd6f2)}, vec3(1.08), smoothstep(0.35, 0.72, s)), min(0.95, a));
  }`;

/** Water spouting from the dolphin, the pool filling, the lip of the basin dripping. */
export class Fountain {
  constructor(scene, game) {
    this.game = game; this.level = 0; this.grow = 0; this.acc = 0;
    const d = game.props.byName.dolphin;
    d.mesh.updateMatrixWorld(true);
    const mouth = new THREE.Vector3(0, 1.0, 1.28).applyMatrix4(d.mesh.matrixWorld), dir = new THREE.Vector3(Math.sin(d.rot), 0, Math.cos(d.rot));
    this.land = new THREE.Vector3(POOL.x, POOL.water, POOL.z).addScaledVector(dir, 2.15);
    const pts = [], flat = Math.hypot(this.land.x - mouth.x, this.land.z - mouth.z), rise = 0.45, fall = mouth.y - this.land.y;
    for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(new THREE.Vector3().copy(mouth).addScaledVector(dir, flat * t).setY(mouth.y + 4 * rise * t * (1 - t) - fall * t * t)); }
    this.uGrow = { value: 0 };
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNoise: shared.uNoise, uTime: shared.uTime, uGrow: this.uGrow }, vertexShader: 'varying vec2 vST; varying vec3 vW; void main() { vST = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: STREAM });
    const tube = (p, r, k = 0.5) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 30, r, 10); const a = g.attributes.position, u = g.attributes.uv, c = new THREE.CatmullRomCurve3(p), q = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { c.getPointAt(Math.min(1, u.getX(i)), q); const s = 0.7 + k * u.getX(i); a.setXYZ(i, q.x + (a.getX(i) - q.x) * s, q.y + (a.getY(i) - q.y) * s, q.z + (a.getZ(i) - q.z) * s); } return g; };
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    const streams = [tube(pts, 0.075, 0.75)];
    // thin threads over the scalloped lip
    this.drips = [];
    const by = POOL.floorY + 1.95;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a), p = [];
      for (let j = 0; j <= 6; j++) { const t = j / 6; p.push(new THREE.Vector3(POOL.x + c * (1.06 + 0.14 * t), by - (by - POOL.water) * t * t, POOL.z + s * (1.06 + 0.14 * t))); }
      streams.push(tube(p, 0.022, 0.4)); this.drips.push([POOL.x + c * 1.2, POOL.z + s * 1.2]);
    }
    const water = new THREE.Mesh(mergeGeometries(streams), mat); water.renderOrder = 12; this.group.add(water); streams.forEach((g) => g.dispose());

    const sh = new THREE.Shape(), r = (POOL.inn + 0.02) / Math.cos(Math.PI / 8);
    for (let i = 0; i < 8; i++) { const t = Math.PI / 8 + (i * Math.PI) / 4; sh[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); }
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
    this.surf = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uNoise: shared.uNoise, uTime: shared.uTime, uLand: { value: new THREE.Vector2(this.land.x, this.land.z) }, uC: { value: new THREE.Vector2(POOL.x, POOL.z) }, uA: { value: 0 }, uStir: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `varying vec3 vW; uniform sampler2D uNoise; uniform float uTime, uA, uStir; uniform vec2 uLand, uC; ${GLSL_SKY}
        float ripple(vec2 p, vec2 c, float f, float sp) { float d = length(p - c); return sin(d * f - uTime * sp) * exp(-d * 1.25) ; }
        float hgt(vec2 p) {
          float h = texture2D(uNoise, p * 0.11 + uTime * 0.015).g * 0.9 + texture2D(uNoise, p * 0.27 - uTime * 0.025).g * 0.5;
          h += uStir * (ripple(p, uLand, 15.0, 11.0) * 0.85 + ripple(p, uC, 10.0, 6.0) * 0.4);
          return h;
        }
        void main() {
          vec2 p = vW.xz; float e = 0.03, h = hgt(p);
          vec3 N = normalize(vec3(h - hgt(p + vec2(e, 0.0)), e * 7.4, h - hgt(p + vec2(0.0, e))));
          vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N);
          float fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
          vec3 refl = skyColor(R);
          // the white walls stand low in the reflection
          refl = mix(refl, vec3(0.97, 0.96, 0.93), smoothstep(0.34, 0.2, R.y) * 0.75);
          vec3 c = mix(${v3(0x38b6c9)}, refl, clamp(fr * 1.5 + 0.2, 0.0, 0.9));
          float d = length(p - uLand);
          float foam = smoothstep(0.52, 0.08, d + (texture2D(uNoise, p * 0.7 + uTime * 0.12).g - 0.5) * 0.5) * uStir;
          float glint = pow(max(dot(R, normalize(vec3(-0.25, 0.62, -0.75))), 0.0), 180.0);
          c += glint * 2.5 + foam * 0.8;
          gl_FragColor = vec4(c, uA * clamp(0.36 + fr * 0.9 + foam, 0.0, 0.96));
        }`,
    }));
    this.surf.position.set(POOL.x, POOL.floorY, POOL.z); this.surf.renderOrder = 10; this.surf.visible = false;
    scene.add(this.surf);
    // and a little standing in the basin under the dolphin
    const bg = new THREE.CircleGeometry(0.98, 40); bg.rotateX(-Math.PI / 2);
    this.bowl = new THREE.Mesh(bg, this.surf.material); this.bowl.position.set(POOL.x, POOL.floorY + 1.925, POOL.z); this.bowl.renderOrder = 11; this.group.add(this.bowl);
  }

  reset() { gsap.killTweensOf(this); this.level = 0; this.grow = 0; this.group.visible = false; this.surf.visible = false; this.surf.material.uniforms.uA.value = 0; }

  celebrate(region) {
    if (region !== 1) return;
    gsap.delayedCall(1.2, () => { this.group.visible = true; this.game.sfx.trigger(); });
    gsap.to(this, { grow: 1, duration: 0.7, delay: 1.25, ease: 'power1.in' });
    gsap.to(this, { level: 1, duration: 4.2, delay: 1.9, ease: 'power1.inOut' });
  }

  update(dt) {
    const u = this.surf.material.uniforms, on = this.grow > 0;
    this.game.yard.waterTop.layers.set(this.level > 0.95 ? 0 : 1);
    this.uGrow.value = this.grow * 1.1;
    const y = POOL.floorY + 0.03 + (POOL.water - POOL.floorY - 0.03) * this.level;
    this.surf.visible = this.level > 0.001; this.surf.position.y = y;
    u.uA.value = Math.min(1, this.level * 5); u.uStir.value = this.grow;
    shared.uPool.value.w = this.level > 0.001 ? y : -10;
    this.game.sfx.set('fountain', this.grow * (0.6 + 0.4 * this.level));
    if (!on || this.grow < 0.9) return;
    this.acc += dt * 46;
    while (this.acc >= 1) {
      this.acc--;
      const a = Math.random() * 6.28, q = Math.random() * 0.14;
      this.game.drops.emit(this.land.x + Math.cos(a) * q, y + 0.04, this.land.z + Math.sin(a) * q, Math.cos(a) * 0.9, 1.4 + Math.random() * 1.5, Math.sin(a) * 0.9, 0.02 + Math.random() * 0.022, 0xffffff, { life: 0.5, gravity: 9, floor: y });
      if (Math.random() < 0.3) { const [x, z] = this.drips[(Math.random() * 9) | 0]; this.game.drops.emit(x, y + 0.03, z, (Math.random() - 0.5) * 0.5, 0.8, (Math.random() - 0.5) * 0.5, 0.016, 0xffffff, { life: 0.35, gravity: 9, floor: y }); }
    }
  }
}
