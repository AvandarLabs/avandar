import type { Point } from "./getLinePart";

/** An open SVG path through points, with level and upright legs as such. */
export function makePathFromPoints(points: readonly Point[]): string {
  return points
    .map(({ x, y }, index) => {
      const previous = points[index - 1];
      if (!previous) {
        return `M${x} ${y}`;
      }
      if (previous.y === y) {
        return `H${x}`;
      }
      return previous.x === x ? `V${y}` : `L${x} ${y}`;
    })
    .join(" ");
}
