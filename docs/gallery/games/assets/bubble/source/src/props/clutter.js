import * as THREE from 'three';
import { patch } from '../glsl.js';
import { crumple, labelTexture } from '../textures.js';
import { roundRect, slab, turned, Parts, smoothByAngle } from '../geo.js';
import { Rand } from '../rand.js';

/** Snap-off knife: yellow shell, steel channel, scored blade, black slider. Lies along x, blade to +x. */
export function createKnife() {
  const g = new THREE.Group(), P = new Parts();
  const yellow = patch(new THREE.MeshPhysicalMaterial({ color: '#f0b522', roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35 }), {
    key: 'knife-y', color: 'diffuseColor.rgb *= 0.95 + 0.1 * fbm3(vOPos * 1.5);', normal: 'normal = bumpN(normal, 0.003 * vnoise3(vOPos * 24.0));' });
  const black = new THREE.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.6 });
  const steel = patch(new THREE.MeshPhysicalMaterial({ color: '#c9cdd0', metalness: 1, roughness: 0.28 }), {
    key: 'knife-s', rough: 'roughnessFactor += 0.12 * vnoise3(vOPos * vec3(3.0, 1.0, 60.0));',
    color: /* glsl */ `
      // score lines every 0.55 cm, leaning
      float s = fract((vOPos.x + vOPos.z * 0.55) / 0.62); float ln = smoothstep(0.06, 0.02, abs(s - 0.5) * 0.62);
      diffuseColor.rgb *= 1.0 - 0.6 * ln;` });
  // shell outline seen from above: slim nose, waist, round tail with a hang hole
  const s = new THREE.Shape();
  s.moveTo(-7.2, -0.95); s.bezierCurveTo(-5, -1.12, -2, -0.86, 0, -0.92); s.bezierCurveTo(2.4, -0.98, 4.2, -0.94, 5.6, -0.72);
  s.lineTo(6.1, -0.60); s.lineTo(6.1, 0.60); s.lineTo(5.6, 0.72); s.bezierCurveTo(3.4, 1.02, 1.5, 0.94, 0, 0.92); s.bezierCurveTo(-2.4, 0.88, -5, 1.1, -7.2, 0.95);
  s.bezierCurveTo(-8.3, 0.8, -8.3, -0.8, -7.2, -0.95);
  const hole = new THREE.Path(); hole.absellipse(-7.15, 0, 0.34, 0.42, 0, Math.PI * 2, true); s.holes.push(hole);
  P.add(yellow, slab(s, 0, 1.02, 0.22, { seg: 4, curve: 12 }));
  P.add(black, slab(roundRect(9.6, 0.62, 0.2, 0.4, 0), 0.95, 1.05, 0.03, { seg: 2, curve: 6 }));            // slider channel
  P.add(steel, slab(roundRect(9.2, 0.40, 0.08, 0.5, 0), 1.0, 1.07, 0.02, { seg: 1, curve: 3 }));
  P.add(black, slab(roundRect(1.9, 0.86, 0.3, 1.6, 0), 1.0, 1.42, 0.14, { curve: 6 }));             // thumb slider
  for (let i = 0; i < 6; i++) P.add(black, slab(roundRect(0.11, 0.74, 0.05, 1.0 + i * 0.24, 0), 1.36, 1.50, 0.03, { seg: 1, curve: 3 }));
  for (let i = 0; i < 9; i++) for (const q of [-1, 1]) P.add(yellow, slab(roundRect(0.13, 0.30, 0.06, -4.9 + i * 0.33, q * 0.66), 0.98, 1.08, 0.04, { seg: 2, curve: 3 })); // grip ribs
  const b = new THREE.Shape(); b.moveTo(5.2, -0.45); b.lineTo(9.0, -0.45); b.lineTo(8.35, 0.45); b.lineTo(5.2, 0.45); b.closePath();
  P.add(steel, slab(b, 0.46, 0.54, 0.02, { seg: 1 }));
  P.add(steel, turned([[0, 0], [0.22, 0], [0.18, 0.08], [0, 0.10]], 20, 0.02), { pos: [-5.7, 1.0, 0] });
  return P.build(g);
}

/**
 * A sheet of packing paper screwed up into a ball. Crumpled paper is developable: flat triangles of very
 * different sizes meeting in hard folds. So: an irregular triangulation, vertices thrown in and out at three
 * scales, then mostly flat normals with a little smoothing for the bend of the sheet.
 */
