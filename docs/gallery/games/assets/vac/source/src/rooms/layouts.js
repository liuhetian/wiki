import { P, rgb, CYAN, MAGENTA, GREEN, AMBER, VIOLET, WHITE } from '../palette.js';
import { distance } from '../world/collide.js';
import * as F from './furniture.js';
import * as G from './furniture2.js';
import * as Live from './live.js';
import { makeTrack } from '../events/train.js';

/**
 * The seven rooms, in the order they come round. Each layout places furniture with its Kit and
 * leaves notes for the rest of the room builder:
 *   L.heaps  [x, z, radius]      good places for a big pile (under tables)
 *   L.spills [x, z, ry]          a tipped jar pours beans out here
 *   L.covers { x, z, w, d, h }   table tops the cat has to duck under
 *   L.clear  [x, z, radius]      no beans here (a scale to drive onto, slippers)
 *   L.after  functions run once the event has claimed its spot
 *   L.live   functions (room) => object with update(dt) / dispose(), for things that move
 * `s` is the side away from the exit door, so big pieces and the door never compete.
 */
export const ROOMS = [
  { id: 'living', name: '客厅', accent: P.cyan, bean: CYAN, floor: 0, layout: living },
  { id: 'kitchen', name: '厨房', accent: P.amber, bean: AMBER, floor: 1, layout: kitchen },
  { id: 'kids', name: '儿童房', accent: P.magenta, bean: MAGENTA, floor: 0, layout: kids },
  { id: 'study', name: '书房', accent: P.green, bean: GREEN, floor: 0, layout: study },
  { id: 'bath', name: '浴室', accent: P.violet, bean: VIOLET, floor: 2, layout: bath },
  { id: 'hall', name: '走廊', accent: P.white, bean: WHITE, floor: 0, layout: hall, size: [13, 34] },
  { id: 'sun', name: '阳光房', accent: P.green, accent2: P.amber, bean: GREEN, floor: 1, layout: sunroom },
];

const PI = Math.PI;
/** Rotation that faces away from side wall `s`, turned a little toward the camera. */
const inward = (s, tilt = 0) => -s * (PI / 2 - tilt);

/** Tall window on a side wall: outline, cross bars, sill. */
export function windowFrame(L, s, z, w = 5, y0 = 1.5, y1 = 5.6) {
  const { k, hx } = L, x = s * (hx + 0.05);
  const loop = (a, b, c, d, g) => k.path([[x, a, z - c], [x, a, z + c], [x, b, z + c], [x, b, z - c]], g, { closed: true });
  loop(y0, y1, w / 2, 0, 0.75);
  loop(y0 + 0.16, y1 - 0.16, w / 2 - 0.16, 0, 0.3);
  k.seg([x, y0, z], [x, y1, z], 0.6);
  k.seg([x, (y0 + y1) / 2 + 0.5, z - w / 2], [x, (y0 + y1) / 2 + 0.5, z + w / 2], 0.6);
  k.seg([x - s * 0.35, y0 - 0.1, z - w / 2 - 0.25], [x - s * 0.35, y0 - 0.1, z + w / 2 + 0.25], 0.6);
  // the night outside: a thin moon in one pane, two stars in others
  const W = { color: rgb(P.white), width: 0.05 }, o = x + s * 0.5, my = (y0 + y1) / 2 + 1.1, mz = z - w * 0.24, moon = [];
  for (let i = 0; i <= 10; i++) { const a = 0.7 + (i / 10) * 4.0; moon.push([o, my + Math.sin(a) * 0.4, mz + Math.cos(a) * 0.4]); }
  for (let i = 10; i >= 0; i--) { const a = 0.95 + (i / 10) * 3.5; moon.push([o, my + 0.04 + Math.sin(a) * 0.32, mz + 0.13 + Math.cos(a) * 0.32]); }
  k.path(moon, 0.8, { closed: true, ...W });
  for (const [a, b, q] of [[0.27, 0.55, 0.16], [0.36, -0.75, 0.11]]) { const sy = (y0 + y1) / 2 + b, sz = z + w * a; k.seg([o, sy - q, sz], [o, sy + q, sz], 0.8, W); k.seg([o, sy, sz - q], [o, sy, sz + q], 0.8, W); }
  L.window = { x: x, z, s, y: (y0 + y1) / 2 };
}

