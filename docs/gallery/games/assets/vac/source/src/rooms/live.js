import * as THREE from 'three';
import { P, rgb } from '../palette.js';
import { shared, GLSL_SEEN } from '../fx/light.js';
import { rectPts } from './furniture.js';
import { Swim } from './fish.js';

// Moving or self-lit parts of rooms. Each function may add static pieces to room.kit and returns
// { update(dt, game), dispose() } or nothing. Materials are module singletons: rooms of one type
// never exist twice at the same time, and keeping them avoids recompiling shaders at every door.

const once = {};
function material(key, room, make) {
  const m = (once[key] ??= make()), { seen } = room.slot;
  const bind = () => { m.uniforms.uSeen.value = seen.uSeen.value; m.uniforms.uSeenRect.value = seen.uSeenRect.value; };
  bind();
  room.rebind.push(bind); // the shader rehearsal borrows these materials and gives them back
  return m;
}
const seenU = () => ({ uTime: shared.uTime, uSeen: { value: null }, uSeenRect: { value: null } });
const VS = 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

/** Light spilling over the floor, from the fridge door for example. Fans out along local +Z. */
export function lightPool(room, x, z, ry, w, len, hex, k = 0.1) {
  const mat = material('pool', room, () => new THREE.ShaderMaterial({
    uniforms: { ...seenU(), uColor: { value: new THREE.Color() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: VS,
    fragmentShader: `${GLSL_SEEN} uniform vec3 uColor; varying vec2 vUv; varying vec3 vP;
      void main() { float t = 1.0 - vUv.y; float s = abs(vUv.x - 0.5) * 2.0; float e = mix(0.22, 1.0, t);
        float a = smoothstep(e, e * 0.55, s) * exp(-t * 2.6) * smoothstep(1.0, 0.7, t); gl_FragColor = vec4(uColor * a * seenAt(vP.xz), 1.0); }`,
  }));
  mat.uniforms.uColor.value.set(hex).multiplyScalar(k * 4);
  const g = new THREE.PlaneGeometry(w * 2.4, len).rotateX(-Math.PI / 2).translate(0, 0.014, len / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, 0, z); m.rotation.y = ry;
  m.renderOrder = 1;
  room.group.add(m);
  room.trash.push(g);
}

/** Computer monitor with lines of made-up code scrolling by. */
export function screen(room, x, y, z) {
  const k = room.kit;
  k.in(x, y, z, 0, () => {
    k.cyl(0.6, 0.5, 0.08, 0, 0, 0, { n: 20 });
    k.seg([0, 0.08, 0], [0, 0.5, 0], 0.9, { width: 0.1 });
    k.box(3.7, 2.25, 0.16, 0, 0.45, 0, { r: 0.06, foot: 1 });
  });
  const mat = material('screen', room, () => new THREE.ShaderMaterial({
    uniforms: { ...seenU(), uColor: { value: new THREE.Color() } },
    vertexShader: VS,
    fragmentShader: `${GLSL_SEEN} uniform vec3 uColor; uniform float uTime; varying vec2 vUv; varying vec3 vP;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec2 g = vec2(30.0, 13.0);
        float sc = floor(uTime * 2.6);
        vec2 p = vec2(vUv.x, 1.0 - vUv.y) * g;
        vec2 c = floor(p), f = fract(p);
        float row = c.y + sc;
        float ind = floor(h(vec2(floor(row / 3.0), 7.0)) * 5.0) * 2.0 + 1.0;
        float len = ind + 5.0 + floor(h(vec2(row, 3.0)) * 18.0);
        float on = step(ind, c.x) * step(c.x, len) * step(0.13, h(vec2(c.x, row) + 5.0)) * step(0.08, h(vec2(row, 91.0)));
        vec2 b = floor(vec2((f.x - 0.1) / 0.8 * 4.0, (f.y - 0.12) / 0.76 * 6.0));
        float in_ = step(0.0, b.x) * step(b.x, 3.0) * step(0.0, b.y) * step(b.y, 5.0);
        float bit = step(0.48, h(b + vec2(c.x * 4.7, row * 9.1)));
        float last = step(abs(c.y - 11.0), 0.5);
        float cur = last * step(abs(c.x - len - 1.0), 0.5) * step(0.5, fract(uTime * 1.6)) * in_;
        vec3 tint = mix(uColor, vec3(1.0, 0.45, 0.06), step(0.82, h(vec2(floor(c.x / 4.0), row))));
        vec3 o = uColor * 0.045 + tint * (on * bit * in_ * 0.95 + cur);
        gl_FragColor = vec4(o * (0.04 + seenAt(vP.xz)), 1.0);
      }`,
  }));
  mat.uniforms.uColor.value.copy(room.slot.accent.value);
  const g = new THREE.PlaneGeometry(3.45, 2.0);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y + 1.575, z + 0.09);
  room.group.add(m);
  room.trash.push(g);
}

/** Office chair that spins when it is bumped. */
export function swivel(room, x, z, obstacle) {
  const top = room.mover((k) => {
    k.cyl(0.95, 1.02, 0.24, 0, 1.5, 0, { n: 28 });
    k.seg([0, 1.6, -0.85], [0, 2.3, -1.12], 0.9, { width: 0.12 });
    k.box(1.75, 1.5, 0.22, 0, 2.15, -1.12, { r: 0.1 });
    for (const s of [1, -1]) k.curve([[s * 0.95, 1.6, -0.2], [s * 1.2, 1.7, -0.1], [s * 1.2, 2.3, 0], [s * 1.2, 2.35, 0.5]], 0.8, { width: 0.09 });
  });
  const base = room.mover((k) => {
    k.cyl(0.12, 0.12, 1.3, 0, 0.2, 0, { n: 12, top: 0, foot: 0 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.seg([0, 0.35, 0], [Math.cos(a) * 1.05, 0.2, Math.sin(a) * 1.05], 0.9, { width: 0.1 }); k.ball(0.12, Math.cos(a) * 1.05, 0.12, Math.sin(a) * 1.05, { gain: 0.7 }); }
  });
  for (const g of [top, base]) g.position.set(x, 0, z);
  let w = 0;
  top.rotation.y = 0.6 + x;
  obstacle.onHit = (v, side, game) => { w += side * Math.min(13, 3 + v * 1.6); game.sfx.creak?.(); };
  return { update(dt) { top.rotation.y += w * dt; w *= Math.exp(-dt * 0.8); } };
}

/** Water in the tub with a drifting rubber duck. */
export function bathWater(room, x, z, s) {
  const mat = material('water', room, () => new THREE.ShaderMaterial({
    uniforms: { ...seenU(), uColor: { value: new THREE.Color() }, uDuck: { value: new THREE.Vector2() } },
    vertexShader: VS,
    fragmentShader: `${GLSL_SEEN} uniform vec3 uColor; uniform float uTime; uniform vec2 uDuck; varying vec2 vUv; varying vec3 vP;
      void main() {
        vec2 p = vP.xz;
        float a = sin(p.x * 2.1 + uTime * 0.9 + sin(p.y * 1.7 + uTime * 0.6) * 1.3) + sin(p.y * 2.9 - uTime * 0.7 + sin(p.x * 1.3 - uTime * 0.4) * 1.6);
        float l = smoothstep(0.1, 0.0, abs(a) - 0.015);
        float d = distance(p, uDuck);
        float r = smoothstep(0.35, 0.0, abs(sin(d * 5.0 - uTime * 2.4))) * exp(-d * 1.1) * 0.6;
        vec3 c = uColor * (0.035 + l * 0.2 + r * 0.6);
        gl_FragColor = vec4(c * (0.04 + seenAt(p)), 1.0);
      }`,
  }));
  mat.uniforms.uColor.value.setRGB(0.12, 0.5, 1.0);
  const shape = new THREE.Shape(rectPts(6.4, 2.5, 0.9, 0, 6).map(([a, , b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  // seen from above
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, 1.87, z);
  room.group.add(m);
  room.trash.push(g);
  const duck = room.mover((k) => {
    const o = { line: rgb(P.eye), gain: 0.95 };
    k.blob(new THREE.SphereGeometry(0.5, 20, 14), { ...o, scale: [0.95, 0.72, 1.2], pos: [0, 0.22, 0] });
    k.blob(new THREE.ConeGeometry(0.26, 0.5, 14), { ...o, pos: [0, 0.48, -0.55], rot: [-0.7, 0, 0] });
    k.blob(new THREE.SphereGeometry(0.33, 18, 14), { ...o, pos: [0, 0.82, 0.28] });
    k.blob(new THREE.SphereGeometry(0.15, 12, 8), { line: rgb(P.fish), pos: [0, 0.77, 0.62], scale: [1.2, 0.45, 1] });
    for (const e of [1, -1]) { k.dot(e * 0.2, 0.92, 0.53, P.white, 1.1, 0.07); k.path([[e * 0.46, 0.42, 0.2], [e * 0.5, 0.2, -0.1], [e * 0.4, 0.42, -0.45]], 0.5, { color: rgb(P.eye), width: 0.045 }); }
  });
  let t = x;
  return {
    update(dt) {
      t += dt;
      const dx = Math.sin(t * 0.23) * 1.9 - s * 0.3, dz = Math.sin(t * 0.37 + 1) * 0.5;
      duck.position.set(x + dx, 1.78 + Math.sin(t * 1.5) * 0.05, z + dz);
      duck.rotation.set(Math.sin(t * 1.3) * 0.07, 0.4 + Math.sin(t * 0.19) * 1.5, Math.sin(t * 1.1) * 0.08);
      mat.uniforms.uDuck.value.set(room.ox + duck.position.x, room.oz + duck.position.z);
    },
  };
}

/** Laundry tumbling behind the washing machine's glass. */
export function drum(room, x, z, ry) {
  const mat = material('drum', room, () => new THREE.ShaderMaterial({
    uniforms: { ...seenU(), uColor: { value: new THREE.Color() } },
    vertexShader: VS,
    fragmentShader: `${GLSL_SEEN} uniform vec3 uColor; uniform float uTime; varying vec2 vUv; varying vec3 vP;
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
        float w = uTime * 2.2; mat2 R = mat2(cos(w), -sin(w), sin(w), cos(w)); vec2 q = R * p;
        float a = atan(q.y, q.x);
        float ribs = smoothstep(0.1, 0.0, abs(fract(a / 6.2832 * 6.0) - 0.5)) * smoothstep(0.6, 0.95, d);
        vec3 c = uColor * (0.03 + 0.3 * ribs);
        for (int i = 0; i < 3; i++) { float f = float(i); vec2 o = vec2(sin(w * 0.8 + f * 2.1) * 0.42, -0.38 + 0.3 * cos(w * 1.1 + f * 2.6)); float e = length((p - o) * vec2(1.0, 1.35) + 0.07 * sin(p.yx * 9.0 + w + f)); c += (f < 0.5 ? vec3(1.0, 0.1, 0.65) : f < 1.5 ? vec3(0.05, 0.8, 1.0) : vec3(1.0, 0.45, 0.06)) * smoothstep(0.045, 0.0, abs(e - 0.26)) * 0.6; }
        float water = smoothstep(0.04, 0.0, abs(p.y + 0.12 - 0.07 * sin(p.x * 5.0 + uTime * 6.0))); c += vec3(0.1, 0.45, 1.0) * water * 0.5;
        gl_FragColor = vec4(c * (0.04 + seenAt(vP.xz)), 1.0);
      }`,
  }));
  mat.uniforms.uColor.value.copy(room.slot.accent.value);
  const g = new THREE.CircleGeometry(0.78, 32), m = new THREE.Mesh(g, mat);
  m.position.set(x + Math.sin(ry) * 1.21, 1.47, z + Math.cos(ry) * 1.21); m.rotation.y = ry;
  room.group.add(m);
  room.trash.push(g);
}

/** Bathroom scale: drive onto it and the needle swings. */
export function scale(room, x, z, ry) {
  const k = room.kit;
  k.in(x, 0, z, ry, () => {
    k.box(2.7, 0.14, 2.5, 0, 0, 0, { r: 0.35 });
    for (const s of [1, -1]) for (let i = -1; i <= 1; i++) k.seg([s * 0.75 + i * 0.16, 0.16, 0.9], [s * 0.75 + i * 0.16, 0.16, -0.2], 0.22, { width: 0.045 });
    k.ring(0.52, 0.16, 0.8, { z: -0.72, n: 30, width: 0.055 });
    for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; k.seg([Math.cos(a) * 0.42, 0.165, -0.72 + Math.sin(a) * 0.42], [Math.cos(a) * 0.5, 0.165, -0.72 + Math.sin(a) * 0.5], 0.7, { width: 0.04 }); }
  });
  const arm = room.mover((q) => q.seg([0, 0.17, 0.08], [0, 0.17, -0.4], 1.3, { color: rgb(P.red), width: 0.06 }));
  const c = Math.cos(ry), s = Math.sin(ry);
  arm.position.set(x - 0.72 * s, 0, z - 0.72 * c);
  let a = -1.4, v = 0, on = false;
  return {
    update(dt, game) {
      const now = game.robots.some((b) => Math.hypot(b.x - room.ox - x, b.z - room.oz - z) < 1.7);
      if (now && !on) game.sfx.ding?.();
      on = now;
      const goal = now ? -0.35 : -1.4;
      v += ((goal - a) * 90 - v * 5) * dt; a += v * dt;
      arm.rotation.y = ry - a - 0;
    },
  };
}

/** Tall mirror on the far wall of the hallway, showing the real mirror image. */
export function mirror(room, { x, w, h }) {
  const { mirror: M } = room.game;
  const mat = material('mirror', room, () => new THREE.ShaderMaterial({
    uniforms: { ...seenU(), ...M.uniforms },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn; varying vec2 vUv; varying vec3 vP;
      void main() { vec4 p = uReflMat * vec4(vP, 1.0); vec3 c = texture2D(uRefl, p.xy / p.w).rgb * uReflOn;
        float streak = smoothstep(0.02, 0.0, abs(fract((vUv.x + vUv.y * 0.6) * 1.3) - 0.5) - 0.06);
        gl_FragColor = vec4(c * vec3(0.78, 0.86, 0.95) + vec3(0.012, 0.016, 0.026) * (1.0 + streak * 1.6), 1.0); }`,
  }));
  const g = new THREE.PlaneGeometry(w, h - 0.25).translate(0, (h + 0.25) / 2, 0);
  const m = new THREE.Mesh(g, mat), z = -room.L.hz + 0.06;
  m.position.set(x, 0, z);
  m.layers.set(1); // mirrors do not show mirrors
  room.group.add(m);
  room.trash.push(g);
  const corners = [[-1, 0.2], [1, 0.2], [-1, h], [1, h]].map(([a, y]) => new THREE.Vector3(room.ox + x + a * w / 2, y, room.oz + z));
  return {
    update(dt, game) {
      const near = game.current === room && game.robot.z < room.oz + 12;
      M.enabled = near;
      if (near) { M.point.set(room.ox + x, 0, room.oz + z); M.normal.set(0, 0, 1); M.quad = corners; }
    },
    dispose() { M.enabled = false; },
  };
}

/** Aquarium with glowing goldfish that gather where somebody is looking in. */
export function tank(room, { x, z, ry }) {
  const k = room.kit, W = 5.0, D = 2.0, H = 2.6, Y = 1.25;
  k.in(x, 0, z, ry, () => {
    k.box(5.2, 1.15, 2.2, 0, 0.05, 0, { r: 0.05 });
    for (const a of [-0.9, 0.9]) k.seg([a, 0.2, 1.12], [a, 1.05, 1.12], 0.4);
    const c = rgb(P.cyan);
    k.box(W, H, D, 0, Y, 0, { r: 0.04, glass: true, line: c, foot: 1 });
    k.path(rectPts(W - 0.1, D - 0.1, 0.05, Y + H - 0.35), 0.45, { closed: true, color: c, width: 0.05 });
    for (const [a, b, h, g] of [[-1.9, -0.4, 1.5, P.green], [-1.6, 0.1, 1.0, P.green], [1.8, -0.3, 1.7, P.green], [2.05, 0.2, 1.1, P.green], [0.3, -0.6, 0.8, P.magenta]]) {
      k.curve([[a, Y + 0.05, b], [a + 0.14, Y + h * 0.35, b], [a - 0.1, Y + h * 0.7, b], [a + 0.08, Y + h, b]], 0.65, { color: rgb(g), width: 0.07 });
    }
    k.curve([[-2.4, Y + 0.12, 0.3], [-1.2, Y + 0.3, 0.2], [0, Y + 0.14, 0.4], [1.2, Y + 0.28, 0.3], [2.4, Y + 0.1, 0.4]], 0.35, { color: rgb(P.amber), width: 0.05 });
  });
  return new Swim(room, { x, z, ry, W, D, H, Y });
}