export function createPaperBall(r = 4.2, seed = 2, color = '#c9a677') {
  const R = new Rand(seed), V = new THREE.Vector3(), seen = new Map();
  const waves = Array.from({ length: 9 }, (_, i) => ({ d: new THREE.Vector3(R.float(-1, 1), R.float(-1, 1), R.float(-1, 1)).normalize(), f: i < 4 ? R.float(2.2, 3.6) : R.float(5, 8), p: R.float(0, 6), a: i < 4 ? 0.095 : 0.05 }));
  let geo = new THREE.IcosahedronGeometry(1, 9);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i).normalize();
    const key = `${Math.round(V.x * 1e3)},${Math.round(V.y * 1e3)},${Math.round(V.z * 1e3)}`;
    let e = seen.get(key);
    if (!e) {
      V.x += R.float(-0.075, 0.075); V.y += R.float(-0.075, 0.075); V.z += R.float(-0.075, 0.075); V.normalize(); // uneven triangles
      let h = 1;
      for (const w of waves) h += w.a * (1 - 2 * Math.abs(Math.sin(V.dot(w.d) * w.f + w.p))); // long folds
      h += R.float(-0.06, 0.06) * (R.chance(0.22) ? 1.5 : 0.7);
      seen.set(key, e = [V.x * h * r, Math.max(V.y * h * 0.86, -0.72) * r, V.z * h * r]);
    }
    p.setXYZ(i, ...e);
  }
  geo.computeVertexNormals(); // non-indexed: flat
  const flat = geo.attributes.normal.array.slice();
  geo = smoothByAngle(geo, 1.1);
  const nn = geo.attributes.normal;
  for (let i = 0; i < nn.count; i++) { V.set(flat[i * 3] * 0.68 + nn.getX(i) * 0.32, flat[i * 3 + 1] * 0.68 + nn.getY(i) * 0.32, flat[i * 3 + 2] * 0.68 + nn.getZ(i) * 0.32).normalize(); nn.setXYZ(i, V.x, V.y, V.z); }
  const m = new THREE.Mesh(geo, patch(new THREE.MeshStandardMaterial({ color, roughness: 0.80 }), {
    key: 'paperball', uniforms: { tCrumple: { value: crumple() } }, fragmentDecl: 'uniform sampler2D tCrumple;',
    color: /* glsl */ `
      vec3 aw = pow(abs(normalize(vONor)), vec3(4.0)); aw /= aw.x + aw.y + aw.z;
      vec4 cr = texture2D(tCrumple, vOPos.zy * 0.085) * aw.x + texture2D(tCrumple, vOPos.xz * 0.085 + 0.3) * aw.y + texture2D(tCrumple, vOPos.xy * 0.085 + 0.6) * aw.z;
      diffuseColor.rgb *= 0.90 + 0.16 * fbm3(vOPos * 1.1) + 0.04 * (vnoise3(vOPos * vec3(5.0, 16.0, 5.0)) - 0.5);
      diffuseColor.rgb *= 1.0 + 0.22 * cr.a; // worn folds catch more light`,
    normal: 'normal = bumpN(normal, 0.22 * cr.b * fine(vOPos.xy * 2.0 + vOPos.z));',
  }));
  m.position.y = 0.70 * r; m.castShadow = m.receiveShadow = true;
  const o = new THREE.Group(); o.add(m); return o;
}

