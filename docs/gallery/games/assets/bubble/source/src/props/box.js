import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../glsl.js';
import { canvasTexture, kraftTexture, fluteTexture, crumple } from '../textures.js';
import { smoothByAngle } from '../geo.js';

const T = 0.42; // board thickness

/**
 * Corrugated board as a subdivided slab: two big faces (kraft) and four cut edges (flutes).
 * `bend(x, y)` returns z lift so flaps can bow. Local: width along x, length along +y from the fold.
 */
function board(w, l, { bend = () => 0, nx = 10, ny = 12, taper = 0, uv = 0 } = {}) {
  const face = { p: [], n: [], u: [] }, edge = { p: [], u: [] };
  const at = (i, j, s) => {
    const y = (j / ny) * l, x = ((i / nx) - 0.5) * (w - taper * 2 * (y / l));
    return [x, y, bend(x, y) + s * T / 2];
  };
  const quad = (o, a, b, c, d, ua, ub, uc, ud) => { o.p.push(...a, ...b, ...c, ...a, ...c, ...d); o.u.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
  const k = 1 / 26;
  for (const s of [1, -1]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [at(i, j, s), at(i + 1, j, s), at(i + 1, j + 1, s), at(i, j + 1, s)];
    const U = q.map((v) => [v[1] * k + uv, v[0] * k + uv * 1.7]);
    if (s > 0) quad(face, q[0], q[1], q[2], q[3], U[0], U[1], U[2], U[3]); else quad(face, q[0], q[3], q[2], q[1], U[0], U[3], U[2], U[1]);
  }
  const strip = (pts, flip) => {
    let d = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a1, b1] = pts[i], [a2, b2] = pts[i + 1], len = Math.hypot(a2[0] - a1[0], a2[1] - a1[1], a2[2] - a1[2]) / 6;
      const u = [[d, 0], [d + len, 0], [d + len, 1], [d, 1]];
      if (flip) quad(edge, a1, b1, b2, a2, u[0], u[3], u[2], u[1]); else quad(edge, a1, a2, b2, b1, u[0], u[1], u[2], u[3]);
      d += len;
    }
  };
  const col = (i) => Array.from({ length: ny + 1 }, (_, j) => [at(i, j, -1), at(i, j, 1)]);
  const row = (j) => Array.from({ length: nx + 1 }, (_, i) => [at(i, j, -1), at(i, j, 1)]);
  strip(col(nx), false); strip(col(0), true); strip(row(ny), true); strip(row(0), false);
  const mk = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return g; };
  return { face: mk(face), edge: mk(edge) };
}