/** Framed picture on the far wall. */
function picture(L, x, y, w, h, draw) {
  const { k, hz } = L, z = -hz + 0.02;
  k.path([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], 0.6, { closed: true });
  draw?.(x, y, w, h, z);
}

/**
 * Find a free spot for a disc of radius `r`: clear of furniture by at least a robot and a bit,
 * or snug against a wall. Returns [x, z] or null.
 */
export function findSpot(L, r, { wall = false, tries = 160, keep = 2.9, far = 3.4 } = {}) {
  const { hx, hz } = L;
  const solids = L.k.obstacles.filter((o) => !o.wall && !o.soft);
  const [ox, oz] = L.k.origin;
  const rails = L.track ? makeTrack(L.track).pts : [];
  for (let i = 0; i < tries; i++) {
    let x = L.r.float(-hx + r, hx - r), z = L.r.float(-hz + r, hz - r);
    const snug = wall || L.r.chance(0.5);
    if (snug) {
      const e = L.r.int(0, 2);
      if (e === 0) x = -hx + r + 0.1; else if (e === 1) x = hx - r - 0.1; else z = -hz + r + 0.1;
    }
    const gapX = hx - Math.abs(x) - r, gapZ = Math.min(hz - z, hz + z) - r;
    if ((gapX > 0.15 && gapX < keep) || (gapZ > 0.15 && gapZ < keep)) continue;
    if (Math.hypot(x - L.ex, z + hz) < r + far || Math.hypot(x - L.en, z - hz) < r + far + 0.8) continue;
    if (distance(solids, x + ox, z + oz) < r + keep) continue;
    if (rails.some(([a, b]) => Math.hypot(a - x, b - z) < r + 0.9)) continue;
    return [x, z];
  }
  return null;
}

// ------------------------------------------------------------------ rooms
function living(L) {
  const { k, r, hx, hz, s } = L;
  const sx = s * r.float(5.0, 6.2), first = L.index === 1; // the very first room keeps the classic set
  const corner = !first && r.chance(0.4), round = !first && !corner && r.chance(0.5);
  if (corner) k.in(sx, 0, -hz + 2.0, 0, () => G.sectional(k, s)); else k.in(sx, 0, -hz + 2.0, 0, () => F.sofa(k, 8.6));
  L.sofa = { x: sx, z: -hz + 2.2, y: 1.66, ry: 0, w: 8.6 };
  const tx = sx - s * (corner ? r.float(2.4, 3.2) : r.float(0, 0.8)), tz = -hz + (corner ? 9.4 : 8.6);
  k.in(tx, 0, tz, 0, () => {
    if (round) { for (const [q, g] of [[3.6, 0.42], [3.25, 0.2]]) k.path(Array.from({ length: 48 }, (_, i) => [Math.cos(i * 0.1309) * q, 0.012, Math.sin(i * 0.1309) * q]), g, { closed: true }); G.roundCoffee(k); }
    else { F.rug(k, 8.2, 5.6); F.table(k, 5.4, 3.5, 1.65); }
    k.cyl(0.36, 0.5, 0.3, 1.2, 1.65, 0.3, { line: rgb(P.amber), n: 20 }); // bowl
    k.box(1.3, 0.1, 0.9, -1.1, 1.65, 0.2, { ry: 0.3, r: 0.04, gain: 0.7 }); // magazine
    k.box(0.35, 0.1, 0.95, -0.1, 1.65, -0.5, { ry: -0.5, r: 0.06, gain: 0.7, line: rgb(P.magenta) }); // remote
  });
  L.heaps.push([tx, tz, 2.5]);
  L.covers.push({ x: tx, z: tz, w: 5.4, d: 3.5, h: 1.65 });
  const lamp = first ? 0 : r.int(0, 2);
  k.in(s * (hx - 1.5), 0, -hz + 1.5, 0, () => [() => F.floorLamp(k), () => G.arcLamp(k, -s), () => G.ballLamp(k)][lamp]());
  const tv = first || r.chance(0.5);
  k.in(-s * (hx - (tv ? 1.9 : 1.7)), 0, r.float(0.5, 2.2), inward(-s, 0.5), () => (tv ? F.tv(k) : G.tube(k)));
  if (!L.roomy) {
    k.in(s * (hx - 1.4), 0, hz - 1.5, 0, () => F.plant(k, r, r.pick([0, 3]), 1.15));
    if (r.chance(0.6)) k.in(L.ex - s * -4.6, 0, -hz + 0.8, 0, () => (Math.abs(L.ex + s * 4.6 - sx) > 8 ? F.plant(k, r, 1, 0.8) : null));
  }
  picture(L, sx - 1.6, 3.5, 2.4, 1.7, (x, y, w, h, z) => { k.path([[x - 0.9, y + 0.3, z], [x - 0.25, y + 1.15, z], [x + 0.1, y + 0.7, z], [x + 0.45, y + 1.05, z], [x + 0.95, y + 0.3, z]], 0.4, { width: 0.05 }); });
  picture(L, sx + 1.5, 3.8, 1.5, 1.5, (x, y, w, h, z) => k.path(Array.from({ length: 21 }, (_, i) => [x + Math.cos(i * 0.3142) * 0.45, y + 0.75 + Math.sin(i * 0.3142) * 0.45, z]), 0.4, { width: 0.05 }));
  windowFrame(L, s, r.float(-1, 1.5));
}

