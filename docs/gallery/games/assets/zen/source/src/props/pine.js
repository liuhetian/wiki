import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rand } from '../rand.js';
import { inkMaterial, outlineMaterial, shadowMaterial } from '../ink.js';

/** Tube along a curve whose radius runs from r0 to r1 with knots. */
function limb(points, r0, r1, R, seg = 40, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  const k1 = R.float(0, 6), k2 = R.float(0, 6);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, c);
    let r = r0 + (r1 - r0) * t ** 0.8;
    r *= 1 + 0.12 * Math.sin(t * 19 + k1) + 0.08 * Math.sin(t * 31 + k2);
    if (i === seg) r *= 0.3;
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r * (1 + 0.1 * Math.sin(j * 2.4 + i * 0.7))).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return { g, curve };
}

/** One fan of needles: thin blades bursting from a point, as a brush flicks them. */
function needleFan(R, blades = 15) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + R.float(-0.15, 0.15), el = R.float(0.12, 1.25);
    const d = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const s = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.034);
    const len = R.float(0.8, 1.1), k = pos.length / 3;
    const q = (t, w) => { pos.push(d.x * len * t + s.x * w, d.y * len * t + s.y * w, d.z * len * t + s.z * w); nor.push(0, 1, 0); uv.push(t, w); };
    q(0.02, 0.35); q(0.02, -0.35); q(0.5, 1); q(0.5, -1); q(1, 0);
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// shared by all pines, see stone.js
let paint = null;
function paints() {
  const bark = inkMaterial({
    main: /* glsl */ `
      float scale = vnoise3(vec3(vP.x * 9., vP.y * 6., vP.z * 9.)), fine = vnoise3(vP * vec3(30., 12., 30.));
      float v = nl * .5 + .5 + (scale - .5) * .42 + (fine - .5) * .22;
      ink = mix(.96, .58, ss(.40, .46, v));
      ink = mix(ink, .10, ss(.70, .76, v));
      wet = .8; if (hides() > hash12(gl_FragCoord.xy) * .9 + .08) discard;`,
  });
  const line = outlineMaterial({ width: 0.035, ink: 0.97 });
  const shade = shadowMaterial({ ink: 0.17 });
  const needle = inkMaterial({
    side: THREE.DoubleSide,
    vMain: 'p += vec3(sin(uTime * .9 + vSeed * 9.), 0., cos(uTime * .7 + vSeed * 7.)) * .012 * uv.x;',
    main: 'ink = mix(.62, 1., fract(vSeed * 5.7)) - .14 * vUv.x; wet = .55; if (hides() > hash12(gl_FragCoord.xy) * .9 + .08) discard;',
  });
  const wash = inkMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    main: 'float f = abs(dot(N, normalize(cameraPosition - vW))); float n = fbm3(vW * 2.6); a = smoothstep(.12, .75, f + (n - .5) * .7) * .85; ink = .30 + .28 * (1. - nl) * .6 + .12 * n; wet = 1.; a *= 1. - hides();',
  });
  return { bark, line, shade, needle, wash };
}

