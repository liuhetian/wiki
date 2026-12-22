import * as THREE from 'three';
import { createStage } from './stage.js';
import { shared } from './materials.js';
import { Game } from './game.js';
import { Sfx } from './sfx.js';
import { UI } from './ui.js';
import { bindInput } from './input.js';

const stage = createStage();
const sfx = new Sfx();
const ui = new UI({ title: '多米诺', subtitle: '积木长龙', buttons: [
  { key: 'auto', label: '帮我摆', onClick: () => { sfx.unlock(); game.auto(); } },
  { key: 'undo', label: '撤回', onClick: () => { sfx.unlock(); game.undo(); } },
  { key: 'sound', label: '声音', toggle: true, onClick: (on) => { sfx.unlock(); sfx.setEnabled(on); } },
  { key: 'reset', label: '重来', onClick: () => { sfx.unlock(); game.reset(); } },
] });
const game = new Game(stage, sfx, ui);

bindInput(stage.canvas, {
  wake: () => sfx.unlock(),
  down: (x, y, touch) => game.down(x, y, touch),
  move: (x, y) => game.move(x, y),
  up: (x, y) => game.up(x, y),
  cancel: () => game.cancel(),
  hover: (x, y) => {
    const free = game.state === 'lay' || game.state === 'broken', on = free && game.pick(x, y, false);
    stage.canvas.style.cursor = !free ? '' : (on && on === (game.ready?.d ?? game.stuck)) || game.friend(x, y) ? 'pointer' : on || !game.blockedAt(x, y, game.floorAt(x, y)) ? 'crosshair' : 'not-allowed';
  },
  turn: (dx, dy) => game.rig.turn(dx * 0.005, dy * 0.004),
  zoom: (k) => game.rig.zoom(k),
  key: (code) => { sfx.unlock(); return game.key(code); },
});

// A chalk-white hand traces the route until something has been laid; later stretches only after a long pause.
const v = new THREE.Vector3();
function guide() {
  let a = 0;
  const wait = game.index === 0 ? 0.8 : 9;
  if (game.state === 'lay' && !game.layer.strokes.length && !game.held && game.idle > wait) {
    const u = ((game.idle - wait) % 3.2) / 3.2, r = game.seg.route, p = r.at(Math.min(1, u * 1.25) * 15);
    const s = game.toScreen(v.set(p.x, 0, p.z));
    a = Math.min(1, u * 8, Math.max(0, (1 - u) * 6));
    ui.hand(s.x, s.y, a);
  } else ui.hand(0, 0, 0);
}

const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
function syncUi() {
  ui.meter(`已推倒 ${game.toppled} 块 · 叫醒 ${game.awake} 个`);
  const [text, color] = game.hintText();
  ui.hint(text, hex(color));
  const free = game.state === 'lay' || game.state === 'broken';
  ui.enable('auto', free);
  ui.enable('undo', free && game.layer.strokes.length > 0);
  ui.word(game.word);
  // the hint board goes see-through when the line, or the domino to tap, is underneath
  const under = game.held?.moved ? [game.held] : [];
  const d = free && (game.ready?.d ?? game.stuck);
  if (d) under.push(game.toScreen(v.set(d.x, d.y + 1, d.z)));
  ui.dim(under);
  guide();
}

const timer = new THREE.Timer();
let logic = 0; // smoothed CPU cost of one frame's game logic, ms
function draw() {
  const { rig } = game;
  // shadows cover what lies ahead of the camera, not what is behind it
  const a0 = rig.pose.az + rig.user.az, ahead = THREE.MathUtils.lerp(7, 0, THREE.MathUtils.smoothstep(rig.dist, 20, 44));
  v.set(rig.target.x - Math.sin(a0) * ahead, 0, rig.target.z - Math.cos(a0) * ahead);
  stage.fitSun(v, THREE.MathUtils.clamp(rig.dist * 0.62, 22, 44));
  const lay = THREE.MathUtils.smoothstep(rig.dist, 20, 44);
  const az = rig.pose.az + rig.user.az + 0.35;
  shared.uFillDir.value.set(Math.sin(az), 0.12, Math.cos(az)).normalize();
  stage.scene.fog.near = rig.dist + 34;
  stage.scene.fog.far = rig.dist + 150;
  stage.renderer.info.reset();
  stage.post.render(rig.dist, THREE.MathUtils.lerp(13, 60, lay), THREE.MathUtils.lerp(1, 0.5, lay));
}
stage.renderer.setAnimationLoop((time) => {
  timer.update(time);
  stage.ease(timer.getDelta() * 1000);
  let dt = Math.min(timer.getDelta(), 1 / 15);
  const t0 = performance.now();
  while (dt > 1e-5) { const h = Math.min(dt, 1 / 60); dt -= h; game.update(h, dt); }
  logic += (performance.now() - t0 - logic) * 0.1;
  shared.uTime.value = game.time;
  syncUi();
  draw();
});

// Hooks for screenshots and tests.
window.__game = {
  game, stage, sfx, shared, draw,
  /** Whole part: stretch; fraction: progress through it. Optional override, e.g. { mech: 'flag', doll: 2 }. */
  demo: (k, override) => { game.demo(k, override); syncUi(); draw(); return window.__game.state(); },
  advance: (s) => { game.run(s); syncUi(); return window.__game.state(); },
  auto: () => game.auto(),
  push: () => { const d = game.ready?.d ?? game.stuck; if (d) game.push(d); return !!d; },
  reset: () => game.reset(),
  state: () => ({
    stage: game.state, index: game.index, mech: game.seg.mech, kind: game.seg.kind, doll: game.seg.doll, t: +game.t.toFixed(2),
    toppled: game.toppled, awake: game.awake, standing: game.dom.standing(game.index).length, ready: !!game.ready && !game.ready.partial,
    followers: game.followers.list.map((f) => f.doll.key), segments: [...game.segs.keys()], hint: game.hintText()[0],
  }),
  stats: () => {
    const i = stage.renderer.info;
    return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, instances: game.dom.used, live: game.dom.live.length, calls: i.render.calls, triangles: i.render.triangles, sceneObjects: countObjects(), logicMs: +logic.toFixed(3), tweens: game.tw.list.length };
  },
};
function countObjects() { let n = 0; stage.scene.traverse(() => n++); return n; }
