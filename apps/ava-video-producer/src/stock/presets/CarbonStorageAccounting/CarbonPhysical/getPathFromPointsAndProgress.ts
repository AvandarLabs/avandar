type Point = { x: number; y: number };

/** The first part of a way along straight lines, as an SVG path. */
export function getPathFromPointsAndProgress({
  points,
  progress,
}: Readonly<{ points: readonly Point[]; progress: number }>): string {
  const [start, ...corners] = points;
  const lengths = corners.map((corner, index) => {
    return Math.hypot(corner.x - points[index].x, corner.y - points[index].y);
  });
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const lines = corners.flatMap((corner, index) => {
    const before = lengths.slice(0, index).reduce((sum, length) => {
      return sum + length;
    }, 0);
    const left = progress * total - before;
    if (left <= 0) {
      return [];
    }
    const share = Math.min(1, left / lengths[index]);
    const from = points[index];
    return [
      `L${from.x + share * (corner.x - from.x)} ${from.y + share * (corner.y - from.y)}`,
    ];
  });
  return [`M${start.x} ${start.y}`, ...lines].join(" ");
}
