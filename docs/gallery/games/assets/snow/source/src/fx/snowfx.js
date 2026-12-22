import * as THREE from 'three';
import { shared } from '../core/materials.js';
import { Rand } from '../core/rand.js';

// Warm brightness of a point inside the headlight cone; used by flakes, powder and steam.
const GLSL_HEAD = /* glsl */ `
uniform vec3 uHeadPos, uHeadDir;
float headLight(vec3 p) {
  vec3 v = p - uHeadPos;
  float l = length(v);
  float c = dot(v / max(l, 0.001), uHeadDir);
  return smoothstep(0.86, 0.95, c) * (1.0 - smoothstep(12.0, 34.0, l)) * smoothstep(0.2, 1.5, l);
}
`;

/**
 * Falling snow: one Points cloud in a box that wraps around the camera's focus. Positions are pure
 * functions of time, so it costs nothing on the CPU. Near flakes are larger; inside the headlight
 * cone they turn warm and bright.
 */
export class Snowfall {
  constructor(scene, count) {
    const r = new Rand(99);
    const p = new Float32Array(count * 3), a = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      p.set([r.next(), r.next(), r.next()], i * 3);
      a.set([r.float(0.5, 1.25), r.next()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(a, 2));
    this.uniforms = {
      uTime: shared.uTime, uHeadPos: shared.uHeadPos, uHeadDir: shared.uHeadDir,
      uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(62, 34, 62) }, uScale: { value: 500 },
    };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aR;
        uniform float uTime, uScale; uniform vec3 uCenter, uBox;
        varying vec3 vC; varying float vA;
        ${GLSL_HEAD}
        void main() {
          float t = uTime;
          vec3 p = position * uBox;
          p.y -= t * (1.7 + aR.x * 1.1);
          p.x += t * 0.9 + sin(t * (0.7 + aR.y) + aR.y * 40.0) * 0.7;
          p.z += sin(t * (0.5 + aR.y * 0.8) + aR.y * 90.0) * 0.8 - t * 0.35;
          vec3 lo = uCenter - uBox * 0.5;
          p = lo + mod(p - lo, uBox);
          vec3 e = abs(p - uCenter) / (uBox * 0.5);
          float edge = 1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float lit = headLight(p);
          vC = mix(vec3(0.46, 0.58, 0.92), vec3(1.25, 0.95, 0.52), lit);
          vA = edge * mix(0.62, 1.0, lit) * smoothstep(0.8, 4.0, -mv.z);
          gl_PointSize = clamp(uScale * 0.085 * aR.x / max(-mv.z, 0.1), 1.2, 11.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main() {
          // little hexagonal chips rather than round dots
          vec2 q = abs(gl_PointCoord - 0.5);
          float h = max(q.x * 0.866 + q.y * 0.5, q.y);
          float a = 1.0 - smoothstep(0.3, 0.46, h);
          if (a < 0.02) discard;
          gl_FragColor = vec4(vC, a * vA);
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }

  update(center, pixelHeight, fov) {
    this.uniforms.uCenter.value.copy(center);
    this.uniforms.uScale.value = pixelHeight / (2 * Math.tan((fov * Math.PI) / 360));
  }
}

/** Soft clouds of snow dust and exhaust steam: pooled Points, simulated on the CPU. */
export class Powder {
  constructor(scene, count = 420) {
    this.n = count;
    this.i = 0;
    this.p = Array.from({ length: count }, () => ({ life: 0 }));
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.dat = new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aD', this.dat);
    this.uniforms = { uHeadPos: shared.uHeadPos, uHeadDir: shared.uHeadDir, uScale: { value: 500 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aD; uniform float uScale; varying vec3 vC; varying float vA;
        ${GLSL_HEAD}
        void main() {
          vec4 mv = viewMatrix * vec4(position, 1.0);
          float lit = headLight(position);
          vC = mix(vec3(0.40, 0.50, 0.82), vec3(1.0, 0.84, 0.52), lit * 0.9);
          vA = aD.y;
          gl_PointSize = aD.y > 0.0 ? clamp(uScale * aD.x / max(-mv.z, 0.1), 0.0, 260.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float a = 1.0 - smoothstep(0.08, 0.5, length(q));
          gl_FragColor = vec4(vC, a * a * vA);
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, { size = 1, grow = 1.5, life = 1, alpha = 0.35, drag = 2, rise = 0 } = {}) {
    const o = this.p[this.i++ % this.n];
    Object.assign(o, { x, y, z, vx, vy, vz, size, grow, life, max: life, alpha, drag, rise });
  }

  update(dt) {
    const P = this.pos.array, D = this.dat.array;
    for (let i = 0; i < this.n; i++) {
      const o = this.p[i];
      if (o.life <= 0) { D[i * 2 + 1] = 0; continue; }
      o.life -= dt;
      const k = Math.exp(-o.drag * dt);
      o.vx *= k; o.vy = o.vy * k + o.rise * dt; o.vz *= k;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      o.size += o.grow * dt;
      const u = Math.max(0, o.life / o.max);
      P[i * 3] = o.x; P[i * 3 + 1] = o.y; P[i * 3 + 2] = o.z;
      D[i * 2] = o.size; D[i * 2 + 1] = o.alpha * u * Math.min(1, (1 - u) * 8 + 0.2);
    }
  }
  flush(scale) { this.uniforms.uScale.value = scale; this.pos.needsUpdate = true; this.dat.needsUpdate = true; }
  clear() { for (const o of this.p) o.life = 0; this.update(0); }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** Flying lumps of snow: one InstancedMesh, ballistic, each may call back where it lands. */
export class Lumps {
  constructor(scene, geometry, material, count = 520) {
    this.n = count;
    this.i = 0;
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.p = Array.from({ length: count }, () => ({ life: 0 }));
    this.clear();
    scene.add(this.mesh);
  }

  /** Free flight with gravity; stops at height `floor`, then shrinks away (or land() takes over). */
  emit({ pos, vel, size = 0.2, life = 1.2, gravity = 17, floor = 0, land = null, spin = 7 }) {
    const o = this.p[this.i++ % this.n];
    o.x = pos[0]; o.y = pos[1]; o.z = pos[2]; o.vx = vel[0]; o.vy = vel[1]; o.vz = vel[2];
    o.size = size; o.life = life; o.max = life; o.g = gravity; o.floor = floor; o.land = land; o.down = false;
    o.rx = Math.random() * 6; o.ry = Math.random() * 6; o.spin = (Math.random() - 0.5) * 2 * spin;
    return o;
  }

  /** Arc that lands exactly on `to` after `time` seconds; heavy snow, so it goes up and comes down hard. */
  lob(from, to, time, size, land) {
    const g = 24;
    this.emit({
      pos: from, size, gravity: g, life: time + 0.12, floor: to[1], land,
      vel: [(to[0] - from[0]) / time, (to[1] - from[1]) / time + (g * time) / 2, (to[2] - from[2]) / time],
    });
  }

  update(dt) {
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      const o = this.p[i];
      if (o.life <= 0) continue;
      live++;
      o.life -= dt;
      if (!o.down) {
        o.vy -= o.g * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        o.rx += o.spin * dt; o.ry += o.spin * 0.7 * dt;
        if (o.y <= o.floor && o.vy < 0) {
          o.y = o.floor; o.down = true;
          if (o.land) { o.land(o); o.life = 0; } else o.life = Math.min(o.life, 0.45);
        }
      }
      if (o.life <= 0) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); continue; }
      const s = o.size * (o.down ? Math.min(1, o.life / 0.4) : 1);
      this.mesh.setMatrixAt(i, _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.rx, o.ry, 0)), _s.set(s, s * 0.85, s)));
    }
    this.live = live;
    if (live || this.was) this.mesh.instanceMatrix.needsUpdate = true;
    this.was = live;
  }

  clear() {
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < this.n; i++) { this.p[i].life = 0; this.mesh.setMatrixAt(i, _m); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
