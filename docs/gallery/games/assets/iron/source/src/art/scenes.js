// The ten pictures of one round: the little fox leaves home, travels, and comes back.
// Each scene draws itself for frame 0 (as stitched), 1 and 2 (the tiny move after colouring).
import { Rand } from '../core/rand.js';
import { Grid, GH, GW } from './grid.js';
import { SEASONS } from './palettes.js';
import * as S from './sprites.js';

/** Stamp a character; with `row` given its eyes (the ink stitches on that row) are closed to a line. */
function actor(g, P, map, x, y, row = -1) {
  const eyes = [];
  const m = row < 0 ? map : map.map((r, j) => (j !== row ? r : r.replace(/([a-z])k(?=[a-z])/g, (_, c, i) => { eyes.push(i + 1); return c + c; })));
  g.blit(m, x, y, P, { outline: P.L });
  for (const i of eyes) g.line([x + i - 0.1, y + row + 0.62, x + i + 1.1, y + row + 0.62], P.k, { w: 0.3, dash: 2 });
}
const box = (x, y, w, h) => { const a = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a.push([x + i, y + j]); return a; };
const dist = (x, y, a, b) => Math.hypot(x - a, y - b);

function meadow(g, P, y0 = 24, amp = 0.8) {
  g.where((x, y) => y > y0 + Math.sin(x * 0.45) * amp, (x, y) => ((x * 7 + y * 5) % 11 < 2 ? P.G : P.g));
}

function flower(g, P, x, y, c) {
  g.set(x, y + 2, P.G); g.set(x, y + 3, P.G);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + a, y + b, c);
  g.set(x, y, P.y);
}

function cloud(g, P, x, y, c, flip = false) {
  g.outline(g.blit(['...www.....', '..wwwwwww..', '.wwwwwwwww.', 'wwwwwwwwwww', '.wwwwwwwww.'], x, y, { w: c }, { flip }), P.U);
}

// 1 — morning, the fox leaves the tree hollow with a bundle on a stick
function leaving(g, f, P) {
  const sx = 38.8, sy = 24.5;
  g.outline(g.where((x, y) => dist(x, y, sx, sy) < 5.7 && y < 24.4, P.y), P.O);
  const long = f === 1 ? 1.4 : 0;
  for (const a of [-134, -108, -82, -56]) {
    const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
    g.line([sx + c * 7, sy + s * 7, sx + c * (9.6 + long), sy + s * (9.6 + long)], P.y, { w: 0.5 });
  }
  // old tree: trunk with roots, dark hollow, crown
  const trunk = g.where((x, y) => Math.abs(x - 6.2) < 4.9 + Math.max(0, y - 19) ** 1.5 * 0.3 && y > 4 && y < 25.5, (x, y) => ((x * 3 + Math.floor(y / 3)) % 5 === 0 ? P.n : P.N));
  g.outline(trunk, P.L);
  g.outline(g.where((x, y) => ((x - 6.5) / 3.6) ** 2 + ((Math.min(y, 17.5) - 17.5) / 5.4) ** 2 <= 1 && y < 24.5, P.k), P.n);
  const blobs = [[1.5, 3, 5.2], [7, 1.6, 5.6], [11.5, 3.6, 3.6], [5, 5.4, 4.2]];
  g.outline(g.where((x, y) => blobs.some(([a, b, r]) => dist(x, y, a, b) < r), (x, y) => ((x * 5 + y * 3) % 7 === 0 ? P.l : P.g)), P.G);
  meadow(g, P, 24.6, 0.4);
  g.where((x, y) => y > 25.2 + Math.sin(x * 0.5) * 0.4 && y < 26.9 + Math.sin(x * 0.5) * 0.3 && x > 4, P.s); // the road
  const fx = 12, fy = 10;
  // stick over the shoulder, a knotted bundle hanging from its end and swinging a little
  g.outline(g.stroke(fx + 2, fy - 3, fx + 14, fy + 7, P.n), P.L);
  g.blit(S.BUNDLE, fx, fy - 4 + (f === 2 ? 1 : 0), P, { outline: P.L });
  actor(g, P, S.FOX_WALK[f === 2 ? 1 : 0], fx, fy, f === 1 ? 4 : -1);
}

