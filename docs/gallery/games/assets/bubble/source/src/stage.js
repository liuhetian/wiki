import * as THREE from 'three';
import { installSoftShadows, SUN } from './glsl.js';
import { createEnvironment, SUN_DIR } from './env.js';
import { Post } from './post.js';
import { Pace } from './pace.js';
import { setDetail } from './geo.js';
import { optics } from './wrap.js';
import { clamp, lerp } from './seq.js';

const DEG = Math.PI / 180;

/** Camera rig: a home pose the player may nudge, blended with a scripted pose for the reveals. */
class Rig {
  constructor(camera) {
    this.camera = camera;
    this.home = { target: new THREE.Vector3(0, 1, 0), az: 0, el: 65 * DEG, dist: 50 };
    this.user = { az: 0, el: 0, zoom: 1, x: 0, z: 0 };
    this.want = { ...this.user };
    this.shot = { target: new THREE.Vector3(), az: 0, el: 0.6, dist: 30 };
    this.mix = 0;
    this.free = 0; // 1: the player may also look around in the scripted pose (the final line-up)
    this.pose = { target: new THREE.Vector3(), az: 0, el: 1, dist: 50 };
  }
  nudge(daz, del) { this.want.az = clamp(this.want.az + daz, -0.62, 0.62); this.want.el = clamp(this.want.el + del, -0.33, 0.32); }
  /** Zoom by f, keeping the table point `at` (if given) under the pointer; the view slides back as it widens. */
  zoom(f, at) {
    const w = this.want, z0 = w.zoom;
    w.zoom = clamp(z0 * f, 0.5, 1.35);
    const k = 1 - w.zoom / z0;
    if (at && k > 0) { w.x += (at.x - this.home.target.x - w.x) * k; w.z += (at.z - this.home.target.z - w.z) * k; }
    const r = Math.max(0, 1 - w.zoom) * 1.25, l = Math.hypot(w.x / 13, w.z / 11);
    if (l > r) { w.x *= r / l; w.z *= r / l; }
  }
  reset() { this.want = { az: 0, el: 0, zoom: 1, x: 0, z: 0 }; }
  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const p of ['az', 'el', 'zoom', 'x', 'z']) this.user[p] += (this.want[p] - this.user[p]) * k;
    // step back a little when turned, so the corners of the sheet stay in the picture
    const turn = 1 + (this.camera.aspect < 1 ? 0.5 : 0.2) * (this.user.az / 0.62) ** 2;
    const h = this.home, u = this.user, s = this.shot, m = this.mix, p = this.pose;
    p.target.copy(h.target); p.target.x += u.x; p.target.z += u.z; p.target.lerp(s.target, m);
    const f = this.free;
    p.az = lerp(h.az + u.az, s.az + u.az * f, m); p.el = Math.max(0.24, lerp(h.el + u.el, s.el + u.el * f, m)); p.dist = lerp(h.dist * u.zoom * turn, s.dist * lerp(1, u.zoom, f), m);
    const c = Math.cos(p.el), o = this.camera.position;
    o.set(Math.sin(p.az) * c, Math.sin(p.el), Math.cos(p.az) * c).multiplyScalar(p.dist).add(p.target);
    this.camera.lookAt(p.target);
    this.camera.updateMatrixWorld();
  }
}

