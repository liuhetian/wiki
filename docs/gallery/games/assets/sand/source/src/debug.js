import { SAND_GAIN } from './hand.js';

const STEP = 1 / 60;

/**
 * window.__game: drive the toy without input events.
 *   demo(k)          jump to progress k of the round (0..1; 1 = the striped block after the finale)
 *   advance(s)       run the logic s seconds without drawing; held input keeps acting
 *   pause(on)        stop the real-time clock, so only advance() moves things
 *   draw(on)         draw(false) keeps the logic in real time but skips rendering (slow software GL)
 *   goto(i)          block i (0..8), ready to cut
 *   dip(k)           finger down, blade wanted at depth k (0 top of the sand .. 1 table)
 *   hold(on)         press / let go (plate: press-and-hold)
 *   cut(n)           n complete cuts, logic only
 *   tool(name) thickness(layers) reset() state() stats()
 */
export function installDebug(g) {
  const run = (s) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) g.tick(STEP); };
  const until = (fn, max = 20) => { let n = max * 60; while (!fn() && n-- > 0) g.tick(STEP); return n > 0; };
  const ready = () => until(() => g.phase === 'play' || g.phase === 'end');
  const dip = (k) => {
    if (!g.hand.down) { g.press(innerWidth / 2, 100); g.hand.mode = 'cut'; g.hand.boost = 1; }
    const top = g.slit ? g.slit.start : g._sandTop(), hover = g._hover();
    g.hand.depth = k <= 0 ? 0 : hover - top + (top * k) / SAND_GAIN + (k >= 1 ? 0.2 : 0);
  };
  const api = {
    game: g,
    advance: run,
    pause(on = true) { g.paused = on; },
    draw(on = true) { g.noDraw = !on; },
    hold(on = true) { if (on) { g.held = true; if (g.isKnife) dip(1.05); } else g.release(); },
    dip, release: () => g.release(),
    tool: (t) => g.setTool(t),
    thickness(n) { g.thick = n; g._aim(); },
    reset: () => g.reset(),
    cut(n = 1, settle = true) {
      for (let i = 0; i < n; i++) {
        if (!ready() || g.phase !== 'play') break;
        if (!g.isKnife) { g.held = true; until(() => g.phase !== 'play', 12); g.release(); continue; }
        until(() => Math.abs(g.kz - g.kzTo) < 0.02 && g.ky > g._hover() - 0.2, 3);
        const c = g.total; dip(1.05);
        until(() => g.total > c, 4); g.release();
      }
      if (settle) run(1.6);
      return g.cuts;
    },
    goto(i) {
      g._wipe(); g.ui.hideToast(); g.index = i;
      g.studio.table.position.y = 0; g.studio.table.rotation.y = 0;
      g.load(i, true); if (i < 8) { run(1.7); } g.studio.target.z = g.studio.dolly; run(0.9);
    },
    demo(k) {
      k = Math.max(0, Math.min(1, k));
      if (k >= 1) {
        api.goto(7); g.body.hide(); g._footprint(); g._phase('sweep'); g.tool = 'knife';
        until(() => g.phase === 'play' && g.index === 8, 30); run(1);
        return;
      }
      const i = Math.floor(k * 8), f = k * 8 - i;
      api.goto(i);
      if (g.isKnife) { const n = Math.round(f * (g.body.length / (2 * 0.21) - 1)); if (n) api.cut(n); } else if (f > 0.02) { g.held = true; run(f * 3.4); }
    },
    state: () => ({
      phase: g.phase, round: g.round, block: g.index + 1, name: g.def.name, tool: g.tool, cuts: g.cuts, total: g.total,
      remaining: +g.body.length.toFixed(3), knife: { y: +g.ky.toFixed(3), z: +g.kz.toFixed(3), layers: g.thick, inSand: !!g.slit },
      slits: g.body.slits.map((s) => ({ z: +s.z.toFixed(2), tip: +s.tip.toFixed(2), open: +s.width.toFixed(3) })),
      press: { y: +g.py.toFixed(3), squash: +g.body.squash.toFixed(3), breaking: g.breaking || false },
      slabs: g.slabs.map((s) => ({ t: +s.time.toFixed(3), angle: +(s.angle * 57.3).toFixed(1), crumble: +(s.progress ?? 0).toFixed(2) })),
      grains: g.grains.alive, moving: g.grains.active.length, pile: +g.pile.volume.toFixed(2), progress: +((g.index + (g.body.gone ? 1 : 1 - g.body.length / Math.max(0.01, g.body.shape.L))) / 9).toFixed(3), over: g.over,
    }),
    stats() {
      const i = g.studio.renderer.info;
      return {
        geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, calls: i.render.calls, triangles: i.render.triangles,
        instances: g.grains.alive, grainCapacity: g.grains.cap, grainsMoving: g.grains.active.length, segmentsInUse: g.body.pool.length - g.body.free.length, slabs: g.slabs.length,
        cpuMs: { last: +g.cpu.last.toFixed(3), avg: +g.cpu.avg.toFixed(3), max: +g.cpu.max.toFixed(3) }, quality: g.studio.quality,
      };
    },
  };
  window.__game = api;
}