/** A dwarf pine leaning over the sand, trained into flat clouds. `seed` varies it, `flip` mirrors it. */
export class Pine {
  constructor({ x, z, rot = 0, scale = 1, seed = 5, flip = false }) {
    const { bark, line, shade, needle, wash } = paint ??= paints();
    const R = new Rand(seed);
    this.x = x; this.z = z;
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    this.group.rotation.y = rot;
    this.group.scale.setScalar(scale);

    // every tree is trained a little differently: the same joints, each pushed its own way
    const fx = flip ? -1 : 1, J = (v, a) => v + R.float(-a, a);
    const heart = [[0, -0.1, 0], [0.12, 0.55, 0.05], [0.62, 1.15, 0.1], [0.5, 1.85, -0.1], [-0.15, 2.4, -0.15], [-0.2, 2.95, 0.05], [0.35, 3.45, 0.1]]
      .map(([x1, y1, z1], i) => (i < 2 ? [x1 * fx, y1, z1] : [J(x1, 0.16) * fx, J(y1, 0.08), J(z1, 0.12)]));
    const trunk = limb(heart, 0.3, 0.07, R, 54, 12);
    const tips = [];
    const arms = [
      [2, [0.6, 0.24, 0.25], [1.35, 0.20, 0.4], [1.9, 0.45, 0.35]],
      [3, [-0.85, 0.10, 0.3], [-1.65, 0.0, 0.6], [-2.2, 0.2, 0.6]],
      [4, [0.75, 0.18, -0.2], [1.5, 0.12, -0.4], [1.8, 0.28, -0.35]],
      [5, [-0.5, 0.0, -0.25], [-1.0, -0.05, -0.5]],
      [2, [-0.25, 0.2, 0.65], [-0.35, 0.1, 1.25]],
    ].map(([from, ...way]) => {
      const k = R.float(0.82, 1.18), o = heart[from];
      const pts = [o, ...way.map(([x1, y1, z1]) => [o[0] + x1 * k * fx, J(o[1] + y1, 0.07), o[2] + z1 * k])];
      tips.push(pts);
      return limb(pts, 0.13, 0.04, R, 22, 8).g;
    });
    const wood = mergeGeometries([trunk.g, ...arms]);
    for (const a of [trunk.g, ...arms]) a.dispose();
    const sh = new THREE.Mesh(wood, shade); sh.renderOrder = -4; sh.frustumCulled = false;
    this.group.add(new THREE.Mesh(wood, bark), new THREE.Mesh(wood, line), sh);

    // clouds sit on the arms: [x, y, z, half width, half depth]
    const on = (arm, joint, w, d, up = 0.1) => { const p = tips[arm][joint]; return [p[0], p[1] + up, p[2], w * R.float(0.85, 1.15), d * R.float(0.85, 1.15)]; };
    const crown = heart[6];
    const pads = [
      on(0, 3, 0.95, 0.72), on(0, 2, 0.62, 0.5, 0.18), on(1, 3, 0.9, 0.68), on(1, 1, 0.5, 0.42, 0.14),
      on(2, 3, 0.82, 0.62), on(3, 2, 0.72, 0.55), [crown[0], crown[1] + 0.15, crown[2], R.float(0.85, 1.1), R.float(0.65, 0.8)], on(4, 2, 0.6, 0.48),
    ];
    const spots = [];
    for (const [px, py, pz, w, d] of pads) {
      const n = Math.round(46 * w * d / 0.6) + 8;
      for (let i = 0; i < n; i++) {
        const a = R.float(0, 6.283), r = Math.sqrt(R.next());
        const dome = (1 - r * r) * 0.2;
        spots.push([px + Math.cos(a) * r * w, py + dome + R.float(-0.03, 0.03), pz + Math.sin(a) * r * d, r, a]);
      }
    }
    const fan = needleFan(R);
    const inst = new THREE.InstancedMesh(fan, needle, spots.length);
    const ishade = new THREE.InstancedMesh(fan, shade, spots.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
    spots.forEach(([a, b, c, r, an], i) => {
      P.set(a, b, c);
      // outer fans lean outwards, so a cloud has a soft bristling rim
      E.set(Math.sin(an) * r * 0.9, R.float(0, 6.28), -Math.cos(an) * r * 0.9, 'YXZ');
      Q.setFromEuler(new THREE.Euler(Math.sin(an) * r * 0.9, 0, -Math.cos(an) * r * 0.9)).multiply(new THREE.Quaternion().setFromEuler(E.set(0, R.float(0, 6.28), 0)));
      const s = R.float(0.23, 0.33);
      S.set(s, s * 0.9, s);
      M.compose(P, Q, S);
      inst.setMatrixAt(i, M); ishade.setMatrixAt(i, M);
    });
    inst.frustumCulled = ishade.frustumCulled = false;
    ishade.renderOrder = -4;
    this.group.add(inst, ishade);

    // a pale wash under every cloud holds the needles together
    const ball = new THREE.SphereGeometry(1, 20, 10);
    const balls = new THREE.InstancedMesh(ball, wash, pads.length);
    pads.forEach(([a, b, c, w, d], i) => balls.setMatrixAt(i, M.compose(P.set(a, b + 0.02, c), Q.identity(), S.set(w * 1.02, 0.2, d * 1.02))));
    balls.frustumCulled = false;
    balls.renderOrder = -1;
    this.group.add(balls);
    this.insts = [inst, ishade, balls];
    this.own = [wood, fan, ball];

    this.contour = new Float32Array(96).fill(0.42 * scale);
  }

  dispose() { for (const i of this.insts) i.dispose(); for (const o of this.own) o.dispose(); }
}
