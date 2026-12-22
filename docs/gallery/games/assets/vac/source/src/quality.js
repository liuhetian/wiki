// One place for everything that differs between the three quality tiers. Touch screens start on mid.
const params = new URLSearchParams(location.search);
export const coarse = matchMedia('(pointer: coarse)').matches;
export const quality = params.get('q') ?? (coarse ? 'mid' : 'high');

export const TIER = {
  //      pixel ratio  MSAA        bloom levels  floor mirror  smear taps  wall mirror  roundness of organic shapes
  high: { dpr: 2,      samples: 4, levels: 6,    floor: 0.5,   smear: 5,   wall: 0.5,   round: 1,    farMirror: true },
  mid:  { dpr: 1.5,    samples: 2, levels: 6,    floor: 0.4,   smear: 3,   wall: 0.4,   round: 0.72, farMirror: false },
  low:  { dpr: 1,      samples: 0, levels: 5,    floor: 0.28,  smear: 3,   wall: 0.3,   round: 0.6,  farMirror: false },
}[quality] ?? { dpr: 1.5, samples: 2, levels: 6, floor: 0.4, smear: 3, wall: 0.4, round: 0.72, farMirror: false };

/** Segment count for a round shape on this tier. */
export const seg = (n, min = 6) => Math.max(min, Math.round(n * TIER.round));
