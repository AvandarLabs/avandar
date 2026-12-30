import type { HalfPlane, Obstacle, StagePoint } from "./coordinationPlan.types";

/** How deep a point may sit on an obstacle's edge and still be outside it. */
const EDGE_TOLERANCE = 1e-6;

/** Measures how far inside a half plane a point lies. */
function _getDepth({
  point,
  plane,
}: Readonly<{ point: StagePoint; plane: HalfPlane }>): number {
  return plane.limit - plane.x * point.x - plane.y * point.y - EDGE_TOLERANCE;
}

/**
 * Measures which share of a straight step lies inside an obstacle: 0 when the
 * step stays clear of it, 1 when it never leaves it.
 */
export function getObstacleSpan({
  from,
  to,
  obstacle,
}: Readonly<{
  from: StagePoint;
  to: StagePoint;
  obstacle: Obstacle;
}>): number {
  let start = 0;
  let end = 1;
  /* oxlint-disable-next-line avandar/collection-loops --
     Narrows two bounds with early exit, for a million steps per table */
  for (const plane of obstacle) {
    const depthFrom = _getDepth({ point: from, plane });
    const depthTo = _getDepth({ point: to, plane });
    const crossing = depthFrom / (depthFrom - depthTo || 1);
    start = depthFrom <= 0 ? Math.max(start, crossing) : start;
    end = depthTo <= 0 ? Math.min(end, crossing) : end;
    // Most steps are far away, all on the outer side of one edge.
    if ((depthFrom <= 0 && depthTo <= 0) || start >= end) {
      return 0;
    }
  }
  return end - start;
}

/** Checks whether a single point lies inside an obstacle. */
export function isInsideObstacle(
  point: Readonly<StagePoint>,
  obstacle: Obstacle,
): boolean {
  return obstacle.every((plane) => {
    return _getDepth({ point, plane }) > 0;
  });
}
