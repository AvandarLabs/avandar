import type { Point } from "../registrationPlaces.constants";

/** A pair of coordinates as it is written in the list. */
export function getPairText({ x, y }: Point): string {
  return `(${x}, ${y})`;
}
