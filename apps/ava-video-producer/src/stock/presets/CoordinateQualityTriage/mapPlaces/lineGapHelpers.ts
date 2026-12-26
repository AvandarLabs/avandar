import type { Line, Point } from "./mapPlaces.types";

/** The level or upright part between two corners of a line. */
type Part = { left: number; right: number; top: number; bottom: number };

function _getParts(line: Line): Part[] {
  return line.slice(1).map((to, index) => {
    const from = line[index];
    return {
      left: Math.min(from.x, to.x),
      right: Math.max(from.x, to.x),
      top: Math.min(from.y, to.y),
      bottom: Math.max(from.y, to.y),
    };
  });
}

/** How far apart two lines run at their closest, or 0 where they meet. */
export function getGapBetweenLines([one, other]: readonly [
  Line,
  Line,
]): number {
  const gaps = _getParts(one).flatMap((part) => {
    return _getParts(other).map((otherPart) => {
      return Math.hypot(
        Math.max(0, part.left - otherPart.right, otherPart.left - part.right),
        Math.max(0, part.top - otherPart.bottom, otherPart.top - part.bottom),
      );
    });
  });
  return Math.min(Infinity, ...gaps);
}

/** How far a point is from a line at its closest. */
export function getGapToLine({
  point,
  line,
}: Readonly<{ point: Point; line: Line }>): number {
  return getGapBetweenLines([[point, point], line]);
}
