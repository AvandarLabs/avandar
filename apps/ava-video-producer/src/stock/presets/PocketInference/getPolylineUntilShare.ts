type Point = { x: number; y: number };

function _getLength(points: readonly Point[]): number {
  return points.slice(1).reduce((sum, { x, y }, index) => {
    return sum + Math.hypot(x - points[index].x, y - points[index].y);
  }, 0);
}

/**
 * The part of a polyline from its start up to a share of its length. The last
 * point is where that share ends. Use it for a trail and what draws it.
 */
export function getPolylineUntilShare({
  points,
  share,
}: Readonly<{ points: readonly Point[]; share: number }>): Point[] {
  const [start, corner, ...rest] = points;
  if (share >= 1 || corner === undefined) {
    return [...points];
  }
  const total = _getLength(points);
  const first = _getLength([start, corner]);
  const distance = share * total;
  if (distance <= first) {
    const along = distance / first;
    return [
      start,
      {
        x: start.x + (corner.x - start.x) * along,
        y: start.y + (corner.y - start.y) * along,
      },
    ];
  }
  return [
    start,
    ...getPolylineUntilShare({
      points: [corner, ...rest],
      share: (distance - first) / (total - first),
    }),
  ];
}
