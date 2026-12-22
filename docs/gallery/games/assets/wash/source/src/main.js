import { Game } from './game.js';
import { bindInput } from './input.js';
import { installHooks } from './hooks.js';

const game = new Game();
game.reset(0);
bindInput(game);
installHooks(game);

// let the cover paint, then prepare every shader behind it
requestAnimationFrame(() => requestAnimationFrame(() => {
  const t0 = performance.now();
  game.warm();
  game.warmMs = Math.round(performance.now() - t0);
  game.ui.ready();
  let last = performance.now();
  game.stage.renderer.setAnimationLoop((t) => {
    const dt = Math.min(1 / 20, Math.max(0.001, (t - last) / 1000)); last = t;
    if (game.paused) return;
    const a = performance.now();
    game.step(dt);
    game.frameMs += (performance.now() - a - game.frameMs) * 0.05;
    game.render();
  });
}));
