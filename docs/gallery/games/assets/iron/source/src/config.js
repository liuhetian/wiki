// Shared dimensions. World: X runs along the cloth strip (left to right on screen), Z across it
// (down on screen), Y up. One cell of cloth is CELL_W × CELL_D with its embroidery in the middle.
export const CELL_W = 18;
export const CELL_D = 12;
export const STITCH = 0.335; // size of one cross stitch
export const BORDER = { hx: 8.42, hz: 5.36 }; // half extents of the running-stitch frame

// ironing state grid, one per cell
export const MASK_W = 180;
export const MASK_H = 120;
export const DONE_R = 0.28; // residual wrinkle below this counts as ironed

// rollers at both ends: cloth leaves the table at |x| = ROLL.start, climbs and wraps over the top
const beta = 0.9;
const R = 0.72;
const r2 = 0.7;
export const ROLL = {
  start: 10.75,
  R, r2, beta,
  L: (R * (1 + Math.cos(beta)) - r2 * (1 - Math.cos(beta))) / Math.sin(beta),
};
ROLL.centerX = ROLL.start + r2 * Math.sin(beta) + ROLL.L * Math.cos(beta) + R * Math.sin(beta);

// soleplate outline: an uneven capsule, wide heel at the back, narrow nose in front
// (`back`: heel circle centre on the local axis). The model is built at size 1 and scaled up.
export const IRON_SCALE = 1.12;
export const SOLE_1 = { r1: 1.28, r2: 0.34, h: 2.5, back: -1.05 };
export const SOLE = Object.fromEntries(Object.entries(SOLE_1).map(([k, v]) => [k, v * IRON_SCALE]));

export const COLORS = {
  table: 0xc9b79a,
  linen: 0xe8dfcc,
  linenDark: 0xc4b9a2,
  fox: 0xd9642b,
  indigo: 0x2f4a7a,
  moss: 0x6a8f4e,
  mustard: 0xe0b23c,
  rose: 0xc94f6d,
  ink: 0x3b3330,
  enamel: 0x8fc9b5,
  wood: 0xa9774a,
  silver: 0xd9dde0,
};

// cloth per round: base colour, shaded colour, border thread, uncoloured stitches and outlines, weave style (0 linen, 1 denim twill, 2 gingham)
export const CLOTHS = [
  { key: 'linen', base: 0xe8dfcc, dark: 0xc4b9a2, thread: 0xc94f6d, raw: 0xe6dcc7, rawLine: 0xa3967d, style: 0 },
  { key: 'denim', base: 0x5d7ba6, dark: 0x3f5a85, thread: 0xf7f1e3, raw: 0x7f9cc6, rawLine: 0xb9cae4, style: 1 },
  { key: 'gingham', base: 0xf3ebe0, dark: 0xd2c3b8, thread: 0x2f4a7a, raw: 0xf0dcd4, rawLine: 0xb5838a, style: 2, check: 0xd77075 },
  { key: 'sage', base: 0xcdd7bd, dark: 0xa3b08f, thread: 0xd9642b, raw: 0xcbd4ba, rawLine: 0x86956f, style: 0 },
];
