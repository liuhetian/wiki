// Tall screens only: a palm-sized copy of the cell, because the close view never shows all of it.
// Creased cloth is dark, pressed cloth pale; what is left blinks at the end. A mint dot is the iron,
// the dashed frame is what the screen shows. A stitched arrow at the screen edge points to a spot
// that is still creased but out of sight.
import { GH, GW } from '../art/grid.js';
import { CELL_D, CELL_W, DONE_R, MASK_H, MASK_W, STITCH } from '../config.js';

const K = 4; // mask spots per pixel
const W = MASK_W / K, H = MASK_H / K;

export class Mini {
  constructor(root) {
    const el = this.el = document.createElement('div');
    el.className = 'mini patch';
    el.innerHTML = '<div style="position:relative"><canvas></canvas><i class="frame"></i><i class="dot"></i></div>';
    root.appendChild(el);
    this.cv = el.querySelector('canvas');
    this.cv.width = W; this.cv.height = H;
    this.ctx = this.cv.getContext('2d');
    this.im = this.ctx.createImageData(W, H);
    this.frame = el.querySelector('.frame');
    this.dot = el.querySelector('.dot');
    this.arrows = { left: -1, right: 1 };
    for (const k of Object.keys(this.arrows)) { const a = document.createElement('div'); a.className = `arrow ${k}`; a.innerHTML = '<svg viewBox="0 0 24 40"><path d="M5 5 L19 20 L5 35"/></svg>'; root.appendChild(a); this.arrows[k] = a; }
    this.n = 0;
  }

  /** @param see [left, right] edges of the view in cell coordinates; @param px world point → screen y */
  update(cell, body, see, on, y) {
    this.el.classList.toggle('off', !on);
    if (!on) { this.arrows.left.classList.remove('on'); this.arrows.right.classList.remove('on'); return; }
    const pc = (v, size) => `${Math.min(100, Math.max(0, (v / size + 0.5) * 100))}%`;
    this.dot.style.left = pc(body.x, CELL_W);
    this.dot.style.top = pc(body.z, CELL_D);
    this.frame.style.left = pc(see[0], CELL_W);
    this.frame.style.right = `${100 - parseFloat(pc(see[1], CELL_W))}%`;
    if (cell.chart !== this.chart) { this.chart = cell.chart; this.n = 0; } // a new picture shows at once
    if (this.n++ % 5) return;
    const late = cell.progress >= 0.9, blink = cell.uniforms.uFlash.value;
    const d = this.im.data, r = cell.r;
    let far = null, fd = Infinity;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        let s = 0, left = 0;
        for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) { const o = (j * K + b) * MASK_W + i * K + a; s += r[o]; if (cell.active[o] && r[o] > DONE_R) left++; }
        s /= K * K;
        const k = Math.min(1, Math.max(0, (s - 0.16) / 0.7)), todo = late && left > K * K / 2;
        const q = (j * W + i) * 4, g = todo ? 0.35 + 0.65 * blink : 0;
        const grain = (i * 7 + j * 13) % 5 < 2 ? 0.94 : 1; // a hint of creases
        // the stitched part shows through faintly, so one can tell where on the picture one is
        const u = Math.floor(((i + 0.5) / W - 0.5) * CELL_W / STITCH + GW / 2), v = Math.floor(((j + 0.5) / H - 0.5) * CELL_D / STITCH + GH / 2);
        const ink = u >= 0 && v >= 0 && u < GW && v < GH && cell.chart.data[(v * GW + u) * 4 + 3] ? 0.87 : 1;
        const c = [251 - 62 * k, 244 - 72 * k, 229 - 86 * k].map((t) => t * ink * (k > 0.25 ? grain : 1));
        d[q] = c[0] + (224 - c[0]) * g; d[q + 1] = c[1] + (160 - c[1]) * g; d[q + 2] = c[2] + (30 - c[2]) * g; d[q + 3] = 255;
        if (todo) { const x = ((i + 0.5) / W - 0.5) * CELL_W, z = ((j + 0.5) / H - 0.5) * CELL_D, e = Math.hypot(x - body.x, z - body.z); if (e < fd) { fd = e; far = { x, z }; } }
      }
    }
    this.ctx.putImageData(this.im, 0, 0);
    for (const [k, a] of Object.entries(this.arrows)) {
      const out = far && (k === 'left' ? far.x < see[0] + 0.3 : far.x > see[1] - 0.3);
      a.classList.toggle('on', !!out);
      if (out) a.style.top = `${y(far.x, far.z)}px`;
    }
  }
}