function kitchen(L) {
  const { k, r, hx, hz, s } = L;
  const w = r.float(8, 9);
  // counter and fridge along the far wall
  k.in(s * (hx - 3.3 - w / 2), 0, -hz + 1.3, 0, () => F.counter(k, w));
  k.in(s * (hx - 1.65), 0, -hz + 1.5, 0, () => F.fridge(k));
  L.live.push((room) => Live.lightPool(room, s * (hx - 1.65) + 1.2, -hz + 2.92, s * 0.12 - 0.1, 1.1, 4.6, P.lamp, 0.07));
  const tx = s * r.float(1.5, 3.2), tz = r.float(-0.2, 0.8), round = L.index !== 2 && r.chance(0.45);
  k.in(tx, 0, tz, 0, () => {
    if (round) F.roundTable(k, 2.6, 2.75); else F.table(k, 7.0, 4.2, 2.75);
    k.cyl(0.2, 0.28, 0.55, 1.6, 2.75, 0.5, { line: rgb(P.white), n: 14 });
    k.cyl(0.6, 0.85, 0.22, -0.4, 2.75, -0.2, { gain: 0.8 });
    k.cyl(0.13, 0.13, 0.9, -1.9, 2.75, 0.4, { line: rgb(P.green), n: 12, top: 0 });
    k.cyl(0.13, 0.06, 0.4, -1.9, 3.65, 0.4, { line: rgb(P.green), n: 12, foot: 0 });
  });
  if (round) for (const a of [0.3, 2.5, 4.4]) k.in(tx + Math.cos(a) * 4.7, 0, tz + Math.sin(a) * 4.4, a, () => G.stool(k));
  else for (const e of [1, -1]) k.in(tx + e * 4.35, 0, tz + r.float(-0.5, 0.5), -e * PI / 2 + r.float(-0.2, 0.2), () => F.chair(k));
  L.heaps.push([tx, tz, 2.7]);
  L.covers.push({ x: tx, z: tz, w: round ? 5 : 7, d: round ? 5 : 4.2, h: 2.75 });
  // the tipped jar, pouring toward the middle of the room
  const jx = -s * (hx - 2.3), jz = -hz + r.float(5.5, 7), jr = s * r.float(0.7, 1.1);
  k.in(jx, 0, jz, jr, () => F.jar(k));
  L.spills.push([jx, jz, jr]);
  if (L.index === 2 || r.chance(0.5)) {
    // breakfast nook: the small sofa where the cat waits in room 2
    const z = hz - r.float(4.2, 4.8), x = -s * (hx - 1.95);
    k.in(x, 0, z, inward(-s, 0.16), () => F.sofa(k, 6.0, { seats: 2, pillows: false }));
    L.sofa = { x, z, y: 1.66, ry: inward(-s, 0.16), w: 6.0 };
  }
  // pendant rail with pans above the counter
  const cx = s * (hx - 3.3 - w / 2), cupboards = L.index !== 2 && r.chance(0.5);
  if (cupboards) k.in(cx, 0, -hz + 1.3, 0, () => G.wallUnits(k, w * 0.8));
  else k.seg([cx - 2.4, 4.9, -hz + 0.3], [cx + 2.4, 4.9, -hz + 0.3], 0.8);
  for (let i = 0; i < 5 && !cupboards; i++) {
    const x = cx - 2 + i, q = 0.26 + (i % 3) * 0.07, y = 4.9 - 0.75 - q;
    k.seg([x, 4.9, -hz + 0.32], [x, y + q, -hz + 0.32], 0.6, { width: 0.05 });
    k.path(Array.from({ length: 21 }, (_, j) => [x + Math.cos(j * 0.3142) * q, y + Math.sin(j * 0.3142) * q, -hz + 0.34]), 0.6, { width: 0.05 });
  }
  windowFrame(L, s, r.float(2.5, 4.5), 4.4);
  // a round clock on the far wall; it is ten past two in the morning
  const qx = (L.ex + cx - s * w / 2) / 2, qy = 4.4, qz = -hz + 0.06, white = { color: rgb(P.white), width: 0.06 };
  for (const [q, g] of [[0.95, 0.9], [0.8, 0.3]]) k.path(Array.from({ length: 32 }, (_, i) => [qx + Math.cos(i * 0.19635) * q, qy + Math.sin(i * 0.19635) * q, qz]), g, { closed: true });
  for (let i = 0; i < 12; i++) { const a = i * PI / 6, q = i % 3 ? 0.72 : 0.64; k.seg([qx + Math.sin(a) * q, qy + Math.cos(a) * q, qz], [qx + Math.sin(a) * 0.78, qy + Math.cos(a) * 0.78, qz], 0.6, white); }
  for (const [a, q, wd] of [[PI * 0.36, 0.38, 0.09], [PI / 3, 0.62, 0.06]]) k.seg([qx, qy, qz], [qx + Math.sin(a) * q, qy + Math.cos(a) * q, qz], 1, { ...white, width: wd });
}

