import type { Input } from "./DistanceBufferEnvelope.schema";

/** Returns qualifying sources once in their original source order. */
export function getBufferIncludedLocations(input: Input): ReadonlyArray<
  Readonly<{
    location: Input["locations"][number];
    index: number;
  }>
> {
  return input.locations
    .map((location, index) => {
      return { location, index };
    })
    .filter(({ location }) => {
      return (
        Math.hypot(location.x - input.origin.x, location.y - input.origin.y) <=
        input.radiusUnits
      );
    });
}
