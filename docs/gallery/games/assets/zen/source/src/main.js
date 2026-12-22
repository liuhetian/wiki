// 枯山水 · 耙沙 — wires the modules together, runs the loop, exposes the debug hook.
import { GOAL, SAND } from './config.js';
import { createStage } from './stage.js';
import { SandField } from './sand/field.js';
import { createSandSurface } from './sand/surface.js';
import { ObstacleField } from './sdf.js';
import { Garden, LAYOUTS } from './garden.js';
import { Rake, FEEL } from './rake.js';
import { RakeModel } from './props/rakeModel.js';
import { Backdrop } from './props/backdrop.js';
import { Leaves } from './props/leaves.js';
import { Board } from './props/board.js';
import { Grit } from './props/grit.js';
import { Finish } from './finish.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { visit, Player } from './autoplay.js';

const STEP = 1 / 120;
const stage = createStage();
const sfx = new Audio();
const obstacles = new ObstacleField();
const field = new SandField(stage.quality === 'low' ? 1536 : 2048);
const sand = createSandSurface(field, { quality: stage.quality, sdf: obstacles.uniforms });
stage.scene.add(sand.mesh);
const garden = new Garden(stage.scene, field, obstacles, stage.quality === 'high' ? 26 : 18);
const model = new RakeModel(stage.scene, garden);
const backdrop = new Backdrop(stage.scene);
const leaves = new Leaves(stage.scene, obstacles);
const board = new Board(stage.scene, field, sand, obstacles);
const grit = new Grit(stage.scene);

const HINT = stage.coarse ? '按住拖动' : '按住拖动 · 慢一点';
const RINGS = { gap: 0.2, sp: 0.34, count: 6, press: 1, time: 2 };

let index = 0, plan = null, ringT = -1, ringD = 0, clock = 0, player = null, everRaked = false, quiet = 0, posing = false, told = false, goalTold = false, wasBusy = false;
let veil = stage.shot ? 0 : 1, next = null; // 1 = bare paper; `next` is the garden waiting behind it

