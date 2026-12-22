import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C } from '../config.js';
import { Builder } from '../core/geo.js';
import { rigid } from '../core/rigid.js';
import { patch } from '../mat/surface.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _o = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** The pressure-washer lance in the lower right, parented to the camera. Local -z is forward. */
export class Gun {
  constructor(camera) {
    this.root = new THREE.Group();      // follows the hand position
    this.aim = new THREE.Group();       // turns toward the target
    this.root.add(this.aim);
    camera.add(this.root);
    const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }), {
      key: 'wash-gun',
      vertexDecl: 'attribute vec2 aMat; flat varying vec2 vMat; varying vec3 vObj;', vertexMain: 'vMat = aMat; vObj = position;',
      fragmentDecl: 'flat varying vec2 vMat; varying vec3 vObj; float gR; float gM;',
      fragmentColor: `
        gR = 0.36; gM = 0.0;
        if (vMat.x > 0.5 && vMat.x < 1.5) { gR = 0.78; }            // rubber
        else if (vMat.x > 1.5 && vMat.x < 2.5) { gR = 0.24; gM = 0.85; } // steel
        else if (vMat.x > 2.5) { gR = 0.3; gM = 0.75; }                  // brass
        float gn = texture2D(uNoise, vObj.xz * 2.0 + vObj.y).b; gR *= 0.85 + 0.3 * gn;`,
      rough: 'gR', metal: 'gM',
    });
    const parts = [], part = (b) => { const bone = new THREE.Bone(); parts.push([bone, b.build()]); return bone; };
    const b = new Builder({ mats: true });
    const Y = C.gun, Y2 = 0xd9a71c, K = C.grip, S = 0xc9ced4, B = 0xc99a3e, U = C.cobalt;
    const rz = [Math.PI / 2, 0, 0];
    const side = (pts, depth, bevel) => { // profile in the (z, y) plane, extruded across x
      const s = new THREE.Shape(); s.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) pts[i].length === 2 ? s.lineTo(...pts[i]) : s.quadraticCurveTo(...pts[i]); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 });
      g.translate(0, 0, -(depth - bevel * 2) / 2); g.rotateY(-Math.PI / 2); return g;
    };
    // moulded housing: two shells with a seam, black spine and belly
    b.add(side([[-0.2, -0.05], [-0.2, 0.04], [-0.19, 0.075, -0.12, 0.078], [0.12, 0.078], [0.2, 0.075, 0.205, 0.0], [0.2, -0.05], [0.12, -0.085, 0.02, -0.07], [-0.12, -0.066]], 0.12, 0.022), Y, { mat: 0 });
    b.add(side([[-0.15, 0.06], [-0.15, 0.086], [-0.13, 0.098, -0.08, 0.098], [0.1, 0.098], [0.17, 0.096, 0.2, 0.04], [0.16, 0.05]], 0.062, 0.01), K, { mat: 1 });
    for (let i = 0; i < 5; i++) b.add(new RoundedBoxGeometry(0.05, 0.012, 0.012, 2, 0.005), 0x34373c, { pos: [0, 0.1, -0.11 + i * 0.026], mat: 1 });
    b.add(new RoundedBoxGeometry(0.003, 0.13, 0.385, 1, 0.001), Y2, { pos: [0, 0.0, 0.0], scale: [1, 1.12, 1.02], mat: 0 });
    for (const s of [-1, 1]) {
      // badge: cobalt plate, white drop, yellow rule
      b.add(new RoundedBoxGeometry(0.006, 0.066, 0.15, 2, 0.003), U, { pos: [s * 0.0605, 0.018, 0.045], mat: 0 });
      b.add(new THREE.SphereGeometry(0.0155, 14, 10), 0xf6f2e6, { pos: [s * 0.0635, 0.01, 0.0], scale: [0.16, 1, 1], mat: 0 });
      b.add(new THREE.ConeGeometry(0.0145, 0.03, 14), 0xf6f2e6, { pos: [s * 0.0635, 0.029, 0.0], scale: [0.16, 1, 1], mat: 0 });
      for (let i = 0; i < 3; i++) b.add(new THREE.BoxGeometry(0.002, 0.007, 0.062 - i * 0.014), i ? 0xbcd0ee : 0xf6f2e6, { pos: [s * 0.064, 0.031 - i * 0.014, 0.065 - i * 0.007], mat: 0 });
      // vents and screws
      for (let i = 0; i < 4; i++) b.add(new RoundedBoxGeometry(0.006, 0.034, 0.009, 2, 0.003), K, { pos: [s * 0.06, 0.02, -0.06 - i * 0.02], rot: [0.35, 0, 0], mat: 1 });
      for (const [y, q] of [[0.05, -0.155], [-0.04, -0.15], [0.05, 0.155], [-0.035, 0.165]]) { b.add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.008, 14), S, { pos: [s * 0.06, y, q], rot: [0, 0, Math.PI / 2], mat: 2 }); b.add(new THREE.BoxGeometry(0.003, 0.003, 0.013), K, { pos: [s * 0.0645, y, q], rot: [0.6, 0, 0], mat: 1 }); }
    }
    // neck with hazard stripes, then a knurled brass union
    b.add(new THREE.CylinderGeometry(0.05, 0.062, 0.07, 32), Y, { pos: [0, 0.008, -0.23], rot: [-Math.PI / 2, 0, 0], mat: 0 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.add(new THREE.BoxGeometry(0.016, 0.004, 0.05), K, { pos: [Math.sin(a) * 0.0565, 0.008 + Math.cos(a) * 0.0565, -0.23], rot: [0.17, 0.42, -a], order: 'ZXY', mat: 1 }); }
    b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.038, 12), B, { pos: [0, 0.008, -0.284], rot: rz, mat: 3, flat: true });
    b.add(new THREE.TorusGeometry(0.044, 0.006, 8, 28), B, { pos: [0, 0.008, -0.304], mat: 3 });
    // grip with a rubber back, finger ridges, trigger guard
    b.add(side([[0.04, -0.05], [0.16, -0.05], [0.2, -0.16, 0.225, -0.33], [0.2, -0.35, 0.14, -0.342], [0.11, -0.2, 0.075, -0.13]], 0.082, 0.026), K, { mat: 1 });
    b.add(side([[0.13, -0.07], [0.175, -0.07], [0.212, -0.18, 0.236, -0.31], [0.205, -0.31], [0.18, -0.18, 0.13, -0.07]], 0.05, 0.012), Y, { mat: 0 });
    for (let i = 0; i < 5; i++) b.add(new RoundedBoxGeometry(0.086, 0.012, 0.03, 2, 0.006), 0x34373c, { pos: [0, -0.14 - i * 0.035, 0.082 + i * 0.0155], rot: [-0.35, 0, 0], mat: 1 });
    b.tube([[0, -0.06, -0.1], [0, -0.16, -0.095], [0, -0.215, -0.03], [0, -0.225, 0.05], [0, -0.215, 0.105]], 0.011, K, { mat: 1, seg: 10, steps: 28 });
    // hose with a swivel and a yellow tracer line
    b.add(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 6), B, { pos: [0, -0.362, 0.178], rot: [-0.2, 0, 0], mat: 3, flat: true });
    b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 18), S, { pos: [0, -0.395, 0.185], rot: [-0.2, 0, 0], mat: 2 });
    b.tube([[0, -0.4, 0.186], [0.01, -0.54, 0.225], [0.08, -0.74, 0.32], [0.26, -0.97, 0.5]], 0.027, 0x24272b, { mat: 1, steps: 30, seg: 14 });
    b.tube([[0.026, -0.4, 0.186], [0.036, -0.54, 0.225], [0.106, -0.74, 0.32], [0.286, -0.97, 0.5]], 0.006, Y, { mat: 0, steps: 30, seg: 6 });
    for (let i = 0; i < 7; i++) b.add(new THREE.TorusGeometry(0.0285, 0.004, 6, 20), 0x3a3e44, { pos: [0.001 * i, -0.425 - i * 0.016, 0.192 + i * 0.0045], rot: [Math.PI / 2 - 0.25, 0, 0], mat: 1 });
    // lance: ribbed sleeve, steel tube, side handle clamp, coupling
    b.add(new THREE.CylinderGeometry(0.034, 0.038, 0.29, 24), K, { pos: [0, 0.008, -0.455], rot: [-Math.PI / 2, 0, 0], mat: 1 });
    for (let i = 0; i < 12; i++) b.add(new THREE.TorusGeometry(0.0375 - i * 0.0003, 0.0048, 6, 24), 0x393d43, { pos: [0, 0.008, -0.33 - i * 0.0225], mat: 1 });
    b.add(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 20), S, { pos: [0, 0.008, -0.97], rot: rz, mat: 2 });
    b.add(new THREE.CylinderGeometry(0.031, 0.024, 0.045, 6), B, { pos: [0, 0.008, -0.618], rot: rz, mat: 3, flat: true });
    b.add(new THREE.CylinderGeometry(0.0235, 0.0235, 0.05, 20), U, { pos: [0, 0.008, -0.9], rot: rz, mat: 0 });
    for (const q of [-0.872, -0.928]) b.add(new THREE.TorusGeometry(0.0215, 0.005, 8, 22), 0xf6f2e6, { pos: [0, 0.008, q], mat: 0 });
    b.add(new THREE.CylinderGeometry(0.033, 0.026, 0.07, 22), K, { pos: [0, 0.008, -1.335], rot: rz, mat: 1 });
    b.add(new THREE.TorusGeometry(0.033, 0.005, 8, 24), B, { pos: [0, 0.008, -1.302], mat: 3 });
    // pressure gauge on the spine, facing the player
    b.add(new THREE.CylinderGeometry(0.012, 0.014, 0.03, 12), B, { pos: [0, 0.108, 0.07], mat: 3 });
    b.add(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 32), K, { pos: [0, 0.146, 0.078], rot: [Math.PI / 2 - 0.32, 0, 0], mat: 1 });
    b.add(new THREE.TorusGeometry(0.041, 0.0055, 10, 36), B, { pos: [0, 0.1498, 0.0895], rot: [-0.32, 0, 0], mat: 3 });
    b.add(new THREE.CircleGeometry(0.038, 32), 0xfbf8ee, { pos: [0, 0.1502, 0.0905], rot: [-0.32, 0, 0], mat: 0 });
    for (let i = 0; i < 9; i++) { const a = 2.2 - (i / 8) * 4.4, m = new THREE.Matrix4().makeRotationX(-0.32).setPosition(0, 0.1504, 0.0911); const t = new THREE.PlaneGeometry(i % 2 ? 0.0022 : 0.0036, 0.008); t.translate(0, 0.031, 0); t.rotateZ(a); b.add(t, i > 6 ? 0xd8412f : 0x22262b, { matrix: m, mat: 0 }); }
    this.body = part(b);
    this.aim.add(this.body);
    const nb = new Builder({ mats: true });
    { const t = new THREE.Shape(); t.moveTo(-0.0024, -0.008); t.lineTo(0.0024, -0.008); t.lineTo(0, 0.029); t.closePath(); nb.add(new THREE.ShapeGeometry(t), 0xd8412f, { mat: 0 }); nb.add(new THREE.CircleGeometry(0.0055, 14), 0x22262b, { pos: [0, 0, 0.0004], mat: 0 }); }
    this.gauge = new THREE.Group(); this.gauge.position.set(0, 0.151, 0.0922); this.gauge.rotation.x = -0.32; this.needle = part(nb); this.gauge.add(this.needle); this.aim.add(this.gauge);

    const tr = new Builder({ mats: true });
    tr.add(new RoundedBoxGeometry(0.032, 0.115, 0.026, 4, 0.011), 0xd8412f, { pos: [0, -0.055, 0], rot: [0.2, 0, 0], mat: 0 });
    for (let i = 0; i < 3; i++) tr.add(new RoundedBoxGeometry(0.034, 0.005, 0.005, 1, 0.002), 0xa92c1e, { pos: [0, -0.04 - i * 0.018, -0.013 - i * 0.0036], mat: 0 });
    this.trigger = part(tr); this.trigger.position.set(0, -0.062, 0.0); this.aim.add(this.trigger);

    // nozzle turret: both tips on one head that flips over when switching
    const t = new Builder({ mats: true });
    t.add(new THREE.SphereGeometry(0.042, 24, 18), Y, { mat: 0 });
    for (const s of [-1, 1]) t.add(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 18), S, { pos: [s * 0.042, 0, 0], rot: [0, 0, Math.PI / 2], mat: 2 });
    t.add(new THREE.CylinderGeometry(0.022, 0.034, 0.07, 18), Y, { pos: [0, 0, -0.055], rot: [-Math.PI / 2, 0, 0], mat: 0 });
    t.add(new RoundedBoxGeometry(0.085, 0.022, 0.045, 3, 0.008), K, { pos: [0, 0, -0.1], mat: 1 });   // fan slit
    t.add(new THREE.CylinderGeometry(0.03, 0.02, 0.07, 18), B, { pos: [0, 0, 0.055], rot: [-Math.PI / 2, 0, 0], mat: 3 });
    t.add(new THREE.CylinderGeometry(0.012, 0.018, 0.05, 14), S, { pos: [0, 0, 0.11], rot: [Math.PI / 2, 0, 0], mat: 2 }); // jet needle
    this.head = part(t); this.head.position.set(0, 0.008, -1.4); this.aim.add(this.head);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.008, -1.54); this.aim.add(this.muzzle);
    this.mesh = rigid(parts, mat); this.root.add(this.mesh);

    this.flip = 0; this.flipTo = 0; this.roll = 0; this.kick = 0; this.shake = 0; this.pull = 0;
    this.q = new THREE.Quaternion();
    this.sway = new THREE.Vector2();
    this.first = true;
  }

  setNozzle(key) { this.flipTo = key === 'fan' ? 0 : Math.PI; }

  /** Recoil as the water bites. */
  jolt(k) { this.kickV = (this.kickV ?? 0) + 3.4 * k; }

  /** target: world point; ndc: pointer; pressed 0..1; roll: fan angle on screen. */
  update(dt, camera, target, ndc, power, roll, t, jet) {
    const narrow = THREE.MathUtils.clamp(camera.aspect / 1.6, 0.42, 1);
    const k = 1 - Math.exp(-dt * 9);
    this.sway.x += (ndc.x - this.sway.x) * k; this.sway.y += (ndc.y - this.sway.y) * k;
    // step aside when the player works near the gun's own corner
    const near = THREE.MathUtils.smoothstep(this.sway.x, 0.1, 0.8) * THREE.MathUtils.smoothstep(-this.sway.y, 0.0, 0.8);
    const fovK = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 0.4663;
    const x = (0.62 * narrow - 0.05 * (1 - narrow) + 0.06 * this.sway.x + near * 0.1) * fovK, y = (-0.45 + 0.03 * this.sway.y - near * 0.1) * fovK;
    // a spring: jumps back on the trigger, settles where the pressure holds it
    this.kickV = (this.kickV ?? 0) + ((power * 0.028 - this.kick) * 420 - (this.kickV ?? 0) * 26) * dt; this.kick += this.kickV * dt;
    this.shake = power;
    const s = power * (jet ? 0.0042 : 0.0026);
    this.root.position.set(x + (Math.sin(t * 71) + Math.sin(t * 113)) * s, y + (Math.sin(t * 83) + Math.sin(t * 127)) * s, -1.12 + this.kick);
    const sc = 0.54 + 0.24 * narrow; this.root.scale.setScalar(sc * fovK);
    _v.copy(target); camera.worldToLocal(_v); _v.sub(this.root.position);
    // never point further down or back than a wrist would allow, or the lance leaves the picture
    _v.z = Math.min(_v.z, -2.2); _v.y = Math.max(_v.y, _v.z * -0.02 - Math.abs(_v.z) * 0.34);
    _m.lookAt(_o.set(0, 0, 0), _v, UP); _q.setFromRotationMatrix(_m);
    if (this.first) { this.q.copy(_q); this.first = false; } else this.q.slerp(_q, 1 - Math.exp(-dt * 20));
    this.aim.quaternion.copy(this.q);
    this.roll += (roll - this.roll) * (1 - Math.exp(-dt * 7));
    this.aim.rotateZ(THREE.MathUtils.clamp(this.roll, -0.7, 0.7) * 0.45);
    this.aim.rotateX(power * (jet ? 0.0095 : 0.0065) * Math.sin(t * 97) + this.kick * 0.9);
    this.pull += (power - this.pull) * (1 - Math.exp(-dt * 25));
    this.trigger.rotation.x = this.pull * 0.34;
    // the needle swings up with the pressure and trembles there
    this.needle.rotation.z = 2.2 - (this.pull * (jet ? 4.0 : 3.1) + (this.pull > 0.5 ? 0.12 * Math.sin(t * 53) + 0.08 * Math.sin(t * 89) : 0));
    this.flip += (this.flipTo - this.flip) * (1 - Math.exp(-dt * 12));
    this.head.rotation.x = this.flip;
  }

  nozzle(out) { this.muzzle.updateWorldMatrix(true, false); return out.setFromMatrixPosition(this.muzzle.matrixWorld); }
}