// 2 — a wooden bridge, fish below
function bridge(g, f, P) {
  const top = (x) => 15 + ((x - 22) / 17) ** 2 * 5;
  g.where((x, y) => y > 22 + Math.sin(x * 0.8 + f * 2) * 0.5, (x, y) => ((x + y * 3 + f * 2) % 9 < 3 ? P.c : P.B));
  const bank = g.where((x, y) => y > 19.6 && (x < 6.5 - (y - 20) * 0.4 || x > 37.5 + (y - 20) * 0.4), (x, y) => (y < 21 ? P.l : (x + y) % 5 === 0 ? P.g : P.G));
  g.outline(bank, P.G);
  g.outline(g.where((x, y) => y > top(x) && y < top(x) + 2.4 && x > 2 && x < 42, (x) => (x % 4 === 0 ? P.N : P.n)), P.L);
  const posts = [4, 11, 31, 38];
  const tops = posts.map((x) => Math.floor(top(x + 1)) - 5);
  posts.forEach((x, i) => { g.rect(x, tops[i], 2, 7, P.N); g.outline(box(x, tops[i], 2, 7), P.L); });
  // sagging ropes between the posts
  for (const [i, j] of [[0, 1], [2, 3]]) {
    const x0 = posts[i] + (i ? 2 : 2), x1 = posts[j], y0 = tops[i] + 1.2, y1 = tops[j] + 1.2, pts = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 1.3); }
    g.line(pts, P.n, { w: 0.42 });
  }
  g.blit(S.FOX_WALK[f === 2 ? 1 : 0], 12, 0, P, { outline: P.L });
  // the fish swims under the arch and jumps
  const fy = [22, 18, 20][f];
  g.blit(S.FISH, 17, fy, P, { outline: P.L });
  if (f) for (const [x, y] of [[15, 21], [28, 21], [14, 19], [29, 19], [16, 20], [27, 20]]) g.set(x, y, P.B);
}

// 3 — rain, under a big mushroom
function rain(g, f, P) {
  meadow(g, P, 24.8, 0.4);
  cloud(g, P, -4, 0, P.u); cloud(g, P, 37, 0, P.u, true);
  for (let i = 0; i < 26; i++) {
    const left = i % 2 === 0;
    const x = (left ? 0.8 : 38.2) + ((i * 2.9) % 5.6), y = 5.5 + ((i * 5.3 + f * 2.4) % 17.5);
    g.line([x + 0.5, y, x - 0.3, y + 1.9], P.B, { w: 0.42, dash: 2 });
  }
  const stem = g.where((x, y) => Math.abs(x - 27.5) < 3.4 + Math.max(0, y - 20) * 0.25 && y > 9 && y < 25.5, (x) => (x > 28 ? P.s : P.w));
  g.outline(stem, P.L);
  g.outline(g.where((x, y) => ((x - 22) / 13) ** 2 + ((y - 12.5) / 2.2) ** 2 < 1 && y > 12, (x) => (x % 2 ? P.s : P.w)), P.L);
  const spots = [[12, 8.5, 2], [20, 4.6, 2.4], [28.5, 7.8, 2.7], [34.5, 10.8, 1.3], [20.5, 10.6, 1.4]];
  g.outline(g.where((x, y) => ((x - 22) / 15.6) ** 2 + ((y - 13) / 11.4) ** 2 < 1 && y < 13, (x, y) => (spots.some(([a, b, r]) => dist(x + 0.5, y + 0.5, a, b) < r) ? P.w : P.r)), P.L);
  actor(g, P, S.FOX_FRONT, 9, 11, f === 1 ? 5 : -1);
  g.ellipse(3.5, 25.6, 3.4, 1, P.c); g.ellipse(39.5, 25.8, 3.6, 1, P.c);
}

// 4 — meeting the hedgehog, sharing an apple
function apple(g, f, P) {
  meadow(g, P, 24.4, 0.5);
  flower(g, P, 42, 20, P.p);
  actor(g, P, S.FOX_SIT, 1, 9, f === 1 ? 4 : -1);
  g.blit(S.APPLE, 17, 14, P, { outline: P.L });
  actor(g, P, S.HOG_LEFT, 25, 15 - (f === 2 ? 1 : 0), f === 2 ? 5 : -1);
  g.blit(S.HEART, 21, [4, 3, 2][f], P, { outline: P.L });
}

