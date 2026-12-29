import type { StagePoint } from "./coordinationPlan.types";
import { valGte } from "@avandar/utils";

/** How many equal steps every carried path is divided into. */
const PATH_STEPS = 320;

/** How many points draw one rounded turn. */
const TURN_STEPS = 8;

/** Finds the point a given distance from one point toward another. */
function _getPointToward({
  from,
  to,
  distance,
}: Readonly<{
  from: StagePoint;
  to: StagePoint;
  distance: number;
}>): StagePoint {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const share = Math.min(0.5, distance / length);
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/** Replaces every turn of a route with a curve that starts before it. */
export function getRoundedRoute(
  route: readonly StagePoint[],
  cut: number,
): readonly StagePoint[] {
  return route.flatMap((turn, index) => {
    if (index === 0 || index === route.length - 1) {
      return [turn];
    }
    const enter = _getPointToward({
      from: turn,
      to: route[index - 1],
      distance: cut,
    });
    const leave = _getPointToward({
      from: turn,
      to: route[index + 1],
      distance: cut,
    });
    return Array.from({ length: TURN_STEPS + 1 }, (_unused, step) => {
      const t = step / TURN_STEPS;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
      return {
        x: a * enter.x + b * turn.x + c * leave.x,
        y: a * enter.y + b * turn.y + c * leave.y,
      };
    });
  });
}

/** Divides a line of points into equal steps, so progress means distance. */
export function getEvenPath(
  points: readonly StagePoint[],
): readonly StagePoint[] {
  const distances = points.reduce<readonly number[]>((done, point, index) => {
    const last = points[Math.max(0, index - 1)];
    const total = done.at(-1) ?? 0;
    return [...done, total + Math.hypot(point.x - last.x, point.y - last.y)];
  }, []);
  const length = distances.at(-1) ?? 0;
  return Array.from({ length: PATH_STEPS + 1 }, (_unused, step) => {
    const distance = (step / PATH_STEPS) * length;
    const found = distances.findIndex(valGte(distance));
    const index = found < 0 ? points.length - 1 : found;
    if (index === 0) {
      return points[0];
    }
    const [from, to] = [points[index - 1], points[index]];
    const [start, end] = [distances[index - 1], distances[index]];
    const share = (distance - start) / (end - start || 1);
    return {
      x: from.x + (to.x - from.x) * share,
      y: from.y + (to.y - from.y) * share,
    };
  });
}
