import * as THREE from 'three';
import { P } from './palette.js';
import { shared } from './fx/light.js';
import { Post } from './fx/post.js';
import { PlanarReflector, NO_REFLECT } from './fx/reflect.js';
import { Rig } from './camera.js';
import { Sfx } from './sfx.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { EVENTS } from './events/index.js';
import { ROOMS } from './rooms/layouts.js';
import { Rand } from './rand.js';
import { TIER, coarse } from './quality.js';
import { Pace } from './pace.js';

const params = new URLSearchParams(location.search);
const shot = params.has('shot');
if (shot) document.body.classList.add('shot');

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: shot });
renderer.setPixelRatio(Math.min(devicePixelRatio, TIER.dpr));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass does the tone curve and sRGB itself
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color(P.bg).multiplyScalar(0.55);
const camera = new THREE.PerspectiveCamera(34, 1, 1, 400);
camera.layers.enable(NO_REFLECT);
const rig = new Rig(camera);

const post = new Post(renderer, scene, camera, TIER);
const floorMirror = new PlanarReflector(scene, camera, { scale: TIER.floor });
// the standing mirror in the hallway: only rendered while that room is around
const wallMirror = new PlanarReflector(scene, camera, { scale: TIER.wall, blur: false, clip: true });
wallMirror.enabled = false;
post.reflectors.push(floorMirror, wallMirror);

const sfx = new Sfx();
const ui = new UI({
  title: '扫地机器人', subtitle: '夜游',
  buttons: [
    { key: 'over', label: '俯瞰', toggle: true, on: false, onClick: (on) => { rig.overGoal = on ? 1 : 0; } },
    { key: 'sound', label: '声音', toggle: true, on: true, onClick: (on) => { sfx.unlock(); sfx.setEnabled(on); } },
    { key: 'reset', label: '重来', onClick: () => reset() },
  ],
});
if (matchMedia('(prefers-reduced-motion: reduce)').matches) rig.push = () => {};
const game = new Game({ scene, rig, sfx, ui, refl: floorMirror.uniforms, mirror: wallMirror, touch: coarse });
// what stands behind the wall cannot be in the mirror on it; and in the dark room next door only the
// beans glow enough to show on the floor, so the lighter tiers leave out the rest until its door opens
const guestsOf = (room) => (room?.guests ?? []).map((b) => b.object);
wallMirror.skip = () => [game.next?.group, ...guestsOf(game.next)];
if (!TIER.farMirror) floorMirror.skip = () => {
  const n = game.next;
  return !n || game.current.openK > 0 || game.leaving ? [] : [...n.group.children.filter((o) => o !== n.beans.mesh), ...guestsOf(n)];
};

function reset() {
  game.setAuto(false);
  release();
  ui.setButton('over', false);
  game.start(1);
}

// ------------------------------------------------------------------ size
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  shared.uRes.value.copy(s);
  post.setSize(s.x, s.y);
  for (const r of post.reflectors) r.setSize(s.x, s.y);
}
addEventListener('resize', resize);
resize();
rig.reset(game.robot, game.bounds());

// ------------------------------------------------------------------ input
// Mouse: the robot heads for the point under the pointer. Touch: a stick that appears under the
// finger wherever it lands, so the hand can stay low and never covers the beans ahead. A finger
// that just rests on a spot sends the robot there.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const STICK = 48;
let held = null; // { id, touch, x, y, x0, y0, t }
const pinch = new Map();
let pinched = null;

function groundAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(plane, hit);
}

function release() { held = null; game.input.ground = null; if (!keys.size) game.input.dir = null; ui.stick(null); }

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (e.pointerType === 'touch') {
    pinch.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.size >= 2) { release(); pinched = null; return; }
  }
  if (e.pointerType === 'mouse' && e.button === 2) { pinched = { rot: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); return; }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  game.setAuto(false);
  held = { id: e.pointerId, touch: e.pointerType === 'touch', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  if (held.touch) ui.stick(held.x0, held.y0);
  game.input.ground = () => {
    if (!held || (held.touch && (held.moved || performance.now() - held.t < 260))) return null;
    return groundAt(held.x, held.touch ? held.y - 70 : held.y);
  };
});
canvas.addEventListener('pointermove', (e) => {
  if (pinch.has(e.pointerId)) pinch.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch.size >= 2) {
    const [a, b] = [...pinch.values()];
    const now = { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) };
    if (pinched?.d) { rig.rotate((now.cx - pinched.cx) * 0.006, (now.cy - pinched.cy) * 0.004); rig.zoomBy(pinched.d / Math.max(20, now.d)); }
    pinched = now;
    return;
  }
  if (pinched?.rot === e.pointerId) { rig.rotate((e.clientX - pinched.x) * 0.005, (e.clientY - pinched.y) * 0.004); pinched.x = e.clientX; pinched.y = e.clientY; return; }
  if (!held || held.id !== e.pointerId) return;
  held.x = e.clientX; held.y = e.clientY;
  if (held.touch) {
    let dx = held.x - held.x0, dy = held.y - held.y0;
    const L = Math.hypot(dx, dy);
    if (L > 7) held.moved = true;
    if (!held.moved) return;
    if (L > STICK) { // the base follows a finger that wanders off
      held.x0 += dx * (1 - STICK / L); held.y0 += dy * (1 - STICK / L);
      dx *= STICK / L; dy *= STICK / L;
    }
    game.input.dir = [dx / STICK, dy / STICK];
    ui.stick(held.x0, held.y0, dx, dy);
  }
});
const up = (e) => {
  pinch.delete(e.pointerId);
  if (pinch.size < 2 && pinched?.d) pinched = null;
  if (pinched?.rot === e.pointerId) pinched = null;
  if (held?.id === e.pointerId) release();
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoomBy(Math.exp(e.deltaY * 0.0011)); }, { passive: false });

