import { Rand } from '../rand.js';
import { slippers } from './slippers.js';
import { dog } from './dog.js';
import { tank } from './tank.js';
import { twin } from './twin.js';
import { train } from './train.js';
import { stash } from './stash.js';
import { headlights } from './headlights.js';

/** Small happenings, one per room from room 3 on. */
export const EVENTS = { slippers, dog, tank, twin, train, stash, headlights };
const ORDER = Object.keys(EVENTS);

/** Event of room `index`: from room 3 on, a shuffled round of all seven, then another round. */
export function eventFor(index, seed) {
  if (index < 3 || !ORDER.length) return null;
  const n = ORDER.length, round = Math.floor((index - 3) / n), k = (index - 3) % n;
  return EVENTS[shuffled(round, seed)[k]];
}

const shuffled = (round, seed) => new Rand(seed + round * 977).shuffle([...ORDER]);