function kids(L) {
  const { k, r, hx, hz, s } = L;
  const tentX = s * (hx - 3.4), tentZ = -hz + 3.4;
  k.in(tentX, 0, tentZ, -s * 0.35, () => F.tent(k));
  // track: a big loop in the open middle
  L.track = { x: s * r.float(-1.5, 0.5), z: r.float(1.6, 2.4), a: r.float(5.4, 6.2), b: r.float(3.5, 4.0) };
  // a castle of blocks against the wall by the door
  const bx = -s * (hx - 2.3), bz = -hz + r.float(6.2, 7.4);
  k.in(bx, 0, bz, r.float(-0.2, 0.2), () => {
    const C = [P.magenta, P.amber, P.cyan, P.green, P.violet];
    k.in(-0.85, 0, 0, 0, () => F.block(k, 1.5, 'A', C[0], 0.12));
    k.in(0.95, 0, 0.1, 0, () => F.block(k, 1.5, 'B', C[1], -0.2));
    k.in(0.05, 1.5, 0, 0, () => F.block(k, 1.4, 'C', C[2], 0.3));
    k.in(0.05, 2.9, 0, 0, () => F.block(k, 0.95, '☆', C[4], -0.25));
    k.solidBox(3.5, 1.9, 0, 0);
  });
  k.in(s * 1.2, 0, -hz + 1.15, 0, () => F.chest(k));
  if (!L.roomy) {
    k.in(s * (hx - 1.5), 0, hz - 3.2, 0, () => { F.block(k, 1.3, 'Z', P.cyan, 0.5); k.solidRound(0.95, 0, 0); });
  }
  // somebody to keep the chest company
  const toy = r.int(0, 2);
  k.in(-s * (hx - 1.6), 0, hz - 3.4, s * 0.5, () => [() => G.teddy(k, r.pick([P.amber, P.cyan])), () => G.rocket(k), () => G.beachBall(k)][toy]());
  // bunting on the far wall
  const pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([s * (-4 + t * 15), 5.2 - Math.sin(t * PI * 3) ** 2 * 0.5, -hz + 0.1]); }
  k.path(pts, 0.5, { width: 0.05 });
  for (let i = 1; i < 24; i += 2) {
    const [x, y, z] = pts[i];
    k.path([[x - 0.26, y, z], [x, y - 0.6, z], [x + 0.26, y, z]], 0.75, { color: rgb([P.cyan, P.amber, P.green, P.violet, P.magenta][(i >> 1) % 5]), width: 0.055 });
  }
  windowFrame(L, -s, r.float(1.5, 3.5), 4.4);
}