export function createStage() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const q = params.get('q');
  const quality = ['low', 'mid', 'high'].includes(q) ? q : (coarse ? 'mid' : 'high');
  const shot = params.has('shot');
  setDetail(quality === 'high' ? 0.75 : 0.5);
  installSoftShadows(quality === 'high' ? { blockers: 14, taps: 32 } : quality === 'mid' ? { blockers: 9, taps: 18 } : { blockers: 6, taps: 10 });

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: shot });
  // sharpness: device pixels up to a budget; Pace (below) goes lower if the machine cannot keep up
  const fullRatio = () => Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'mid' ? 1.5 : 1, Math.sqrt(3.8e6 / (innerWidth * innerHeight)));
  const floorRatio = (full) => Math.max(0.65, full * 0.6); // below 1 is allowed: plain desktop screens start at 1
  let ratio = fullRatio();
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // redrawn only while something opaque moves: stage.moving
  renderer.shadowMap.type = THREE.BasicShadowMap; // its lookup is replaced by installSoftShadows()
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2420);
  const { pmrem, cube } = createEnvironment(renderer, quality === 'low' ? 256 : 512);
  scene.environment = pmrem;
  scene.environmentIntensity = 0.78;
  optics.tEnv.value = cube;

  const sun = new THREE.DirectionalLight(0xfff0dc, 3.9);
  sun.position.copy(SUN_DIR).multiplyScalar(140);
  sun.castShadow = true;
  const sm = quality === 'high' ? 3072 : quality === 'mid' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -SUN.width / 2, right: SUN.width / 2, top: SUN.width / 2, bottom: -SUN.width / 2, near: SUN.near, far: SUN.far });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.12;
  sun.shadow.radius = 0.36; // apparent size of the window, see installSoftShadows
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xe9eef5, 0.55); // white wall behind the viewer
  fill.position.set(0.35, 0.55, 1);
  scene.add(fill);
  const lampLight = new THREE.PointLight(0xffa654, 0, 90, 1.7); // lit when the mushroom lamp is switched on
  lampLight.position.set(0, 8, 0);
  scene.add(lampLight);

  // the same lamp, as its shade lets it out: a wide cone downwards. Only things on layer 3 cast its shadows,
  // because the bulb sits inside the lamp's own stem.
  const lampCone = new THREE.SpotLight(0xffa353, 0, 130, 1.42, 0.22, 1.15);
  lampCone.castShadow = true;
  lampCone.shadow.mapSize.set(1024, 1024);
  lampCone.shadow.camera.layers.set(3);
  Object.assign(lampCone.shadow.camera, { near: 0.6, far: 120 });
  lampCone.shadow.bias = -0.0012; lampCone.shadow.normalBias = 0.06; lampCone.shadow.radius = -1;
  lampCone.position.set(0, -50, 0); lampCone.target.position.set(0, -80, 0); // parked below the table, costs nothing
  scene.add(lampCone, lampCone.target);

  const camera = new THREE.PerspectiveCamera(36, 1, 4, 260);
  const rig = new Rig(camera);
  const post = new Post(renderer, scene, camera, quality);

  const stage = {
    renderer, canvas, scene, camera, rig, sun, fill, lampLight, lampCone, post, quality, coarse, shot, params,
    portrait: innerWidth < innerHeight,
    /** Sheet size the home view frames. */
    frame: { w: 26, d: 20 },
    elapsed: 0, cpuMs: 0,
    /** Set while anything that throws a shadow is moving. */
    moving: true,
    fit() {
      const a = camera.aspect, t = Math.tan(camera.fov * DEG / 2) * 2;
      const fillW = a < 1 ? 0.86 : 0.59, fillH = a < 1 ? 0.60 : 0.64;
      rig.home.dist = Math.max(this.frame.w / fillW / (t * a), this.frame.d * 0.906 / fillH / t);
      rig.home.target.set(0, 1, a < 1 ? -4.2 : -1.7);
    },
  };
  const setCanvas = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); post.setSize(); };
  stage.pace = new Pace({ start: ratio, floor: floorRatio(ratio), apply: (r) => { ratio = r; setCanvas(); } });
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    stage.portrait = camera.aspect < 1;
    // a phone's address bar sliding away is not a new screen: keep the verdict unless the full ratio really changed
    if (Math.abs(fullRatio() - stage.pace.start) > 0.02) { stage.pace.restart(fullRatio(), floorRatio(fullRatio())); ratio = stage.pace.now; }
    setCanvas();
    stage.fit();
    stage.onResize?.();
  }
  addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- pointer
  const ndc = new THREE.Vector2(), caster = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1), onTable = new THREE.Vector3();
  const tableAt = (x, y) => { const r = canvas.getBoundingClientRect(); caster.setFromCamera(ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera); return caster.ray.intersectPlane(plane, onTable); };
  /** Left button / one finger is the tool; right button / two fingers look around; wheel and pinch zoom. */
  stage.pointer = ({ onDown, onMove, onUp, onHover }) => {
    let tool = null, look = null;
    const touches = new Map();
    const pinch = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, l: Math.hypot(a.x - b.x, a.y - b.y) }; };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) { if (tool != null) { tool = null; onUp?.(e); } look = pinch(); return; }
        if (touches.size > 2) return;
      } else if (e.button !== 0) { look = { x: e.clientX, y: e.clientY, l: 0 }; capture(e); return; }
      tool = e.pointerId; capture(e); onDown?.(e);
    });
    const capture = (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } };
    canvas.addEventListener('pointermove', (e) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (look) {
        const n = e.pointerType === 'touch' ? (touches.size >= 2 ? pinch() : null) : { x: e.clientX, y: e.clientY, l: 0 };
        if (!n) return;
        rig.nudge(-(n.x - look.x) * 0.0042, (n.y - look.y) * 0.0036);
        if (n.l && look.l) rig.zoom(look.l / n.l, tableAt(n.x, n.y));
        look = n; return;
      }
      if (tool === e.pointerId) { for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) onMove?.(c); } else if (tool == null) onHover?.(e);
    });
    const end = (e) => {
      touches.delete(e.pointerId);
      if (look && (e.pointerType !== 'touch' || touches.size === 0)) look = null;
      if (tool === e.pointerId) { tool = null; onUp?.(e); }
    };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), tableAt(e.clientX, e.clientY)); }, { passive: false });
  };

  // ---------------------------------------------------------------- loop: fixed-step logic, free-running draw
  const STEP = 1 / 120;
  const updates = [], draws = [];
  stage.onUpdate = (f) => updates.push(f);
  stage.onDraw = (f) => draws.push(f);
  const step = () => { stage.elapsed += STEP; for (const f of updates) f(STEP, stage.elapsed); };
  /** Run the game logic for `sec` without drawing. */
  stage.advance = (sec) => { for (let n = Math.round(sec / STEP); n > 0; n--) step(); rig.update(0.5); };
  let acc = 0;
  const vp = new THREE.Vector3();
  stage.draw = (dt = 0) => {
    rig.update(dt);
    for (const f of draws) f(dt, stage.elapsed);
    scene.updateMatrixWorld();
    optics.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    optics.tBg.value = post.rtBg.texture; optics.tBlur.value = post.rtBlurA.texture;
    const h = renderer.getDrawingBufferSize(ndcSize).y;
    renderer.info.reset();
    if (stage.moving || still < 3) renderer.shadowMap.needsUpdate = true;
    still = stage.moving ? 0 : still + 1;
    post.render(h / (2 * Math.tan(camera.fov * DEG / 2) * vp.copy(camera.position).sub(rig.pose.target).length()));
  };
  const ndcSize = new THREE.Vector2();
  let still = 0;
  const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  stage.software = /swiftshader|llvmpipe|software/i.test(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '');
  // Screenshot robots run at a few frames a second and want the sharp picture; everybody else gets paced. ?pace forces it.
  const paced = params.has('pace') || (!shot && !navigator.webdriver);
  let last = null;
  stage.onFrame = (t) => {
    // the first frame has no predecessor, and browsers have been seen handing out the same or an earlier time twice
    const gap = last == null ? 0 : Math.max(0, (t - last) / 1000), dt = Math.min(gap, 0.1);
    last = t;
    if (paced) stage.pace.tick(gap);
    const c0 = performance.now();
    acc += dt;
    while (acc >= STEP) { step(); acc -= STEP; }
    stage.cpuMs = lerp(stage.cpuMs, performance.now() - c0, 0.1);
    stage.draw(dt);
  };
  stage.start = () => renderer.setAnimationLoop(stage.onFrame);
  /**
   * Compile what `root` will need, shown or not. The frame is drawn into an off-screen target, which takes different
   * shader variants (no tone map, linear output) from the screen, so that target has to be bound while compiling.
   */
  stage.precompile = (root) => {
    const mask = camera.layers.mask, rt = renderer.getRenderTarget();
    camera.layers.enableAll(); renderer.setRenderTarget(post.rtScene);
    renderer.compile(root, camera, scene);
    renderer.setRenderTarget(rt); camera.layers.mask = mask;
  };
  return stage;
}
