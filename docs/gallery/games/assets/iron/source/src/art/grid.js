// Pixel canvas for one embroidery chart: 44 × 28 cross stitches plus backstitch lines on top.
// Every sprite can carry its own outline; overdrawing a stitch also removes the outline it owned,
// so later sprites cover earlier ones the way you would expect.
export const GW = 44;
export const GH = 28;

const N = 1, E = 2, S = 4, W = 8;

export class Grid {
  constructor(w = GW, h = GH) {
    this.w = w;
    this.h = h;
    this.px = new Int32Array(w * h).fill(-1); // sRGB hex, -1 = bare cloth
    this.edge = new Uint8Array(w * h); // outline sides owned by this stitch
    this.edgeColor = new Int32Array(w * h);
    this.lines = []; // free backstitches: { pts: [x0, y0, x1, y1, ...], color, w, dash }
  }

  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  set(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (!this.inside(x, y)) return;
    const i = y * this.w + x;
    this.px[i] = c;
    this.edge[i] = 0;
  }

  get(x, y) { return this.inside(x, y) ? this.px[y * this.w + x] : -1; }

  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }

  /** Paint every stitch whose centre satisfies fn(x, y); returns the painted cells. */
  where(fn, c) {
    const cells = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!fn(x + 0.5, y + 0.5)) continue;
        this.set(x, y, typeof c === 'function' ? c(x, y) : c);
        cells.push([x, y]);
      }
    }
    return cells;
  }

  ellipse(cx, cy, rx, ry, c) {
    return this.where((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c);
  }

  /** Solid stitches along a segment. */
  stroke(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const cells = [];
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.set(x, y, c);
      cells.push([x, y]);
    }
    return cells;
  }

  /** Outline a set of cells (from where / ellipse / stroke / blit) with backstitches. */
  outline(cells, color) {
    const has = new Set(cells.map(([x, y]) => y * 1000 + x));
    for (const [x, y] of cells) {
      if (!this.inside(x, y)) continue;
      let e = 0;
      if (!has.has((y - 1) * 1000 + x)) e |= N;
      if (!has.has(y * 1000 + x + 1)) e |= E;
      if (!has.has((y + 1) * 1000 + x)) e |= S;
      if (!has.has(y * 1000 + x - 1)) e |= W;
      const i = y * this.w + x;
      this.edge[i] |= e;
      this.edgeColor[i] = color;
    }
    return this;
  }

  /**
   * Stamp a sprite. `map` is an array of strings, `pal` maps characters to colours, '.' and ' ' are
   * empty. Options: flip (mirror left-right), outline (colour, or null).
   */
  blit(map, x0, y0, pal, { flip = false, outline = null } = {}) {
    const w = Math.max(...map.map((r) => r.length));
    const cells = [];
    map.forEach((row, j) => {
      for (let i = 0; i < w; i++) {
        const ch = row[flip ? w - 1 - i : i];
        if (ch === undefined || ch === '.' || ch === ' ') continue;
        const c = pal[ch];
        if (c === undefined) throw new Error(`no colour for '${ch}'`);
        this.set(x0 + i, y0 + j, c);
        cells.push([x0 + i, y0 + j]);
      }
    });
    if (outline != null) this.outline(cells, outline);
    return cells;
  }

  line(pts, color, { w = 0.16, dash = 1 } = {}) { this.lines.push({ pts, color, w, dash }); return this; }

  /** All outline sides as unit segments [x0, y0, x1, y1, colour]. */
  segments() {
    const out = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        const e = this.edge[i];
        if (!e) continue;
        const c = this.edgeColor[i];
        if (e & N) out.push([x, y, x + 1, y, c]);
        if (e & S) out.push([x, y + 1, x + 1, y + 1, c]);
        if (e & W) out.push([x, y, x, y + 1, c]);
        if (e & E) out.push([x + 1, y, x + 1, y + 1, c]);
      }
    }
    return out;
  }
}
