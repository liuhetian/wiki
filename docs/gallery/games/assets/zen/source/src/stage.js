import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SAND, LIGHT } from './config.js';
import { shared } from './ink.js';
import { InkPost } from './post.js';

const RAD = Math.PI / 180;

/**
 * Renderer, long-lens camera, orbit controls and pointer handling.
 * Left drag / one finger rakes; right drag / two fingers orbit; wheel / pinch zooms.
 */
export function createStage() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const q = params.get('q');
  const quality = ['low', 'mid', 'high'].includes(q) ? q : coarse ? 'mid' : 'high';
  const shot = params.has('shot');
  if (shot) document.body.classList.add('shot');

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: shot });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'mid' ? 2 : 1));
  renderer.info.autoReset = false;
  const canvas = renderer.domElement;
  document.body.appendChild(canvas);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(13, 1, 20, 400);
  const post = new InkPost(renderer, scene, camera, quality);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.zoomToCursor = true; // there is no panning: zoom in where you look
  controls.screenSpacePanning = false;
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.minPolarAngle = 5 * RAD;
  controls.maxPolarAngle = 60 * RAD;

  /** Which side the player sits on. Portrait screens look along the garden, like a hanging scroll. */
  const view = { side: 1, portrait: false, az: 0 };

  const corners = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) corners.push(new THREE.Vector3((x * SAND.w) / 2, 0, (z * SAND.d) / 2));
  const v = new THREE.Vector3(), tgt = new THREE.Vector3();

  function place(az, polar, dist, target, cam = camera) {
    cam.position.set(Math.sin(az) * Math.sin(polar), Math.cos(polar), Math.cos(az) * Math.sin(polar)).multiplyScalar(dist).add(target);
    cam.lookAt(target);
    cam.updateMatrixWorld(true);
  }

  /**
   * Camera pose that shows the garden `fx` of the picture wide (or `fy` high, whichever binds) with
   * its middle `drop` below the centre of the picture (fractions of the picture height).
   */
  function frame(polar, fx, fy, drop) {
    const az = view.az;
    let lo = 20, hi = 380, target = tgt.set(0, 0, 0);
    const probe = frame.cam ??= new THREE.PerspectiveCamera();
    probe.copy(camera, false);
    const half = Math.tan((camera.fov / 2) * RAD);
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2;
      const shift = (drop * 2 * half * d) / Math.max(0.25, Math.cos(polar));
      target.set(-Math.sin(az) * shift, 0, -Math.cos(az) * shift);
      place(az, polar, d, target, probe);
      probe.updateProjectionMatrix();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const c of corners) { v.copy(c).project(probe); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      if ((x1 - x0) / 2 > fx || (y1 - y0) / 2 > fy) lo = d; else hi = d;
    }
    return { az, polar, dist: hi, target: target.clone(), shift: target.length() * Math.sign(drop || 1) };
  }

  const poses = {};
  function layoutPoses() {
    view.portrait = camera.aspect < 0.95;
    view.az = view.portrait ? (view.side * Math.PI) / 2 : 0;
    // the light belongs to the picture: from the upper left of whoever is looking
    shared.uLight.value.set(...LIGHT).normalize().applyAxisAngle(v.set(0, 1, 0), view.az);
    const wide = camera.aspect > 1.9;
    poses.home = view.portrait ? frame(36 * RAD, 0.955, 0.60, 0.015) : frame(40 * RAD, 0.735, wide ? 0.66 : 0.62, 0.075);
    poses.top = view.portrait ? frame(0.004, 0.86, 0.72, 0.0) : frame(0.004, 0.70, 0.78, 0.005);
    controls.minDistance = poses.home.dist * 0.2;
    controls.maxDistance = poses.home.dist * 1.35;
    camera.near = poses.home.dist * 0.1; camera.far = poses.home.dist * 2.2; camera.updateProjectionMatrix();
  }

  function setPose(p) {
    controls.target.copy(p.target);
    place(p.az, p.polar, p.dist, p.target);
  }
  function getPose() {
    const off = v.copy(camera.position).sub(controls.target), dist = off.length();
    return { az: Math.atan2(off.x, off.z), polar: Math.acos(Math.min(1, off.y / dist)), dist, target: controls.target.clone() };
  }
  /** Forget the momentum of the last orbit, or it would come back when the controls wake up. */
  function still() { controls.enableDamping = false; controls.update(); controls.enableDamping = true; }
  /** Walk the camera to a pose; the player gets it back on arrival. */
  let glide = null;
  function glideTo(to, seconds) {
    still();
    const from = getPose();
    from.az += Math.PI * 2 * Math.round((to.az - from.az) / (Math.PI * 2)); // the shorter way round
    glide = { from, to, t: 0, seconds };
    controls.enabled = false; stage.moved = false;
  }
  function glideStep(dt) {
    glide.t = Math.min(1, glide.t + dt / glide.seconds);
    const { from: a, to: b, t } = glide, k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    setPose({ az: a.az + (b.az - a.az) * k, polar: a.polar + (b.polar - a.polar) * k, dist: a.dist + (b.dist - a.dist) * k, target: a.target.clone().lerp(b.target, k) });
    if (t >= 1) { glide = null; controls.minPolarAngle = Math.min(5 * RAD, b.polar); controls.enabled = true; }
  }

  function home() {
    glide = null;
    still();
    stage.moved = false;
    controls.minPolarAngle = 5 * RAD;
    setPose(poses.home);
    controls.update();
  }

  /**
   * Seen from afar the garden keeps its place in the picture from every side; close up the view may
   * wander over the sand, and drifts back to the middle on the way out.
   */
  function settle(dt) {
    if (!stage.moved) return;
    const t = controls.target, az = controls.getAzimuthalAngle(), far = controls.getDistance() / poses.home.dist;
    const k = Math.min(1, Math.max(0, (far - 0.55) / 0.4));
    const x = Math.max(-SAND.w / 2, Math.min(SAND.w / 2, t.x)), z = Math.max(-SAND.d / 2, Math.min(SAND.d / 2, t.z));
    // straight down the picture sits in the middle, tilted it leaves room for the hills
    const s = poses.top.shift + (poses.home.shift - poses.top.shift) * Math.min(1, controls.getPolarAngle() / poses.home.polar);
    const ease = k * (1 - Math.exp(-dt * 5));
    v.set(x + (-Math.sin(az) * s - x) * ease - t.x, -t.y, z + (-Math.cos(az) * s - z) * ease - t.z);
    t.add(v); camera.position.add(v);
  }

  function resize() {
    const w = innerWidth, h = innerHeight, was = view.portrait;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.setSize();
    layoutPoses();
    stage.onResize?.(was !== view.portrait);
  }
  addEventListener('resize', resize);
  controls.addEventListener('start', () => { stage.moved = true; });
  canvas.addEventListener('wheel', () => { stage.moved = true; }, { passive: true });

  // ------------------------------------------------------------------ pointer → sand
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  /** Ground point under a client position, or null. `up` lifts it by css pixels (finger → tool). */
  function ground(cx, cy, up = 0) {
    ndc.set((cx / innerWidth) * 2 - 1, -((cy - up) / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit);
  }
  function pointer({ onDown, onMove, onUp, onHover }) {
    let active = null, up = 0;
    const fingers = new Set();
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') fingers.add(e.pointerId);
      stage.onGesture?.();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (fingers.size > 1) { if (active != null) { active = null; onUp(); } return; }
      if (active != null) return;
      // under a finger the head would be invisible: work a little above it, the finger holds the handle
      up = e.pointerType === 'touch' ? 46 : 0;
      const p = ground(e.clientX, e.clientY, up);
      if (!p) return;
      active = e.pointerId;
      onDown(p.x, p.z);
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    }, { capture: true });
    canvas.addEventListener('pointermove', (e) => {
      if (active === e.pointerId) {
        const list = e.getCoalescedEvents?.() ?? [];
        for (const c of list.length ? list : [e]) { const p = ground(c.clientX, c.clientY, up); if (p) onMove(p.x, p.z); }
      } else if (active == null && e.pointerType !== 'touch' && e.buttons === 0) {
        const p = ground(e.clientX, e.clientY); if (p) onHover(p.x, p.z);
      }
    });
    const end = (e) => {
      fingers.delete(e.pointerId);
      if (active !== e.pointerId) return;
      active = null; onUp();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  const stage = {
    renderer, canvas, scene, camera, controls, post, quality, coarse, shot, params, view, poses,
    moved: false, onResize: null, onGesture: null,
    home, glideTo, still, setPose, getPose, pointer, ground, resize,
    setSide(s) { view.side = s; layoutPoses(); },
    update: null, draw: null,
    start() {
      const timer = new THREE.Timer();
      renderer.setAnimationLoop((time) => {
        timer.update(time);
        const real = Math.max(timer.getDelta(), 0), dt = Math.min(real, 0.1); // the first frame may start before the timer did
        shared.uTime.value += dt;
        stage.update(dt);
        stage.render(dt, real);
      });
    },
    render(dt, real = dt) {
      if (glide) glideStep(dt);
      else if (controls.enabled) { controls.update(dt); settle(dt); }
      stage.draw(real);
      post.render();
    },
  };
  return stage;
}
