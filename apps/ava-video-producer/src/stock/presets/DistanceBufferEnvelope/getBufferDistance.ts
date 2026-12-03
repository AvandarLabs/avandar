import type { Input } from "./DistanceBufferEnvelope.schema";

/** Returns the Euclidean source distance at complete input precision. */
export function getBufferDistance(
  input: Input,
  location: Input["locations"][number],
): number {
  return Math.hypot(location.x - input.origin.x, location.y - input.origin.y);
}
