type Point = Readonly<{ x: number; y: number }>;
/** A straight part of a route. */
export type Stretch = Readonly<{ from: Point; to: Point }>;

function _getLength({ from, to }: Stretch): number {
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
}

/** The straight stretches of a route up to a share of its length. */
export function getRouteStretches({
  route,
  progress,
}: Readonly<{ route: readonly Point[]; progress: number }>): Stretch[] {
  const whole = route.slice(1).map((to, index) => {
    return { from: route[index], to };
  });
  const lengths = whole.map(_getLength);
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  return whole.flatMap(({ from, to }, index) => {
    const before = lengths.slice(0, index).reduce((sum, length) => {
      return sum + length;
    }, 0);
    const share = Math.min(1, (progress * total - before) / lengths[index]);
    return share <= 0
      ? []
      : [
          {
            from,
            to: {
              x: from.x + (to.x - from.x) * share,
              y: from.y + (to.y - from.y) * share,
            },
          },
        ];
  });
}
