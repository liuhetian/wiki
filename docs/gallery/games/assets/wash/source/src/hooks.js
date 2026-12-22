import { VIEWS } from './core/rig.js';

/** Debug hooks used by the screenshot scripts and the acceptance run. Nothing in the game depends on them. */
export function installHooks(game) {
  const H = 1 / 60;
  const advance = (sec) => { const n = Math.round(sec / H); for (let i = 0; i < n; i++) game.step(H); };
  const state = () => ({
    phase: game.phase, region: game.region, done: game.doneCount, coverage: +game.cov.toFixed(4), nozzle: game.nz.key, round: game.round, palette: game.palette,
    time: +game.now.toFixed(2), pressed: game.pressed, props: Object.fromEntries(game.props.items.map((i) => [i.name, i.dirt.clean])), runoff: game.run.active, drops: game.drops.live,
    hit: { kind: game.hit.kind, item: game.hit.item?.name ?? null, p: game.hit.p.toArray().map((v) => +v.toFixed(2)) },
  });

  /** Sweep the spray over the screen in rows like a player would. rows top→bottom in ndc. */
  function scrub({ x0 = -1, x1 = 1, y0 = -0.9, y1 = 0.6, rows = 9, speed = 1.1, until = 1, maxT = 60, onRow } = {}) {
    let t = 0; game.ptr.set(x0, y1); game.press(true); advance(0.1);
    for (let r = 0; r < rows; r++) {
      const y = y1 + ((y0 - y1) * r) / Math.max(1, rows - 1), dir = r % 2 ? -1 : 1, a = dir > 0 ? x0 : x1, b = dir > 0 ? x1 : x0, n = Math.max(2, Math.ceil(Math.abs(b - a) / speed / H));
      for (let i = 0; i <= n; i++) { game.ptr.set(a + ((b - a) * i) / n, y); game.step(H); t += H; if (game.phase !== 'wash' || game.cov >= until || t > maxT) { game.press(false); return t; } }
      onRow?.(r);
    }
    game.press(false);
    return t;
  }

  /** Jump straight to the start of area r with everything before it finished. */
  function skipTo(r, round = game.round) {
    game.reset(round);
    for (let i = 0; i < r; i++) { game.cov = 1; game.covT = 9; game.step(H); let g = 0; while (game.region === i && game.phase !== 'finale' && g++ < 2400) game.step(H); while (game.phase === 'move' && g++ < 3000) game.step(H); }
  }

  /** demo(k): k 0..1 over the whole game; every third is one area, partly washed with real strokes. */
  function demo(k, round = game.round) {
    k = Math.max(0, Math.min(1, k));
    const r = Math.min(2, Math.floor(k * 3)), f = k * 3 - r;
    skipTo(r, round);
    if (k >= 1) { game.cov = 1; game.covT = 9; let g = 0; while (game.phase !== 'finale' && g++ < 2400) game.step(H); advance(5.5); return state(); }
    if (f > 0) {
      // work down the picture in bands, every band washed three times while the next is still green:
      // whatever the progress, moss, bare mud and glaze are all in view
      const { x0, x1, y0, y1, n } = [{ x0: -1, x1: 1, y0: -0.8, y1: 0.24, n: 11 }, { x0: -0.8, x1: 0.8, y0: -0.75, y1: 0.5, n: 11 }, { x0: -0.95, x1: 0.8, y0: -0.45, y1: 0.46, n: 12 }][r];
      const on = () => game.phase === 'wash' && game.cov < f;
      for (let round = 0; round < 4 && on(); round++) for (let i = 0; i < n + 2 && on(); i++) for (const j of [i, i - 1, i - 2]) {
        if (j < 0 || j >= n || !on()) continue;
        const y = y1 + ((y0 - y1) * j) / (n - 1); scrub({ x0: j % 2 ? x1 : x0, x1: j % 2 ? x0 : x1, y0: y, y1: y, rows: 1, speed: 1.5, until: f });
      }
      game.aim.copy(game.ptr);
    }
    return state();
  }

  window.__game = {
    game, advance, state, demo, skipTo, scrub, views: VIEWS,
    reset: () => { game.reset(); return state(); },
    hold: (on = true) => game.press(on),
    aim: (x, y) => game.ptr.set(x, y),
    nozzle: (k) => game.setNozzle(k),
    pause: (on = true) => { game.paused = on; },
    render: () => game.render(),
    /** Put the camera anywhere and draw once (model close-ups). */
    look: (p, t, fov = 35) => { const c = game.stage.camera; c.position.set(...p); c.lookAt(...t); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); game.gun.root.visible = false; game.render(); },
    stats: () => { const i = game.stage.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, calls: i.render.calls, triangles: i.render.triangles, instances: { drops: game.drops.live, runoff: game.run.active, mist: game.mist.o.filter((o) => o.life > 0).length }, logicMs: +game.frameMs.toFixed(3), warmMs: game.warmMs, actors: Object.fromEntries(game.actors.map((a) => [a.constructor.name, a.count?.() ?? 1])) }; },
    leftovers: (r) => [...game.yard.ground.leftovers(r), ...game.yard.field.leftovers(r), ...game.props.vol.leftovers(r, 150)],
  };
}