// 5 — over a mountain together
function mountain(g, f, P) {
  const peak = (px, py, sl, snow) => {
    g.outline(g.where((x, y) => y > py + Math.abs(x - px) * sl, (x, y) => {
      const zig = snow + ((x * 2) % 3) * 1.1;
      if (y + 0.5 < py + zig + Math.abs(x + 0.5 - px) * 0.2) return P.w;
      return x + 0.5 > px ? P.U : P.u;
    }), P.L);
  };
  cloud(g, P, 33, 1 - (f === 1 ? 1 : 0), P.w);
  peak(10, 5, 1.1, 5);
  peak(26, 0.4, 1.02, 7);
  const ridge = (x) => 25.5 - x * 0.2;
  g.outline(g.where((x, y) => y > ridge(x), (x, y) => (y < ridge(x + 0.5) + 1.6 ? P.l : (x * 3 + y * 7) % 10 < 2 ? P.G : P.g)), P.G);
  // summit flag, where they are heading
  g.line([41.15, 17.2, 41.15, 7.3], P.N, { w: 0.42 });
  g.outline(g.blit([['...rr', '.rrrr', 'rrrrr', '.rrrr', '...rr'], ['.rrrr', 'rrrrr', '.rrrr', '..rrr', '....r'], ['....r', '..rrr', '.rrrr', 'rrrrr', '.rrrr']][f], 36, 7, P), P.L);
  g.blit(S.FOX_SMALL[f === 2 ? 1 : 0], 20, 10, P, { outline: P.L });
  g.blit(S.HOG_SMALL, 7, 17 - (f === 1 ? 1 : 0), P, { outline: P.L });
}

// 6 — night on the summit, looking at the stars
function stars(g, f, P) {
  g.rect(0, 0, GW, GH, P.b);
  g.outline(g.where((x, y) => dist(x, y, 5.6, 5.8) < 5 && dist(x, y, 8.3, 4.3) > 4.3, P.Y), P.y);
  [[16, 3], [25, 5], [33, 2], [39, 8], [31, 10]].forEach(([x, y], i) => {
    const on = (i + f) % 3 !== 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + a, y + b, on ? P.y : P.b);
    g.set(x, y, P.Y);
  });
  for (const [x, y] of [[12, 1], [20, 1], [21, 8], [29, 2], [35, 6], [41, 3], [43, 12], [2, 14], [37, 12], [42, 17], [5, 18], [13, 6], [28, 8]]) g.set(x, y, (x + f) % 3 ? P.w : P.B);
  if (f === 1) g.line([30, 1, 22, 7], P.Y, { w: 0.5 });
  g.outline(g.where((x, y) => y > 22.5 + ((x - 22) / 22) ** 2 * 4, (x, y) => ((x * 5 + y * 3) % 9 < 2 ? P.g : P.G)), P.g);
  g.blit(S.FOX_BACK, 10, 9, P, { outline: P.L });
  g.blit(S.HOG_BACK, 27, 14, P, { outline: P.L });
}

