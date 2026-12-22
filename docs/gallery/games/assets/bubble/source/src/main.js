import { Raycaster } from 'three';
import { createStage } from './stage.js';
import { createTable } from './table.js';
import { Game } from './game.js';
import { Sfx, popParams } from './sfx.js';
import { UI } from './ui.js';

const stage = createStage();
const sfx = new Sfx();
const ui = new UI({ title: '泡泡纸', subtitle: '拆快递', buttons: [
  { key: 'sound', label: '声音', toggle: true, onClick: (on) => sfx.setEnabled(on) },
  { key: 'reset', label: '重来', onClick: () => ui.blink(() => game.reset()) },
] });
if (stage.shot) document.body.classList.add('shot');
const table = createTable(stage.scene, stage.renderer);
const game = new Game({ stage, table, ui, sfx });
game.needAll();

stage.pointer({
  onDown: (e) => game.down(e.clientX, e.clientY, e.pointerType === 'touch'),
  onMove: (e) => game.move(e.clientX, e.clientY),
  onUp: () => game.up(),
  onHover: (e) => game.hover(e.clientX, e.clientY),
});
// a phone turned before the first burst gets the sheet that suits its new shape
stage.onResize = () => { const s = game.state(); if (stage.portrait !== game.portrait && s.parcel === 0 && s.left === s.total) { game.round--; game.reset(); } };
stage.onUpdate((dt) => game.update(dt));
stage.onDraw(() => game.present());

if (!stage.software || stage.params.has('intro')) game.intro();
stage.draw(0); // finish the first frame before the curtain goes up
stage.start();
{
  const w = document.getElementById('wait');
  w.classList.add('gone');
  setTimeout(() => w.remove(), stage.shot ? 0 : 600);
}
// then hand the driver everything still hidden in the parcels, so no reveal has to wait for a shader
setTimeout(() => stage.precompile(stage.scene), 300);

window.__game = {
  stage, game, sfx, popParams, Raycaster,
  demo: (k) => game.demo(k),
  jump: (i, frac) => game.jump(i, frac),
  showcase: (id, az, zoom) => game.showcase(id, az, zoom),
  advance: (s) => stage.advance(s),
  draw: () => stage.draw(0),
  reset: () => game.reset(),
  state: () => game.state(),
  /** Hold the virtual finger down at / drag it to a screen position; release with lift(). */
  hold: (x, y) => game.down(x, y, false),
  drag: (x, y) => game.move(x, y),
  lift: () => game.up(),
  stats: () => {
    const i = stage.renderer.info;
    return {
      geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length,
      calls: i.render.calls, triangles: i.render.triangles, pixelRatio: +stage.renderer.getPixelRatio().toFixed(3), instances: game.parcels.reduce((n, p) => n + (p.gone || !p.ready ? 0 : p.wrap.mesh.count), 0),
      objects: (() => { let n = 0; stage.scene.traverse(() => n++); return n; })(), tasks: game.seq.list.length, cpuMs: +stage.cpuMs.toFixed(3),
    };
  },
};
