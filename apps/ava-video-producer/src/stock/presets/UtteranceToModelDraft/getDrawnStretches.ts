import type { Point } from "./draftLayoutHelpers";

function _getLength(points: readonly Point[]): number {
  return points.slice(1).reduce((sum, { x, y }, index) => {
    return sum + Math.hypot(x - points[index].x, y - points[index].y);
  }, 0);
}

/** The first part of a line, as long as asked for. */
function _getStart({
  points,
  length,
}: Readonly<{ points: readonly Point[]; length: number }>): Point[] {
  return points.slice(1).reduce<Point[]>(
    (drawn, to, index) => {
      const from = points[index];
      const before = _getLength(points.slice(0, index + 1));
      const share = (length - before) / _getLength([from, to]);
      if (share <= 0) {
        return drawn;
      }
      return share >= 1
        ? [...drawn, to]
        : [
            ...drawn,
            {
              x: from.x + (to.x - from.x) * share,
              y: from.y + (to.y - from.y) * share,
            },
          ];
    },
    [points[0]],
  );
}

/**
 * What has been drawn of a line that may have gaps, at one speed all along
 * it. The gaps take no time.
 */
export function getDrawnStretches({
  stretches,
  progress,
}: Readonly<{
  stretches: ReadonlyArray<readonly Point[]>;
  progress: number;
}>): ReadonlyArray<readonly Point[]> {
  if (progress >= 1) {
    return stretches;
  }
  const lengths = stretches.map(_getLength);
  const getSum = (count: number): number => {
    return lengths.slice(0, count).reduce((sum, length) => {
      return sum + length;
    }, 0);
  };
  const drawn = progress * getSum(lengths.length);
  return stretches
    .map((points, index) => {
      return _getStart({ points, length: drawn - getSum(index) });
    })
    .filter((points) => {
      return points.length > 1;
    });
}
