// Renderer, overhead camera, soft daylight from the upper left, pointer input.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Post } from './post.js';

export const LIGHT_DIR = new THREE.Vector3(-0.62, 0.98, -0.56).normalize(); // toward the light

export function createStage() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = ['low', 'mid', 'high'].includes(params.get('q')) ? params.get('q') : coarse ? 'mid' : 'high';
  const shot = params.has('shot');
  if (shot) document.body.classList.add('shot');

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: shot });
  renderer.setPixelRatio(Math.min(devicePixelRatio, { low: 1, mid: 2, high: 2 }[quality]));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const canvas = renderer.domElement;
  document.body.appendChild(canvas);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9a688);
  const camera = new THREE.PerspectiveCamera(24, 1, 5, 260);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.minPolarAngle = 0.02;
  controls.maxPolarAngle = 0.72; // never low enough to look at the cloth edge-on
  controls.minAzimuthAngle = -0.6;
  controls.maxAzimuthAngle = 0.6;
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };

  scene.environmentIntensity = 0.2;
  scene.add(new THREE.HemisphereLight(0xf2f4f8, 0xd2c6b2, 1.12));
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.62);
  sun.position.copy(LIGHT_DIR).multiplyScalar(60);
  sun.castShadow = true;
  const sm = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.radius = 4.5;
  sun.shadow.intensity = 0.64;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 10, far: 110 });
  scene.add(sun, sun.target);

  const post = new Post(renderer, scene, camera, quality);

  // ---------------------------------------------------------------- camera
  // The player's own orbit and zoom live in OrbitControls; the rig adds small moves on top.
  const TILT = 0.30; // radians off vertical
  const still = { x: 0, z: 0, zoom: 1, px: 0, pz: 0, pzoom: 1, vx: 0, vz: 0, vq: 0 };
  const rig = { ...still };
  const portrait = () => camera.aspect < 0.85;
  // On a tall screen a whole cell side to side would be a thin ribbon. There the view comes close
  // enough for the cloth to fill about half the height, and slides along with the iron; for the
  // finished picture it backs off until the frame around it just fits.
  const tallWidth = () => THREE.MathUtils.clamp(22 * camera.aspect, 10.6, 19.6);
  const REVEAL = 17.7, END = 10.6; // width of the finished view; how far past the middle a slide may look
  function homeDistance() {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const wide = portrait() ? tallWidth() : 26.6; // strip width that must stay in view
    const tall = 14.6;
    return portrait() ? wide / 2 / (half * camera.aspect) : Math.max(wide / 2 / (half * camera.aspect), tall / 2 / half);
  }
  function limitZoom(d) {
    controls.minDistance = d * (portrait() ? 0.6 : 0.42);
    controls.maxDistance = d * (portrait() ? Math.max(1.14, (REVEAL / tallWidth()) * 1.05) : 1.4);
  }
  /** Where the view should sit while the iron is at x. */
  const follow = (x) => (portrait() ? Math.max(0, END - (tallWidth() / 2) * closeness()) * THREE.MathUtils.clamp(x / 9.15, -1, 1) : x * 0.045);
  /** How far the view backs off for the finished picture. */
  const reveal = () => (portrait() ? Math.max(1.07, REVEAL / tallWidth()) : 1.07);
  function resetCamera() {
    const { x, zoom } = rig;
    Object.assign(rig, still);
    const d = homeDistance();
    limitZoom(d);
    controls.target.set(0, 0, 0.1);
    camera.position.set(0, Math.cos(TILT) * d, Math.sin(TILT) * d + 0.1);
    if (portrait()) { // start out where the iron is instead of sliding there
      Object.assign(rig, { x, px: x, zoom, pzoom: zoom });
      controls.target.x = x;
      camera.position.set(x, Math.cos(TILT) * d * zoom, Math.sin(TILT) * d * zoom + 0.1);
    }
    controls.update();
  }
  /** How close the player has zoomed in compared with the usual view (1 = not at all). */
  const closeness = () => camera.position.distanceTo(controls.target) / (homeDistance() * rig.pzoom);

  /** Critically damped springs: every move starts and ends softly. */
  function applyRig(dt) {
    const W = portrait() && rig.zoom < 1.05 ? 6.5 : 3.6; // keeps up with the iron on a tall screen
    const ease = (p, v, to) => { const a = (to - p) * W * W - 2 * W * v; return a; };
    rig.vx += ease(rig.px, rig.vx, rig.x) * dt; rig.vz += ease(rig.pz, rig.vz, rig.z) * dt; rig.vq += ease(rig.pzoom, rig.vq, rig.zoom) * dt;
    const dx = rig.vx * dt, dz = rig.vz * dt, q = (rig.pzoom + rig.vq * dt) / rig.pzoom;
    controls.target.x += dx; controls.target.z += dz;
    camera.position.x += dx; camera.position.z += dz;
    if (Math.abs(q - 1) > 1e-7) camera.position.sub(controls.target).multiplyScalar(q).add(controls.target);
    rig.px += dx; rig.pz += dz; rig.pzoom *= q;
  }

  let fitted = 0; // distance the view was last fitted to
  let tall = false;
  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.setSize();
    const d = homeDistance();
    const turned = fitted && tall !== portrait(); // a phone laid on its side or stood up again
    tall = portrait();
    document.body.classList.toggle('tall', tall);
    if (!fitted || turned) resetCamera();
    else { // keep the player's own angle and zoom, just refit the width
      limitZoom(d);
      camera.position.sub(controls.target).multiplyScalar(d / fitted).add(controls.target);
    }
    fitted = d;
  }
  addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- pointer
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  function ground(cx, cy) {
    const b = canvas.getBoundingClientRect();
    ndc.set(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit);
  }
  function pointer({ onDown, onMove, onUp }) {
    let active = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (active != null) { // a second finger hands the gesture to the camera
        if (e.pointerType === 'touch') { active = null; onUp(e); }
        return;
      }
      active = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      onDown(e);
    }, { capture: true });
    canvas.addEventListener('pointermove', (e) => { if (active === e.pointerId) onMove(e); });
    const end = (e) => { if (active === e.pointerId) { active = null; onUp(e); } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    addEventListener('blur', () => { if (active != null) { active = null; onUp(null); } });
  }

  /** Left and right edge of what the screen shows of the cloth, and the screen height of a point on it. */
  function seen() {
    const b = canvas.getBoundingClientRect(), y = b.top + b.height / 2;
    const l = ground(b.left, y)?.x ?? -9, r = ground(b.right, y)?.x ?? 9;
    return [l, r];
  }
  const spot = new THREE.Vector3();
  const screenY = (x, z) => { spot.set(x, 0, z).project(camera); return (0.5 - spot.y / 2) * canvas.clientHeight; };
  const unitPx = () => innerWidth / tallWidth(); // pixels per world unit on a tall screen

  const at = new THREE.Vector3();
  const at2 = new THREE.Vector2();
  return {
    renderer, canvas, scene, camera, controls, sun, post, quality, coarse, shot, params, rig,
    resetCamera, applyRig, closeness, follow, reveal, seen, screenY, unitPx, ground, pointer, portrait,
    /** focus: world point kept sharp; blur 0..1 */
    render(focus, blur) {
      at.copy(focus).project(camera);
      at2.set(THREE.MathUtils.clamp(at.x * 0.5 + 0.5, 0.15, 0.85), THREE.MathUtils.clamp(at.y * 0.5 + 0.5, 0.2, 0.8));
      post.render(at2, blur);
    },
  };
}
