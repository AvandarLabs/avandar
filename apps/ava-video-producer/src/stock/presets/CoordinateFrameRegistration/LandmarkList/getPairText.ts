import type { Point } from "../registrationPlaces.constants";

/** A pair of coordinates as it is written in the list. */
export function getPairText({ x, y }: Readonly<Point>): string {
  return `(${x}, ${y})`;
}
