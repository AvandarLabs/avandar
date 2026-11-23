import { getBoundsFromEdges } from "./getBoundsFromEdges";
import type { TextBounds } from "./textMetrics.types";

/** Unions painted rectangles without introducing per-glyph rounding. */
export function getUnionFromBounds(
  bounds: readonly TextBounds[],
): TextBounds | null {
  if (!bounds.length) {
    return null;
  }
  return getBoundsFromEdges({
    xMin: Math.min(
      ...bounds.map((bound) => {
        return bound.xMin;
      }),
    ),
    xMax: Math.max(
      ...bounds.map((bound) => {
        return bound.xMax;
      }),
    ),
    yMin: Math.min(
      ...bounds.map((bound) => {
        return bound.yMin;
      }),
    ),
    yMax: Math.max(
      ...bounds.map((bound) => {
        return bound.yMax;
      }),
    ),
  });
}
