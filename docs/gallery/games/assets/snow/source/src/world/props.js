import * as H from './houses.js';
import * as R from './roadside.js';

/*
 * Template library. Every prop is modelled once at start-up as plain arrays (several variants of
 * each), then stamped into the chunks; that keeps chunk creation to a memory copy.
 * Local frame: y = 0 is the snow surface, +Z faces the road.
 */
let lib = null;
/** Builds every template once. Roughly 30 ms. */
export function propLibrary() {
  if (lib) return lib;
  const many = (n, f, s = 1) => Array.from({ length: n }, (_, i) => f(s + i * 17, i));
  lib = {
    houses: [...many(6, H.cottage, 101), ...many(3, H.tallHouse, 301), ...many(3, H.wingHouse, 501), ...many(2, H.aFrame, 701), ...many(2, H.logCabin, 811), H.barn(905), ...many(2, H.shop, 951)],
    church: H.church(), gas: H.gasStation(), windmill: H.windmill(), cable: H.cableStation(), hut: H.fishingHut(),
    pines: many(7, R.pine, 11), dead: many(4, R.deadTree, 41), rocks: many(4, R.rock, 61), bushes: many(4, R.bush, 81),
    stake: R.stake(), signs: [R.sign(0), R.sign(1), R.sign(2)], fences: many(3, R.fence, 5), mailboxes: many(4, R.mailbox, 23),
    lampPost: R.lampPost(), lampGlow: R.lampGlow(), snowmen: many(2, R.snowman, 7), car: R.buriedCar(), wood: many(2, R.woodPile, 3), pole: R.pole(),
    bales: many(3, R.bales, 31), walls: many(3, R.stoneWall, 51), well: R.well(), bench: R.bench(), sleds: many(3, R.sled, 71), foot: R.footprint(),
    sailsGeo: R.sails().build(), cabinGeo: R.cabin().build(),
  };
  return lib;
}
