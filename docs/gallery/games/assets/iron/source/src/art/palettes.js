// Thread colours. One palette per round of ten pictures; the keys are what the charts use.
const BASE = {
  o: 0xd9642b, // fox orange
  O: 0xb84e1f, // fox shade
  w: 0xfaf3e4, // white
  k: 0x3b3330, // ink: eyes, noses, ear tips
  L: 0x3b3330, // outlines; follows the cloth, so they stand out on any colour
  b: 0x2f4a7a, // indigo
  B: 0x6f9cc0, // water blue
  c: 0xb5d3dc, // pale blue
  g: 0x6a8f4e, // moss
  G: 0x476d3c, // deep green
  l: 0xa8c06c, // fresh green
  y: 0xe0b23c, // mustard
  Y: 0xf6dc8c, // pale yellow
  r: 0xc94f6d, // rose
  R: 0xa83750, // rose shade
  p: 0xeeb0b6, // pink
  n: 0xa9774a, // wood
  N: 0x7b5436, // bark
  h: 0x86664c, // hedgehog spines
  H: 0x5d4637, // spine tips
  t: 0xebc99a, // hedgehog face
  s: 0xeed6a2, // sand
  S: 0xd9b878, // wet sand
  u: 0xa9a59c, // rock
  U: 0x807c78, // rock shade
};

export const SEASONS = [
  { key: 'linen', pal: BASE },
  // autumn on denim
  { key: 'denim', pal: { ...BASE, L: 0xf6efe0, g: 0xd09a3a, G: 0xa8622c, l: 0xe6c060, r: 0xd9566a, b: 0x1d2c50, B: 0x8fbbd6, c: 0xcfe3ea, N: 0x8a5c3a, O: 0xc4581f } },
  // winter on gingham
  { key: 'gingham', pal: { ...BASE, L: 0x24365e, g: 0x5f8f86, G: 0x3c6a68, l: 0xdfeaf0, y: 0xe6bd4a, B: 0x6d9cc6, c: 0xc9dff0, s: 0xf0e6cf, S: 0xd8cba8 } },
  // spring on sage cotton
  { key: 'sage', pal: { ...BASE, g: 0x5d9a55, G: 0x3f7a48, l: 0xf0b2c2, r: 0xd94f78, p: 0xf7c9d2, y: 0xf0c548, N: 0x80593c } },
];
