import * as THREE from 'three';
import { shared, studioMaterial, GLSL_COMMON, GLSL_STUDIO, OCC_HALF } from './lib.js';
import { TABLE_R, FLOOR_Y } from './pile.js';
import { segmentQuality } from './segment.js';

const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Backdrop, floor and turntable share one colour; only soft shadows tell them apart.
const floorFragment = (body, disc = false) => /* glsl */ `
  ${GLSL_COMMON}${GLSL_STUDIO}
  uniform sampler2D uFloorLit;
  varying vec3 vP, vN;
  void main() {
    #ifdef HEIGHT
    gl_FragColor = vec4(vP.y, 0.0, 0.0, 1.0);
    #else
    vec3 n = normalize(vN);
    // light on the flat parts comes from the floor-light pass, one lookup per pixel
    // (the rim of the turntable borrows the light of the ground next to it, on its own side)
    float rr = length(vP.xz);
    vec2 sxz = vP.xz * (rr < ${TABLE_R.toFixed(2)} + 0.02 ? min(1.0, ${(TABLE_R - 0.13).toFixed(2)} / rr) : max(1.0, ${(TABLE_R + 0.13).toFixed(2)} / rr));
    vec2 luv = (sxz - uOccC) / ${(OCC_HALF * 2).toFixed(1)} + 0.5;
    float l = 1.0;
    if (${disc ? 'true' : 'vP.y > -0.6'} && max(abs(luv.x - 0.5), abs(luv.y - 0.5)) < 0.49) {
      const float E = 1.9 / 320.0; l = texture(uFloorLit, luv).r * 0.2;
      for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + 0.4; l += 0.11 * texture(uFloorLit, luv + vec2(cos(a), sin(a)) * E).r + 0.09 * texture(uFloorLit, luv + vec2(cos(a + 0.785), sin(a + 0.785)) * E * 2.1).r; }
    }
    ${body}
    vec3 tint = uBg * uBg * uBg; tint /= max(max(tint.r, tint.g), tint.b);
    gl_FragColor = vec4(uBg * l * mix(tint, vec3(1.0), clamp(l * 1.05, 0.0, 1.0)), 1.0);
    #endif
  }`;
