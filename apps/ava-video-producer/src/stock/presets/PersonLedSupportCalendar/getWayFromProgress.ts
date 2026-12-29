import type { PlannerPoint } from "./plannerPlaces";

/**
 * The corners that something has passed on its way, and where it is now. Pass
 * how much of the way's length it has gone, from 0 to 1.
 */
export function getWayFromProgress({
  corners,
  progress,
}: Readonly<{
  corners: readonly PlannerPoint[];
  progress: number;
}>): PlannerPoint[] {
  const legs = corners.slice(1).map((to, index) => {
    const from = corners[index];
    return { from, to, length: Math.hypot(to.x - from.x, to.y - from.y) };
  });
  const total = legs.reduce((sum, { length }) => {
    return sum + length;
  }, 0);
  return legs.reduce<{ passed: PlannerPoint[]; left: number }>(
    ({ passed, left }, { from, to, length }) => {
      const share = length === 0 ? 1 : Math.min(1, left / length);
      return left <= 0 || length === 0
        ? { passed, left }
        : {
            passed: [
              ...passed,
              {
                x: from.x + (to.x - from.x) * share,
                y: from.y + (to.y - from.y) * share,
              },
            ],
            left: left - length,
          };
    },
    { passed: corners.slice(0, 1), left: total * progress },
  ).passed;
}
