import {
  ARROWHEAD_HALF_WIDTH,
  ARROWHEAD_HALF_WIDTH_PER_STROKE,
  ARROWHEAD_LENGTH,
  ARROWHEAD_LENGTH_PER_STROKE,
} from "./NodeTraversal.constants";
import type { TrimmedSegment } from "./getTrimmedSegmentFromPoints";

/** The direction mark at the end of one trimmed edge. */
export type TraversalArrowhead = {
  /** Both wings and the tip between them, as one open path. */
  path: string;
  /** How far the wings sit behind the tip, along the edge. */
  length: number;
  halfWidth: number;
  /** How far behind the tip the line's painted end first touches a wing. */
  contact: number;
};

/** Below this share of its full size a head is no wider than its line. */
const MIN_SCALE = 0.5;

/**
 * The arrowhead of one trimmed edge, its tip on the target's perimeter.
 *
 * `useTraversalLayout` builds a neutral head and an accent head for every
 * edge. The head grows with its line's stroke, so it stays wider than the
 * thick trail, and shrinks on an edge too short to hold it. An edge with no
 * room for a readable head gets none.
 */
export function getArrowheadFromSegment({
  segment,
  strokeWidth,
}: Readonly<{
  segment: TrimmedSegment;
  strokeWidth: number;
}>): TraversalArrowhead | undefined {
  const { direction, to } = segment;
  const fullLength = Math.max(
    ARROWHEAD_LENGTH,
    strokeWidth * ARROWHEAD_LENGTH_PER_STROKE,
  );
  const scale = Math.min(1, segment.length / fullLength);
  if (scale < MIN_SCALE) {
    return undefined;
  }
  const length = fullLength * scale;
  const halfWidth =
    Math.max(
      ARROWHEAD_HALF_WIDTH,
      strokeWidth * ARROWHEAD_HALF_WIDTH_PER_STROKE,
    ) * scale;
  const back = {
    x: to.x - direction.x * length,
    y: to.y - direction.y * length,
  };
  const halfStroke = strokeWidth / 2;
  const slant = Math.hypot(length, halfWidth);
  const side = { x: -direction.y * halfWidth, y: direction.x * halfWidth };
  return {
    path: `M${back.x + side.x} ${back.y + side.y} L${to.x} ${to.y} L${back.x - side.x} ${back.y - side.y}`,
    length,
    halfWidth,
    contact: Math.min(length, (halfStroke * (slant + length)) / halfWidth),
  };
}