function study(L) {
  const { k, r, hx, hz, s } = L;
  const dx = s * r.float(4.6, 5.6);
  k.in(dx, 0, -hz + 1.75, 0, () => F.desk(k, 7.4, 3.2, 2.75));
  L.heaps.push([dx, -hz + 1.75, 1.9]);
  L.covers.push({ x: dx, z: -hz + 1.75, w: 7.4, d: 3.2, h: 2.6 });
  L.live.push((room) => Live.screen(room, dx, 2.75, -hz + 1.2));
  const cx = dx + r.float(-1, 1), cz = -hz + r.float(6.8, 7.4);
  let seat = null;
  k.in(cx, 0, cz, 0, () => { seat = k.solidRound(1.15, 0, 0); });
  L.live.push((room) => Live.swivel(room, cx, cz, seat));
  k.in(s * (hx - 1.0), 0, r.float(1.8, 2.6), inward(s), () => F.bookshelf(k, r, 5.4, 5.6));
  const scope = r.chance(0.5);
  k.in(-s * (hx - (scope ? 1.5 : 1.1)), 0, -hz + r.float(6.4, 7.4), 0, () => (scope ? G.telescope(k) : F.globe(k)));
  k.in(-s * r.float(4.2, 5.4), 0, r.float(1.4, 2.6), r.float(0, 1), () => F.books(k, r, 7));
  if (!L.roomy) k.in(-s * (hx - 1.3), 0, hz - 3.6, 0, () => F.books(k, r, 4));
  k.in(dx + s * 5.2, 0, -hz + 1.0, 0, () => F.bin(k, r));
  picture(L, dx - 2.4, 5.0, 1.3, 1.6);
  windowFrame(L, -s, r.float(0.5, 2), 4.8);
}

