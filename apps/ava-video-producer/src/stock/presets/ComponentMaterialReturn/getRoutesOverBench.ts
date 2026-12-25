import { BENCH } from "./getMaterialBoardFromInput";
import type { Point } from "./getMaterialBoardFromInput";

/** The stretch over which an empty hand bends into the lane or out of it. */
const BEND = 60;
/** The points that stand for one bend. */
const NUM_BEND_STEPS = 12;

/**
 * The way of a part: straight up to the lane, along it, and straight down, so
 * that it touches nothing beside the place it leaves or comes to.
 */
export function getCarriedRoute([from, to]: readonly Point[]): Point[] {
  return [from, { x: from.x, y: BENCH.lane }, { x: to.x, y: BENCH.lane }, to];
}

/** A quarter of an ellipse from a place, steep at first, into the lane. */
function _getBend({
  place,
  reach,
}: Readonly<{ place: Point; reach: number }>): Point[] {
  return Array.from({ length: NUM_BEND_STEPS + 1 }, (_, step) => {
    const angle = (step / NUM_BEND_STEPS) * (Math.PI / 2);
    return {
      x: place.x + reach * (1 - Math.cos(angle)),
      y: place.y + (BENCH.lane - place.y) * Math.sin(angle),
    };
  });
}

/**
 * The way of the empty hand. It is thin enough to bend into the lane and out
 * of it, which is shorter than the way of a part and has no corners.
 */
export function getEmptyRoute([from, to]: readonly Point[]): Point[] {
  const distance = to.x - from.x;
  const reach = Math.sign(distance) * Math.min(BEND, Math.abs(distance) / 2);
  return [
    ..._getBend({ place: from, reach }),
    ..._getBend({ place: to, reach: -reach }).reverse(),
  ];
}
