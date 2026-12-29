import type { Point } from "./draftLayoutHelpers";

/** Straight lines from point to point. */
export function getPathFromPoints(points: readonly Point[]): string {
  return points
    .map(({ x, y }, index) => {
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}