/** Open parcel with all four flaps folded out. Returns { group, w, d, h, inside(y) }. */
export function createBox() {
  const W = 32, D = 23, H = 8;
  const group = new THREE.Group();
  const kraft = kraftTexture(3), flute = fluteTexture();
  const faces = [], edges = [];
  const put = (b, pos, rot, order = 'XYZ') => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, order)), new THREE.Vector3(1, 1, 1));
    b.face.applyMatrix4(m); b.edge.applyMatrix4(m);
    faces.push(b.face); edges.push(b.edge);
  };
  const bow = (a) => (x, y) => a * Math.sin(Math.min(1, y / H) * Math.PI) * (1 - (x / W) ** 2 * 1.5);
  // walls (front, back, left, right) and floor
  put(board(W, H, { bend: bow(0.25), uv: 0.1 }), [0, 0, D / 2 - T / 2], [0, 0, 0]);
  put(board(W, H, { bend: bow(0.2), uv: 0.3 }), [0, 0, -D / 2 + T / 2], [0, Math.PI, 0]);
  put(board(D - T, H, { bend: bow(0.2), uv: 0.55 }), [-W / 2 + T / 2, 0, 0], [0, -Math.PI / 2, 0]);
  put(board(D - T, H, { bend: bow(0.2), uv: 0.75 }), [W / 2 - T / 2, 0, 0], [0, Math.PI / 2, 0]);
  put(board(W - T, D - T, { uv: 0.2 }), [0, T / 2, D / 2 - T / 2], [-Math.PI / 2, 0, 0]);
  // flaps: the fold rounds over, then the board hangs outwards
  const flap = (w, l, rise, uv, curl) => board(w, l, { taper: 0.35, uv, ny: 18, bend: (x, y) => curl * (y / l) ** 2 + 0.12 * Math.sin(x * 0.4 + uv * 20) * (y / l) });
  const L = D / 2 - 0.4, front = H - 1.2;
  // angle from vertical (0 = straight up) folding outwards
  put(flap(W - 0.3, front, 0, 0.42, -0.5), [0, H - 0.05, D / 2 - T / 2], [2.86, 0, 0]);
  put(flap(W - 0.3, L, 0, 0.62, -0.5), [0, H - 0.05, -D / 2 + T / 2], [1.42, Math.PI, 0], 'YXZ');
  put(flap(D - 0.9, L, 0, 0.82, -0.7), [-W / 2 + T / 2, H - 0.05, 0], [1.82, -Math.PI / 2, 0], 'YXZ');
  put(flap(D - 0.9, L, 0, 0.15, -0.6), [W / 2 - T / 2, H - 0.05, 0], [1.66, Math.PI / 2, 0], 'YXZ');

  const merge = (l) => { const g = mergeGeometries(l, false); l.forEach((x) => x.dispose()); return g; };
  const kraftMat = patch(new THREE.MeshStandardMaterial({ map: kraft, roughness: 0.86 }), {
    key: 'kraft', uniforms: { tCrumple: { value: crumple() } }, fragmentDecl: 'uniform sampler2D tCrumple;',
    color: `diffuseColor.rgb *= 0.90 + 0.18 * fbm3(vOPos * 0.35);
      float foldY = smoothstep(0.55, 0.0, abs(vOPos.y - ${H.toFixed(1)} + 0.1)); diffuseColor.rgb *= mix(1.0, 1.16, foldY * 0.6);
      float inBox = step(max(abs(vOPos.x) - ${(W / 2 - 0.3).toFixed(1)}, abs(vOPos.z) - ${(D / 2 - 0.3).toFixed(1)}), 0.0) * smoothstep(${H.toFixed(1)}, 2.0, vOPos.y); diffuseColor.rgb *= 1.0 - 0.35 * inBox;
      // the two bottom flaps meet in the middle; tape shines through along the seam
      float bottom = inBox * step(vOPos.y, 0.62); float sz = abs(vOPos.z + 0.05 * sin(vOPos.x * 0.7));
      diffuseColor.rgb *= 1.0 - bottom * (0.65 * smoothstep(0.10, 0.02, sz) + 0.10 * smoothstep(2.6, 2.4, sz));`,
    normal: 'normal = bumpN(normal, 0.05 * texture2D(tCrumple, vMapUv * 0.45).b + 0.010 * vnoise(vMapUv * 260.0) * fine(vMapUv * 260.0));',
  });
  const f = new THREE.Mesh(smoothByAngle(merge(faces), 0.7), kraftMat);
  const e = new THREE.Mesh(smoothByAngle(merge(edges), 0.7), new THREE.MeshStandardMaterial({ map: flute, roughness: 0.95 }));
  group.add(f, e);

  // stamped pictograms on the front wall, slightly starved of ink
  const ink = canvasTexture(1024, 384, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#3a2413'; g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 13;
    const arrow = (x) => { g.beginPath(); g.moveTo(x, 262); g.lineTo(x, 130); g.stroke(); g.beginPath(); g.moveTo(x - 48, 168); g.lineTo(x, 92); g.lineTo(x + 48, 168); g.closePath(); g.fill(); };
    arrow(110); arrow(240); g.fillRect(40, 290, 270, 15);
    g.beginPath(); g.moveTo(420, 96); g.lineTo(436, 180); g.quadraticCurveTo(490, 236, 544, 180); g.lineTo(560, 96); g.closePath(); g.moveTo(490, 212); g.lineTo(490, 296); g.moveTo(440, 298); g.lineTo(540, 298); g.stroke();
    g.font = '800 104px "Noto Sans SC","Noto Sans CJK SC","PingFang SC",sans-serif'; g.textBaseline = 'middle'; g.fillText('小心', 660, 150); g.fillText('轻放', 660, 262);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.7})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 2.5); }
  });
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(17, 6.4), new THREE.MeshStandardMaterial({ map: ink, transparent: true, opacity: 0.82, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
  // the front flap hangs down over the wall: print and leftover tape sit on its visible side
  const onFlap = new THREE.Group();
  onFlap.position.set(0, H - 0.05, D / 2 - T / 2); onFlap.rotation.x = 2.86;
  stamp.position.set(7.4, 3.4, -T / 2 - 0.30); stamp.rotation.x = Math.PI - 0.076; stamp.scale.setScalar(0.62); stamp.receiveShadow = true;
  onFlap.add(stamp); group.add(onFlap);

  for (const m of [f, e]) m.castShadow = m.receiveShadow = true;
  return { group, W, D, H, onFlap };
}
