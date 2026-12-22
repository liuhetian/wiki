import * as THREE from 'three';

/**
 * Pointer and keyboard. Left button / first finger drives: press anywhere to go, and the further
 * up the road you pull, the faster it goes. Right button / two fingers orbit, wheel / pinch zooms.
 * A quick tap that goes nowhere is reported to onTap (say hello to somebody in the line).
 */
export function createInput({ canvas, camera, rig, onFirst, onTap, reach }) {
  const state = { key: false, button: false, drag: false, pull: 0, hook: false };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const touches = new Map();
  let driver = null, orbiting = null, pinch = null, tap = null;

  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    state.pull = reach(ray.ray);
  };
  const stop = () => { driver = null; state.drag = false; state.pull = 0; canvas.style.cursor = 'grab'; };
  canvas.style.cursor = 'grab'; // says: take hold here
  const spread = () => {
    const [a, b] = [...touches.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  canvas.addEventListener('pointerdown', (e) => {
    onFirst();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size >= 2) { stop(); pinch = spread(); return; } // second finger: camera
    }
    // right button, or a spare finger while the thumb is on the drive button: look around
    if ((e.pointerType === 'mouse' && e.button !== 0) || (e.pointerType === 'touch' && state.button)) { orbiting = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    driver = e.pointerId;
    tap = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    state.drag = true;
    canvas.style.cursor = 'grabbing';
    aim(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (t) { t.x = e.clientX; t.y = e.clientY; }
    if (pinch && touches.size >= 2) {
      const s = spread();
      rig.zoom(pinch.d / Math.max(20, s.d));
      rig.orbit((s.x - pinch.x) * 0.007, (s.y - pinch.y) * 0.005);
      pinch = s;
      return;
    }
    if (orbiting?.id === e.pointerId) {
      rig.orbit((e.clientX - orbiting.x) * 0.0055, (e.clientY - orbiting.y) * 0.004);
      orbiting.x = e.clientX; orbiting.y = e.clientY;
      return;
    }
    if (driver === e.pointerId) aim(e);
  });
  const end = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (orbiting?.id === e.pointerId) orbiting = null;
    if (driver === e.pointerId) {
      if (tap && e.type === 'pointerup' && e.timeStamp - tap.t < 260 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) { aim(e); onTap(ray.ray); }
      stop();
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });

  const KEYS = ['Space', 'ArrowUp', 'KeyW'];
  addEventListener('keydown', (e) => { if (KEYS.includes(e.code)) { e.preventDefault(); if (!e.repeat) onFirst(); state.key = true; } });
  addEventListener('keyup', (e) => { if (KEYS.includes(e.code)) state.key = false; });
  addEventListener('blur', () => { state.key = false; state.button = false; touches.clear(); pinch = orbiting = null; stop(); });

  return {
    state,
    /** 0 = not driving, else the throttle: 1 is a normal cruise. */
    throttle() {
      if (state.key || state.button || state.hook) return 1;
      if (state.drag) return 0.75 + 0.5 * state.pull;
      return 0;
    },
    release() { state.key = state.button = state.hook = false; stop(); },
  };
}
