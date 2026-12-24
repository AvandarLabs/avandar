import type { LinePoint } from "./getLineFromPath";

/** An SVG path of straight pieces through the points, open at its end. */
export function writePathFromPoints(points: readonly LinePoint[]): string {
  return `M ${points
    .map(({ x, y }) => {
      return `${x} ${y}`;
    })
    .join(" ")}`;
}