/** A tick in the hand on phones that can (browsers refuse it before the first real touch). */
const tick = (ms) => { if (stage.coarse && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };

const rake = new Rake(field, (ev) => {
  if (ev === 'touch') { tick(8); sfx.touch(); grit.puff(rake, 10, 0.7); }
  if (ev === 'lift') {
    sfx.lift(); grit.puff(rake, 14, 1);
    // after the first real stroke, say once what it is all for
    if (!goalTold && !player && rake.total > 4) { goalTold = true; ui.hint('耙满一庭，落一枚印', 5); }
  }
  if (ev === 'start') everRaked = true;
});

const ui = new UI({
  title: '枯山水', subtitle: '耙沙',
  buttons: [
    { key: 'narrow', label: '细耙', title: '五齿窄耙，再按一次换回七齿', onClick: () => pick('narrow') },
    { key: 'wide', label: '宽耙', title: '九齿宽耙，再按一次换回七齿', onClick: () => pick('wide') },
    { key: 'rings', label: '石纹', title: '给每块石头画一圈圈的纹', onClick: startRings },
    { key: 'level', label: '抹平', title: '用长木板把沙面推平', onClick: startLevel },
    { key: 'sound', label: '声音', onClick: () => { sfx.unlock(); sfx.setEnabled(!sfx.enabled); ui.set('sound', { off: !sfx.enabled }); } },
    { key: 'reset', label: '重来', title: '换一庭', onClick: () => { sfx.unlock(); next = ((next ?? index) + 1) % LAYOUTS.length; ui.hideToast(); } },
  ],
});

const game = { stage, rake, model, sfx, leaves, field, ui, sand, tick };
const finish = new Finish(game);

/** Narrow (5) and wide (9) heads toggle; neither on means the ordinary 7-tooth head. */
function pick(key) {
  sfx.unlock(); sfx.wood();
  fit(rake.headKey === key ? 'normal' : key);
}
function fit(head, now) {
  rake.setHead(head); model.setHead(head, now);
  ui.set('narrow', { on: head === 'narrow' }); ui.set('wide', { on: head === 'wide' });
}

function startRings() {
  sfx.unlock();
  if (board.busy || finish.playing || ringT >= 0) return;
  plan ??= field.planRings(garden.ringBoxes(RINGS.gap + RINGS.sp * (RINGS.count + 0.6)), (x, z) => obstacles.smooth(x, z), RINGS.gap + RINGS.sp * (RINGS.count + 0.6));
  ringT = 0; ringD = 0;
}

function startLevel() {
  sfx.unlock();
  if (board.busy || finish.playing) return;
  if (rake.state !== 'idle') rake.release();
  rake.cancel(); rake.locked = true;
  ringT = -1;
  board.start();
}

function load(i) {
  index = i;
  player = null; plan = null; ringT = -1; quiet = 0;
  board.cancel(); finish.reset(); leaves.reset(); grit.clear(); ui.hideToast();
  rake.cancel(); rake.locked = false; rake.total = 0; rake.reach = 1; rake.lift = 1; model.leave = 0;
  stage.controls.enabled = true;
  garden.load(i);
  fit('normal', true);
  rake.fence = garden.fence; rake.rooms = garden.rooms;
  sand.uniforms.uFence.value.set(garden.fence.x, garden.fence.z, garden.fence.r - 0.8);
  [backdrop.flip, backdrop.shift] = garden.layout.hills;
  stage.setSide(garden.pine.x > 0 ? -1 : 1);
  stage.home();
  field.clear();
  const how = garden.layout.lines;
  if (how === 'straight') field.lines({ sp: 0.36, press: 0.46 });
  if (how === 'rings') {
    const o = { ...RINGS, count: 3, press: 0.85 }, max = o.gap + o.sp * 3.6;
    field.rings(field.planRings(garden.ringBoxes(max), (x, z) => obstacles.smooth(x, z), max), 0, max, o);
  }
  field.recount();
  // the rake rests near the player, wherever there is most room
  const v = stage.view, c = Math.cos(v.az), n = Math.sin(v.az);
  let best = -1;
  for (const [r, d] of v.portrait ? [[-3.5, 9.4], [3.5, 9.4], [-4, 6.4], [4, 6.4], [0, 8.4]] : [[4.2, 4.6], [0.5, 5], [7, 4.8], [-3, 5.2]]) {
    const x = r * c + d * n, z = -r * n + d * c, free = Math.min(1.6, rake.room.at(x, z));
    if (free > best + 0.05) { best = free; rake.x = x; rake.z = z; }
  }
  rake.th = Math.atan2(-Math.cos(v.az), -Math.sin(v.az)) + 0.35; rake.hoverAt = null;
  model.yaw = v.az;
  everRaked = told = false;
  ui.hint(HINT, 7);
}

/** How much the sand just ahead of the teeth goes up and down along the way: old grooves being crossed. */
let before = 0, bumpy = 0;
function ridges() {
  if (rake.speed < 0.1) { bumpy = 0; return 0; }
  const c = Math.cos(rake.th), s = Math.sin(rake.th), h = field.sample(rake.x + c * 0.5 - s * 0.1, rake.z + s * 0.5 + c * 0.1);
  bumpy += (Math.min(1, Math.abs(h - before) * 1.6) - bumpy) * 0.3;
  before = h;
  return bumpy;
}
/** Where a spot of the garden is heard: -1 left … 1 right of the player. */
const pan = (x, z) => (x * Math.cos(stage.view.az) - z * Math.sin(stage.view.az)) / 22;

/** Game logic for dt seconds; never draws. */
function update(dt) {
  clock += dt;
  // whole substeps per frame, never a remainder: the rake moves evenly at 60, 90 or 144 Hz, and its
  // line hardly depends on the step because steering works over distance
  const n = Math.max(1, Math.round(dt / STEP));
  for (let i = 0; i < n; i++) { player?.step(); rake.step(dt / n); }
  const bv = board.update(dt);
  if (board.busy) { finish.wipe(board.x); grit.board(board.x, bv, dt); }
  else if (rake.locked && !finish.playing) {
    rake.locked = false;
    // a levelled garden is a new start, also after the seal
    if (finish.done) { finish.reset(); if (!stage.moved) stage.glideTo(stage.poses.home, 2.2); else stage.controls.minPolarAngle = 5 * Math.PI / 180; }
    if (!player) ui.hint(HINT, 4);
  }

  if (ringT >= 0) {
    ringT += dt;
    const end = RINGS.gap + RINGS.sp * (RINGS.count + 0.6), k = Math.min(1, ringT / RINGS.time), d = end * (k * (1.6 - 0.6 * k));
    const n0 = Math.floor((ringD - RINGS.gap) / RINGS.sp), n1 = Math.floor((d - RINGS.gap) / RINGS.sp);
    if (n1 > n0 && n1 < RINGS.count) sfx.ring(n1);
    field.rings(plan, ringD, d, RINGS);
    ringD = d;
    sand.uniforms.uFront.value.set(d, Math.min(1, ringT * 6) * Math.min(1, (1 - k) * 5));
    if (k >= 1) ringT = -1;
  } else sand.uniforms.uFront.value.y = 0;

  finish.update(dt);
  if (finish.t < 0 && model.leave > 0) model.leave = Math.max(0, model.leave - dt / 1.1); // walks back in
  leaves.update(dt, rake, finish.playing, board);
  const pull = rake.speed / FEEL.vmax;
  grit.update(dt, rake, pull);
  const rough = ridges();
  model.aside = board.busy; model.jolt = rough;
  model.update(dt, rake, stage.controls.enabled ? stage.controls.getAzimuthalAngle() : finish.to?.az ?? stage.view.az, clock, !everRaked && rake.state === 'idle' && !rake.hoverAt);

  const R = sand.uniforms;
  R.uRake.value.set(rake.x, rake.z, Math.cos(rake.th), Math.sin(rake.th));
  R.uRakeW.value.set(rake.half, rake.head.sp, rake.wave, 0);

  const p = field.progress;
  // the last slivers: untouched sand shows its grit more, and the head reaches a little further
  R.uHint.value += ((p > 0.8 && finish.t < 0 ? Math.min(1, (p - 0.8) / 0.12) : 0) - R.uHint.value) * Math.min(1, dt * 2);
  rake.reach = 1 + 0.5 * Math.max(0, Math.min(1, (p - 0.85) / 0.1));
  if (p >= GOAL && finish.t < 0 && !board.busy && !posing) { player = null; ui.hideHint(); finish.start(); }

  if (p > 0.9 && !told && finish.t < 0) { told = true; ui.hint('还剩几处没耙到', 6); }

  // an idle visitor gets the hint again
  quiet = rake.state === 'idle' ? quiet + dt : 0;
  if (quiet > 25 && !everRaked) { quiet = 0; ui.hint(HINT, 5); }

  const busy = board.busy || finish.playing;
  if (busy !== wasBusy) { wasBusy = busy; for (const k of ['rings', 'level']) ui.set(k, { disabled: busy }); }
  ui.meter(`已耙 ${Math.round(rake.total * 0.35)} 米`);
  ui.progress(Math.min(1, p / GOAL));
  ui.root.classList.toggle('done', finish.t > 1);
  ui.update(dt);
  sfx.sand(pull * (rake.lift < 0.2 ? 1 : 0), dt, rough, pan(rake.x, rake.z));
  sfx.board(bv);
  sfx.ambient(dt);
}

stage.update = update;
stage.draw = (dt) => {
  if (next != null) { veil = Math.min(1, veil + dt / 0.35); if (veil >= 1) { load(next); next = null; } } else if (veil > 0) veil = Math.max(0, veil - dt / 1.1);
  stage.post.mat.uniforms.uVeil.value = veil * veil * (3 - 2 * veil);
  field.flush(stage.renderer);
  const v = stage.view, t = stage.controls.target;
  // fade the hills as the view turns straight down
  const polar = stage.controls.enabled ? stage.controls.getPolarAngle() : stage.getPose().polar;
  backdrop.update(stage.camera, t, v.portrait ? SAND.w / 2 : SAND.d / 2, v.portrait ? SAND.d / 2 : SAND.w / 2, v.portrait || garden.pine.x < 0 ? 1 : -1, 0.35 + 0.65 * Math.min(1, polar / 0.5));
};
stage.onGesture = () => sfx.unlock();
stage.onResize = (turned) => { if (turned || !stage.moved) { if (finish.t >= 0) { finish.place(); if (finish.done) stage.setPose(stage.poses.top); } else stage.home(); } };
stage.pointer({
  onDown(x, z) {
    if (board.busy || finish.playing) return;
    player = null;
    if (finish.done && model.leave > 0) { model.leave = 0; rake.lift = 2.2; rake.x = x; rake.z = z; }
    ui.hideToast();
    rake.press(x, z);
    if (!everRaked) ui.hint(HINT, 2.5);
  },
  onMove: (x, z) => rake.drag(x, z),
  onUp: () => rake.release(),
  onHover: (x, z) => { if (model.leave === 0) rake.hover(x, z); },
});

// frames stop in a hidden tab: let go of the rake and silence the loops, or the last hiss would hang
document.addEventListener('visibilitychange', () => { if (document.hidden) { rake.release(); sfx.sleep(); } else sfx.wake(); });
addEventListener('blur', () => rake.release());

stage.resize();
load(Number(stage.params.get('layout') ?? 0) % LAYOUTS.length || 0);
stage.post.warm();
stage.start();

// ---------------------------------------------------------------------------- debug hook
function advance(seconds) {
  sfx.muted = true;
  for (let n = Math.round(seconds * 60); n > 0; n--) update(1 / 60);
  sfx.muted = false;
}
/** Rake by itself until progress k. k >= 1: the whole composition, then the ending. */
function demo(k = 1) {
  const head = rake.headKey;
  load(index);
  if (head !== 'normal') fit(head, true);
  ui.hideHint();
  if (k <= 0) return state();
  const s = player = new Player(rake, visit(garden, rake.half, rake.head.sp));
  sfx.muted = posing = true;
  for (let n = 0; n < 60 * 600 && !s.over && (k >= 1 || field.progress < k); n++) update(1 / 60);
  player = null; posing = false; sfx.muted = false;
  if (k >= 1) { if (rake.held) rake.release(); advance(13); }
  return state();
}
function state() {
  return {
    layout: index, name: garden.layout.name, phase: finish.playing ? 'finishing' : finish.done ? 'done' : board.busy ? 'levelling' : ringT >= 0 ? 'rings' : 'play',
    progress: +field.progress.toFixed(4), metres: Math.round(rake.total * 0.35), head: rake.headKey,
    rake: { state: rake.state, x: +rake.x.toFixed(3), z: +rake.z.toFixed(3), heading: +rake.th.toFixed(3), speed: +rake.speed.toFixed(3) },
    leaves: leaves.list.length, gust: leaves.gust.length,
  };
}
function stats() {
  const i = stage.renderer.info;
  return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, calls: i.render.calls, triangles: i.render.triangles,
    instances: leaves.list.length + leaves.gust.length + grit.live, sand: { size: [field.w, field.h], ...field.log } };
}
window.__game = {
  demo, advance, stats, state, reset: () => load((index + 1) % LAYOUTS.length), load,
  tick: update, press: (x, z) => rake.press(x, z), drag: (x, z) => rake.drag(x, z), release: () => rake.release(),
  play: (strokes) => { player = new Player(rake, strokes); }, visit: () => visit(garden, rake.half, rake.head.sp),
  pose: (on) => { posing = on; },
  rings: startRings, level: startLevel, pick, leaf: (x, z) => leaves.drop(x, z),
  screen(x, z) { const v = stage.controls.target.clone().set(x, 0, z).project(stage.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; },
  stage, field, rake, garden, obstacles, sand, leaves, finish, model, sfx, board, ui, FEEL,
};
