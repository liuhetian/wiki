import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C, YARD, DOOR } from '../config.js';
import { Builder } from '../core/geo.js';
import { Rand } from '../core/rand.js';
import { GLSL_SKY } from '../core/stage.js';
import { createPlainMaterial, shared, patch } from '../mat/surface.js';
import { v3, GLSL_BUMP } from '../mat/glsl.js';

const SEA_Y = -16;

/** Everything outside the walls: sky, sea, islands, the cliff the yard stands on, neighbours. */
export class Backdrop {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this._sky(); this._sea(); this._islands(); this._cliff(); this._houses(); this._trees();
    this.group.traverse((o) => { o.userData.noAO = true; });   // too far away for contact shade to show
  }

  _sky() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uNoise: shared.uNoise, uTime: shared.uTime },
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform float uTime; ${GLSL_SKY}
        void main() {
          vec3 d = normalize(vD);
          vec3 c = skyColor(d);
          // a few small fair-weather clouds low over the sea
          vec2 p = vec2(atan(d.x, -d.z) * 1.1 + uTime * 0.0012, d.y * 3.6);
          float n = texture2D(uNoise, p * vec2(0.42, 0.55)).r * 0.68 + texture2D(uNoise, p * vec2(1.4, 1.9) + 0.4).g * 0.32;
          float band = smoothstep(0.02, 0.07, d.y) * smoothstep(0.42, 0.14, d.y);
          float cl = smoothstep(0.6, 0.76, n) * band;
          c = mix(c, vec3(1.02, 1.02, 1.0), cl * 0.86);
          gl_FragColor = vec4(c * 1.06, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = -10; m.frustumCulled = false;
    this.group.add(m);
  }

  _sea() {
    const g = new THREE.CircleGeometry(590, 96); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uNoise: shared.uNoise, uTime: shared.uTime },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; uniform sampler2D uNoise; uniform float uTime; ${GLSL_SKY}
        void main() {
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          vec2 a = vW.xz * 0.011, b = vW.xz * 0.047;
          float n1 = texture2D(uNoise, a + uTime * 0.0035).g, n2 = texture2D(uNoise, b - uTime * 0.008).g, n3 = texture2D(uNoise, vW.xz * 0.004).r;
          float far = smoothstep(60.0, 420.0, dist);
          vec3 N = normalize(vec3((n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.5, 2.6 + far * 5.0, (n2 - 0.5) * 0.6 + (n1 - 0.5) * 0.3));
          vec3 deep = mix(${v3(0x1187cc)}, ${v3(0x0d62b8)}, far);
          deep = mix(deep, ${v3(0x37b3c4)}, smoothstep(0.5, 0.8, n3) * 0.45 + smoothstep(75.0, 30.0, length(vW.xz)) * 0.6);
          float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
          vec3 c = mix(deep, skyColor(reflect(-V, N)), min(0.62, fr));
          // sun glitter
          float gl = smoothstep(0.78, 0.9, n2 * 0.6 + texture2D(uNoise, vW.xz * 0.11 + uTime * 0.012).b * 0.5);
          c += vec3(1.0, 0.98, 0.92) * gl * 0.55 * (1.0 - far * 0.7);
          float foam = smoothstep(47.0, 43.0, length(vW.xz * vec2(1.0, 1.15)) + (n2 - 0.5) * 9.0 + sin(uTime * 0.5) * 0.8);
          c = mix(c, vec3(0.95, 0.98, 1.0), foam * 0.85);
          c = mix(c, ${v3(0xcfe8f7)}, smoothstep(230.0, 590.0, dist) * 0.75);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.position.y = SEA_Y;
    this.group.add(m);
  }

  _islands() {
    const rnd = new Rand(5), b = new Builder();
    const isle = (ang, dist, w, h, col) => {
      const x = Math.sin(ang) * dist, z = -Math.cos(ang) * dist, N = 26, s = new THREE.Shape();
      s.moveTo(-w, 0);
      const a1 = rnd.float(0, 6), a2 = rnd.float(0, 6);
      for (let i = 0; i <= N; i++) { const t = i / N; s.lineTo(-w + t * 2 * w, h * Math.pow(Math.sin(Math.PI * t), 0.8) * (0.72 + 0.2 * Math.sin(t * 7 + a1) + 0.12 * Math.sin(t * 15 + a2))); }
      s.closePath();
      b.add(new THREE.ShapeGeometry(s), col, { pos: [x, SEA_Y - 0.5, z], rot: [0, -ang, 0] });
    };
    isle(-0.72, 500, 95, 30, 0x9cc3de); isle(-0.5, 430, 60, 17, 0x86b0cd); isle(0.24, 510, 120, 24, 0xa4c9e2); isle(0.62, 470, 70, 34, 0x8fb8d4); isle(1.05, 500, 100, 26, 0x9cc3de); isle(-1.15, 480, 90, 32, 0x93bcd8); isle(1.5, 480, 110, 30, 0x9cc3de); isle(-1.6, 500, 110, 26, 0x9cc3de);
    const m = new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.group.add(m);
    // sailing boats
    const s = new Builder();
    this.boats = [];
    for (const [x, z, k] of [[-46, -150, 1.5], [30, -210, 2.0], [92, -165, 1.4]]) {
      s.add(new THREE.BoxGeometry(3.4, 0.5, 0.9), 0xffffff, { pos: [x, SEA_Y + 0.3, z], scale: k });
      const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(1.5, 0); tri.lineTo(0, 4.2); tri.closePath();
      s.add(new THREE.ShapeGeometry(tri), 0xffffff, { pos: [x + 0.12 * k, SEA_Y + 0.8, z], scale: k });
      const jib = new THREE.Shape(); jib.moveTo(0, 0); jib.lineTo(-1.2, 0); jib.lineTo(0, 3.5); jib.closePath();
      s.add(new THREE.ShapeGeometry(jib), 0xf6efe0, { pos: [x - 0.1 * k, SEA_Y + 0.8, z], scale: k });
    }
    this.boat = new THREE.Mesh(s.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.group.add(this.boat);
  }

  _cliff() {
    // rocky headland: a displaced disc falling to the sea
    const R = 46, g = new THREE.CircleGeometry(R, 72, 0, Math.PI * 2);
    const ring = new THREE.RingGeometry(0.1, R, 84, 26); ring.rotateX(-Math.PI / 2); g.dispose();
    const p = ring.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), rnd = new Rand(8);
    const n2 = (x, z) => Math.sin(x * 0.31 + 1.3) * Math.cos(z * 0.27) + 0.5 * Math.sin(x * 0.83 + z * 0.61) + 0.25 * Math.sin(x * 1.9 - z * 1.7);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const dx = Math.max(0, Math.abs(x) - 15.4), dz = Math.max(0, (z > 0 ? z - 12.5 : -z - 12.2));
      const d = Math.hypot(dx, dz), n = n2(x, z);
      let y = -0.6;
      if (d > 0) y = -0.16 - Math.min(1, d / 2.2) * 0.5 - Math.pow(Math.max(0, d - 2) / 22, 1.15) * 21 + n * Math.min(1.4, d * 0.22);
      p.setY(i, Math.max(y, SEA_Y - 1));
      const t = THREE.MathUtils.clamp((d - 1.5) / 16 + n * 0.12, 0, 1);
      c.set(0xa7a05a).lerp(new THREE.Color(0xc9ad84), t).offsetHSL(0, 0, (rnd.float() - 0.5) * 0.06 + n * 0.015);
      if (d < 0.8) c.set(0xe4d7bb);
      col.set([c.r, c.g, c.b], i * 3);
    }
    ring.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ring.computeVertexNormals();
    const m = new THREE.Mesh(ring, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }), {
      key: 'wash-cliff', fragmentDecl: GLSL_BUMP + 'float gH;',
      fragmentColor: `
        float steep = 1.0 - smoothstep(0.55, 0.92, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
        vec2 q = mix(vWPos.xz, vec2(vWPos.x + vWPos.z, vWPos.y * 2.2), steep * 0.8);
        float a = texture2D(uNoise, q * 0.035).r, b = texture2D(uNoise, q * 0.12).g, c = texture2D(uNoise, q * 0.5).b, k = texture2D(uNoise, q * 0.05 + 0.2).a;
        vec3 scrub = mix(${v3(0x8a9150)}, ${v3(0x5f7040)}, smoothstep(0.4, 0.7, a)), dry = ${v3(0xcbb17c)}, rock = mix(${v3(0xb9a48a)}, ${v3(0xe0cfb2)}, b);
        vec3 col = mix(dry, scrub, smoothstep(0.42, 0.6, a * 0.6 + b * 0.4));
        col = mix(col, rock * (0.72 + 0.28 * smoothstep(0.0, 0.14, k)), smoothstep(0.25, 0.75, steep + (a - 0.5) * 0.5));
        col *= 0.74 + 0.4 * c;
        diffuseColor.rgb = col * (0.75 + 0.25 * step(0.0, 1.0));
        gH = b * 0.5 + c * 0.35 + steep * smoothstep(0.0, 0.2, k) * 0.5;`,
      normal: 'normal = bumpFrom(-vViewPosition, normal, gH * 0.22, faceDirection);',
    }));
    m.receiveShadow = true;
    this.group.add(m);

    // the front apron: pale flagstones, a white kerb along the open side
    const b = new Builder(), { x0, x1, z1 } = YARD;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 17; i++) {
      const w = 1.72, j = rnd.float(-0.12, 0.12), off = r % 2 ? 0.5 : 0;
      const g2 = new RoundedBoxGeometry(w - 0.08, 0.16, 1.02, 1, 0.03);
      b.add(g2, new THREE.Color(0xe6dcc6).offsetHSL(0, 0, j * 0.35).getHex(), { pos: [-14 + (i + off) * w, -0.12 + rnd.float(-0.01, 0.01), z1 + 0.98 + r * 1.1] });
    }
    b.add(new RoundedBoxGeometry(x1 - x0 + 0.1, 0.2, 0.36, 3, 0.06), 0xf6f2e8, { pos: [0, 0.0, z1 + 0.2] });
    const a = new THREE.Mesh(b.build(), createPlainMaterial({ rough: 0.9 }));
    a.receiveShadow = true;
    this.group.add(a);
  }

  _houses() {
    const b = new Builder(), w = 0xf8f5ee, sh = C.doorBlue;
    const box = (x, y, z, sx, sy, sz, col = w) => b.add(new RoundedBoxGeometry(sx, sy, sz, 2, 0.12), col, { pos: [x, y + sy / 2, z] });
    // a window with shutters, sill and flower box, built facing +z and turned into place
    const win = (x, y, z, rot = 0, k = 1) => {
      const M = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z), add = (g, c, pos) => b.add(g, c, { pos, matrix: M });
      add(new THREE.BoxGeometry(0.8 * k, 1.15 * k, 0.1), 0x2e4a66, [0, 0, 0]);
      for (const q of [-1, 1]) { add(new THREE.BoxGeometry(0.42 * k, 1.2 * k, 0.08), sh, [q * 0.64 * k, 0, 0.05]); for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.32 * k, 0.022, 0.03), 0x184a9c, [q * 0.64 * k, (-0.46 + i * 0.185) * k, 0.1]); }
      add(new THREE.BoxGeometry(0.03, 1.1 * k, 0.04), 0xffffff, [0, 0, 0.05]); add(new THREE.BoxGeometry(0.76 * k, 0.03, 0.04), 0xffffff, [0, 0.1 * k, 0.05]);
      add(new THREE.BoxGeometry(1.0 * k, 0.1, 0.26), 0xffffff, [0, -0.63 * k, 0.06]);
      add(new THREE.BoxGeometry(0.9 * k, 0.2, 0.22), 0xc8643c, [0, -0.48 * k, 0.18]);
      for (let i = 0; i < 9; i++) add(new THREE.IcosahedronGeometry(0.09, 0), [0xe23b6e, 0x5c8f3e, 0xf0568a][i % 3], [(-0.38 + i * 0.095) * k, -0.33 * k + (i % 2) * 0.05, 0.2 + (i % 3) * 0.03]);
    };
    // the house this yard belongs to, right behind the blue door
    const hx = DOOR.x + 1.4;
    box(hx, -2, -14.6, 9.4, 9.4, 8.6);
    box(hx + 2.1, 7.2, -15.6, 4.6, 2.5, 5.4);
    b.add(new RoundedBoxGeometry(9.8, 0.34, 9.0, 3, 0.1), 0xffffff, { pos: [hx, 7.55, -14.6] });
    b.add(new THREE.SphereGeometry(1.75, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), 0x1f63c4, { pos: [hx + 2.1, 9.7, -15.4] });
    b.add(new THREE.CylinderGeometry(1.82, 1.82, 0.3, 36), 0xffffff, { pos: [hx + 2.1, 9.72, -15.4] });
    b.add(new THREE.SphereGeometry(0.14, 12, 8), 0xf2c94a, { pos: [hx + 2.1, 11.6, -15.4] });
    for (const s of [-1, 1]) { win(hx + s * 4.73, 5.6, -12.4, (s * Math.PI) / 2); win(hx + s * 4.73, 5.6, -16.6, (s * Math.PI) / 2, 0.9); win(hx + s * 4.73, 2.2, -14.6, (s * Math.PI) / 2, 0.9); }
    win(hx + 2.1, 8.5, -12.87, 0, 0.62);
    // rainwater pipe, a low bench of stone and a ladder to the roof
    b.bar([hx - 4.5, -1, -10.22], [hx - 4.5, 7.4, -10.22], 0.06, 0xd9d3c4, { seg: 8 });
    for (const q of [-0.28, 0.28]) b.bar([hx + 4.85, 3.6, -14.6 + q], [hx + 4.85, 8.5, -14.6 + q], 0.03, 0x8a6a4a, { seg: 6 });
    for (let i = 0; i < 12; i++) b.bar([hx + 4.85, 3.8 + i * 0.38, -14.88], [hx + 4.85, 3.8 + i * 0.38, -14.32], 0.022, 0x8a6a4a, { seg: 6 });
    win(hx + 3.0, 6.0, -10.28); win(hx - 3.4, 6.2, -10.28, 0, 0.8);
    b.add(new THREE.CylinderGeometry(0.3, 0.34, 1.4, 14), 0xffffff, { pos: [hx - 3.4, 8.2, -13] });
    // terraces of neighbours lower on the slope
    box(-21.5, -5, -20, 7, 6.4, 6); box(-25.5, -8, -15, 6, 6, 6); win(-21.5, -0.4, -16.95);
    b.add(new THREE.SphereGeometry(2.2, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), 0x1f63c4, { pos: [-21.5, 1.3, -20] });
    b.add(new THREE.CylinderGeometry(2.3, 2.3, 0.4, 36), 0xffffff, { pos: [-21.5, 1.35, -20] });
    b.add(new THREE.SphereGeometry(0.16, 12, 8), 0xf2c94a, { pos: [-21.5, 3.6, -20] });
    box(-13, -9, -27, 6, 7, 5); box(22.5, -6, -18, 6, 7, 6); win(22.5, -0.6, -14.95); box(26, -9, -10, 6, 7, 7);
    box(24.5, -7, 6, 5.5, 7, 6.5); win(-21.5 + 3.52, -0.6, -20, Math.PI / 2); win(22.5 - 3.02, -0.8, -18, -Math.PI / 2); box(-24, -7.5, 4, 6, 7.2, 7);
    // bell arch
    b.add(new RoundedBoxGeometry(0.5, 3, 0.7, 2, 0.06), w, { pos: [-14.6, -0.6, -27] }); b.add(new RoundedBoxGeometry(0.5, 3, 0.7, 2, 0.06), w, { pos: [-12.6, -0.6, -27] });
    b.add(new THREE.TorusGeometry(1.0, 0.28, 10, 24, Math.PI), w, { pos: [-13.6, 0.9, -27] });
    b.add(new THREE.SphereGeometry(0.4, 16, 10), 0xb98a3a, { pos: [-13.6, 0.6, -27], scale: [1, 1.15, 1] });
    const m = new THREE.Mesh(b.build(), createPlainMaterial({ rough: 0.92 }));
    m.castShadow = false; m.receiveShadow = false;
    this.group.add(m);
  }

  _trees() {
    const b = new Builder(), rnd = new Rand(77);
    const cypress = (x, y, z, h) => {
      for (let i = 0; i < 5; i++) { const t = i / 4; b.add(new THREE.SphereGeometry(1, 12, 9), [0x35512e, 0x3e5c33, 0x2f4a2a][i % 3], { pos: [x + rnd.float(-0.12, 0.12), y + h * (0.2 + 0.62 * t), z + rnd.float(-0.12, 0.12)], scale: [h * 0.13 * (1.05 - t * 0.72), h * 0.24 * (1 - t * 0.35), h * 0.13 * (1.05 - t * 0.72)] }); }
      b.add(new THREE.CylinderGeometry(0.12, 0.18, h * 0.2, 8), 0x6e5338, { pos: [x, y + h * 0.06, z] });
    };
    cypress(-16.6, -1.5, -13.6, 10.5); cypress(-18.4, -2.4, -11.6, 8.4); cypress(-6.4, -2.2, -14.5, 7.8); cypress(16.8, -1.6, -13.2, 10.8); cypress(18.6, -2.5, -10.6, 8.2);
    const m = new THREE.Mesh(b.build(), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), {
      key: 'wash-conifer', fragmentDecl: GLSL_BUMP + 'float gH;',
      fragmentColor: `vec2 q = vec2(atan(vNormal.x, vNormal.z) * 0.6 + vWPos.x * 0.2 + vWPos.z * 0.2, vWPos.y * 0.07); float a = texture2D(uNoise, q * vec2(0.8, 1.0)).g, c = texture2D(uNoise, q * vec2(2.4, 3.2)).b;
        gH = a * 0.7 + c * 0.5; diffuseColor.rgb *= 0.55 + 0.55 * a + 0.4 * c;`,
      normal: 'normal = bumpFrom(-vViewPosition, normal, gH * 0.5, faceDirection);',
    }));
    m.receiveShadow = true; this.group.add(m);
    this._shrubs(rnd);
  }

  /** Low scrub on the headland: a dark heart inside a shell of small leaves, or a tuft of lavender. */
  _shrubs(rnd) {
    const heart = new Builder(), leaves = [], spikes = [], place = [];
    for (let i = 0; i < 70; i++) {
      const a = rnd.float(0, Math.PI * 2), x = Math.cos(a) * (17 + rnd.float(0, 8)) * 1.06, z = Math.sin(a) * (14 + rnd.float(0, 8));
      const ox = Math.max(0, Math.abs(x) - 15.4), oz = Math.max(0, z > 0 ? z - 13.4 : -z - 12.2), d = Math.hypot(ox, oz);
      if (d < 0.7) continue;
      place.push([x, -0.45 - Math.pow(Math.max(0, d - 2) / 22, 1.15) * 21, z, rnd.float(0.55, 1.15), rnd.chance(0.36)]);
    }
    const c = new THREE.Color();
    for (const [x, y, z, s, lav] of place) {
      const n = lav ? 32 : 46, col = lav ? 0x8f7cc4 : rnd.pick([C.olive, 0x6d7f48, 0x8a9a62, 0x5c7040]);
      heart.add(new THREE.IcosahedronGeometry(s * 0.6, 1), lav ? 0x6f7f52 : c.set(col).multiplyScalar(0.55).getHex(), { pos: [x, y + s * 0.28, z], scale: [1.1, lav ? 0.5 : 0.85, 1.1] });
      for (let i = 0; i < n; i++) {
        const a = rnd.float(0, 6.283), u = rnd.float(0.02, 1), q = Math.sqrt(1 - u * u), r = s * rnd.float(0.62, 0.82);
        if (lav) spikes.push({ p: [x + Math.cos(a) * q * s * 0.5, y + s * 0.25, z + Math.sin(a) * q * s * 0.5], r: [Math.sin(a) * q * 0.6, 0, -Math.cos(a) * q * 0.6], s: s * rnd.float(0.8, 1.2), c: col });
        else leaves.push({ p: [x + Math.cos(a) * q * r * 1.1, y + s * 0.25 + u * r * 0.85, z + Math.sin(a) * q * r * 1.1], r: [rnd.float(0.2, 1.3), Math.PI / 2 - a + rnd.float(-0.6, 0.6), 0], s: s * rnd.float(0.95, 1.5), c: col });
      }
    }
    const hm = new THREE.Mesh(heart.build(), createPlainMaterial({ rough: 1 })); hm.receiveShadow = true; this.group.add(hm);
    const leaf = new Builder(); { const g = new THREE.CircleGeometry(0.14, 5); g.scale(0.7, 1.5, 1); g.translate(0, 0.16, 0); leaf.add(g, 0xffffff); }
    const spike = new Builder(); spike.add(new THREE.PlaneGeometry(0.022, 0.42), 0x7f9a5a, { pos: [0, 0.21, 0] }); for (let i = 0; i < 2; i++) spike.add(new THREE.OctahedronGeometry(0.062 - i * 0.016), 0xffffff, { pos: [0, 0.43 + i * 0.13, 0], scale: [1, 1.5, 1] });
    const mat = createPlainMaterial({ rough: 0.85, glow: 0.16, side: THREE.DoubleSide }), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
    for (const [geo, list] of [[leaf.build(), leaves], [spike.build(), spikes]]) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((o, i) => { m4.compose(new THREE.Vector3(...o.p), q.setFromEuler(e.set(...o.r, 'YXZ')), v.setScalar(o.s)); im.setMatrixAt(i, m4); im.setColorAt(i, c.set(o.c).offsetHSL(rnd.float(-0.015, 0.015), 0, rnd.float(-0.05, 0.06))); });
      im.receiveShadow = true; this.group.add(im);
    }
  }

  update(t) { if (this.boat) { this.boat.position.x = Math.sin(t * 0.02) * 14; this.boat.position.y = Math.sin(t * 0.9) * 0.06; } }
}
