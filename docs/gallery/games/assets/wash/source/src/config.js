// Layout of the courtyard (1 unit is about half a metre) and every colour used by more than one module.

export const TILE = 1.3;

export const YARD = {
  x0: -13, x1: 13, z0: -9.1, z1: 9.1,   // 20 x 14 tiles
  wallH: 5.0, wallT: 0.7,
  drain: { x: 0, z: 1.3, r: 0.62, dip: 0.2 },
};

export const POOL = { x: -7.3, z: -3.5, out: 3.35, inn: 2.75, h: 1.12, floorY: 0.1, water: 0.86 }; // out / inn: apothems

export const LOW = { x0: -3.2, x1: 3.1, z0: -6.9, z1: -6.1, h: 1.35, soil: 1.1 };

export const STEPS = { x0: 3.1, x1: 9.3, n: 5, rise: 0.42, tread: 0.86, zFront: -4.55 };
STEPS.top = STEPS.n * STEPS.rise;

export const DOOR = { x: 6.2, w: 2.3, h: 3.5, portalW: 4.0, portalH: 6.9 };

export const C = {
  skyTop: 0x4aa3e8, skyLow: 0xbfe3f7,
  wall: 0xf7f4ec, wallShade: 0xc9d6e8,
  cobalt: 0x1f4fa8, tileWhite: 0xf4f1e6, lemon: 0xf4d03f, terracotta: 0xc8643c,
  moss: 0x4d5a2a, mud: 0x7a7163,
  magenta: 0xd1337a, olive: 0x7d8f5a,
  water: 0xe8f6ff,
  gun: 0xf2c230, grip: 0x1d1f22,
  doorBlue: 0x1f5fc0, chairBlue: 0x2a6fd0,
};

/** Tile colourways: [background, main, accent, second]. One per region, rotated on every replay. */
export const PALETTES = [
  { name: '钴蓝柠檬', ground: [0xf4f1e6, 0x1f4fa8, 0xf4d03f, 0x7fb4e6], pool: [0xf4f1e6, 0x1a6fb5, 0xf4d03f, 0x63c3d6], steps: [0xf4f1e6, 0x1f4fa8, 0xc8643c, 0xf4d03f] },
  { name: '松石珊瑚', ground: [0xf6f1e4, 0x0f8a94, 0xf08a5d, 0x8fd6cf], pool: [0xf4f1e6, 0x1f4fa8, 0xf4d03f, 0x7fb4e6], steps: [0xf6f1e4, 0x0f8a94, 0xf4d03f, 0xf08a5d] },
  { name: '陶土靛蓝', ground: [0xf5eedd, 0xc2542f, 0x1f4fa8, 0xf0b54a], pool: [0xf4f1e6, 0x0f8a94, 0xf08a5d, 0x8fd6cf], steps: [0xf5eedd, 0x24408f, 0xf0b54a, 0xc2542f] },
  { name: '柠檬园', ground: [0xfaf4df, 0x2f8f57, 0xf6cf2e, 0x9fd48a], pool: [0xfaf4df, 0x1f4fa8, 0xf6cf2e, 0x9fd48a], steps: [0xfaf4df, 0x2f8f57, 0xe9683a, 0xf6cf2e] },
];
