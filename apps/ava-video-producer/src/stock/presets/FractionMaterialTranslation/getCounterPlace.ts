import { Motion } from "../../../motion";
import { getPartPlaces } from "./getPartPlaces";
import type { PartPlace } from "./getPartPlaces";

/** The radius of a counter as a share of its part, and the largest one. */
const RADIUS = { share: 1 / 3, most: 16 };
/** How far apart loose counters lie, in radii. */
const LOOSE = 1.75;

/**
 * Where a counter lies. They start loose, in two uneven rows, and end in the
 * middle of their parts. They keep their order, so none crosses another.
 */
export function getCounterPlace({
  denominator,
  divided,
  part,
}: Readonly<{
  denominator: number;
  /** How far the counters have come to their parts. */
  divided: number;
  part: PartPlace;
}>): { x: number; y: number; radius: number } {
  const radius = Math.min(RADIUS.most, part.width * RADIUS.share);
  const step = LOOSE * radius;
  const [first] = getPartPlaces(denominator);
  return {
    x: Motion.mix({
      t: divided,
      from: first.center + part.index * step,
      to: part.center,
    }),
    y: (part.index % 2 === 0 ? -step : step) * (1 - divided),
    radius,
  };
}