// 7 — down the river in a leaf boat
function leafBoat(g, f, P) {
  const b = f === 1 ? -1 : 0;
  // reeds on the bank
  for (const [x, h] of [[40, 9], [43, 12], [37, 14]]) {
    g.line([x - 0.5, 24, x - 0.5, h + 3], P.G, { w: 0.5 });
    g.outline(g.rect(x - 1, h, 1, 4, P.N) && box(x - 1, h, 1, 4), P.L);
  }
  actor(g, P, S.FOX_FRONT.slice(0, 11).map((r) => r.slice(0, 11)), 9, 5 + b, f === 2 ? 5 : -1);
  actor(g, P, S.HOG_FACE, 21, 9 + b, f === 1 ? 4 : -1);
  // the leaf: blade folded up on both sides, pointed tip, curled stem
  const u = (x) => (x - 18.5) / 17;
  const top = (x) => 16.2 + b - Math.abs(u(x)) ** 3 * 5.5;
  const bot = (x) => 24.5 + b - Math.abs(u(x)) ** 2.4 * 13;
  const mid = (x) => 20.2 + b - Math.abs(u(x)) ** 2.6 * 9.3;
  g.outline(g.where((x, y) => Math.abs(u(x)) <= 1 && y > top(x) && y < bot(x), (x, y) => (y + 0.5 > mid(x + 0.5) ? P.G : P.g)), P.L);
  const rib = [];
  for (let x = 1.5; x <= 35.5; x += 2) rib.push(x, mid(x));
  g.line(rib, P.l, { w: 0.6 });
  for (let x = 7; x <= 30; x += 4) {
    const d = x < 18.5 ? -2.2 : 2.2;
    g.line([x, mid(x), x + d, Math.max(top(x + d) + 0.5, mid(x) - 2.6)], P.l, { w: 0.38 });
    g.line([x, mid(x), x + d, Math.min(bot(x + d) - 0.4, mid(x) + 2.4)], P.l, { w: 0.38 });
  }
  g.outline([...g.stroke(1, 11 + b, 1, 9 + b, P.g), ...g.stroke(2, 8 + b, 3, 8 + b, P.g)], P.L); // curled stem
  g.where((x, y) => y > 22.4 + Math.sin(x * 0.7 + f * 1.6) * 0.7, (x, y) => ((x + y * 4 + f * 2) % 11 < 4 ? P.c : P.B));
}

// 8 — the sea, seen for the first time
function sea(g, f, P) {
  g.outline(g.where((x, y) => dist(x, y, 23, 9.8) < 6 && y < 10, P.y), P.O);
  for (const a of [-150, -120, -90, -60, -30]) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); g.line([23 + c * 7, 10 + s * 7, 23 + c * 9, 10 + s * 9], P.y, { w: 0.5 }); }
  // water gets lighter toward the beach; a few white caps; a path of sunlight
  g.where((x, y) => y > 10 && y < 23, (x, y) => (y < 13 ? P.b : y < 17 ? P.B : P.c));
  for (const [x, y, w] of [[14, 12, 4], [37, 14, 5], [14, 16, 3], [31, 18, 4], [40, 12, 3]]) {
    const o = x + [0, 1, 2][f];
    for (let i = 0; i < w; i++) g.set(o + i, y, P.w);
    g.set(o - 1, y + 1, P.w);
  }
  for (let y = 10; y < 19; y++) { const w = 4.4 - Math.abs(y - 12) * 0.45; for (let x = Math.round(23 - w); x < 23 + w; x++) if ((y + f) % 2 === 0 || Math.abs(x + 0.5 - 23) < w - 2) g.set(x, y, y % 2 ? P.Y : P.y); }
  const shore = (x) => 20.4 + Math.sin(x * 0.4 + f * 0.6) * 0.9;
  g.where((x, y) => y > shore(x) - 1 && y <= shore(x), P.w); // foam
  g.where((x, y) => y > shore(x), (x, y) => ((x * 7 + y * 3) % 13 === 0 ? P.S : P.s));
  // a sailing boat far out
  g.outline(g.blit(['...w...', '..ww.r.', '.www.rr', 'wwww.rr', '...N...', 'NNNNNNN', '.NNNNN.'], 35, 5, P), P.L);
  const flap = f === 1 ? ['.b.b.', 'b.b.b'] : ['b...b', '.b.b.', '..b..'];
  g.blit(flap, 8, 2, P); g.blit(flap, 15, 0, P);
  g.blit(S.FOX_BACK, 1, 11, P, { outline: P.L });
  g.blit(S.HOG_BACK, 28, 17, P, { outline: P.L });
}