function bath(L) {
  const { k, r, hx, hz, s } = L;
  const tx = s * (hx - 3.9), tz = -hz + 1.95;
  k.in(tx, 0, tz, 0, () => F.tub(k));
  L.live.push((room) => Live.bathWater(room, tx, tz, s));
  k.in(-s * (hx - 1.2), 0, r.float(-2.6, -1.4), inward(-s, 0.2), () => F.basin(k));
  k.in(-s * (hx - 1.8), 0, hz - r.float(3.6, 4.2), inward(-s, 0.25), () => F.toilet(k));
  const mx = tx - s * 1.0, mz = tz + 4.3;
  k.in(mx, 0, mz, r.float(-0.06, 0.06), () => F.rug(k, 4.2, 2.6, 0.6));
  const wx0 = s * r.float(3.6, 5.0), wz0 = r.float(2.6, 4.2), wr = r.float(-0.4, 0.4);
  L.clear.push([wx0, wz0, 1.85]);
  L.live.push((room) => Live.scale(room, wx0, wz0, wr));
  const wash = r.chance(0.5), bz = r.float(2.2, 3.4);
  if (wash) { const a = inward(s, 1.05); k.in(s * (hx - 1.8), 0, bz, a, () => G.washer(k)); L.live.push((room) => Live.drum(room, s * (hx - 1.8), bz, a)); } // turned so its window faces the player
  else k.in(s * (hx - 1.25), 0, bz, 0, () => F.basket(k));
  if (!L.roomy) k.in(s * 0.6, 0, -hz + 0.95, 0, () => F.plant(k, r, 1, 0.85));
  // shower curtain rail and hanging towels
  k.path([[tx - 3.5, 6.2, tz - 1.6], [tx - 3.5, 6.2, tz + 1.6], [tx + 3.5, 6.2, tz + 1.6], [tx + 3.5, 6.2, tz - 1.6]], 0.45);
  const cx = tx - s * 3.3;
  for (let i = 0; i < 5; i++) k.curve([[cx, 6.2, tz + 1.5 - i * 0.3], [cx + 0.1, 4.6, tz + 1.45 - i * 0.3], [cx - 0.08, 3.0, tz + 1.5 - i * 0.3], [cx + 0.05, 2.0, tz + 1.46 - i * 0.3]], 0.4, { width: 0.05 });
  const wx = -s * 1.0;
  for (const [o, h, c] of [[0, 1.8, P.cyan], [1.3, 1.4, P.magenta]]) {
    const x = wx + o * s + s * 2.6;
    k.path([[x - 0.5, 4.6, -hz + 0.12], [x + 0.5, 4.6, -hz + 0.12], [x + 0.5, 4.6 - h, -hz + 0.12], [x - 0.5, 4.6 - h, -hz + 0.12]], 0.7, { closed: true, color: rgb(c) });
    k.seg([x - 0.5, 4.8 - h, -hz + 0.13], [x + 0.5, 4.8 - h, -hz + 0.13], 0.4, { color: rgb(c), width: 0.05 });
  }
  k.seg([wx + s * 2.6 - 0.9, 4.65, -hz + 0.15], [wx + s * 3.9 + 0.9, 4.65, -hz + 0.15], 0.8);
  if (L.needWindow) windowFrame(L, s, 1, 3.6, 3.4, 5.6);
}

function hall(L) {
  const { k, r, hx, hz } = L;
  const C = [P.white, P.cyan, P.magenta, P.amber, P.green, P.violet];
  const bare = r.pick([1, -1]);
  // shoes along both walls, toes to the wall, with gaps wide enough to park in
  for (const e of [1, -1]) {
    let z = -hz + r.float(5.6, 7);
    while (z < hz - 5.5) {
      const n = r.int(2, 3);
      for (let i = 0; i < n && z < hz - 5.5; i++) {
        if (L.roomy && e === bare && z > -6.5 && z < 7.5) { z += 2.05; continue; } // leave a stretch of wall for the event
        k.in(e * (hx - 1.2), 0, z, e * (PI / 2 - 0.42) + r.float(-0.14, 0.14), () => F.shoes(k, r.pick([0, 0, 1, 2, 3]), r.pick(C)));
        z += 2.05;
      }
      z += r.float(3.6, 4.8);
    }
  }
  const s = L.ex > 0 ? -1 : 1;
  L.mirror = { x: s * 2.9, w: 4.4, h: 5.2 };
  L.live.push((room) => Live.mirror(room, L.mirror));
  const m = L.mirror, zf = -hz + 0.12;
  for (const g of [0, 0.2]) k.path([[m.x - m.w / 2 - g, 0.25, zf], [m.x + m.w / 2 + g, 0.25, zf], [m.x + m.w / 2 + g, m.h + g, zf], [m.x - m.w / 2 - g, m.h + g, zf]], g ? 0.5 : 1, { closed: true });
  const tree = r.chance(0.5);
  k.in(s * (hx - (tree ? 1.0 : 0.85)), 0, -hz + 2.6, 0, () => (tree ? G.coatTree(k) : F.umbrellas(k)));
  // runner: long stripes down the middle that pull the eye to the end
  k.path([[-1.9, 0.012, hz - 3], [-1.9, 0.012, -hz + 3.4], [1.9, 0.012, -hz + 3.4], [1.9, 0.012, hz - 3]], 0.4, { closed: true });
  for (let z = -hz + 5; z < hz - 4; z += 3.2) k.path([[0, 0.012, z - 1.0], [0.9, 0.012, z], [0, 0.012, z + 1.0], [-0.9, 0.012, z]], 0.2, { closed: true });
  // coats on pegs along both walls, hanging square to the camera; hung last, so they can leave
  // room for whatever the event put against a wall
  L.after.push(() => {
    const big = [L.stash, L.tank].filter(Boolean);
    for (const e of [1, -1]) {
      let z = -hz + r.float(4, 6);
      while (z < hz - 6) {
        const n = r.int(1, 2);
        if (!big.some((b) => Math.sign(b.x) === e && Math.abs(b.z - z - 0.5) < 4)) {
          k.seg([e * (hx - 0.05), 3.75, z - 0.7], [e * (hx - 0.05), 3.75, z + n * 1.1 - 0.4], 0.6);
          for (let i = 0; i < n; i++) k.in(e * (hx - 0.82), 0, z + i * 1.1, 0, () => G.coat(k, r.int(0, 2), r.pick(C.slice(1)), e));
        }
        z += r.float(6.5, 9);
      }
    }
  });
  if (L.needWindow) windowFrame(L, 1, 2, 4.4, 2.4, 5.6);
}

