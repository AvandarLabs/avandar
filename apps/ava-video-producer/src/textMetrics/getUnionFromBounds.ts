import { prop } from "@avandar/utils";
import { getBoundsFromEdges } from "./getBoundsFromEdges";
import type { TextBounds } from "./textMetrics.types";

/** Unions painted rectangles without introducing per-glyph rounding. */
export function getUnionFromBounds(
  bounds: readonly TextBounds[],
): TextBounds | undefined {
  if (!bounds.length) {
    return undefined;
  }
  return getBoundsFromEdges({
    xMin: Math.min(...bounds.map(prop("xMin"))),
    xMax: Math.max(...bounds.map(prop("xMax"))),
    yMin: Math.min(...bounds.map(prop("yMin"))),
    yMax: Math.max(...bounds.map(prop("yMax"))),
  });
}
