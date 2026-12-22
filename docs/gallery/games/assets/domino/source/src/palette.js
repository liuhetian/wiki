// Colours from the hand-off document: raw wood, four primaries, white lacquer.
export const C = {
  floor: 0xe3dccb, // reads as #e3cfa8 once the warm light is on it
  seam: 0xc3b192, // reads as #c4ab80
  wood: 0xd8b98a,
  woodDark: 0xb98f5c,
  woodPale: 0xe6cfa4,
  bark: 0x8d6a47,
  red: 0xd94a3a,
  blue: 0x3f76cc, // reads as #3f6fb5 in the warm light
  yellow: 0xf2c230,
  green: 0x5fa868,
  white: 0xf5efe2,
  ink: 0x43352a,
  orange: 0xe8873a,
  pink: 0xe08a94,
  haze: 0xefe2c8,
  wall: 0xeadbc0,
};

// One lap of the rainbow, all in the same slightly chalky toy-paint register.
export const RAINBOW = [0xd94a3a, 0xe8873a, 0xf2c230, 0x8fba55, 0x5fa868, 0x3f9fa6, 0x3f6fb5, 0x7a62b0, 0xd0668f];

export const PRIMARIES = [C.red, C.blue, C.yellow, C.green];

// Shared dimensions (world units).
export const D = {
  W: 1, H: 2, T: 0.35, // a domino
  S: 0.9, // spacing, centre to centre
  LINK: 1.7, // 0.85 × height: anything further apart breaks the chain
  RATE: 12, // dominoes per second
  L: 46, // length of one stretch of floor
  HALF: 9, // the dashed route and the far limit for dominoes: beyond z = −HALF run the lane and the railway
  NEAR: 30, // limit on the near side: past the bottom of the screen in the default view, whatever its shape
  BACK: 8.2, // dominoes may start this far behind x0, where a tall screen still shows floor
  LANE: -10.4, // where the followers walk
  TRACK: -12.6, // toy railway along the far edge of the floor
  WALL: -25,
};