function sunroom(L) {
  const { k, r, hx, hz, s } = L;
  const A = rgb(P.amber);
  // tall garden windows along the far wall
  for (let i = -2; i <= 2; i++) {
    const x = i * 5.6;
    if (Math.abs(x - L.ex) < 4.6) continue;
    k.path([[x - 2.3, 2.5, -hz], [x - 2.3, 5.4, -hz], ...Array.from({ length: 13 }, (_, j) => { const a = PI - (j / 12) * PI; return [x + Math.cos(a) * 2.3, 5.4 + Math.sin(a) * 1.3, -hz]; }), [x + 2.3, 2.5, -hz]], 0.5, { color: A });
    k.seg([x, 2.5, -hz], [x, 6.7, -hz], 0.3, { color: A }); k.seg([x - 2.3, 4.6, -hz], [x + 2.3, 4.6, -hz], 0.3, { color: A });
  }
  // beds of pots against the walls, a couple of islands
  const group = (x, z, n, dx, dz) => { for (let i = 0; i < n; i++) k.in(x + dx * i, 0, z + dz * i + r.float(-0.15, 0.15), r.float(0, 6), () => F.plant(k, r, (i + r.int(0, 5)) % 6, r.float(0.95, 1.25))); };
  group(s * (hx - 1.2), -hz + 1.4, 3, 0, 1.95);
  group(s * (hx - 3.4), -hz + 1.3, 2, -s * 2.0, 0);
  group(-s * (hx - 1.2), hz - 3.2, 2, 0, -1.95);
  L.tank = { x: -s * (hx - 1.55), z: -hz + r.float(6.2, 7.2), ry: inward(-s, 0.0) };
  L.live.push((room) => Live.tank(room, L.tank));
  const egg = r.chance(0.5);
  k.in(L.tank.x, 0, L.tank.z, L.tank.ry, () => k.solidBox(5.2, 2.4, 0, 0));
  k.in(s * r.float(5.6, 6.6), 0, r.float(0.6, 1.8), -s * 0.5, () => (egg ? G.eggChair(k) : F.armchair(k)));
  if (!L.roomy) {
    k.in(s * r.float(0.2, 1.0), 0, r.float(-1.8, -0.8), 0, () => F.plant(k, r, 5, 1.35));
    k.in(s * (hx - 1.1), 0, hz - 2.6, 0.6 * s, () => F.wateringCan(k));
  }
  windowFrame(L, s, r.float(2.2, 3.6), 5);
}
