// Entry: builds the scene, wires input and UI to the game, runs the loop, exposes debug hooks.
import * as THREE from 'three';
import { Cord } from './actors/cord.js';
import { Iron } from './actors/iron.js';
import { Needle } from './actors/needle.js';
import { Steam } from './actors/steam.js';
import { Bot } from './bot.js';
import { Builder } from './core/geo.js';
import { createEnvironment, createMaterials } from './core/materials.js';
import { Mini } from './core/mini.js';
import { Pace } from './core/pace.js';
import { Particles } from './core/particles.js';
import { Sfx } from './core/sfx.js';
import { createStage, LIGHT_DIR } from './core/stage.js';
import { UI } from './core/ui.js';
import { Game } from './game.js';
import { soleSdf } from './world/cell.js';
import { Strip } from './world/strip.js';
import { Table } from './world/table.js';

const stage = createStage();
const { scene, renderer, quality, coarse, rig } = stage;
scene.environment = createEnvironment(renderer);
renderer.info.autoReset = false;

/** One small cross stitch, as a solid. */
function crossGeometry() {
  const b = new Builder();
  for (const a of [0.785, -0.785]) b.add(new THREE.CapsuleGeometry(0.16, 0.95, 2, 6), 0xffffff, { pos: [0, a > 0 ? 0.06 : -0.06, 0], rot: [Math.PI / 2, 0, a], scale: 0.8 });
  return b.build();
}

const shared = {
  uIron: { value: new THREE.Vector4(0, 0, 1, 0) },
  uWave: { value: new THREE.Vector4(1, 0, 0, 0) },
  uDrag: { value: new THREE.Vector2() },
  uThump: { value: new THREE.Vector2() },
  uLight: { value: new THREE.Vector2(LIGHT_DIR.x, LIGHT_DIR.z).normalize() },
};
const sfx = new Sfx();
const mats = createMaterials(scene.environment);
const table = new Table(scene, mats);
const strip = new Strip({ scene, shared, quality });
const iron = new Iron(mats);
scene.add(iron.object);
// what the cord may rest on: the cloth, the things on the table, or the iron itself when it swings across
const cord = new Cord(scene, (x, z) => {
  const b = game.body, dx = x - b.x, dz = z - b.z, c = Math.cos(b.heading), s = Math.sin(b.heading);
  return soleSdf(dx * c + dz * s, -dx * s + dz * c) < 0.1 ? 1.5 + b.lift * 0.6 : Math.abs(z) < 6 ? strip.heightAt(x, z) : table.heightAt(x, z);
});
const steam = new Steam(scene);
const needle = new Needle(scene, mats);
const confetti = new Particles(scene, { count: 160, geometry: crossGeometry(), material: new THREE.MeshStandardMaterial({ roughness: 0.8 }), floor: 0.02, castShadow: true });
const game = new Game({
  strip, table, iron, cord, steam, needle, confetti, shared, sfx, rig, coarse, view: stage,
  onRound: (n) => ui.toast(`第 ${n} 卷绣完了`, '小狐狸回家了 · 换一块布再出发'),
});
const bot = new Bot(game);

const reset = () => { bot.on = false; bot.reset(); game.release(); game.reset(); stage.resetCamera(); ui.hideToast(); };
const ui = new UI({
  title: '熨斗', subtitle: '刺绣长卷',
  buttons: [
    { label: '声音', toggle: true, on: true, onClick: (on) => sfx.setEnabled(on) },
    { label: '重来', onClick: reset },
  ],
});

const mini = new Mini(ui.root);
stage.resetCamera(); // now that the iron has its place

