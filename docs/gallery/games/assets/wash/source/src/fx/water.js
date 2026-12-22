import * as THREE from 'three';
import { shared } from '../mat/surface.js';
import { v3 } from '../mat/glsl.js';

const SEG = 40, RAD = 14;
const _a = new THREE.Vector3(), _t = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3();

/** The water column between the nozzle and the spot: a tube that opens into a flat fan or stays a hard rod. */
export class Jet {
  constructor(scene) {
    this.layers = [0, 1].map((k) => {
      const g = new THREE.BufferGeometry(), n = (SEG + 1) * (RAD + 1);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const st = new Float32Array(n * 2), idx = [];
      for (let i = 0, v = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++, v++) { st[v * 2] = i / SEG; st[v * 2 + 1] = j / RAD; }
      for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * (RAD + 1) + j; idx.push(a, a + 1, a + RAD + 1, a + 1, a + RAD + 2, a + RAD + 1); }
      g.setAttribute('aST', new THREE.BufferAttribute(st, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uNoise: shared.uNoise, uTime: shared.uTime, uPow: { value: 0 }, uLen: { value: 10 }, uFan: { value: 1 }, uCore: { value: k }, uReach: { value: 1 } },
        vertexShader: 'attribute vec2 aST; varying vec2 vST; varying vec3 vW; void main() { vST = aST; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec2 vST; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime, uPow, uLen, uFan, uCore, uReach;
          void main() {
            float t = vST.x, th = vST.y;
            vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW);
            float rim = mix(1.0 - abs(dot(n, v)), 0.35, uFan);      // facets of the flat sheet would show as squares
            float L = t * uLen;
            float run = L * 0.13 - uTime * 4.2;
            // long threads that tear into drops toward the far end
            float s1 = texture2D(uNoise, vec2(th * 1.1 + uCore * 0.3, run * 0.22)).g;
            float s2 = texture2D(uNoise, vec2(th * 1.9 + 0.5, run * 0.5 + 0.3)).g;
            float tear = mix(0.16, 0.62, t * mix(0.55, 1.0, uFan));
            float th1 = s1 * 0.55 + s2 * 0.45;
            float a = smoothstep(tear, tear + mix(0.2, 0.36, uFan), th1);
            a *= mix(0.95, 0.46, t * uFan);
            a = max(a, (1.0 - smoothstep(0.0, 0.22, t)) * 0.75);
            a *= mix(0.5 + 0.6 * rim, 1.0, uCore);
            a *= mix(1.0, smoothstep(1.0, 0.8, t + (th1 - 0.5) * 0.25), uFan * 0.85);       // the sheet dissolves into spray before it lands
            a *= smoothstep(uReach, uReach - 0.08, t) * uPow;
            if (a < 0.01) discard;
            vec3 c = mix(${v3(0xa9d8f5)}, ${v3(0xffffff)}, smoothstep(0.35, 0.75, th1) * 0.8 + uCore * 0.2);
            gl_FragColor = vec4(c * 1.18, a * mix(mix(0.62, 0.56, uFan), mix(0.95, 0.72, uFan), uCore));
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = 20 + k; m.visible = false;
      scene.add(m);
      return m;
    });
    this.path = Array.from({ length: SEG + 1 }, () => new THREE.Vector3());
  }

