import type { HalfPlane, Obstacle, StagePoint } from "./coordinationPlan.types";

/** The slack within which a corner still counts as on the obstacle's edge. */
const CORNER_TOLERANCE = 1e-3;

/** Moves every side of an obstacle outward by the given room. */
export function getWidenedObstacle(obstacle: Obstacle, room: number): Obstacle {
  return obstacle.map((plane) => {
    return { ...plane, limit: plane.limit + room };
  });
}

/** Finds where the edges of two half planes meet, if they do. */
function _getMeetingPoints({
  first,
  second,
}: Readonly<Record<"first" | "second", HalfPlane>>): readonly StagePoint[] {
  const slant = first.x * second.y - first.y * second.x;
  return Math.abs(slant) < CORNER_TOLERANCE
    ? []
    : [
        {
          x: (first.limit * second.y - first.y * second.limit) / slant,
          y: (first.x * second.limit - first.limit * second.x) / slant,
        },
      ];
}

/** Lists the corners of an obstacle, the points a way around it turns at. */
export function getObstacleCorners(obstacle: Obstacle): readonly StagePoint[] {
  return obstacle.flatMap((first, index) => {
    return obstacle.slice(index + 1).flatMap((second) => {
      return _getMeetingPoints({ first, second }).filter((point) => {
        return obstacle.every((plane) => {
          return (
            plane.x * point.x + plane.y * point.y <=
            plane.limit + CORNER_TOLERANCE
          );
        });
      });
    });
  });
}
