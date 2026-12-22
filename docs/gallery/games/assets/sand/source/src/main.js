import * as THREE from 'three';
import { Game } from './game.js';
import { installDebug } from './debug.js';

const game = new Game();
installDebug(game);

const timer = new THREE.Timer();
game.studio.renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = timer.getDelta();
  game.studio.pace(dt * 1000);
  game.frame(Math.min(dt, 1 / 20));
});
