import * as THREE from 'three';
import { lathe, turned, knurl, Parts } from '../geo.js';
import { patch } from '../glsl.js';
import { Rand } from '../rand.js';

const SKINS = [
  { cap: '#c8452b', edge: '#e07a3f', dot: '#fff3da', stem: '#f3e6cc', glow: [1.0, 0.17, 0.045] },
  { cap: '#d99a2b', edge: '#eebf5a', dot: '#fff6df', stem: '#f2e8d2', glow: [1.0, 0.42, 0.06] },
  { cap: '#5f8a63', edge: '#8fb37c', dot: '#fbf6df', stem: '#efe6cf', glow: [0.50, 0.85, 0.22] },
];

/** Mushroom lamp: enamelled glass cap with raised cream dots, ribbed underside, opal stem, brass foot. */
export function createLamp(variant = 0) {
  const skin = SKINS[variant % SKINS.length];
  const R = new Rand(41 + variant * 7);
  const group = new THREE.Group();
  const uOn = { value: 0 };
  const CAP = 5.5, TOP = 12.6, BRIM = 7.5;

  // ---------------------------------------------------------------- cap
  // outer dome, rolled brim, then the underside back up to the stem
  const prof = [[0.001, TOP], [1.3, TOP - 0.12], [2.7, TOP - 0.62], [3.95, TOP - 1.65], [4.9, TOP - 3.1], [5.42, BRIM + 0.75], [CAP, BRIM + 0.12], [5.36, BRIM - 0.28], [5.02, BRIM - 0.36], [4.6, BRIM - 0.16], [3.6, BRIM + 0.42], [2.5, BRIM + 0.88], [1.55, BRIM + 1.1], [1.2, BRIM + 1.15]];
  const capMat = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05 }), {
    key: 'lamp-cap',
    uniforms: { uOn, cCap: { value: new THREE.Color(skin.cap) }, cEdge: { value: new THREE.Color(skin.edge) }, cGlow: { value: new THREE.Color(...skin.glow) }, cUnder: { value: new THREE.Color('#f0dfc0') } },
    fragmentDecl: 'uniform float uOn; uniform vec3 cCap, cEdge, cGlow, cUnder;',
    color: /* glsl */ `
      float under = smoothstep(${(BRIM - 0.1).toFixed(2)}, ${(BRIM - 0.34).toFixed(2)}, vOPos.y) + step(vONor.y, -0.2) * step(length(vOPos.xz), 5.1);
      under = clamp(under, 0.0, 1.0);
      float y01 = clamp((vOPos.y - ${BRIM.toFixed(1)}) / ${(TOP - BRIM).toFixed(1)}, 0.0, 1.0);
      vec3 cc = mix(cEdge, cCap, smoothstep(0.0, 0.34, y01 + 0.10 * (fbm3(vOPos * 0.8) - 0.5)));
      cc *= 0.88 + 0.22 * fbm3(vOPos * 1.7);
      diffuseColor.rgb = mix(cc, cUnder, under);`,
    normal: /* glsl */ `
      float an = atan(vOPos.z, vOPos.x);
      float gill = under * smoothstep(5.0, 4.6, length(vOPos.xz)) * (0.5 + 0.5 * sin(an * 72.0));
      normal = bumpN(normal, 0.03 * vnoise3(vOPos * 0.9) + gill * 0.10 * smoothstep(1.2, 3.0, length(vOPos.xz)));`,
    emissive: /* glsl */ `
      {
        // glass shell lit from a bulb below the centre: hot near the brim, saturated towards the crown
        float face = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float heat = mix(1.0, 0.52, smoothstep(0.0, 0.95, y01)) * (0.55 + 0.6 * face);
        vec3 through = mix(cGlow * 0.95, (cGlow * 0.5 + vec3(0.6, 0.30, 0.10)) * 1.25, smoothstep(0.40, 0.0, y01) * 0.75);
        totalEmissiveRadiance += uOn * mix(through * heat, vec3(1.0, 0.70, 0.36) * 1.25 * (0.55 + 0.45 * gill), under);
      }`,
  });
  const cap = new THREE.Mesh(lathe(prof, 120, { samples: 7, down: true }), capMat);
  group.add(cap);

  // raised dots: flattened caps of glass riding on the dome
  const dotMat = patch(new THREE.MeshPhysicalMaterial({ color: skin.dot, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.08 }), {
    key: 'lamp-dot', uniforms: { uOn }, fragmentDecl: 'uniform float uOn;',
    color: 'diffuseColor.rgb *= 0.94 + 0.1 * fbm3(vWPos * 1.5);',
    emissive: '{ float f = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0); totalEmissiveRadiance += uOn * mix(vec3(0.80, 0.34, 0.12), vec3(1.0, 0.72, 0.42), smoothstep(0.15, 0.85, f)) * (0.42 + 0.85 * f * f); }',
  });
  const curve = new THREE.CatmullRomCurve3(prof.slice(0, 7).map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
  const dots = [];
  const tryDot = (t, a, r) => {
    const p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const n = new THREE.Vector3(-tg.y, tg.x, 0); if (n.y < 0 && t < 0.5) n.negate(); if (n.x < 0) n.negate();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
    p.applyQuaternion(q); n.applyQuaternion(q);
    if (dots.some((d) => d.p.distanceTo(p) < d.r + r + 0.42)) return;
    dots.push({ p, n, r });
  };
  tryDot(0.035, 0.6, 0.95);
  for (let i = 0; i < 700 && dots.length < 26; i++) { const t = R.float(0.14, 0.90); tryDot(t, R.float(0, Math.PI * 2), i < 60 ? R.float(0.72, 1.02) : i < 250 ? R.float(0.42, 0.66) : R.float(0.22, 0.36)); }
  const dg = lathe([[0.001, 0.26], [0.35, 0.245], [0.65, 0.19], [0.86, 0.10], [0.97, 0.02], [1.0, -0.12]], 36, { samples: 4, down: true });
  const dm = new THREE.InstancedMesh(dg, dotMat, dots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  dots.forEach((d, i) => { q.setFromUnitVectors(up, d.n); m.compose(d.p, q, new THREE.Vector3(d.r, Math.min(d.r, 0.75), d.r * R.float(0.9, 1.06))); dm.setMatrixAt(i, m); });
  group.add(dm);

  // ---------------------------------------------------------------- stem
  const stemMat = patch(new THREE.MeshPhysicalMaterial({ color: skin.stem, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12 }), {
    key: 'lamp-stem', uniforms: { uOn }, fragmentDecl: 'uniform float uOn;',
    color: 'diffuseColor.rgb *= 0.92 + 0.12 * fbm3(vOPos * vec3(1.6, 0.5, 1.6));',
    normal: 'normal = bumpN(normal, 0.05 * fbm3(vOPos * vec3(1.3, 0.35, 1.3)));',
    emissive: 'totalEmissiveRadiance += uOn * vec3(1.0, 0.60, 0.27) * (0.24 + 0.95 * smoothstep(1.5, 7.2, vOPos.y)) * (0.45 + 0.55 * clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0));',
  });
  const stem = new THREE.Mesh(lathe([[1.36, BRIM + 1.3], [1.28, BRIM + 0.4], [1.22, 6.4], [1.28, 5.0], [1.52, 3.4], [1.92, 2.1], [2.18, 1.35], [2.12, 0.95]], 80, { samples: 8, down: true }), stemMat);
  group.add(stem);
  // a little collar, like the skirt on a real mushroom
  const skirt = new THREE.Mesh(lathe([[1.24, 6.35], [1.5, 6.22], [1.95, 5.86], [2.12, 5.62], [2.06, 5.54], [1.85, 5.66], [1.45, 5.92], [1.25, 5.98]], 80, { samples: 5, down: true }), stemMat);
  group.add(skirt);

  // ---------------------------------------------------------------- brass foot and switch
  const brass = patch(new THREE.MeshPhysicalMaterial({ color: '#bd9350', metalness: 1, roughness: 0.22 }), {
    key: 'lamp-brass', rough: 'roughnessFactor += 0.16 * (fbm3(vOPos * 2.2) - 0.4);', color: 'diffuseColor.rgb *= 0.88 + 0.2 * fbm3(vOPos * 1.4);',
  });
  const P = new Parts();
  P.add(brass, turned([[0, 0.12], [3.25, 0.12], [3.38, 0.2], [3.38, 0.52], [3.1, 0.66], [2.5, 0.78], [2.36, 1.12], [2.2, 1.2], [0, 1.2]], 96, 0.07));
  P.add(brass, turned([[1.2, BRIM + 0.98], [1.66, BRIM + 0.98], [1.66, BRIM + 1.24], [1.2, BRIM + 1.24]], 64, 0.05));
  P.add(new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.9 }), turned([[0, 0], [3.12, 0], [3.12, 0.14], [0, 0.14]], 64, 0.04));
  P.add(brass, knurl(0.30, 0.34, 0, 0.42, 26), { pos: [0, 0.90, 2.62], rot: [0.62, 0, 0] });
  P.add(brass, turned([[0, 0.40], [0.30, 0.40], [0.25, 0.48], [0, 0.50]], 28, 0.03), { pos: [0, 0.90, 2.62], rot: [0.62, 0, 0] });
  P.build(group);
  for (const o of group.children) { o.castShadow = o.receiveShadow = true; }

  return {
    id: 'lamp', name: '一盏蘑菇灯', group, height: TOP, radius: 5.6,
    packed: { tilt: 0.1, pitch: 0.10, sink: -1.5, z: 6.3, x: -0.4 },
    shot: { y: 6.0, el: 0.42, dist: 40, az0: -0.5, az1: 0.5 },
    face: 0,
    t: -1, on: 0, want: 0,
    bulb: new THREE.Vector3(0, BRIM - 0.1, 0),
    start() { this.t = 0; },
    light(v) { this.want = v; },
    update(dt) {
      if (this.t < 0) return;
      this.t += dt;
      // warm filament: quick rise with one blink
      this.on += (this.want - this.on) * (1 - Math.exp(-dt * 9));
      uOn.value = this.on;
    },
  };
}
