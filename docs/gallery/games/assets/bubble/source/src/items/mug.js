import * as THREE from 'three';
import { lathe, sweep } from '../geo.js';
import { patch } from '../glsl.js';
import { canvasTexture } from '../textures.js';
import { Rand } from '../rand.js';
import { SteamColumn } from './steam.js';

const SKINS = [
  { glaze: '#f1e9da', ink: '#2f4a8c', ink2: '#7c93c9', dot: '#d9734a', lining: '#f4ecdf', rim: '#9c6b3f' },
  { glaze: '#efe3cd', ink: '#b4502f', ink2: '#d99a5b', dot: '#5f7b4a', lining: '#e9c9a4', rim: '#7d4a2a' },
  { glaze: '#e9ece4', ink: '#2c6a63', ink2: '#8bb5a4', dot: '#e0a93a', lining: '#cfe0d6', rim: '#8a6a45' },
];

/** Brush-painted sprigs: every stroke varies in width and lets the glaze through a little. */
function paint(skin, seed) {
  const R = new Rand(seed);
  return canvasTexture(2048, 768, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const stroke = (pts, width, color, alpha = 0.9, taper = true) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)));
      const n = Math.max(8, Math.ceil(c.getLength() / 2.2));
      const wob = R.float(0, 9);
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = c.getPoint(t);
        const k = width * (taper ? Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.6 * (0.92 + 0.12 * Math.sin(t * 9 + wob)) : 0.9 + 0.16 * Math.sin(t * Math.PI * 2 * 5 + wob) * Math.sin(t * Math.PI * 2 * 3));
        g.globalAlpha = alpha * (0.20 + 0.16 * Math.sin(t * 5 + wob) ** 2);
        g.fillStyle = color;
        for (const dx of [-w, 0, w]) { g.beginPath(); g.ellipse(p.x + dx, p.y, k, k * 0.92, 0, 0, 7); g.fill(); }
      }
      g.globalAlpha = 1;
    };
    const leaf = (x, y, a, l, color) => {
      const c = Math.cos(a), s = Math.sin(a), b = R.float(-0.18, 0.18);
      stroke([[x, y], [x + c * l * 0.5 - s * l * b, y + s * l * 0.5 + c * l * b], [x + c * l, y + s * l]], l * 0.17, color);
    };
    const flower = (x, y, r) => {
      const n = R.int(5, 6), a0 = R.float(0, 6);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        stroke([[x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3], [x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75], [x + Math.cos(a) * r, y + Math.sin(a) * r]], r * 0.30, i % 2 ? skin.ink : skin.ink2, 1.25);
      }
      g.fillStyle = skin.dot;
      for (let i = 0; i < 9; i++) { g.globalAlpha = 0.5; g.beginPath(); g.arc(x + R.float(-3, 3), y + R.float(-3, 3), r * 0.21, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    };
    const sprig = (x, y, s, lean) => {
      const pts = []; let px = x, py = y;
      for (let i = 0; i < 6; i++) { pts.push([px, py]); px += lean * s * 0.16 + R.float(-6, 6); py -= s * 0.17; }
      stroke(pts, 4.6, skin.ink, 1.5);
      for (let i = 1; i < 6; i++) {
        const [a, b] = pts[i], l = s * (0.27 - i * 0.024);
        leaf(a, b, -Math.PI / 2 - 0.95 + lean * 0.3 + R.float(-0.12, 0.12), l, i % 2 ? skin.ink : skin.ink2);
        leaf(a, b, -Math.PI / 2 + 0.95 + lean * 0.3 + R.float(-0.12, 0.12), l, i % 2 ? skin.ink2 : skin.ink);
      }
      return pts[5];
    };
    const line = (y, k, color) => { const pts = []; for (let i = 0; i <= 16; i++) pts.push([i * w / 16, y + (i % 16 ? R.float(-1.6, 1.6) : 0)]); for (let q = 0; q < 2; q++) stroke(pts, k, color, 1.7, false); };
    line(92, 7, skin.ink); line(116, 2.6, skin.ink2); line(h - 96, 5, skin.ink);
    for (let i = 0; i < 30; i++) { g.fillStyle = skin.dot; g.globalAlpha = 0.85; g.beginPath(); g.ellipse((i + 0.5) * w / 30 + R.float(-3, 3), 150 + R.float(-3, 3), 6.5, 6, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * w / n;
      const [tx, ty] = sprig(x - 8, h - 118, 400, R.float(-0.2, 0.2));
      flower(tx, ty - 22, 62);
      sprig(x - 96, h - 116, 205, -0.35); sprig(x + 92, h - 116, 235, 0.35);
      flower(x + w / n / 2, 330 + R.float(-20, 20), 40);
      for (let q = 0; q < 4; q++) { g.fillStyle = skin.dot; g.globalAlpha = 0.8; g.beginPath(); g.arc(x + w / n / 2 + R.float(-46, 46), 420 + q * 48, R.float(4.5, 8), 0, 7); g.fill(); g.globalAlpha = 1; }
    }
  }, { repeat: true });
}

