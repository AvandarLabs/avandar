type Point = Readonly<{ x: number; y: number }>;

/** A straight part of a route. */
export type RouteStretch = Readonly<{ from: Point; to: Point }>;

function _getPointBetween({
  stretch: { from, to },
  share,
}: Readonly<{ stretch: RouteStretch; share: number }>): Point {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/**
 * The part of a route of level and upright lines between two shares of its
 * length, as straight stretches. For example, 0.5 to 1 is its second half.
 */
export function getRoutePart({
  route,
  from,
  to,
}: Readonly<{
  route: readonly Point[];
  from: number;
  to: number;
}>): RouteStretch[] {
  const whole = route.slice(1).map((point, index) => {
    return { from: route[index], to: point };
  });
  const lengths = whole.map((stretch) => {
    const { from: start, to: end } = stretch;
    return Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
  });
  const getSum = (values: readonly number[]): number => {
    return values.reduce((sum, value) => {
      return sum + value;
    }, 0);
  };
  const total = getSum(lengths);
  return whole.flatMap((stretch, index) => {
    const before = getSum(lengths.slice(0, index));
    const [start, end] = [from, to].map((share) => {
      return Math.min(
        1,
        Math.max(0, (share * total - before) / (lengths[index] || 1)),
      );
    });
    return end <= start || lengths[index] === 0
      ? []
      : [
          {
            from: _getPointBetween({ stretch, share: start }),
            to: _getPointBetween({ stretch, share: end }),
          },
        ];
  });
}