// 9 — flying a kite on the beach
function kite(g, f, P) {
  cloud(g, P, 5, 1, P.w);
  g.where((x, y) => y > 18 && y < 22, (x, y) => (y < 19 ? P.b : (x + f * 2 + y * 3) % 8 < 2 ? P.w : P.B));
  g.outline(g.where((x, y) => y > 21 + Math.sin(x * 0.35) * 0.5, (x, y) => ((x * 7 + y * 3) % 13 === 0 ? P.S : P.s)), P.w);
  const kx = 34 + [0, 1, -1][f], ky = 6 + [0, -1, 1][f];
  // string from the mouth, sagging a little
  const pts = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(21.4 + (kx - 21.4) * t, 16.7 + (ky + 1 - 16.7) * t + Math.sin(t * Math.PI) * 1.8); }
  g.line(pts, P.k, { w: 0.24 });
  // tail with two bows, blown to the side
  const tail = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; tail.push(kx + t * 8, ky + 7.2 + t * 2.8 + Math.sin(t * 6.5 + f * 1.6) * 0.9); }
  g.line(tail, P.k, { w: 0.24 });
  for (const [k, c] of [[2, P.r], [5, P.y], [8, P.r]]) { // each bow is two crossed stitches in thick thread
    const x = tail[k * 2], y = tail[k * 2 + 1];
    g.line([x - 1, y - 1, x + 1, y + 1], c, { w: 0.62, dash: 3 });
    g.line([x - 1, y + 1, x + 1, y - 1], c, { w: 0.62, dash: 3 });
  }
  g.outline(g.where((x, y) => Math.abs(x - kx) / 6.2 + Math.abs(y - ky) / (y < ky ? 6.2 : 8) < 1, (x, y) => ((x + 0.5 < kx) === (y + 0.5 < ky) ? P.r : P.y)), P.L);
  g.blit(S.FOX_WALK[f === 2 ? 1 : 0], 1, 10, P, { outline: P.L });
  g.blit(S.HOG_SMALL, 24, 20 - (f === 1 ? 1 : 0), P, { outline: P.L });
}

// 10 — home again: the window is lit and the hedgehog has moved in
function home(g, f, P) {
  g.rect(0, 0, GW, GH, P.b);
  g.outline(g.blit(['..YY..', '.YY...', 'YYY...', 'YYY...', 'YYY...', '.YYY.Y', '..YYYY', '...YY.'], 1, 11, P), P.y);
  for (const [x, y] of [[41, 12], [38, 16], [2, 21], [42, 19], [6, 20]]) g.set(x, y, (x + f) % 3 ? P.Y : P.w);
  meadow(g, P, 25, 0.4);
  g.outline(g.where((x, y) => Math.abs(x - 22) < 14 + Math.max(0, y - 20) ** 1.4 * 0.5 && y > 4 && y < 26, (x, y) => ((x * 3 + Math.floor(y / 4)) % 7 === 0 ? P.n : P.N)), P.L);
  const blobs = [[6, 4, 5.6], [15, 2, 7], [26, 2, 7], [37, 4, 5.6]];
  g.outline(g.where((x, y) => blobs.some(([a, b, r]) => dist(x, y, a, b) < r), (x, y) => ((x * 5 + y * 3) % 7 === 0 ? P.l : P.g)), P.G);
  const glow = f === 1 ? P.y : P.Y;
  g.outline(g.where((x, y) => Math.abs(x - 15.5) < 7 && y > 9 && y < 26 && ((x - 15.5) / 7) ** 2 + ((Math.min(y, 16) - 16) / 6.6) ** 2 < 1, glow), P.L);
  g.outline(g.where((x, y) => dist(x, y, 29.5, 15.5) < 6.2, (x, y) => (x === 29 || y === 15 ? P.n : glow)), P.L); // round window with its cross bars
  g.where((x, y) => y > 25.4 && Math.abs(x - 15.5) < 7 + (y - 25) * 1.2, P.y); // light on the grass
  const fox = S.FOX_FRONT.map((r) => r.slice(0, 11));
  actor(g, P, fox, 10, 12, f === 2 ? 5 : -1);
  actor(g, P, S.HOG_FACE, 24, 12, f === 1 ? 4 : -1);
}

export const SCENES = [leaving, bridge, rain, apple, mountain, stars, leafBoat, sea, kite, home];

