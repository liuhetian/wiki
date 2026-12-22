/** Macaron sand colours from the handoff document. */
export const SAND = {
  pink: 0xf6b8c8, mint: 0xb8e0d2, taro: 0xcdb8f0, cream: 0xffe1a8,
  sky: 0xa8d4f6, peach: 0xffc9a8, white: 0xfaf6ee,
};
/** Stronger siblings, used only inside blocks (filling, veins, balls) and for tool handles. */
export const DEEP = {
  pink: 0xee8fa8, mint: 0x84c9b2, taro: 0xa98be0, cream: 0xf7c566,
  sky: 0x74b4ea, peach: 0xf5a074, white: 0xe9dfcf,
};
/** Very light backdrops: the sand colour with a lot of white. */
export const BACK = {
  pink: 0xfbe9ee, mint: 0xe6f4ee, taro: 0xefe9fa, cream: 0xfdf2dd,
  sky: 0xe3f0fa, peach: 0xfdeadf, white: 0xf4efe6,
};

export const LAYER = 0.21; // a block is pre-divided into layers this thick; cuts snap to them
export const FIELD = { solid: 0, rainbow: 1, roll: 2, star: 3, pyramid: 4, dome: 5, marble: 6, castle: 7, layers8: 8 };
export const TOOLS = ['knife', 'wave', 'press'];

// The eight blocks of one round. Colours are names so a new round can permute them.
const BASE = [
  { name: '草莓砖', shape: 'box', dims: [3.7, 2.8, 24], outer: 'pink', back: 'pink', field: 'solid', tool: 'knife', pal: [] },
  { name: '彩虹砖', shape: 'box', dims: [3.7, 2.8, 28], outer: 'mint', back: 'cream', field: 'rainbow', tool: 'knife',
    pal: ['taro', 'sky', 'mint', 'cream', 'peach', 'pink', 'white'] },
  { name: '瑞士卷', shape: 'roll', dims: [3.5, 3.3, 28], outer: 'white', back: 'mint', field: 'roll', tool: 'knife',
    pal: ['pink', 'white', 'pink!'] },
  { name: '星星饼干', shape: 'box', dims: [3.5, 3.1, 26], outer: 'taro', back: 'taro', field: 'star', tool: 'wave',
    pal: ['cream', 'white', 'taro'] },
  { name: '金字塔', shape: 'pyramid', dims: [4.5, 3.5, 28], outer: 'cream', back: 'sky', field: 'pyramid', tool: 'knife',
    pal: ['peach', 'white', 'pink'] },
  { name: '弹珠圆顶', shape: 'dome', dims: [4.7, 2.75, 26], outer: 'sky', back: 'peach', field: 'dome', tool: 'knife',
    pal: ['pink!', 'cream!', 'mint!', 'taro!', 'peach!', 'white'] },
  { name: '大理石', shape: 'box', dims: [3.5, 3.0, 24], len: 3.6, outer: 'peach', back: 'mint', field: 'marble', tool: 'press',
    pal: ['white', 'peach', 'peach!', 'pink'] },
  { name: '沙堡', shape: 'castle', dims: [4.6, 3.25, 27], outer: 'white', back: 'sky', field: 'castle', tool: 'knife', any: true,
    pal: ['pink', 'mint', 'cream', 'sky', 'taro'] },
];

const hex = (name) => (name.endsWith('!') ? DEEP[name.slice(0, -1)] : SAND[name]);

/**
 * Block list for a round. Round 0 is the table in the document; later rounds ("重来") keep shapes
 * and contents but permute the hues.
 */
export function makeRound(round = 0) {
  const hues = ['pink', 'mint', 'taro', 'cream', 'sky', 'peach'];
  const map = { white: 'white' };
  const to = hues.slice();
  if (round > 0) {
    // turn (and on odd rounds mirror) the colour wheel: every block keeps its own hue, and the first
    // block never repeats the hue it had last time
    if (round % 2) to.reverse();
    const lead = ['pink', 'cream', 'sky', 'mint', 'peach', 'taro'][round % 6];
    while (to[0] !== lead) to.push(to.shift());
  }
  hues.forEach((h, i) => { map[h] = to[i]; });
  const m = (n) => (n.endsWith('!') ? `${map[n.slice(0, -1)]}!` : map[n]);
  const blocks = BASE.map((b, i) => ({
    index: i, name: b.name, shape: b.shape, tool: b.tool, any: !!b.any,
    W: b.dims[0], H: b.dims[1], layers: b.dims[2], L: b.len ?? b.dims[2] * LAYER,
    field: FIELD[b.field],
    outer: hex(m(b.outer)), handle: b.outer === 'white' ? DEEP[map.sky] : DEEP[m(b.outer)],
    back: BACK[m(b.back)], pal: b.pal.map((n) => hex(m(n))),
  }));
  return blocks;
}

/** The striped block pressed from all eight colours at the end of a round. */
export function makeFinal(blocks) {
  return {
    index: 8, name: '八色砖', shape: 'box', tool: 'knife', any: true,
    W: 3.8, H: 2.9, layers: 24, L: 24 * LAYER, field: FIELD.layers8,
    outer: blocks[0].outer, handle: DEEP.taro, back: 0xf3eefa,
    pal: blocks.map((b, i) => (i === 7 ? 0xfffdf8 : b.outer)),
  };
}

/** A linear THREE.Color as a CSS colour. */
export const css = (c) => `#${c.getHexString()}`;
