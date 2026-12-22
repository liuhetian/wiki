import * as THREE from 'three';
import { Rand } from '../rand.js';
import { inkMaterial } from '../ink.js';

const W = 2048, H = 512;

const hash = (i, j) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Ink density painted on the CPU: far hills in very pale washes, back to front. A nearer hill hides
 * what is behind its crest and dissolves into mist towards its foot; hemp-fibre strokes run down the
 * slopes, a few dots of trees sit on the near crests. One channel, 0..1.
 */
function paintHills() {
  const out = new Float32Array(W * H);
  // [peaks: [x, width, height]…, strength, seed, trees]
  const hills = [
    [[[0.44, 0.13, 0.80], [0.335, 0.10, 0.50], [0.56, 0.11, 0.44]], 0.085, 3, 0],
    [[[0.70, 0.11, 0.52], [0.80, 0.09, 0.33], [0.60, 0.08, 0.26]], 0.115, 17, 0],
    [[[0.285, 0.075, 0.44], [0.20, 0.07, 0.29], [0.365, 0.06, 0.25]], 0.205, 29, 44],
    [[[0.885, 0.06, 0.24], [0.80, 0.05, 0.145]], 0.18, 41, 24],
  ];
  for (const [peaks, k, seed, trees] of hills) {
    const crest = new Float32Array(W), lean = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const u = x / W;
      let h = 0, l = 0, sum = 0;
      for (const [c, w, top] of peaks) {
        // steeper on one side, shoulders on the other
        const d = (u - c) / w, side = d > 0 ? 1 : 1.22, e = top * Math.exp(-(Math.abs(d * side) ** 1.55) * 0.9);
        h = Math.max(h, e) + Math.min(h, e) * 0.22; l += e * d; sum += e;
      }
      const rough = (noise(u * 22 + seed, 1) - 0.5) * 0.18 + (noise(u * 56 + seed, 2) - 0.5) * 0.08 + (noise(u * 150 + seed, 3) - 0.5) * 0.032;
      crest[x] = h * (1 + rough) - 0.012; lean[x] = l / (sum || 1);
    }
    for (let x = 0; x < W; x++) {
      if (crest[x] < 0.01) continue;
      const fade = step(0, 0.10, crest[x]);
      for (let y = 0; y < H; y++) {
        const h = 1 - y / H, below = crest[x] - h;
        if (below < -0.004) continue;
        const i = y * W + x, edge = step(-0.004, 0.006, below);
        const cloud = noise(x * 0.012 + seed, y * 0.02), mist = step(0.02, 0.24, h + (cloud - 0.5) * 0.14);
        // fibres fan out from the peaks
        const s = x - lean[x] * below * W * 0.16;
        const fibre = noise(s * 0.11 + seed * 7, below * 9), hair = noise(s * 0.34 + seed * 3, below * 14 + 4);
        const stroke = step(0.52, 0.78, fibre * 0.6 + hair * 0.4) * Math.exp(-below / 0.16);
        const wash = 0.55 * Math.exp(-below / 0.018) + 0.55 * Math.exp(-below / 0.20) * (0.7 + 0.6 * cloud);
        out[i] = out[i] * (1 - edge * fade * Math.exp(-below / 0.22)) + k * edge * fade * mist * (wash + stroke * 0.55);
      }
    }
    // trees: little upright dabs in groups
    for (let t = 0; t < trees; t++) {
      const g = Math.floor(hash(t >> 2, seed) * peaks.length), [c, w] = peaks[g];
      const x0 = Math.round((c + (hash(t >> 2, seed + 1) - 0.5) * w * 1.9 + (hash(t, seed + 2) - 0.5) * 0.016) * W);
      if (x0 < 8 || x0 > W - 8 || crest[x0] < 0.075) continue;
      const tall = 5 + Math.floor(hash(t, seed + 3) * 7), y0 = Math.round((1 - crest[x0]) * H) + 1;
      const dab = (cx, cy, rx, ry, q) => {
        for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
          if (y < 0 || y >= H || x < 0 || x >= W) continue;
          const d = Math.hypot((x - cx) / rx, (y - cy) / ry), i = y * W + x;
          out[i] = Math.max(out[i], k * q * (1 - step(0.55, 1.25, d)));
        }
      };
      dab(x0, y0 - tall / 2, 0.7, tall / 2, 1.2); // trunk, then a few level strokes for the crown
      for (let n = 0; n < 4; n++) dab(x0 + (hash(t * 5 + n, seed) - 0.5) * 3, y0 - tall * (0.45 + n * 0.19), (3.6 - n * 0.65) * (0.7 + 0.6 * hash(t + n, seed + 6)), 1.15, 1.15 + 0.5 * hash(n, t));
    }
  }
  return out;
}

