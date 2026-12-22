// Numbers shared by several modules. World units: 1 ≈ 35 cm; the garden lies on the XZ plane, y up.

/** Sand rectangle (visible garden). The height map extends MARGIN further so strokes can run out. */
export const SAND = { w: 26, d: 17, margin: 0.9, round: 2.2 };

/** Real height of one unit stored in the height map. */
export const DEPTH = 0.1;

/** Light on the sand and on the stones: from the upper left of the default view, towards the scene. */
export const LIGHT = [-0.62, 0.66, -0.43];

/** Rake heads. `n` teeth, `sp` tooth spacing. */
export const HEADS = {
  narrow: { n: 5, sp: 0.3 },
  normal: { n: 7, sp: 0.34 },
  wide: { n: 9, sp: 0.36 },
};

/** Done when this share of the countable sand has been raked by the player. */
export const GOAL = 0.97;

/** Palette from the handoff document, display space. Ink value 0..1 runs along this ramp. */
export const PALETTE = {
  sandLit: '#f7f4ec',
  paper: '#f3efe6',
  groove: '#b9b4a8',
  pale: '#8f8b82',
  mid: '#55524c',
  dense: '#1c1b1a',
  red: '#c8321e',
};

/** Ink amount at which each palette colour sits (linear in the red channel). */
export const INK = { sandLit: 0, paper: 0.018, groove: 0.283, pale: 0.475, mid: 0.74, dense: 1 };
