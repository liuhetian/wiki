import * as THREE from 'three';
import { turned, slab, roundRect, knurl, sweep, Parts, smoothByAngle, lathe } from '../geo.js';
import { patch } from '../glsl.js';
import { canvasTexture } from '../textures.js';

const SKINS = [
  { hide: '#7a4226', metal: '#d8d5cc', accent: '#c8452f' },
  { hide: '#2b2c2f', metal: '#d9d4c4', accent: '#e0a02e' },
  { hide: '#3a6390', metal: '#d8ccb0', accent: '#e8dcc0' },
];

const W = 13.4, H = 7.7, D = 3.5;

/** Numbers around a ring, painted into a strip. Generic scales only. */
const strip = (w, h, draw) => canvasTexture(w, h, draw);

export function createCamera(variant = 0) {
  const skin = SKINS[variant % SKINS.length];
  const group = new THREE.Group();
  const P = new Parts();
  const textures = [];

  // ---------------------------------------------------------------- materials
  const chrome = patch(new THREE.MeshPhysicalMaterial({ color: skin.metal, metalness: 1, roughness: 0.24, clearcoat: 0.25, clearcoatRoughness: 0.12 }), {
    key: 'cam-chrome',
    rough: 'roughnessFactor += 0.10 * (fbm3(vOPos * 1.6) - 0.45) + 0.05 * vnoise3(vOPos * 22.0);',
    normal: 'normal = bumpN(normal, 0.0007 * vnoise3(vOPos * 30.0) * fine(vOPos.xy * 30.0 + vOPos.z * 30.0));',
    color: 'diffuseColor.rgb *= 0.93 + 0.12 * fbm3(vOPos * 1.1);',
  });
  const polished = new THREE.MeshPhysicalMaterial({ color: '#e9e6df', metalness: 1, roughness: 0.17 });
  const black = patch(new THREE.MeshPhysicalMaterial({ color: '#17181a', metalness: 0.55, roughness: 0.38 }), {
    key: 'cam-black',
    rough: 'roughnessFactor += 0.12 * (vnoise3(vOPos * 9.0) - 0.5);',
  });
  const matte = new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.85 });
  const hide = patch(new THREE.MeshPhysicalMaterial({ color: skin.hide, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.45 }), {
    key: 'cam-hide',
    fragmentDecl: /* glsl */ `
      // pebbled grain: distance to the nearest of a jittered set of points
      vec2 pebble(vec2 p) {
        vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y)); vec2 o = vec2(hash12(i + g), hash12(i + g + 37.2)) * 0.85;
          float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        return vec2(a, b - a);
      }
      vec2 hideUv(vec3 p, vec3 n) { vec3 a = abs(n); return a.z > a.x ? (a.z > a.y ? p.xy : p.xz) : (a.x > a.y ? p.zy + 31.0 : p.xz); }`,
    color: /* glsl */ `
      vec2 hp = hideUv(vOPos, vONor) * 4.6;
      vec2 pb = pebble(hp + 0.4 * vnoise(hp * 0.7));
      float res = fine(hp);
      float grain = mix(0.78, smoothstep(0.02, 0.30, pb.y), res);
      diffuseColor.rgb *= mix(0.55, 1.10, grain) * (0.86 + 0.26 * fbm3(vOPos * 1.3));`,
    rough: 'roughnessFactor = mix(0.85, roughnessFactor, grain);',
    normal: 'normal = bumpN(normal, res * (0.030 * grain * (1.0 - 0.45 * pb.x) + 0.006 * vnoise(hp * 3.0) * fine(hp * 3.0)));',
  });
  const accent = new THREE.MeshPhysicalMaterial({ color: skin.accent, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#0a0d12', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 260, envMapIntensity: 1.6 });
  const milk = new THREE.MeshPhysicalMaterial({ color: '#dfe6e2', roughness: 0.25, clearcoat: 1, transmission: 0 });

  // ---------------------------------------------------------------- body
  const plan = (grow = 0) => roundRect(W + grow * 2, D + grow * 2, 1.45 + grow, 0, 0);
  P.add(chrome, slab(plan(), 0, 1.02, 0.14));
  P.add(hide, slab(plan(-0.02), 0.98, 5.62, 0.05));
  P.add(chrome, slab(plan(), 5.58, 7.15, 0.18));
  // thin shadow gaps between plates and leather
  P.add(matte, slab(plan(-0.07), 0.9, 5.75, 0.02));
  P.add(chrome, slab(roundRect(W - 1.1, D - 0.7, 1.1, 0, -0.04), 7.1, 7.36, 0.09));
  // pentaprism: a tapered block with soft edges, nose to the front
  const prism = () => {
    const s = new THREE.Shape();
    s.moveTo(-2.35, 0); s.lineTo(2.35, 0); s.lineTo(1.75, 1.22); s.quadraticCurveTo(1.6, 1.5, 1.25, 1.5); s.lineTo(-1.25, 1.5); s.quadraticCurveTo(-1.6, 1.5, -1.75, 1.22); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 2.75, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.14, bevelOffset: -0.14, bevelSegments: 5, curveSegments: 10 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // the roof falls towards the back, the nose leans in a little
      const y = p.getY(i), z = p.getZ(i);
      p.setZ(i, z - y * 0.14); if (z < 1.2) p.setY(i, y * (0.72 + 0.28 * THREE.MathUtils.smoothstep(z, -0.3, 1.2)));
    }
    return smoothByAngle(g, 0.55);
  };
  P.add(chrome, prism(), { pos: [0, 7.2, -1.25] });
  P.add(hide, slab(roundRect(2.7, 0.72, 0.16), 0, 0.10, 0.04), { pos: [0, 7.86, 1.53], rot: [Math.PI / 2 - 0.14, 0, 0] });
  P.add(accent, slab(roundRect(2.0, 0.09, 0.04), 0, 0.05, 0.015), { pos: [0, 7.72, 1.66], rot: [Math.PI / 2 - 0.14, 0, 0] });
  // accessory shoe
  P.add(polished, slab(roundRect(1.5, 1.5, 0.1), 8.62, 8.70, 0.03), { pos: [0, -0.05, -0.1] });
  for (const s of [-1, 1]) P.add(polished, slab(roundRect(0.22, 1.5, 0.05), 8.68, 8.86, 0.03), { pos: [s * 0.66, -0.05, -0.1] });
  // viewfinder windows on the front of the top plate
  const win = (x, y, w, h, glass) => {
    P.add(polished, slab(roundRect(w + 0.26, h + 0.26, 0.14), 0, 0.10, 0.04), { pos: [x, y, D / 2 - 0.02], rot: [Math.PI / 2, 0, 0] });
    P.add(matte, slab(roundRect(w + 0.04, h + 0.04, 0.08), 0, 0.12, 0.02), { pos: [x, y, D / 2 - 0.02], rot: [Math.PI / 2, 0, 0] });
    P.add(glass, slab(roundRect(w - 0.06, h - 0.06, 0.07), 0, 0.14, 0.03), { pos: [x, y, D / 2 - 0.02], rot: [Math.PI / 2, 0, 0] });
  };
  win(3.85, 6.38, 1.75, 0.82, milk); // flash window
  win(-3.2, 6.42, 0.95, 0.62, dark);
  // ribs of the flash diffuser
  for (let i = 0; i < 9; i++) P.add(milk, new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), { pos: [3.13 + i * 0.18, 6.38, D / 2 + 0.115] });

  // ---------------------------------------------------------------- top controls (viewer's left is the shooter's right hand)
  const top = 7.34;
  const dial = strip(1024, 1024, (g, w) => {
    g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, w, w);
    g.translate(w / 2, w / 2); g.fillStyle = '#1b1b1d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 92px "DejaVu Sans","Helvetica Neue",Arial,sans-serif';
    ['1', '2', '4', '8', '15', '30', '60', '125', '250', '500', 'B'].forEach((t, i) => { g.save(); g.rotate(i / 11 * Math.PI * 2); if (t === 'B') g.fillStyle = '#b8321f'; g.fillText(t, 0, -372); g.restore(); });
  });
  textures.push(dial);
  const dialMat = new THREE.MeshPhysicalMaterial({ map: dial, metalness: 0.85, roughness: 0.34 });
  dialMat.userData.textures = [dial];
  const knob = (x, z, r, h, n) => {
    P.add(chrome, turned([[0, 0], [r + 0.1, 0], [r + 0.1, 0.12], [0, 0.12]], 48, 0.03), { pos: [x, top, z] });
    P.add(chrome, knurl(r - 0.06, r, 0.10, h, n), { pos: [x, top, z] });
    P.add(chrome, turned([[0, h - 0.02], [r - 0.06, h - 0.02], [r - 0.10, h + 0.05], [r - 0.2, h + 0.07], [0, h + 0.07]], 48, 0.02), { pos: [x, top, z] });
  };
  knob(-3.15, -0.15, 0.95, 0.52, 54);
  P.add(dialMat, new THREE.CircleGeometry(0.76, 48), { pos: [-3.15, top + 0.60, -0.15], rot: [-Math.PI / 2, 0, 0] });
  // shutter release with a threaded collar
  P.add(chrome, turned([[0, 0], [0.62, 0], [0.56, 0.22], [0.40, 0.28], [0.36, 0.40], [0, 0.40]], 48, 0.04), { pos: [-5.0, top, 0.25] });
  P.add(polished, turned([[0, 0.3], [0.27, 0.3], [0.27, 0.56], [0.2, 0.60], [0.08, 0.56], [0, 0.56]], 32, 0.03), { pos: [-5.0, top, 0.25] });
  // film advance lever
  P.add(polished, turned([[0, 0], [0.42, 0], [0.42, 0.34], [0, 0.34]], 32, 0.05), { pos: [-5.05, top, -0.85] });
  P.add(polished, sweep([[0, 0, 0], [0.7, 0.10, 0], [1.5, 0.12, 0], [2.1, -0.15, 0]], { seg: 24, ring: 16, size: (t) => [0.22 - 0.06 * t, 0.07], power: 3 }), { pos: [-5.05, top + 0.26, -0.85], rot: [-Math.PI / 2, 0, 0] });
  P.add(black, slab(roundRect(0.62, 0.42, 0.18), 0, 0.2, 0.07), { pos: [-3.0, top + 0.17, -0.72], rot: [0, 0.25, 0] });
  // rewind crank
  knob(4.75, -0.1, 0.88, 0.34, 44);
  P.add(polished, slab(roundRect(1.35, 0.34, 0.16), 0, 0.10, 0.035), { pos: [4.75, top + 0.42, -0.1], rot: [0, 0.5, 0] });
  P.add(black, turned([[0, 0], [0.17, 0], [0.15, 0.36], [0, 0.38]], 24, 0.05), { pos: [4.28, top + 0.48, 0.16] });
  // frame counter window
  P.add(polished, turned([[0, 0], [0.40, 0], [0.36, 0.12], [0.27, 0.12], [0.27, 0.07], [0, 0.07]], 32, 0.02), { pos: [-1.95 - 0.1, top - 0.02, 0.95] });

  // ---------------------------------------------------------------- lens, built along +z from the front of the body
  const L = (mat, geo, z = 0) => P.add(mat, geo, { pos: [0, 3.45, D / 2 + z], rot: [Math.PI / 2, 0, 0] });
  L(chrome, turned([[0, -0.2], [3.12, -0.2], [3.12, 0.18], [2.95, 0.34], [2.7, 0.34], [0, 0.34]], 96, 0.06));
  L(black, turned([[0, 0.3], [2.62, 0.3], [2.62, 0.62], [2.5, 0.70], [0, 0.70]], 96, 0.05));
  L(black, knurl(2.60, 2.78, 0.68, 1.52, 72, 0.55));            // focus ring
  L(black, turned([[0, 1.46], [2.58, 1.46], [2.58, 1.62], [0, 1.62]], 96, 0.03));
  const scale = strip(2048, 128, (g, w, h) => {
    g.fillStyle = '#c6c2b8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#19191b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 74px "DejaVu Sans","Helvetica Neue",Arial,sans-serif';
    const t = ['2', '2.8', '4', '5.6', '8', '11', '16'];
    for (let r = 0; r < 2; r++) t.forEach((s, i) => { const x = (r * 7 + i + 0.5) * w / 14; g.fillText(s, x, h * 0.60); g.fillRect(x - 3, 6, 6, 20); });
  });
  textures.push(scale);
  const scaleMat = new THREE.MeshPhysicalMaterial({ map: scale, metalness: 0.8, roughness: 0.32 });
  scaleMat.userData.textures = [scale];
  L(scaleMat, new THREE.CylinderGeometry(2.50, 2.56, 0.56, 96, 1, true), 1.90);
  L(polished, turned([[2.4, 1.60], [2.60, 1.60], [2.60, 1.66], [2.4, 1.66]], 96, 0.015));
  L(chrome, knurl(2.44, 2.56, 2.16, 2.44, 90, 0.4));            // aperture ring
  // front barrel: outside, filter lip, threaded inside wall, black cone down to the glass
  L(black, turned([[2.30, 2.40], [2.42, 2.46], [2.42, 3.10], [2.30, 3.24], [2.16, 3.24], [2.12, 3.10], [2.10, 2.86], [1.98, 2.80]], 96, 0.04));
  const name = strip(2048, 220, (g, w, h) => {
    g.fillStyle = '#121315'; g.fillRect(0, 0, w, h); g.fillStyle = '#e6e2d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '500 104px "DejaVu Sans","Helvetica Neue",Arial,sans-serif';
    g.fillText('1 : 2     f = 50 mm', w * 0.25, h / 2); g.fillText('φ 49     · · ·', w * 0.75, h / 2);
  });
  textures.push(name);
  const nameMat = new THREE.MeshStandardMaterial({ map: name, roughness: 0.6 });
  nameMat.userData.textures = [name];
  { // conical name ring facing the viewer
    const g = new THREE.CylinderGeometry(2.02, 1.62, 0.30, 96, 1, true);
    g.scale(-1, 1, 1); // look at the inside
    const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
    g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    nameMat.side = THREE.DoubleSide;
    L(nameMat, g, 2.66);
  }
  L(matte, turned([[0, 2.2], [1.66, 2.2], [1.66, 2.50], [1.58, 2.54], [1.50, 2.44], [1.46, 2.2]], 64, 0.02));
  L(black, turned([[1.44, 2.3], [1.60, 2.3], [1.60, 2.56], [1.44, 2.50]], 64, 0.03));

  P.build(group);

  // glass: deep coloured element behind, clear coated one in front
  const deep = new THREE.Mesh(lathe([[0.001, 0.34], [0.5, 0.30], [0.9, 0.18], [1.15, 0]], 48, { down: true }), patch(new THREE.MeshPhysicalMaterial({ color: '#05060a', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 2.0, iridescenceThicknessMinimum: 430, iridescenceThicknessMaximum: 430, envMapIntensity: 2.2 }), {
    key: 'cam-deep',
    emissive: /* glsl */ `
      float r = length(vOPos.xz);
      // aperture blades half closed behind the glass
      float a = atan(vOPos.z, vOPos.x); float hex = cos(mod(a + 0.2, 1.0472) - 0.5236) * r;
      totalEmissiveRadiance += vec3(0.05, 0.045, 0.06) * smoothstep(0.46, 0.50, hex) * (0.6 + 0.4 * sin(floor((a + 0.2) / 1.0472) * 2.4));
      totalEmissiveRadiance += vec3(0.16, 0.05, 0.22) * smoothstep(0.9, 0.2, r) * 0.35;`,
  }));
  deep.rotation.x = Math.PI / 2; deep.position.set(0, 3.45, D / 2 + 1.75);
  const front = new THREE.Mesh(lathe([[0.001, 0.46], [0.5, 0.425], [0.95, 0.31], [1.3, 0.14], [1.5, 0]], 64, { down: true }), new THREE.MeshPhysicalMaterial({
    color: '#0c1420', transparent: true, opacity: 0.30, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.0, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 330, iridescenceThicknessMaximum: 330, specularIntensity: 1, envMapIntensity: 2.4 }));
  front.rotation.x = Math.PI / 2; front.position.set(0, 3.45, D / 2 + 2.28); front.renderOrder = 3;
  group.add(deep, front);

  // small parts on the front face
  const Q = new Parts();
  const fz = D / 2;
  // self-timer arm
  Q.add(chrome, turned([[0, 0], [0.42, 0], [0.40, 0.20], [0.2, 0.26], [0, 0.26]], 32, 0.04), { pos: [-4.55, 4.75, fz - 0.03], rot: [Math.PI / 2, 0, 0] });
  Q.add(polished, sweep([[0, 0, 0], [0.02, -0.7, 0], [0, -1.65, 0]], { seg: 20, ring: 16, size: (t) => [0.17 + 0.08 * t, 0.085], power: 3 }), { pos: [-4.55, 4.75, fz + 0.2] });
  Q.add(polished, turned([[0, 0], [0.16, 0], [0.13, 0.07], [0, 0.07]], 20, 0.02), { pos: [-4.55, 4.75, fz + 0.23], rot: [Math.PI / 2, 0, 0] });
  // lens release and a sync socket
  Q.add(chrome, turned([[0, 0], [0.34, 0], [0.34, 0.26], [0.26, 0.32], [0, 0.32]], 32, 0.04), { pos: [4.05, 2.0, fz - 0.03], rot: [Math.PI / 2, 0, 0] });
  Q.add(polished, turned([[0, 0], [0.30, 0], [0.28, 0.12], [0.17, 0.12], [0.17, 0.02], [0.08, 0.02], [0.08, 0.10], [0, 0.10]], 32, 0.015), { pos: [4.55, 4.75, fz - 0.02], rot: [Math.PI / 2, 0, 0] });
  // strap lugs with split rings
  for (const s of [-1, 1]) {
    Q.add(polished, turned([[0, 0], [0.26, 0], [0.22, 0.10], [0.12, 0.16], [0.12, 0.30], [0, 0.30]], 24, 0.02), { pos: [s * (W / 2 - 0.05), 6.35, 0], rot: [0, 0, -s * Math.PI / 2] });
    Q.add(polished, new THREE.TorusGeometry(0.42, 0.05, 10, 36), { pos: [s * (W / 2 + 0.30), 6.02, 0], rot: [0.15, s * 0.2, 0] });
  }
  // eyepiece at the back
  Q.add(black, slab(roundRect(1.9, 1.1, 0.3), 0, 0.28, 0.08), { pos: [0, 7.75, -D / 2 + 0.06], rot: [-Math.PI / 2, 0, 0] });
  Q.add(dark, slab(roundRect(1.2, 0.6, 0.12), 0, 0.31, 0.02), { pos: [0, 7.75, -D / 2 + 0.06], rot: [-Math.PI / 2, 0, 0] });
  // slotted screws: lens mount, top plate, shoe
  const slot = new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.8 });
  const screw = (x, y, z, rot, r = 0.15, a = 0) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
    const place = (g, mat) => { g.applyQuaternion(q); g.applyMatrix4(m); Q.add(mat, g); };
    place(turned([[0, -0.02], [r, -0.02], [r * 0.86, 0.05], [0, 0.06]], 20, 0.015), polished);
    place(slab(roundRect(r * 1.6, r * 0.24, 0.01), 0.045, 0.068, 0.004), slot);
  };
  for (const [a, b] of [[0.78, 0.4], [2.36, 1.1], [3.92, 2.0], [5.50, 0.7]]) screw(Math.cos(a) * 2.82, 3.45 + Math.sin(a) * 2.82, fz + 0.345, [Math.PI / 2, 0, 0], 0.13, b);
  screw(W / 2 - 1.0, 6.4, fz - 0.005, [Math.PI / 2, 0, 0], 0.13, 0.5); screw(-W / 2 + 1.0, 6.4, fz - 0.005, [Math.PI / 2, 0, 0], 0.13, 2.1);
  screw(2.75, 7.36, 0.95, [0, 0, 0], 0.13, 0.9);
  Q.build(group);

  for (const m of group.children) { m.castShadow = m !== front; m.receiveShadow = true; }

  // flash burst: a soft star in front of the flash window, additive, layer 2
  const flashU = { uK: { value: 0 } };
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: flashU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 q; void main() { q = uv * 2.0 - 1.0; vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += q * 15.0; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float uK; varying vec2 q; void main() { float r = length(q); float core = exp(-r * r * 60.0) * 9.0 + exp(-r * 5.5) * 1.5; float ray = exp(-abs(q.y) * 70.0) * exp(-abs(q.x) * 3.2) + 0.6 * exp(-abs(q.x) * 80.0) * exp(-abs(q.y) * 5.0); gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * (core + ray * 3.0) * uK * smoothstep(1.0, 0.4, r), 1.0); }`,
  }));
  flash.position.set(3.85, 6.38, D / 2 + 0.4); flash.layers.set(2); flash.visible = false; flash.userData.noDrape = true; flash.frustumCulled = false;
  group.add(flash);

  return {
    id: 'camera', name: '一台相机', group, height: H + 1.1, radius: 7.4,
    packed: { tilt: -0.07, pitch: 0.04, sink: -0.35, z: 4.1, x: 0 },
    shot: { y: 4.1, el: 0.46, dist: 36, az0: 0.62, az1: -0.38 },
    face: 0.12,
    light: 0,
    t: -1,
    start() { this.t = 0; },
    fire() { this.k = 1; },
    k: 0,
    update(dt) {
      if (this.t < 0) return;
      this.t += dt;
      this.k *= Math.exp(-dt * 8.5);
      if (this.k < 0.004) this.k = 0;
      flashU.uK.value = this.k; flash.visible = this.k > 0;
      this.light = this.k;
    },
  };
}