/** Bamboo, drawn with a 2D canvas brush. Alpha = ink. Both ends run out into the paper. */
function paintBamboo(seed) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 1160;
  const g = c.getContext('2d'), R = new Rand(seed);
  g.lineCap = 'butt';
  const stalk = (x0, y0, x1, y1, w, k) => {
    const n = 6, bow = 22;
    const at = (t) => [x0 + (x1 - x0) * t + Math.sin(t * 2.6) * bow, y0 + (y1 - y0) * t];
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = i / n + 0.008, b = (i + 1) / n - 0.008, [ax, ay] = at(a), [bx, by] = at(b);
      // one press of a flat brush per joint: wet at the edges, streaky in the middle, dry at the end
      for (let s = -9; s <= 9; s++) {
        const e = Math.abs(s / 9), dry = R.float(0.6, 1), o = (s / 18) * w;
        const grad = g.createLinearGradient(ax, ay, bx, by), q = k * (0.22 + 0.78 * e ** 2.4) * R.float(0.7, 1.15);
        grad.addColorStop(0, `rgba(0,0,0,${q * 1.25})`); grad.addColorStop(0.2, `rgba(0,0,0,${q})`); grad.addColorStop(0.82 * dry, `rgba(0,0,0,${q * 0.7})`); grad.addColorStop(1, `rgba(0,0,0,${q * (dry > 0.8 ? 0.9 : 0.25)})`);
        g.strokeStyle = grad; g.lineWidth = w / 15;
        g.beginPath(); g.moveTo(ax + o, ay); g.quadraticCurveTo((ax + bx) / 2 + o * 0.95, (ay + by) / 2, bx + o, by); g.stroke();
      }
      nodes.push([bx, by]);
      g.strokeStyle = `rgba(0,0,0,${k * 1.7})`; g.lineCap = 'round'; g.lineWidth = w * 0.12;
      g.beginPath(); g.moveTo(bx - w * 0.6, by + 4); g.quadraticCurveTo(bx, by - 6, bx + w * 0.6, by + 4); g.stroke();
      g.lineCap = 'butt';
    }
    return nodes;
  };
  const leaf = (x, y, a, len, k) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const grad = g.createLinearGradient(0, 0, len, 0); grad.addColorStop(0, `rgba(0,0,0,${k * 0.7})`); grad.addColorStop(0.35, `rgba(0,0,0,${k * 1.15})`); grad.addColorStop(1, `rgba(0,0,0,${k * 0.55})`);
    g.fillStyle = grad;
    const w = len * R.float(0.07, 0.1), bend = len * R.float(-0.05, 0.05);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.18, -w, len * 0.6, -w * 0.9 + bend, len, bend * 1.6); g.bezierCurveTo(len * 0.58, w * 0.7 + bend, len * 0.18, w * 0.9, 0, 0); g.fill();
    g.restore();
  };
  const twig = (x0, y0, x1, y1, k) => { g.strokeStyle = `rgba(0,0,0,${k})`; g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 8, x1, y1); g.stroke(); };
  // groups the way they are taught: leaves hanging from one point, two crossing, one long in the middle
  const tuft = (x, y, n, k, s, dir) => { for (let i = 0; i < n; i++) { const f = n > 1 ? i / (n - 1) - 0.5 : 0; leaf(x, y, Math.PI / 2 + f * 1.9 + dir * 0.35 + R.float(-0.12, 0.12), R.float(95, 150) * s * (1 - Math.abs(f) * 0.35), k * R.float(0.7, 1.25)); } };

  const back = stalk(472, 1200, 452, -40, 26, 0.10);
  const front = stalk(352, 1200, 286, -40, 38, 0.17);
  const spray = (n, dx, dy, k, s) => {
    const [x, y] = n, d = Math.sign(dx);
    twig(x, y, x + dx, y + dy, k * 0.9); twig(x + dx * 0.55, y + dy * 0.75, x + dx * 0.75, y + dy * 1.9, k * 0.7);
    tuft(x + dx, y + dy, 5, k, s, -d); tuft(x + dx * 0.75, y + dy * 1.9, 4, k * 0.75, s * 0.85, -d); tuft(x + dx * 0.42, y + dy * 0.7, 3, k * 0.6, s * 0.75, d);
  };
  spray(front[3], -150, -62, 0.25, 1.0); spray(front[4], 128, -48, 0.27, 1.0); spray(back[2], 92, -40, 0.15, 0.85); spray(front[2], 96, -44, 0.18, 0.8);
  // run out at both ends
  g.globalCompositeOperation = 'destination-in';
  const end = g.createLinearGradient(0, 0, 0, c.height); end.addColorStop(0, 'rgba(0,0,0,0)'); end.addColorStop(0.14, '#000'); end.addColorStop(0.62, '#000'); end.addColorStop(0.97, 'rgba(0,0,0,0)');
  g.fillStyle = end; g.fillRect(0, 0, c.width, c.height);
  return c;
}