  /**
   * from nozzle to `lead` (where the gun points now) and `hit` (where the water lands, a little behind).
   * wide: unit vector of the fan's long axis at the far end; power 0..1; reach 0..1 how far the front has come.
   */
  update(from, lead, hit, wide, nz, power, reach, spread = 1) {
    const on = power > 0.02;
    const fan = nz.key === 'fan';
    const len = from.distanceTo(hit);
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      _a.lerpVectors(lead, hit, Math.min(1, t * t * 0.9 + t * 0.1));
      this.path[i].lerpVectors(from, _a, t);
      this.path[i].y += 4 * t * (1 - t) * len * (fan ? 0.022 : 0.012);
    }
    for (const m of this.layers) {
      m.visible = on;
      if (!on) continue;
      const u = m.material.uniforms, core = u.uCore.value;
      u.uPow.value = power; u.uLen.value = len; u.uFan.value = fan ? 1 : 0; u.uReach.value = 0.02 + reach * 1.08;
      const p = m.geometry.attributes.position, arr = p.array;
      const endW = fan ? nz.ra * spread * (core ? 0.62 : 0.86) : core ? 0.045 : 0.115, endT = fan ? (core ? 0.06 : 0.16) : endW, r0 = fan ? 0.016 : core ? 0.008 : 0.014;
      for (let i = 0, v = 0; i <= SEG; i++) {
        const t = i / SEG, q = this.path[i];
        _t.subVectors(this.path[Math.min(SEG, i + 1)], this.path[Math.max(0, i - 1)]).normalize();
        _w.copy(wide).addScaledVector(_t, -wide.dot(_t)).normalize();
        _n.crossVectors(_t, _w);
        const o = fan ? Math.pow(t, 0.92) : t;
        const rw = r0 + (endW - r0) * o, rt = r0 + (endT - r0) * o;
        // pulses running down the column keep it from looking like a glass rod
        const now = shared.uTime.value, pulse = fan ? 1 + 0.05 * t * Math.sin(t * len * 0.8 - now * 31) + 0.025 * Math.sin(t * len * 1.5 - now * 57 + core) : 1 + 0.2 * t * Math.sin(t * len * 1.7 - now * 70) + 0.13 * Math.sin(t * len * 2.9 - now * 113 + core);
        for (let j = 0; j <= RAD; j++, v += 3) {
          const a = (j / RAD) * Math.PI * 2, c = Math.cos(a) * rw * pulse, s = Math.sin(a) * rt * pulse;
          arr[v] = q.x + _w.x * c + _n.x * s; arr[v + 1] = q.y + _w.y * c + _n.y * s; arr[v + 2] = q.z + _w.z * c + _n.z * s;
        }
      }
      p.needsUpdate = true;
    }
  }
}