const keys = new Set();
const DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
function readKeys() {
  let x = 0, y = 0;
  for (const k of keys) if (DIR[k]) { x += DIR[k][0]; y += DIR[k][1]; }
  const L = Math.hypot(x, y);
  game.input.dir = L ? [x / L, y / L] : null;
  game.input.forward = keys.has('Space');
}
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
  if (DIR[e.code] || e.code === 'Space') { sfx.unlock(); game.setAuto(false); keys.add(e.code); readKeys(); e.preventDefault(); }
  if (e.code === 'KeyV') ui.btn.over.click();
  if (e.code === 'KeyR') reset();
});
addEventListener('keyup', (e) => { if (keys.delete(e.code)) readKeys(); });
document.addEventListener('visibilitychange', () => sfx.sleep(document.hidden));
addEventListener('blur', () => { keys.clear(); readKeys(); release(); });

// ------------------------------------------------------------------ loop: logic in small fixed-ish steps, then draw
const STEP = 1 / 60;
const timer = new THREE.Timer();
let paused = false;
function simulate(dt) {
  const n = Math.max(1, Math.round(dt / STEP));
  for (let i = 0; i < n; i++) game.update(dt / n);
}
function draw() {
  renderer.info.reset();
  game.upload();
  post.render();
  stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles;
}
const fullRatio = renderer.getPixelRatio();
// a phone never goes below one pixel per CSS pixel, an ordinary desktop screen may go to three quarters
const pace = new Pace({ start: fullRatio, floor: fullRatio > 1.2 ? 1 : fullRatio * 0.75, apply: (r) => { renderer.setPixelRatio(r); resize(); } });
pace.off = shot; // pictures are always sharp
const stats = { calls: 0, triangles: 0, logicMs: 0 };
renderer.setAnimationLoop((time) => {
  timer.update(time);
  pace.tick(timer.getDelta());
  if (!paused) {
    const t0 = performance.now();
    simulate(clampStep(timer.getDelta()));
    stats.logicMs += (performance.now() - t0 - stats.logicMs) * 0.05;
  }
  draw();
});

// Shaders for later rooms are compiled during the first seconds, one room type at a time, so no
// door ever opens onto a stutter.
const warm = [3, 5, 6, 7, 2];
const warmTarget = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, samples: TIER.samples });
const warmCam = new THREE.PerspectiveCamera(90, 1, 1, 200);
warmCam.layers.enable(NO_REFLECT);
async function warmUp() {
  for (const i of warm) {
    await game.rehearse(i, async (objects, x, z) => {
      // in the background where the driver can do that
      if (renderer.extensions.has('KHR_parallel_shader_compile')) for (const o of objects) await renderer.compileAsync(o, warmCam, scene);
      warmCam.position.set(x, 24, z); warmCam.lookAt(x, 0, z - 0.1);
      renderer.setRenderTarget(warmTarget);
      renderer.render(scene, warmCam);
      renderer.setRenderTarget(null);
    });
    await new Promise((r) => setTimeout(r, 120));
  }
  warmTarget.dispose();
}
setTimeout(warmUp, 500);

// ------------------------------------------------------------------ debug hooks
window.__game = {
  game, rig, renderer, sfx, post, pace,
  /** Fast-forward the logic without drawing, in fixed 1/60 s steps. */
  advance(seconds) {
    const n = Math.round(seconds / STEP), t0 = performance.now();
    const on = sfx.enabled; sfx.enabled = false;
    for (let i = 0; i < n; i++) game.update(STEP);
    sfx.enabled = on;
    return { steps: n, msPerStep: +((performance.now() - t0) / Math.max(1, n)).toFixed(4) };
  },
  /** k < 1: progress in room 1. k >= 1: room floor(k), cleaned to its fraction. Driven by the autopilot. */
  demo(k = 0.5) {
    const room = k < 1 ? 1 : Math.floor(k), goal = k < 1 ? k : k - room;
    return this.goto(room, { progress: goal });
  },
  goto(index, { progress = 0, event, type } = {}) {
    game.start(index, { event, type });
    if (progress > 0) { game.setAuto(true); let n = 0; while (game.current.index === index && game.current.progress < progress && n++ < 240) this.advance(0.5); game.setAuto(false); }
    return this.state();
  },
  auto(on = true) { game.setAuto(on); },
  /** Hold a direction (x right, y down, as on screen) until hold(null). */
  hold(dir) { game.input.dir = dir; },
  trigger() { game.current.story?.trigger?.(game); return this.state(); },
  overview(on = true) { ui.setButton('over', on); rig.overGoal = on ? 1 : 0; },
  reset,
  pause(on = true) { paused = on; },
  state: () => game.state(),
  stats() {
    const m = renderer.info.memory, c = game.current;
    return {
      geometries: m.geometries, textures: m.textures, programs: renderer.info.programs.length, calls: stats.calls, triangles: stats.triangles,
      instances: { beans: c.beans.count, beansNext: game.next?.beans.count ?? 0, active: c.beans.active, sparks: game.sparks.live },
      rooms: [game.leaving, game.current, game.next].filter(Boolean).length, objects: countObjects(), logicMsPerFrame: +stats.logicMs.toFixed(3),
      slots: game.slots.length, beanCapacity: c.beans.slotOf.length,
    };
  },
};
if (params.has('dev')) Object.assign(window, { __events: EVENTS, __rooms: ROOMS, __Rand: Rand });
// the first frame's timestamp can be older than the timer's own start: never step backwards
function clampStep(dt) { return Math.min(Math.max(dt, 0), 1 / 15); }
function countObjects() { let n = 0; scene.traverse(() => { n++; }); return n; }