/**
 * What is painted on the paper behind the garden. It always faces the player and always stands
 * beyond the far edge, whichever way the camera has been turned.
 */
export class Backdrop {
  constructor(scene) {
    const hills = new THREE.DataTexture(new Uint8Array(paintHills().map((v) => Math.min(255, v * 255 * 2 + Math.random()))), W, H, THREE.RedFormat, THREE.UnsignedByteType);
    hills.minFilter = hills.magFilter = THREE.LinearFilter; hills.unpackAlignment = 1; hills.flipY = true; hills.needsUpdate = true;
    const bamboo = new THREE.CanvasTexture(paintBamboo(4));
    bamboo.colorSpace = THREE.NoColorSpace; bamboo.premultiplyAlpha = false;
    const mk = (tex, body, ch, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inkMaterial({
        // blended, yet in the opaque queue: painted first, before anything that stands in the garden
        transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthTest: false, uniforms: { uTex: { value: tex }, uShow: { value: 1 } },
        side: THREE.DoubleSide, decl: 'uniform sampler2D uTex; uniform float uShow;', main: `float v = texture2D(uTex, vUv).${ch}; ${body}`,
      }));
      m.renderOrder = -20; m.frustumCulled = false; scene.add(m);
      return m;
    };
    this.hills = mk(hills, 'float n = .8 + .4 * fbm(vUv * vec2(38., 12.)); ink = .9; a = v * .5 * n * uShow; wet = 1.;', 'r', 34, 7.6);
    this.bamboo = mk(bamboo, 'float n = .75 + .5 * fbm(vUv * vec2(16., 30.)); ink = .9; a = v * .66 * n * uShow; wet = 1.;', 'a', 4.9, 8.9);
    this.flip = 1; this.shift = 0;
    this.v = new THREE.Vector3(); this.r = new THREE.Vector3(); this.u = new THREE.Vector3();
  }

  /** far / side: half extents of the garden seen from the camera; hand: which side the bamboo grows. */
  update(camera, target, far, side, hand, show) {
    const az = Math.atan2(camera.position.x - target.x, camera.position.z - target.z);
    const bx = -Math.sin(az), bz = -Math.cos(az), rx = Math.cos(az), rz = -Math.sin(az);
    this.u.set(0, 1, 0).applyQuaternion(camera.quaternion);
    for (const [m, along, lift, across] of [[this.hills, far - 0.2, 2.5, this.shift], [this.bamboo, far - 1.6, 2.7, side * 0.93 * hand]]) {
      m.quaternion.copy(camera.quaternion);
      m.position.set(bx * along + rx * across, 0, bz * along + rz * across).addScaledVector(this.u, lift);
      m.material.uniforms.uShow.value = show;
    }
    this.bamboo.scale.x = hand;
    const k = Math.max(0.62, side / 13);
    this.hills.scale.set(k * this.flip, k, k);
  }
}
