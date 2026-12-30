import { Motion } from "../../../motion";
import { getClosedInteriorEncounterFromSegments } from "./getClosedInteriorEncounterFromSegments";
import { getConvoyRouteFromRole } from "./getConvoyRouteFromRole";
import type { ConvoyPoint } from "./convoyPathHelpers";
import type { Input } from "./ConvoyRouteDetour.schema";

/**
 * The part of the original road a vehicle can drive, up to a safe stop before
 * the earliest contact with the closed stretch, in authored coordinates. The
 * last point is the stop. Read by `getConvoyJourneyFromInputAndFrame`.
 */
export function getSafeApproach(input: Readonly<Input>): ConvoyPoint[] {
  const { segmentIndex } = input.obstruction;
  const { points } = getConvoyRouteFromRole({ input, role: "blocked" });
  const [start, end] = [points[segmentIndex], points[segmentIndex + 1]];
  const encounters = points.slice(1, segmentIndex + 1).map((to, index) => {
    const from = points[index];
    return {
      to,
      from,
      encounter: getClosedInteriorEncounterFromSegments({
        from,
        to,
        start,
        end,
      }),
    };
  });
  const crossingIndex = encounters.findIndex(({ encounter }) => {
    return encounter !== undefined;
  });
  const stopIndex =
    crossingIndex === -1 ? encounters.length - 1 : crossingIndex;
  const { from, to, encounter } = encounters[stopIndex];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const stop =
    length === 0
      ? 0
      : Math.max(0, (encounter ?? 1) - Math.min(0.08 / length, 0.35));
  return [
    ...points.slice(0, stopIndex + 1),
    {
      x: Motion.mix({ t: stop, from: from.x, to: to.x }),
      y: Motion.mix({ t: stop, from: from.y, to: to.y }),
    },
  ];
}
