import { getStagePoint, type StagePoint } from "./bufferLayout.constants";
import type { Input } from "./DistanceBufferEnvelope.schema";

/** A location with what the radius makes of it. */
export type BufferPlace = {
  location: Input["locations"][number];
  /** Its place among all locations, from 0. */
  index: number;
  /** From the origin, in schematic units. */
  distance: number;
  isInside: boolean;
  /** Where it lies on the stage. */
  point: StagePoint;
};

/**
 * Every location with its distance and its verdict. This is the only place
 * that applies the rule, so the marks, the copies and the count agree.
 */
export function getBufferPlaces({
  origin,
  locations,
  radiusUnits,
}: Readonly<Input>): BufferPlace[] {
  return locations.map((location, index) => {
    const distance = Math.hypot(location.x - origin.x, location.y - origin.y);
    return {
      location,
      index,
      distance,
      isInside: distance <= radiusUnits,
      point: getStagePoint(location),
    };
  });
}
