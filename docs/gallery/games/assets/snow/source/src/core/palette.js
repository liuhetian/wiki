// These are paint colours, not what you see: the blue night light multiplies them, so each is
// lighter and greyer than the target in the design (a wall painted 0x7f86a4 ends up near #3a4468,
// a fir painted 0x4d7466 near #1f3a44).
// Night, cold blue, warm windows. Everything that is not a light source stays on the blue side;
// the plow truck's orange is the single exception the design asks for.
export const C = {
  skyTop: 0x141c3a,
  skyLow: 0x26335e,
  snow: 0xe2e9fa,
  snowShade: 0xc9d4f0,
  ice: 0x9fc0e6,
  road: 0x4a4b59,

  warm: 0xffc35a, // windows, street lamps
  beacon: 0xff5a3c,

  plow: 0xe8742a,
  plowDark: 0xb9551f,
  blade: 0xd9dde6,
  bladeDark: 0x8d97ad,
  metal: 0x5b6684,
  steel: 0x3b4560,
  tire: 0x1a2033,
  glass: 0x223056,
  white: 0xe6ecfb,

  pine: 0x456a5f,
  pineLight: 0x557d70,
  trunk: 0x3d4259,
  bark: 0x525a76,
  stone: 0x6f7893,

  walls: [0x767d9c, 0x6a7594, 0x848aa8, 0x5f6b8d, 0x8890ab, 0x6c8298, 0x7a7aa0],
  roofs: [0x3a425e, 0x434c68, 0x343d58],
  trim: 0xa3adcc,
  door: 0x47537f,
};

// Companion colour sets: cycle 0 is the first time a character appears, later cycles rotate.
export const OUTFITS = {
  postman: [
    { coat: 0x2f5fa8, dark: 0x1f3d73, bag: 0x9fb0d4, frame: 0x7fb4d8 },
    { coat: 0x2d8a93, dark: 0x1c5560, bag: 0xb3bfd8, frame: 0xb9a8e0 },
    { coat: 0x5d56b0, dark: 0x3a3679, bag: 0xa9c4d6, frame: 0x8fd0c8 },
  ],
  dog: [
    { fur: 0xd6def2, patch: 0x5b678c, scarf: 0x3f8fd0 },
    { fur: 0x6b7797, patch: 0xd3dbee, scarf: 0x8f7ddb },
    { fur: 0x9aa9cc, patch: 0x39435f, scarf: 0x43b0a8 },
  ],
  van: [
    { body: 0x3f8f9c, low: 0xdde5f5, rack: 0x46527a },
    { body: 0x5a6cc4, low: 0xdde5f5, rack: 0x3d4a6a },
    { body: 0x8a78c6, low: 0xd5def2, rack: 0x46527a },
  ],
  kid: [
    { suit: 0x6f63c9, dark: 0x3c3a78, hat: 0x8fd6e8, ski: 0xa9c8f0 },
    { suit: 0x2f93a8, dark: 0x1e5163, hat: 0xc2b3f0, ski: 0xd6e0f5 },
    { suit: 0x4c74cf, dark: 0x2b3f7a, hat: 0xa6e3d6, ski: 0xb9b2ea },
  ],
  deer: [
    { fur: 0x6a6f92, belly: 0xb6bfd9, antler: 0x9aa5c6, scarf: 0x3f9bb8 },
    { fur: 0x4f5c84, belly: 0xa7b4d4, antler: 0xb4bddb, scarf: 0x8b7ad6 },
    { fur: 0x8790b4, belly: 0xd0d8ec, antler: 0x7682a8, scarf: 0x4a7fd6 },
  ],
};