export function createMug(variant = 0) {
  const skin = SKINS[variant % SKINS.length];
  const H = 9.4, R = 4.1;
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const map = paint(skin, 11 + variant);
  const uniforms = {
    tPaint: { value: map }, cGlaze: { value: new THREE.Color(skin.glaze) }, cLining: { value: new THREE.Color(skin.lining) },
    cRim: { value: new THREE.Color(skin.rim) }, cClay: { value: new THREE.Color('#b08f68') },
  };
  const GLAZE = /* glsl */ `
    uniform sampler2D tPaint; uniform vec3 cGlaze, cLining, cRim, cClay;
    float speck(vec3 p, float f, float t) { vec3 i = floor(p * f), q = fract(p * f) - 0.5; float h = hash13(i); return step(t, h) * smoothstep(0.34, 0.12, length(q - (vec3(hash13(i + 3.1), hash13(i + 7.7), hash13(i + 1.3)) - 0.5) * 0.5)); }
  `;
  const bodyMat = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07 }), {
    key: 'mug-body', uniforms, fragmentDecl: GLAZE,
    color: /* glsl */ `
      float rad = length(vOPos.xz);
      float inner = smoothstep(0.02, -0.02, dot(vONor.xz, vOPos.xz) / max(rad, 0.1)) * step(0.6, vOPos.y);
      vec3 gl = cGlaze * (0.955 + 0.07 * fbm3(vOPos * 0.9));
      vec4 pa = texture2D(tPaint, vec2(vLUv.x - 0.32, vOPos.y / ${H.toFixed(1)}));
      pa.rgb /= max(pa.a, 0.02);
      gl = mix(gl, pa.rgb, pa.a * (1.0 - inner) * step(0.62, vOPos.y));
      gl = mix(gl, cLining * (0.94 + 0.08 * fbm3(vOPos * 1.3)), inner);
      gl *= 1.0 - 0.42 * speck(vOPos, 2.6, 0.80) * (0.5 + 0.5 * vnoise3(vOPos * 2.0)) - 0.3 * speck(vOPos + 4.0, 5.2, 0.86);
      // glaze runs thin on the lip and stops short of the foot
      float lip = smoothstep(${(H - 0.34).toFixed(2)}, ${(H - 0.02).toFixed(2)}, vOPos.y + 0.10 * (vnoise(vec2(vLUv.x * 40.0, 1.0)) - 0.5));
      gl = mix(gl, cRim, lip * 0.75);
      // glaze pools a little darker in the corners where the handle meets the wall
      float join = min(length((vOPos - vec3(4.1, 7.9, 0.0)) * vec3(1.0, 1.0, 0.72)), length((vOPos - vec3(4.0, 2.3, 0.0)) * vec3(1.0, 1.0, 0.72)));
      gl *= 1.0 - 0.42 * smoothstep(1.35, 0.75, join) * (1.0 - inner);
      float bare = 1.0 - smoothstep(0.52, 0.60, vOPos.y + 0.12 * (vnoise(vec2(vLUv.x * 26.0, 3.0)) - 0.5));
      bare *= 1.0 - inner;
      vec3 clay = cClay * (0.8 + 0.4 * fbm3(vOPos * 6.0));
      gl = mix(gl, cRim * 0.8, smoothstep(0.80, 0.58, vOPos.y) * (1.0 - inner) * 0.55);
      diffuseColor.rgb = mix(gl, clay, bare);`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.95, bare);',
    normal: 'normal = bumpN(normal, 0.014 * vnoise3(vOPos * 1.5) + 0.004 * vnoise3(vOPos * 5.0) + bare * 0.012 * vnoise3(vOPos * 11.0) * fine(vOPos.xy * 11.0));',
  });
  // clear coat must not shine on the bare clay foot
  const prev = bodyMat.onBeforeCompile;
  bodyMat.onBeforeCompile = (s) => { prev(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - bare;'); };

  const prof = [[0.001, 0.36], [2.2, 0.36], [2.78, 0.34], [2.9, 0.12], [3.02, 0.02], [3.2, 0.0], [3.34, 0.08], [3.42, 0.32], [3.62, 0.62], [3.9, 1.08], [4.04, 1.7], [R, 2.6],
    [R, 5], [R - 0.03, 7.6], [R - 0.02, 8.7], [R + 0.02, 9.1], [R - 0.02, 9.3], [R - 0.14, H], [R - 0.29, 9.33], [R - 0.36, 9.1], [R - 0.39, 8.6], [R - 0.42, 6], [R - 0.44, 2.4], [R - 0.62, 1.5], [2.9, 1.05], [1.6, 0.94], [0.001, 0.92]];
  body.add(new THREE.Mesh(lathe(prof, 112, { samples: 5 }), bodyMat));

  const handleMat = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07 }), {
    key: 'mug-handle', uniforms: { ...uniforms, cInk: { value: new THREE.Color(skin.ink) } }, fragmentDecl: GLAZE + 'uniform vec3 cInk;',
    color: /* glsl */ `
      vec3 gl = cGlaze * (0.955 + 0.07 * fbm3(vOPos * 0.9));
      gl *= 1.0 - 0.42 * speck(vOPos, 2.6, 0.80) - 0.3 * speck(vOPos + 4.0, 5.2, 0.86);
      // one loose brush stroke down the spine
      float sp = abs(vLUv.y - 0.5) < 0.25 ? 1.0 : 0.0;
      float w = 0.085 + 0.02 * sin(vLUv.x * 17.0);
      float br = smoothstep(w, w - 0.025, abs(fract(vLUv.y + 0.5) - 0.5)) * smoothstep(0.10, 0.22, vLUv.x) * smoothstep(0.93, 0.78, vLUv.x);
      gl = mix(gl, cInk, br * (0.72 + 0.28 * vnoise(vec2(vLUv.x * 34.0, (fract(vLUv.y + 0.5) - 0.5) * 60.0))));
      diffuseColor.rgb = gl;`,
    normal: 'normal = bumpN(normal, 0.022 * vnoise3(vOPos * 1.7));',
  });
  const handle = sweep([[3.86, 7.75, 0], [4.7, 8.02, 0], [6.1, 7.85, 0], [7.15, 6.8, 0], [7.2, 5.2, 0], [6.45, 3.7, 0], [5.2, 2.75, 0], [3.9, 2.35, 0]], {
    seg: 72, ring: 28, power: 2.5,
    // pressed on by thumb: the ends spread into the wall like a trumpet
    size: (t) => { const d = Math.min(t, 1 - t), e = Math.exp(-d * 13), f = Math.exp(-((d / 0.035) ** 2)); return [0.40 + 0.22 * e + 0.05 * f, 0.80 - 0.12 * Math.sin(Math.PI * t) + 0.30 * e + 0.26 * f]; },
  });
  body.add(new THREE.Mesh(handle, handleMat));

  // cocoa: poured once the mug stands up
  const cocoaMat = patch(new THREE.MeshPhysicalMaterial({ color: '#5a2f18', roughness: 0.45, specularIntensity: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.06 }), {
    key: 'mug-cocoa', color: /* glsl */ `
      float r = length(vOPos.xz);
      // stirred: noise wound up around the middle, so there is no seam
      float tw = 5.2 * exp(-r * 0.55) + r * 0.35; vec2 rp = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * vOPos.xz;
      float sw = fbm(rp * vec2(0.95, 0.55) + 3.0);
      vec3 foam = vec3(0.60, 0.36, 0.20);
      float ring = smoothstep(3.05, 3.6, r + 0.55 * (vnoise(vOPos.xz * 1.6 + 5.0) - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, foam, clamp(smoothstep(0.50, 0.72, sw) * 0.5 + ring * 0.85, 0.0, 1.0));
      vec2 q = vOPos.xz * 5.5; float b = smoothstep(0.30, 0.22, length(fract(q) - 0.5)) * step(0.62, hash12(floor(q))) * ring;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.55, 0.36), b * 0.6);`,
    normal: 'normal = bumpN(normal, 0.02 * vnoise(vOPos.xz * 2.2));',
  });
  const cocoa = new THREE.Mesh(lathe([[0.001, 0], [2.5, 0], [3.4, 0.01], [3.60, 0.03], [3.67, 0.10]], 64, { samples: 4, down: true }), cocoaMat);
  cocoa.position.y = 7.95; cocoa.visible = false; cocoa.userData.noDrape = true;
  body.add(cocoa);
  for (const m of body.children) { m.castShadow = m !== cocoa; m.receiveShadow = true; }
  bodyMat.userData.textures = [map];

  const steam = new SteamColumn({ y: 8.0, w: 9, h: 12 });
  group.add(steam.mesh);

  return {
    id: 'mug', name: '一只马克杯', group, height: H, radius: 5.6,
    packed: { tilt: 0.16, pitch: 0.27, sink: -1.35, z: H / 2 + 0.3, x: -1.3 },
    shot: { y: 4.9, el: 0.60, dist: 33, az0: -0.62, az1: 0.42 },
    face: 0.15,
    /** s: seconds since the mug stood up */
    start() { cocoa.visible = true; cocoa.scale.setScalar(0.9); cocoa.position.y = 1.5; this.t = 0; },
    t: -1,
    update(dt) {
      if (this.t < 0) return;
      this.t += dt;
      const k = Math.min(1, this.t / 0.7), e = 1 - (1 - k) ** 3;
      cocoa.position.y = 1.6 + 6.35 * e; cocoa.scale.setScalar(0.93 + 0.07 * e);
      steam.update(dt, Math.min(1, Math.max(0, this.t - 0.5) / 0.9));
    },
  };
}
