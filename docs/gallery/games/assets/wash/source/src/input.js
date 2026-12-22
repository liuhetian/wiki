const LIFT = 62;   // px the water lands above the fingertip, so the hand does not hide it

/** Mouse, touch and keyboard. Left / one finger sprays; right / two fingers look around; wheel / pinch zooms. */
export function bindInput(game) {
  const cv = game.stage.canvas, pts = new Map();
  let look = null, pinch = null;
  const aim = (e) => {
    const r = cv.getBoundingClientRect(), up = e.pointerType === 'touch' ? LIFT : 0;
    game.touch = up > 0; game.hover = true;
    game.ptr.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)), Math.max(-1, Math.min(1, 1 - ((e.clientY - up - r.top) / r.height) * 2)));
  };
  cv.addEventListener('pointerdown', (e) => {
    game.sfx.unlock(); game.interrupt();
    try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    if (e.pointerType === 'mouse') {
      if (e.button === 0) { aim(e); game.press(true); } else if (e.button === 2) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { aim(e); game.press(true); } else if (pts.size === 2) { game.press(false); pinch = two(); }
  });
  const two = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) + 1 }; };
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      if (look && e.buttons & 2) { game.rig.rotate(e.clientX - look.x, e.clientY - look.y); look.x = e.clientX; look.y = e.clientY; }
      if (!(e.buttons & 2)) aim(e);
      return;
    }
    const p = pts.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1 && !pinch) aim(e);
    else if (pts.size === 2 && pinch) { const n = two(); game.rig.rotate(n.x - pinch.x, n.y - pinch.y); game.rig.dolly(pinch.d / n.d); pinch = n; }
  });
  const up = (e) => {
    if (e.pointerType === 'mouse') { if (e.button === 0 || e.type === 'pointercancel') game.press(false); if (e.button === 2 || e.type === 'pointercancel') look = null; return; }
    pts.delete(e.pointerId);
    if (pts.size === 0) { pinch = null; game.press(false); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); game.interrupt(); game.rig.dolly(Math.exp(e.deltaY * 0.0011)); }, { passive: false });
  cv.addEventListener('pointerleave', () => { game.hover = false; });
  cv.style.cursor = 'crosshair';
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space') { e.preventDefault(); game.sfx.unlock(); game.interrupt(); game.press(true); }
    if (e.code === 'Digit1') game.setNozzle('fan');
    if (e.code === 'Digit2') game.setNozzle('jet');
    if (e.code === 'KeyQ') { game.setNozzle(game.nz.key === 'fan' ? 'jet' : 'fan'); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space') game.press(false); });
  addEventListener('blur', () => { pts.clear(); pinch = look = null; game.press(false); });
  document.addEventListener('visibilitychange', () => { game.press(false); const c = game.sfx.ctx; if (c) document.hidden ? c.suspend() : c.resume(); });
  addEventListener('resize', () => game.rig.refit());
}