// ---------------------------------------------------------------- small surprises from round two on
const OWL = ['N.....N', 'NNNNNNN', 'NyyNyyN', 'NykNkyN', 'NNNoNNN', 'NsssssN', '.NsssN.'];
const SNAIL = ['.rrrr...', 'rryyrr.k', 'ryrryr.t', 'ryyyyrtt', '.rrrrttt', 'tttttttt'];
const EGGS = [
  (P) => [['..b.....', '.bbb....', 'bkbbb...', '.ybbbbb.', '...bbb.b', '....n...'], { b: P.B, k: P.k, y: P.y, n: P.n }], // bird
  (P) => [['..www...', '.wwwwww.', 'wwwwwwww', '.wwwwww.'], { w: P.w }], // cloud
  // shooting star
  (P) => [['......Y.', '.....YyY', '...Y..Y.', '..Y.....', '.Y......', 'Y.......'], { Y: P.Y, y: P.y }],
  (P) => [['rr.k.rr.', 'rprkrpr.', '.rrkrr..', '.rrkrr..', 'rpr.rpr.', '.r...r..'], { r: P.r, p: P.p, k: P.k }], // butterfly
  (P) => [['.k.', 'rkr', 'kkk', 'rkr'], { r: P.r, k: P.k }], // ladybird
  (P) => [['.rrr.', 'rrrrr', 'rrrrr', 'rrrrr', '.rrr.', '..n..', '.nnn.', '.nnn.'], { r: P.r, n: P.n }], // balloon
];

/** Put one surprise where there is room: on bare cloth, or in an evenly stitched sky. */
function egg(g, index, P) {
  const r = new Rand(index * 6151 + 17);
  const sky = g.get(0, 0) === P.b ? P.b : -1;
  const scene = index % 10;
  if (scene === 9) { g.blit(OWL, r.int(8, 28), 1, P, { outline: P.L }); return true; } // an owl in the crown
  if (scene === 2) { g.blit(SNAIL, r.int(32, 35), 19, P, { outline: P.L }); return true; } // a snail enjoying the rain
  const order = (scene === 5 ? [EGGS[1], EGGS[2]] : EGGS).map((e) => [r.next(), e]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  for (const make of order) {
    const [map, pal] = make(P);
    const w = Math.max(...map.map((q) => q.length)), h = map.length;
    const flip = r.chance(0.5);
    for (let n = 0; n < 90; n++) {
      const x = r.int(scene === 5 ? 15 : 0, GW - w), y = r.int(0, n < 60 ? 13 : 20);
      let free = true;
      for (let j = -1; j <= h && free; j++) for (let i = -1; i <= w; i++) { const c = g.get(x + i, y + j); if (c !== -1 && c !== sky && !(scene === 5 && (c === P.w || c === P.B))) { free = false; break; } }
      for (const l of g.lines) for (let i = 0; i < l.pts.length && free; i += 2) if (l.pts[i] > x - 2 && l.pts[i] < x + w + 2 && l.pts[i + 1] > y - 2 && l.pts[i + 1] < y + h + 2) free = false;
      if (!free) continue;
      g.blit(map, x, y, pal, { flip, outline: P.L });
      return true;
    }
  }
  return false;
}

/** The stretch before the first picture: a small band of motifs, seen at the left edge at the start. */
export function drawCover() {
  const g = new Grid(), P = SEASONS[0].pal;
  g.outline(g.blit(S.TULIP, 38, 1, P), P.L);
  g.outline(g.blit(S.HEART, 37, 11, P), P.L);
  g.outline(g.blit(S.TULIP.map((r) => r.replaceAll('r', 'y')), 38, 19, P), P.L);
  return g;
}

/** @param index running cell number; decides the surprise so it stays put between frames */
export function drawScene(i, f = 0, season = 0, index = i) {
  const g = new Grid();
  const P = SEASONS[season % SEASONS.length].pal;
  SCENES[i % SCENES.length](g, 0, P);
  if (season > 0) {
    // find the spot on the resting frame, then repeat it on the moving ones
    if (f === 0) egg(g, index, P);
    else { const h = new Grid(); SCENES[i % SCENES.length](h, f, P); egg(h, index, P); return h; }
  } else if (f) { const h = new Grid(); SCENES[i % SCENES.length](h, f, P); return h; }
  return g;
}
