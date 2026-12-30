/** A point on the 960 by 600 stage. */
export type Point = { x: number; y: number };

/**
 * The point at a share, from 0 to 1, of the length of a path through some
 * points. Goods and hands in the shop follow such paths around what stands
 * in their way, for example out of an open shelf end and over a basket rim.
 */
export function getPointOnPath({
  points,
  progress,
}: Readonly<{ points: readonly Point[]; progress: number }>): Point {
  const last = points[points.length - 1];
  if (progress >= 1) {
    return last;
  }
  const lengths = points.slice(1).map((point, index) => {
    return Math.hypot(point.x - points[index].x, point.y - points[index].y);
  });
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const { point } = lengths.reduce<{ left: number; point?: Point }>(
    ({ left, point: found }, length, index) => {
      if (found || left > length) {
        return { left: left - length, point: found };
      }
      const [from, to] = [points[index], points[index + 1]];
      const share = length === 0 ? 0 : left / length;
      return {
        left,
        point: {
          x: from.x + (to.x - from.x) * share,
          y: from.y + (to.y - from.y) * share,
        },
      };
    },
    { left: Math.max(0, progress) * total },
  );
  return point ?? last;
}
