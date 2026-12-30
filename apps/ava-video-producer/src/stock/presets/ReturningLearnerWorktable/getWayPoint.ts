import { RETURN_PLACES } from "./returnPlaces.constants";

const { length, rise } = RETURN_PLACES.way;

/**
 * How far the learner and the sheets are from the desk after a share of the
 * way to the side table. The way back leads over the same points, over the
 * teacher in both directions.
 */
export function getWayPoint(share: number): { x: number; y: number } {
  return { x: length * share, y: -rise * 4 * share * (1 - share) };
}