const floorVertex = /* glsl */ `
  varying vec3 vP, vN;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;

export class Studio {
  constructor() {
    const params = this.params = new URLSearchParams(location.search);
    this.coarse = matchMedia('(pointer: coarse)').matches;
    const q = params.get('q');
    this.quality = ['low', 'mid', 'high'].includes(q) ? q : this.coarse ? 'mid' : 'high';
    this.shot = params.has('shot');
    if (this.shot) document.body.classList.add('shot');
    segmentQuality.shells = { low: 1, mid: 2, high: 3 }[this.quality];

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: this.shot });
    r.setPixelRatio(Math.min(devicePixelRatio, { low: 1, mid: 1.5, high: 2 }[this.quality]));
    r.info.autoReset = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // the post pass converts
    this.canvas = r.domElement;
    document.body.appendChild(this.canvas);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(25, 1, 1, 200);
    this.table = new THREE.Group(); // turntable and everything standing on it
    this.scene.add(this.table);
    this.lit = { value: null };
    this._set();

    // ---- top-down height map
    this.occRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.occCam = new THREE.OrthographicCamera(OCC_HALF, -OCC_HALF, OCC_HALF, -OCC_HALF, 0.1, 60);
    this.occCam.up.set(0, 0, 1); // mirrored on purpose: u grows with x, v with z
    this.occCam.position.set(shared.uOccC.value.x, 40, shared.uOccC.value.y);
    this.occCam.lookAt(shared.uOccC.value.x, 0, shared.uOccC.value.y);
    this.occCam.updateMatrixWorld();
    shared.uOcc.value = this.occRT.texture;

    // ---- shadow and occlusion on the bare floor and turntable, worked out once per texel
    this.litRT = new THREE.WebGLRenderTarget(320, 320, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false });
    this.lit.value = this.litRT.texture;
    this.litMat = studioMaterial({
      uniforms: { uTableY: this.tableY }, height: false, defines: { SOFT: '0.16', AO_DIRS: 16, AO_RINGS: 6, SH_STEPS: 14 },
      vertex: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragment: /* glsl */ `
        ${GLSL_COMMON}${GLSL_STUDIO}
        varying vec2 vUv; uniform float uTableY;
        void main() {
          vec2 xz = (vUv - 0.5) * ${(OCC_HALF * 2).toFixed(1)} + uOccC;
          float d = length(xz - uOccC), f = smoothstep(10.6, 8.2, d), l = 1.0;
          if (f > 0.0) {
            vec3 n = vec3(0.0, 1.0, 0.0), p = vec3(xz.x, length(xz) < ${TABLE_R.toFixed(2)} ? uTableY : ${FLOOR_Y.toFixed(2)}, xz.y), q = p + n * 0.03;
            l = mix(0.62, 1.0, skyAO(q, n)) * mix(0.80, 1.0, softShadow(q)) * mix(0.86, 1.0, hoverShade(p));
          }
          gl_FragColor = vec4(mix(1.0, l, f));
        }`,
    });
    this.litMat.depthTest = this.litMat.depthWrite = false;

    // ---- one post pass: depth of field and sRGB
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.quality === 'low' ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4) });
    this.post = new THREE.ShaderMaterial({
      defines: { TAPS: { low: 0, mid: 14, high: 26 }[this.quality] },
      uniforms: { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uFocus: { value: 20 }, uBlur: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tC; uniform highp sampler2D tD; uniform vec2 uRes, uNF; uniform float uFocus, uBlur; varying vec2 vUv;
        float depth(vec2 uv) { float z = texture2D(tD, uv).r * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
        float coc(float d) { float c = abs(d - uFocus) / d * uFocus; return clamp(max(c - 1.6, 0.0) * 0.12, 0.0, 1.0) * uBlur; }
        void main() {
          vec4 c = texture2D(tC, vUv);
          #if TAPS > 0
          float d0 = depth(vUv), r0 = coc(d0), w = 1.0, R = uBlur;
          for (int i = 1; i < TAPS; i++) {
            float f = float(i), rr = sqrt(f / float(TAPS)) * R, a = f * 2.39996323;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * rr / uRes;
            float d = depth(uv), r = coc(d);
            if (d > d0) r = min(r, r0); // what lies behind must not smear over what is in front
            float k = smoothstep(rr - 0.8, rr + 0.4, r);
            c += texture2D(tC, uv) * k; w += k;
          }
          c /= w;
          #endif
          vec3 x = clamp(c.rgb, 0.0, 1.0);
          x = mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
          // half a step of dither keeps the empty backdrop free of bands
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          gl_FragColor = vec4(x + (n - 0.5) / 255.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post); this.quad.frustumCulled = false;
    this.postScene = new THREE.Scene(); this.postScene.add(this.quad);
    this.postCam = new THREE.Camera();

    // ---- camera rig
    this.home = { az: -0.43, el: 0.36, dist: 22.7, x: 0.1, y: 1.55 };
    // upright screens have room below and none at the sides: look more along the block, so the sand runs down the picture instead of out of it
    this.tall = { az: -0.30, el: 0.37, dist: 24.3, x: 0.90, y: 0.9 };
    this.room = 1; this.roomFor = { wide: 1, tall: 1 }; // the step back a big block needs
    this.user = { az: 0, el: 0, zoom: 1 };
    this.cur = { az: 0, el: 0, zoom: 1 };
    this.dolly = 0; this.push = 0; this.pushTo = 0; this.kick = 0;
    this.target = new THREE.Vector3(0, 0, 0.6); // x, y: offsets from the set-up in use
    this.focus = new THREE.Vector3(0, 2, 2);
    this.bgTo = shared.uBg.value.clone();

    addEventListener('resize', () => this.resize());
    this.resize();
    this._gestures();
  }

  _set() {
    const pts = [], R0 = TABLE_R + 0.035;
    for (const r of [R0, R0 + 0.25, R0 + 1, 8, 10, 12.5]) pts.push(new THREE.Vector2(r, FLOOR_Y));
    const A = 13; // radius of the sweep from floor to wall
    for (let i = 1; i <= 24; i++) { const a = i / 24 * Math.PI / 2; pts.push(new THREE.Vector2(12.5 + A * Math.sin(a), FLOOR_Y + A * (1 - Math.cos(a)))); }
    pts.push(new THREE.Vector2(12.5 + A, 60));
    // only the inner side is drawn: on a phone the camera stands outside the sweep and looks through it
    this.cyc = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), studioMaterial({
      uniforms: { uFloorLit: this.lit, uTableY: this.tableY = { value: 0 } }, side: THREE.BackSide,
      vertex: floorVertex,
      fragment: floorFragment(/* glsl */ `
        // the sweep is lit evenly: brightness drifts with distance only, so there is no corner to see
        n.y = abs(n.y);
        float far = smoothstep(5.0, 34.0, length(vec3(vP.x, vP.y * 1.2, vP.z)));
        l *= 1.0 - 0.055 * far;
        // the turntable stands on the floor: a soft line of shade around its foot, longer away from the light
        float e = length(vP.xz) - ${TABLE_R.toFixed(2)}, away = 0.5 - 0.5 * dot(normalize(vP.xz), normalize(uKeyDir.xz));
        l *= 1.0 - (0.10 + 0.12 * away) * smoothstep(-0.25, -0.05, uTableY) * exp(-max(e, 0.0) * mix(7.0, 2.6, away));`).replace('vec3 n = normalize(vN);', 'vec3 n = vec3(0.0, 1.0, 0.0);').replace('varying vec3 vP', 'uniform float uTableY; varying vec3 vP'),
    }));
    this.cyc.frustumCulled = false;
    this.scene.add(this.cyc);
    // on the camera's side the sweep is left out, so the floor has to go on underneath it
    const far = new THREE.Mesh(new THREE.LatheGeometry([12.5, 20, 35, 80].map((x) => new THREE.Vector2(x, FLOOR_Y)), 96), this.cyc.material);
    far.frustumCulled = false; this.scene.add(far);

    const pit = [new THREE.Vector2(R0, FLOOR_Y), new THREE.Vector2(R0, -1), new THREE.Vector2(R0, -2.5), new THREE.Vector2(R0, -8), new THREE.Vector2(0.01, -8)];
    this.pit = new THREE.Mesh(new THREE.LatheGeometry(pit, 96), studioMaterial({
      uniforms: { uFloorLit: this.lit, uTableY: this.tableY },
      height: false, vertex: floorVertex,
      fragment: floorFragment(/* glsl */ `
        l = mix(0.93, 0.56, smoothstep(0.0, -4.2, vP.y));
        // with the turntable up only a hairline of the pit shows: it takes the shade of the floor next to it
        float away = 0.5 - 0.5 * dot(normalize(vP.xz), normalize(uKeyDir.xz)), up = smoothstep(-0.25, -0.05, uTableY);
        l = mix(l, 0.98 - 0.12 * away - 0.10, up);`).replace('varying vec3 vP', 'uniform float uTableY; varying vec3 vP'),
    }));
    this.scene.add(this.pit);

    const disc = [new THREE.Vector2(0.001, 0), new THREE.Vector2(2, 0), new THREE.Vector2(4, 0), new THREE.Vector2(TABLE_R - 0.09, 0)];
    for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; disc.push(new THREE.Vector2(TABLE_R - 0.09 + 0.09 * Math.sin(a), -0.09 * (1 - Math.cos(a)))); }
    disc.push(new THREE.Vector2(TABLE_R, -0.2), new THREE.Vector2(TABLE_R, -0.6));
    const g = new THREE.LatheGeometry(disc, 128);
    this.disc = new THREE.Mesh(g, studioMaterial({
      uniforms: { uFloorLit: this.lit }, vertex: floorVertex,
      fragment: floorFragment('n.y = max(n.y, 0.0); l *= 0.80 + 0.20 * smoothstep(0.0, 1.0, n.y) + 0.035 * (1.0 - n.y) * dot(n, normalize(vec3(-0.6, 0.0, 1.0)));', true),
    }));
    // lathe normals flip with winding; the disc faces up and out
    const nn = g.attributes.normal, gp = g.attributes.position;
    for (let i = 0; i < nn.count; i++) if (nn.getY(i) + (nn.getX(i) * gp.getX(i) + nn.getZ(i) * gp.getZ(i)) / Math.max(0.01, Math.hypot(gp.getX(i), gp.getZ(i))) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
    this.table.add(this.disc);
  }

  /**
   * Keep it fluid on weak GPUs: when frames stay slow, draw fewer pixels (never below one per CSS
   * pixel). Only goes down, so it cannot flutter. `ms` is the real time between two frames.
   */
  pace(ms) {
    const ratio = this.renderer.getPixelRatio();
    if (ratio <= 1 || ms > 250) return;
    this.slow = (this.slow ?? 12) * 0.96 + ms * 0.04; this.paced = (this.paced ?? 0) + 1;
    if (this.paced > 150 && this.slow > 22) { this.renderer.setPixelRatio(Math.max(1, ratio - 0.25)); this.resize(); this.paced = 60; this.slow = 14; }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt.setSize(s.x, s.y);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.post.uniforms.uRes.value.copy(s);
    this.post.uniforms.uNF.value.set(this.camera.near, this.camera.far);
    this.post.uniforms.uBlur.value = s.y / 155;
    // a phone sees the same width of table as a landscape screen does
    const a = this.camera.aspect;
    this.portrait = a < 0.8;
    this.fit = Math.max(Math.max(1, 1.02 / a) ** 0.72, this.portrait ? 0.835 / a : 0); // very tall phones: the width decides
  }

  /** Units of world height per CSS pixel at the knife. */
  unitsPerPixel() { return 2 * this.camera.position.distanceTo(this.focus) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / innerHeight; }

  resetView() { this.user.az = 0; this.user.el = 0; this.user.zoom = 1; }

  // right drag, two fingers, wheel: a small range around the fixed set-up
  _gestures() {
    const c = this.canvas, pts = new Map();
    this.touches = pts;
    let drag = null, pinch = null;
    const turn = (dx, dy) => { this.user.az = clamp(this.user.az - dx * 0.004, -0.30, 0.56); this.user.el = clamp(this.user.el + dy * 0.003, -0.22, 0.55); };
    const zoom = (k) => { this.user.zoom = clamp(this.user.zoom * k, 0.62, 1.45); };
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { if (e.button === 2 || e.button === 1) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; c.setPointerCapture?.(e.pointerId); } return; }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      pinch = null;
    });
    addEventListener('pointermove', (e) => {
      if (drag && e.pointerId === drag.id) { turn(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; return; }
      const p = pts.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (pinch) { zoom(pinch.d / Math.max(d, 1)); turn(mx - pinch.mx, my - pinch.my); }
        pinch = { d, mx, my };
      }
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) drag = null; pts.delete(e.pointerId); pinch = null; };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0009)); }, { passive: false });
  }

  setBackground(hex, instant) { this.bgTo.set(hex); if (instant) shared.uBg.value.copy(this.bgTo); }

  update(dt) {
    const { cur, user } = this, home = this.portrait ? this.tall : this.home;
    cur.az = damp(cur.az, user.az, 9, dt); cur.el = damp(cur.el, user.el, 9, dt); cur.zoom = damp(cur.zoom, user.zoom, 9, dt);
    this.push = damp(this.push, this.pushTo, 3.2, dt);
    this.kick *= Math.exp(-dt * 9);
    shared.uBg.value.lerp(this.bgTo, 1 - Math.exp(-dt * 2.6));
    this.target.z = damp(this.target.z, this.dolly, 1.6, dt);
    this.room = damp(this.room, this.portrait ? this.roomFor.tall : this.roomFor.wide, 2.5, dt);
    const az = home.az + cur.az, el = home.el + cur.el, d = home.dist * this.fit * this.room * cur.zoom * (1 - this.push * 0.045);
    const t = this.target, tx = t.x + home.x, ty = t.y + home.y;
    this.camera.position.set(tx + d * Math.sin(az) * Math.cos(el), ty + d * Math.sin(el) - this.kick * 0.05, t.z + d * Math.cos(az) * Math.cos(el));
    this.camera.lookAt(tx, ty - this.kick * 0.05, t.z);
    this.camera.updateMatrixWorld();
  }

  _heightPass() {
    const swapped = [], hidden = [];
    this.scene.traverseVisible((o) => {
      if (!o.isMesh) return;
      const h = o.material.userData.heightMat;
      if (h) { swapped.push(o, o.material); o.material = h; } else hidden.push(o);
    });
    for (const o of hidden) o.visible = false;
    const r = this.renderer;
    r.setRenderTarget(this.occRT);
    r.render(this.scene, this.occCam);
    r.setRenderTarget(null);
    for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
    for (const o of hidden) o.visible = true;
    this.tableY.value = this.table.position.y;
    this.quad.material = this.litMat;
    r.setRenderTarget(this.litRT);
    r.render(this.postScene, this.postCam);
    r.setRenderTarget(null);
    this.quad.material = this.post;
  }

  render() {
    const r = this.renderer;
    r.info.reset();
    this._heightPass();
    this.post.uniforms.uFocus.value = Math.max(2, -_v.copy(this.focus).applyMatrix4(this.camera.matrixWorldInverse).z);
    r.setRenderTarget(this.rt);
    r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
  }
}
const _v = new THREE.Vector3();
export { damp };
