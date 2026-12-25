import type { HalfPlane, Obstacle, StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  from: StagePoint;
  to: StagePoint;
  obstacle: Obstacle;
}>;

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
export function getObstacleSpan({ from, to, obstacle }: Options): number {
  // Most steps are far away, all on the outer side of one edge.
  const isBeyond = obstacle.some((plane) => {
    return (
      _getDepth({ point: from, plane }) <= 0 &&
      _getDepth({ point: to, plane }) <= 0
    );
  });
  if (isBeyond) {
    return 0;
  }
  const span = obstacle.reduce(
    ({ start, end }, plane) => {
      const depthFrom = _getDepth({ point: from, plane });
      const depthTo = _getDepth({ point: to, plane });
      const crossing = depthFrom / (depthFrom - depthTo || 1);
      return {
        start: depthFrom <= 0 ? Math.max(start, crossing) : start,
        end: depthTo <= 0 ? Math.min(end, crossing) : end,
      };
    },
    { start: 0, end: 1 },
  );
  return Math.max(0, span.end - span.start);
}

/** Checks whether a single point lies inside an obstacle. */
export function isInsideObstacle(
  point: StagePoint,
  obstacle: Obstacle,
): boolean {
  return obstacle.every((plane) => {
    return _getDepth({ point, plane }) > 0;
  });
}
