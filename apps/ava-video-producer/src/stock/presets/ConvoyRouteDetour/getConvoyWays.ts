import {
  getConvoyPath,
  getStagePoint,
  type ConvoyPath,
} from "./convoyPathHelpers";
import { getConvoyRouteFromRole } from "./getConvoyRouteFromRole";
import { getSafeApproach } from "./getSafeApproach";
import type { Input } from "./ConvoyRouteDetour.schema";

/** The two ways of a journey, measured on the stage. */
export type ConvoyWays = {
  /** The first road, as far as the vehicle ever drives on it. */
  approach: ConvoyPath;
  /** How far along the first road the junction is. */
  junctionAt: number;
  /** How far along the first road the vehicle waits. */
  stopAt: number;
  /** The alternate road from the junction on. */
  detour: ConvoyPath;
};

/**
 * Measures both ways of a journey. The vehicle drives along them, and the
 * places on the map keep clear of them. Read by
 * `getConvoyJourneyFromInputAndFrame` and `getLandmarkPlaces`.
 */
export function getConvoyWays(input: Input): ConvoyWays {
  const safe = getSafeApproach(input).map(getStagePoint);
  const [depot, junction] = getConvoyRouteFromRole({
    input,
    role: "blocked",
  }).points.map(getStagePoint);
  // A stop on the first road is on the way to the junction. Any other one is
  // past it, and the vehicle comes back.
  const isBeforeJunction = safe.length === 2;
  const approach = getConvoyPath({
    points: isBeforeJunction ? [depot, junction] : safe,
  });
  const junctionAt = approach.arcs[1];
  const stop = safe[1];
  const detour = getConvoyRouteFromRole({ input, role: "detour" });
  return {
    approach,
    junctionAt,
    stopAt: isBeforeJunction
      ? Math.hypot(stop.x - depot.x, stop.y - depot.y)
      : approach.length,
    detour: getConvoyPath({
      points: detour.points.slice(1).map(getStagePoint),
      initial: approach.getPose(junctionAt),
      isParking: true,
    }),
  };
}