/** Flying droplets and crumbs: one instanced draw of quads stretched along their velocity. */
export class Drops {
  constructor(scene, count = 900) {
    this.n = count; this.i = 0;
    this.p = new Float32Array(count * 3); this.v = new Float32Array(count * 3);
    this.life = new Float32Array(count); this.max = new Float32Array(count); this.grav = new Float32Array(count); this.floor = new Float32Array(count);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.aPos = at('iPos', 4); this.aVel = at('iVel', 4); this.aCol = at('iCol', 4);
    g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 iPos, iVel, iCol; varying vec2 vQ; varying vec4 vC; varying float vK; varying float vS;
        void main() {
          vQ = position.xy; vC = iCol; vK = iVel.w; vS = fract(float(gl_InstanceID) * 0.618);
          vec4 c = viewMatrix * vec4(iPos.xyz, 1.0);
          vec3 v = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
          float sp = length(v.xy); vec2 d = sp > 0.001 ? v.xy / sp : vec2(0.0, 1.0);
          float st = iVel.w > 0.5 ? 1.0 + min(2.2, sp * 0.16) : 1.0;
          c.xy += d * position.y * iPos.w * st + vec2(d.y, -d.x) * position.x * iPos.w;
          gl_Position = projectionMatrix * c;
          if (iPos.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vC; varying float vK; varying float vS;
        void main() {
          float r = length(vQ);
          if (vK < 0.5) { float an = atan(vQ.y, vQ.x); r *= 1.2 + 0.2 * sin(an * 2.0 + vS * 37.0) + 0.13 * sin(an * 3.0 + vS * 91.0) + 0.1 * sin(an * 5.0 + vS * 53.0); } // crumbs are not round
          if (r > 1.0) discard;
          float hl = smoothstep(0.55, 0.1, length(vQ - vec2(-0.25, 0.35)));
          vec3 c = vC.rgb * (vK > 0.5 ? 0.92 + 0.5 * hl : 0.72 + 0.42 * smoothstep(-0.8, 0.8, vQ.y + vQ.x * 0.4));
          gl_FragColor = vec4(c, vC.a * smoothstep(1.0, vK > 0.5 ? 0.55 : 0.86, r));
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22;
    scene.add(this.mesh);
    this.col = new THREE.Color();
    this.live = 0;
  }

  /** water = stretched and see-through, otherwise an opaque crumb. */
  emit(x, y, z, vx, vy, vz, size, color, { alpha = 0.85, life = 0.8, gravity = 15, floor = 0, water = true } = {}) {
    const i = this.i = (this.i + 1) % this.n, a = i * 3, b = i * 4;
    this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.v[a] = vx; this.v[a + 1] = vy; this.v[a + 2] = vz;
    this.life[i] = this.max[i] = life; this.grav[i] = gravity; this.floor[i] = floor;
    this.col.set(color);
    this.aCol.array.set([this.col.r, this.col.g, this.col.b, alpha], b);
    this.aPos.array[b + 3] = size; this.aVel.array[b + 3] = water ? 1 : 0;
    this.size ??= new Float32Array(this.n); this.size[i] = size;
    this.aCol.needsUpdate = true;
  }

  update(dt) {
    const { p, v, life, max, grav, floor, size } = this;
    if (!size) return;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      const b = i * 4, a = i * 3;
      if (life[i] <= 0) { if (this.aPos.array[b + 3] !== 0) this.aPos.array[b + 3] = 0; continue; }
      life[i] -= dt; live++;
      v[a + 1] -= grav[i] * dt;
      const k = 1 - 0.9 * dt; v[a] *= k; v[a + 2] *= k;
      p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      if (p[a + 1] < floor[i] + 0.02 && v[a + 1] < 0) {
        if (this.aVel.array[b + 3] > 0.5) life[i] = 0;
        else { p[a + 1] = floor[i] + 0.03; v[a + 1] *= -0.22; v[a] *= 0.6; v[a + 2] *= 0.6; }
      }
      const s = life[i] <= 0 ? 0 : size[i] * Math.min(1, (life[i] / max[i]) * 3.2);
      this.aPos.array[b] = p[a]; this.aPos.array[b + 1] = p[a + 1]; this.aPos.array[b + 2] = p[a + 2]; this.aPos.array[b + 3] = s;
      this.aVel.array[b] = v[a]; this.aVel.array[b + 1] = v[a + 1]; this.aVel.array[b + 2] = v[a + 2];
    }
    this.live = live; this.mesh.visible = live > 0;
    this.aPos.needsUpdate = this.aVel.needsUpdate = true;
  }

  clear() { this.life.fill(0); for (let i = 0; i < this.n; i++) this.aPos.array[i * 4 + 3] = 0; this.aPos.needsUpdate = true; }
}

/** Soft spray mist. */
export class Mist {
  constructor(scene, count = 70) {
    this.n = count; this.i = 0;
    this.o = Array.from({ length: count }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1, a: 1, r: 0 }));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aMisc = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iMisc', this.aMisc); g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uNoise: shared.uNoise },
      vertexShader: /* glsl */ `
        attribute vec4 iPos; attribute vec3 iMisc; varying vec2 vQ; varying vec2 vM; varying float vUp;
        void main() { vQ = position.xy; vM = iMisc.xy; vec4 c = viewMatrix * vec4(iPos.xyz, 1.0); c.xy += position.xy * iPos.w;
          vUp = (dot(vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]), c.xyz - viewMatrix[3].xyz) - iMisc.z) / iPos.w;   // height above the floor, so the puff fades into it instead of being cut
          c.z += 0.25 * iPos.w; gl_Position = projectionMatrix * c; if (iMisc.x <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec2 vM; varying float vUp; uniform sampler2D uNoise;
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          vec2 uv = vQ * 0.09 + vM.y;
          float n = texture2D(uNoise, uv).r * 0.6 + texture2D(uNoise, uv * 2.7).g * 0.4;
          float a = (1.0 - smoothstep(0.1, 1.0, r)) * smoothstep(0.22, 0.75, n) * vM.x * smoothstep(0.0, 0.55, vUp);
          gl_FragColor = vec4(${v3(0xf3faff)} * 1.08, a);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21;
    scene.add(this.mesh);
  }

  emit(x, y, z, vx, vy, vz, size, alpha, life, floor = -99) {
    const o = this.o[this.i = (this.i + 1) % this.n]; o.f = floor;
    o.p.set(x, y, z); o.v.set(vx, vy, vz); o.s = size; o.a = alpha; o.life = o.max = life; o.r = Math.random() * 7;
  }

  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const o = this.o[i];
      if (o.life <= 0) { this.aMisc.array[i * 3] = 0; continue; }
      o.life -= dt; o.v.multiplyScalar(1 - 1.6 * dt); o.p.addScaledVector(o.v, dt);
      const k = 1 - o.life / o.max;
      this.aPos.array.set([o.p.x, o.p.y, o.p.z, o.s * (0.45 + 0.9 * Math.sqrt(k))], i * 4);
      this.aMisc.array[i * 3] = Math.max(0, o.a * Math.min(1, k * 6) * (1 - k) * (1 - k * 0.3)); this.aMisc.array[i * 3 + 1] = o.r; this.aMisc.array[i * 3 + 2] = o.f;
    }
    this.aPos.needsUpdate = this.aMisc.needsUpdate = true; this.mesh.visible = this.o.some((o) => o.life > 0);
  }

  clear() { for (const o of this.o) o.life = 0; }
}

/** Four-pointed glints that blink where the tiles have just come clean. */
export class Glints {
  constructor(scene, count = 26) {
    this.n = count; this.i = 0; this.o = Array.from({ length: count }, () => ({ t: 0, d: 1 }));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); this.k = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAt', this.at); g.setAttribute('iK', this.k); g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 iAt; attribute float iK; varying vec2 vQ; varying float vK; void main() { vQ = position.xy; vK = iK; float a = iK * 1.2, c = cos(a), s = sin(a); vec4 p = viewMatrix * vec4(iAt.xyz, 1.0); p.xy += mat2(c, s, -s, c) * position.xy * iAt.w * sin(iK * 3.14159); p.z += 0.2; gl_Position = projectionMatrix * p; if (iK <= 0.0 || iK >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
      fragmentShader: 'varying vec2 vQ; varying float vK; void main() { vec2 q = abs(vQ); float star = max(0.0, 1.0 - (sqrt(q.x) + sqrt(q.y))) * 2.4 + 0.28 * exp(-dot(vQ, vQ) * 14.0); gl_FragColor = vec4(vec3(1.0, 0.97, 0.86) * star * 1.5, 1.0); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 24; scene.add(this.mesh);
  }
  emit(x, y, z, size, dur) { const i = this.i = (this.i + 1) % this.n; this.o[i].t = 0.0001; this.o[i].d = dur; this.at.setXYZW(i, x, y, z, size); this.at.needsUpdate = true; }
  update(dt) { for (let i = 0; i < this.n; i++) { const o = this.o[i]; if (!o.t) continue; o.t += dt / o.d; if (o.t >= 1) o.t = 0; this.k.array[i] = o.t; } this.k.needsUpdate = true; this.mesh.visible = this.o.some((o) => o.t > 0); }
  clear() { for (const o of this.o) o.t = 0; this.k.array.fill(0); this.k.needsUpdate = true; }
}

/** A short piece of rainbow that hangs in the mist. */
export class Rainbow {
  constructor(scene) {
    const g = new THREE.PlaneGeometry(2, 2);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uNoise: shared.uNoise, uTime: shared.uTime },
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vQ; uniform float uA, uTime; uniform sampler2D uNoise;
        vec3 spectrum(float x) { // red outside, violet inside
          vec3 c = vec3(smoothstep(0.35, 0.95, x) + 0.35 * smoothstep(0.22, 0.0, x), smoothstep(0.12, 0.5, x) * smoothstep(1.0, 0.62, x), smoothstep(0.62, 0.2, x));
          return c;
        }
        void main() {
          vec2 q = vQ + vec2(0.0, 0.55);
          float r = length(q), a = atan(q.x, q.y);
          float x = (r - 1.0) / 0.26 + 0.5;
          float band = smoothstep(0.0, 0.16, x) * smoothstep(1.0, 0.84, x);
          float n = texture2D(uNoise, vQ * 0.12 + uTime * 0.05).r;
          float ends = smoothstep(1.0, 0.25, abs(a)) * (0.45 + 0.8 * n);
          gl_FragColor = vec4(spectrum(clamp(x, 0.0, 1.0)) * band * ends * uA, 1.0);
        }`,
    }));
    this.mesh.renderOrder = 23; this.mesh.visible = false;
    scene.add(this.mesh);
    this.a = 0;
  }

  update(dt, target, pos, camera, size) {
    this.a += (target - this.a) * (1 - Math.exp(-dt * 3));
    this.mesh.visible = this.a > 0.01;
    this.mesh.material.uniforms.uA.value = this.a;
    if (pos) this.mesh.position.lerp(pos, this.a < 0.05 ? 1 : 1 - Math.exp(-dt * 5));
    this.mesh.scale.setScalar(size);
    this.mesh.quaternion.copy(camera.quaternion);
  }
}
