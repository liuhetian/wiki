/**
 * Pointers → game. Left button or first finger plays; right button or two fingers turn the view;
 * wheel or pinch zooms. A second finger landing hands the gesture over to the camera.
 */
export function bindInput(canvas, h) {
  const touches = new Map();
  let play = null; // pointer that is playing
  let turn = null; // mouse pointer that is turning
  let pinch = null;

  const pair = () => {
    const [a, b] = [...touches.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    h.wake();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    if (e.pointerType === 'mouse') {
      if (e.button === 0 && play == null) { play = e.pointerId; h.down(e.clientX, e.clientY, false); } else if (e.button === 2 || e.button === 1) turn = { x: e.clientX, y: e.clientY };
      return;
    }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 1) { play = e.pointerId; h.down(e.clientX, e.clientY, true); } else if (touches.size === 2) {
      if (play != null) { h.cancel(); play = null; }
      pinch = pair();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      if (turn) { h.turn(e.clientX - turn.x, e.clientY - turn.y); turn = { x: e.clientX, y: e.clientY }; }
      if (play === e.pointerId) h.move(e.clientX, e.clientY); else if (!turn) h.hover(e.clientX, e.clientY);
      return;
    }
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2 && pinch) {
      const p = pair();
      h.turn(p.x - pinch.x, p.y - pinch.y);
      if (p.d > 10 && pinch.d > 10) h.zoom(pinch.d / p.d);
      pinch = p;
    } else if (play === e.pointerId) h.move(e.clientX, e.clientY);
  });
  const end = (e) => {
    if (e.pointerType === 'mouse') {
      if (e.type === 'pointercancel' || !(e.buttons & 2)) turn = null;
      if (play === e.pointerId && (e.button === 0 || e.type === 'pointercancel')) { play = null; h.up(e.clientX, e.clientY); }
      return;
    }
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (play === e.pointerId) { play = null; if (e.type === 'pointercancel') h.cancel(); else h.up(e.clientX, e.clientY); }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  addEventListener('blur', () => { if (play != null) { play = null; h.cancel(); } touches.clear(); pinch = turn = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); h.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });
  addEventListener('keydown', (e) => { if (!e.repeat && !e.ctrlKey && !e.metaKey && h.key(e.code)) e.preventDefault(); });
}