/** Torn strip of packing tape: glossy, half clear, with a lifted end. Path in the XZ plane with height. */
export function createTape(len, w, seed, { lift = 1.6, twist = 0.5 } = {}) {
  const R = new Rand(seed), n = 60, m = 8, pos = [], uv = [], idx = [];
  const p1 = R.float(0, 6), torn = Array.from({ length: m + 1 }, () => [R.float(-0.35, 0.1), R.float(-0.1, 0.35)]);
  for (let i = 0; i <= n; i++) {
    const t = i / n, end = Math.max(0, (t - 0.55) / 0.45);
    for (let j = 0; j <= m; j++) {
      const s = j / m - 0.5;
      let x = t * len + (i === 0 ? torn[j][0] : i === n ? torn[j][1] : 0);
      const roll = end * twist * 1.4 + 0.10 * Math.sin(t * 9 + p1) * (0.2 + t);
      const y = 0.05 + Math.max(0, lift * end ** 2 + 0.22 * Math.max(0, Math.sin(t * 13 + p1)) * (0.15 + t) + Math.sin(roll) * s * w + Math.abs(Math.sin(roll)) * w * 0.5);
      x -= end ** 2 * len * 0.10;
      const z = Math.cos(roll) * s * w + Math.sin(t * 2.2 + p1) * 0.5;
      pos.push(x, y, z); uv.push(t * len, s * w);
      if (i < n && j < m) { const k = i * (m + 1) + j; idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, tapeMaterial());
  mesh.receiveShadow = true; mesh.renderOrder = 2;
  const o = new THREE.Group(); o.add(mesh); return o;
}

/** A short piece still stuck to the cardboard, cut straight on one side and torn on the other. Along +y, facing -z; `bed(y)` is the surface it sticks to. */
export function createTapeScrap(w, h, seed, bed = () => 0) {
  const R = new Rand(seed), n = 26, m = 10, pos = [], uv = [], idx = [], tear = Array.from({ length: m + 1 }, () => R.float(-0.28, 0.28));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n, s = j / m - 0.5, y = t * (h + (i === n ? tear[j] : 0)), lift = Math.max(0, t - 0.72) / 0.28;
    pos.push(s * w, y + 0.4 * lift * lift * s, bed(y) - 0.03 - 0.7 * lift * lift * (0.6 + s * 0.9) - 0.03 * Math.max(0, Math.sin(t * 11 + s * 7 + seed))); uv.push(t * h, s * w);
    if (i < n && j < m) { const k = i * (m + 1) + j; idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, tapeMaterial()); mesh.receiveShadow = true; mesh.renderOrder = 2;
  return mesh;
}

/** Crumbs of cardboard and paper left from cutting the box open. `spots`: [x, z, spread, count]. */
export function createCrumbs(seed, total) {
  const R = new Rand(seed), g = new THREE.BufferGeometry(), p = [], n = 7;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, r = (k) => 0.7 + 0.3 * Math.sin(k * 5.1 + 1); p.push(0, 0.3, 0, Math.cos(b) * r((i + 1) % n), 0.12, Math.sin(b) * r((i + 1) % n), Math.cos(a) * r(i), 0.12, Math.sin(a) * r(i)); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2));
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), total), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.scatter = (spots) => {
    let k = 0;
    for (const [x, z, spread, count] of spots) for (let i = 0; i < count && k < total; i++, k++) {
      const a = R.float(0, 6.283), d = spread * R.float(0, 1) ** 0.8, s = R.float(0.05, 0.17) * (R.chance(0.15) ? 1.7 : 1);
      q.setFromEuler(new THREE.Euler(R.float(-0.4, 0.4), R.float(0, 6), R.float(-0.4, 0.4)));
      m.compose(new THREE.Vector3(x + Math.cos(a) * d, 0.01, z + Math.sin(a) * d), q, new THREE.Vector3(s * R.float(0.7, 2.2), 0.12, s)); mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, c.set(R.pick(['#b98d5e', '#a07848', '#c9a677', '#e6dcc8'])).multiplyScalar(R.float(0.8, 1.1)));
    }
    m.makeScale(0, 0, 0); for (; k < total; k++) mesh.setMatrixAt(k, m);
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  };
  return mesh;
}

export function tapeMaterial() {
  return patch(new THREE.MeshPhysicalMaterial({ color: '#d9c19a', transparent: true, opacity: 0.66, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.22, envMapIntensity: 0.6, side: THREE.DoubleSide, depthWrite: false }), {
    key: 'tape', uniforms: { tCrumple: { value: crumple() } }, fragmentDecl: 'uniform sampler2D tCrumple; ',
    color: 'float wr = texture2D(tCrumple, vLUv * 0.03).b; diffuseColor.rgb *= 0.92 + 0.14 * vnoise(vLUv * vec2(0.8, 6.0)); diffuseColor.a += 0.10 * vnoise(vLUv * vec2(1.2, 3.0)) + 0.20 * texture2D(tCrumple, vLUv * 0.03).a;',
    normal: 'normal = bumpN(normal, 0.10 * wr);',
    end: 'diffuseColor.a = clamp(diffuseColor.a + 0.55 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) + 0.3 * max(0.0, outgoingLight.g - 0.9), 0.0, 1.0);',
  });
}

/** Courier form, peeled off with one corner curling. */
export function createLabel(seed = 3) {
  const w = 9, h = 13, g = new THREE.PlaneGeometry(w, h, 24, 34), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const c = Math.max(0, (x / w + y / h) - 0.42), d = Math.max(0, (-x / w - y / h) - 0.62);
    p.setXYZ(i, x - c * c * 3.2, 0.07 + c * c * 6.5 + d * d * 5 + 0.10 * Math.max(0, Math.sin(y * 0.55 + x * 0.2)) , -y + c * c * 3.6);
  }
  g.computeVertexNormals();
  const map = labelTexture(seed);
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ map, roughness: 0.62, side: THREE.DoubleSide }), {
    key: 'label', uniforms: { tCrumple: { value: crumple() } }, fragmentDecl: 'uniform sampler2D tCrumple;',
    normal: 'normal = bumpN(normal, 0.05 * texture2D(tCrumple, vMapUv * 0.4).b);' }));
  m.castShadow = m.receiveShadow = true;
  const o = new THREE.Group(); o.add(m); return o;
}
