import * as THREE from 'three';
import { createStage } from './core/stage.js';
import { CameraRig, VIEWS } from './core/camera.js';
import { createInput } from './core/input.js';
import { UI } from './core/ui.js';
import { Sfx } from './core/sfx.js';
import { Sky } from './fx/sky.js';
import { Snowfall } from './fx/snowfx.js';
import { Game } from './game.js';
import { clamp, lerp } from './core/util.js';
import { setMaxLamps } from './core/materials.js';

const stage = createStage();
setMaxLamps({ high: 20, mid: 10, low: 8 }[stage.quality]);
const { scene, camera, renderer, canvas } = stage;
const sky = new Sky(scene);
const sfx = new Sfx();
const snowfall = new Snowfall(scene, { high: 3200, mid: 1900, low: 900 }[stage.quality]);
const rig = new CameraRig(camera);

let overview = false;
let lookedBack = false;
const setOverview = (on) => { overview = on; lookedBack ||= on; rig.setOverview(on); ui.setOverview(on); };
const ui = new UI({
  touch: stage.coarse,
  onOverview: () => setOverview(!overview),
  onSound: (on) => { sfx.unlock(); sfx.setEnabled(on); },
  onReset: () => reset(),
  onHold: (v) => { sfx.unlock(); input.state.button = v; },
});
const game = new Game({ scene, sfx, ui, quality: stage.quality, seed: Number(stage.params.get('seed')) || 7 });
game.camera = camera;
game.onKick = (p) => rig.knock(p);

// How far up the road a pointer reaches past the blade, 0..1: pull further to go faster.
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const input = createInput({
  canvas, camera, rig,
  onFirst: () => sfx.unlock(),
  onTap: (ray) => game.greetAt(ray),
  reach(ray) {
    const { path } = game.world, s = game.plow.s;
    ground.constant = -path.height(s);
    if (!ray.intersectPlane(ground, hit)) return 1; // pointing at the sky
    return clamp((path.project(hit.x, hit.z, s - 10, s + 40) - s - 1) / 22);
  },
});
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyR') reset();
  if (e.code === 'KeyV') setOverview(!overview);
});

// a hidden tab stops the frame loop; without this the engine would drone on
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { input.release(); sfx.ctx?.suspend(); } else sfx.ctx?.resume();
});

function reset() {
  input.release();
  overview = false;
  rig.reset();
  game.reset();
}

/** One simulation step: game, then camera. No rendering. */
function update(dt) {
  game.update(dt, input.throttle());
  rig.update(dt, { world: game.world, s: game.plow.s, v: game.plow.v, dig: game.digFocus, line: game.convoy.length, strain: game.strain, guest: game.convoy.parting?.ch.object.position });
}

const shadowAt = new THREE.Vector3();
function render() {
  game.world.flush();
  const h = renderer.domElement.height;
  const k = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  game.powder.flush(k);
  game.halos.flush(k, rig.o);
  snowfall.update(shadowAt.copy(camera.position).lerp(rig.focus, 0.55), h, camera.fov);
  sky.update(camera);
  const o = rig.o;
  scene.fog.near = lerp(48, 90, o);
  scene.fog.far = lerp(205, 330, o);
  stage.aimMoon(rig.focus, lerp(42, 96, o));
  stage.render();
  ui.meter(`已铲 ${game.metres} 米 · 点亮 ${game.world.lit} 户`);
  ui.hint(hintText());
}

/** The game says what to do; the view button gets a word in once there is something to look back at. */
function hintText() {
  if (game.phase === 'cruise' && game.hintHold <= 0) {
    if (overview && rig.o > 0.5) return ui.touch ? '这是你铲出来的路' : '这是你铲出来的路 · 点「回到车旁」继续';
    if (!lookedBack && game.rescued > 0 && game.phaseT > 5) return '点「俯瞰」，回头看看铲过的路';
  }
  return game.hint;
}

const timer = new THREE.Timer();
let shown = false;
let paused = false; // debug: freeze the moment for a screenshot
renderer.setAnimationLoop((now) => {
  timer.update(now);
  // the first delta can be zero or negative (timer origin vs. frame time)
  const dt = clamp(timer.getDelta(), 0, 0.25);
  // slow frames are split, so the truck keeps its speed and the springs stay stable
  const n = Math.ceil(dt / (1 / 30));
  if (!paused) for (let i = 0; i < n; i++) update(dt / n);
  render();
  stage.adapt(timer.getDelta());
  if (!shown) { shown = true; canvas.classList.add('ready'); } // first frame is compiled: fade in
});

// ------------------------------------------------------------------ debug hooks
const STEP = 1 / 60;
function advance(seconds) {
  sfx.mute = true;
  for (let i = Math.round(seconds / STEP); i > 0; i--) update(STEP);
  sfx.mute = false;
}
window.__game = {
  advance,
  reset,
  /** Pretend the drive key is held (also during advance). */
  hold(on = true) { input.state.hook = !!on; },
  /**
   * demo(k): drive to story point k by really playing. 0 = start, 1 = first character dug out and
   * in line, 2.5 = second one in line and halfway to the third mound.
   */
  demo(k = 1) {
    if (k * 1 < game.rescued) reset();
    const was = input.state.hook;
    input.state.hook = true;
    const n = Math.floor(k + 1e-6), part = k - n;
    let guard = 0;
    while ((game.rescued < n || (n > 0 && game.phase === 'rescued')) && guard++ < 60 * 60 * 30) advance(STEP);
    if (part > 0) {
      const a = game.plow.s, b = game.mounds[0].contactS;
      while (game.plow.s < lerp(a, b, part) - 0.3 && guard++ < 60 * 60 * 30) advance(STEP);
    }
    input.state.hook = was;
    return this.state();
  },
  overview(on = true) { setOverview(on); },
  /** Freeze real time; advance() still works. */
  pause(on = true) { paused = !!on; },
  state: () => ({
    phase: game.phase, hint: game.hint, metres: game.metres, lit: game.world.lit, s: game.plow.s, speed: game.plow.v,
    fill: game.plow.pile.fill, dumps: game.dumps, rescued: game.rescued, dig: game.mounds[0]?.progress ?? 0,
    nextMound: game.mounds[0] ? game.mounds[0].contactS - game.plow.s : null,
    line: game.convoy.members.map((m) => ({ kind: m.ch.kind, state: m.state, behind: +(game.plow.s - m.s).toFixed(2), d: +m.d.toFixed(2) })),
    leaving: game.convoy.leavers.map((m) => ({ kind: m.ch.kind, state: m.state })), time: +game.time.toFixed(2), overview,
  }),
  stats() {
    const i = renderer.info;
    return {
      geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length,
      calls: i.render.calls, triangles: i.render.triangles, instances: game.lumps.live, ...game.world.counts(),
      sceneObjects: (() => { let n = 0; scene.traverse(() => n++); return n; })(), tasks: game.tasks.list.length,
    };
  },
  game, stage, rig, input, sfx, VIEWS,
};