// ---------------------------------------------------------------- input
/** Pointer → cloth. A finger holds the iron by its tail: the sole runs ahead, above the fingertip. */
function where(e) {
  let up = e.pointerType === 'touch' ? 68 : 0;
  if (up && stage.portrait()) up = Math.min(140, stage.unitPx() * (2.4 + dip)); // the iron is bigger there
  const p = stage.ground(e.clientX, e.clientY - up);
  return p && [p.x, p.z];
}
let held = null; // the pointer that is down: the close view slides under it, so its spot on the cloth changes
let down = 0; // 0…1: the finger is travelling towards the player, over some 40 px of its way
let dip = 0; // extra distance then, so that the fingertip never lies on the cloth the iron is about to reach
function refollow(dt) {
  if (!stage.portrait()) return;
  const s = Math.sin(game.body.heading); // 1: nose towards the player, -1: heel first when pulled down (it is the longer end)
  dip += (Math.max(0.9 * Math.max(0, s), down * (0.5 + 0.9 * Math.max(0, -s))) - dip) * (1 - Math.exp(-dt * 5));
  const p = held && where(held);
  if (p) game.drag(...p);
}
const keep = ({ pointerType, clientX, clientY }) => ({ pointerType, clientX, clientY });
stage.pointer({
  onDown(e) { sfx.unlock(); sfx.buzz(8); held = keep(e); const p = where(e); if (p) game.press(...p); },
  onMove(e) {
    const dx = e.clientX - held?.clientX, dy = e.clientY - held?.clientY, l = Math.hypot(dx, dy);
    if (l > 0.5) down += (Math.max(0, dy / l) - down) * Math.min(1, l / 40);
    held = keep(e);
    const p = where(e);
    if (p) game.drag(...p);
  },
  onUp(e) { held = null; if (e) sfx.unlock(); game.release(); }, // on touch screens only lifting the finger counts as permission to play sound
});

document.addEventListener('visibilitychange', () => { if (document.hidden) game.release(); sfx.sleep(document.hidden); });

// ---------------------------------------------------------------- loop: logic and drawing are separate
const MAX = 1 / 60;
function advance(seconds) {
  let left = seconds;
  while (left > 1e-6) {
    const dt = Math.min(MAX, left);
    bot.step(dt);
    game.update(dt);
    left -= dt;
  }
}

function refreshUI() {
  const c = strip.cell;
  const p = game.state === 'iron' ? Math.min(99, Math.floor((c.progress / 0.95) * 100)) : 100;
  ui.meter(`第 ${strip.cur + 1} 格 · 已烫平 ${p}%`, `已烫平 ${game.done} 格`);
  ui.progress(p / 100);
  ui.hint(game.hint());
  if (stage.portrait()) mini.update(c, game.body, stage.seen(), game.state === 'iron', stage.screenY);
}

function draw() {
  strip.upload();
  cord.draw();
  steam.draw();
  needle.draw();
  renderer.info.reset();
  stage.render(game.focus, game.focusWide ? 0.35 : 1);
}

// Slow machine: fewer pixels before fewer frames. An ordinary screen (ratio 1) can go below 1 too.
const pace = new Pace({
  full: renderer.getPixelRatio(), floor: Math.min(1, renderer.getPixelRatio() * 0.7),
  apply: (r) => { renderer.setPixelRatio(r); stage.post.setSize(); },
});
pace.off = stage.shot; // pictures are always sharp

const timer = new THREE.Timer();
let logicMs = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  pace.tick(timer.getDelta());
  // never backwards (a frame stamped before the last one would send every spring the wrong way), never a leap
  const dt = Math.min(Math.max(timer.getDelta(), 0), 0.1);
  const t0 = performance.now();
  refollow(dt);
  advance(dt);
  logicMs += (performance.now() - t0 - logicMs) * 0.05;
  stage.applyRig(dt);
  stage.controls.update(dt);
  refreshUI();
  draw();
});

// ---------------------------------------------------------------- debug hooks
window.__game = {
  game, stage, strip, bot, sfx, pace,
  refresh: refreshUI,
  demo: (k) => { bot.on = false; game.release(); game.demo(k); stage.resetCamera(); },
  show: (i, frame) => { bot.on = false; game.release(); game.show(i, frame); },
  advance,
  reset,
  draw,
  press: (x, z) => game.press(x, z),
  drag: (x, z) => game.drag(x, z),
  release: () => game.release(),
  auto: (on = true) => { bot.on = on; if (!on) game.release(); },
  state: () => ({
    stage: game.state, t: +game.t.toFixed(2), cell: strip.cur + 1, done: game.done, progress: +strip.cell.progress.toFixed(4),
    cells: [...strip.cells.keys()], iron: { x: +game.body.x.toFixed(2), z: +game.body.z.toFixed(2), heading: +game.body.heading.toFixed(2), speed: +game.body.speed.toFixed(2), lift: +game.body.lift.toFixed(2), wave: +game.body.wave.toFixed(3) },
    holding: game.holding, hint: game.hint(), time: +game.time.toFixed(2),
  }),
  stats: () => ({
    geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length,
    instances: steam.alive, cells: strip.cells.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    logicMs: +logicMs.toFixed(2), heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : undefined,
  }),
};
