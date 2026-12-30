import { getPointDistance } from "../clusterScene/segmentDistanceHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";

/** The beginning of a line with corners, up to a share of its length. */
export function getPartOfWay({
  points,
  share,
}: Readonly<{ points: readonly Point[]; share: number }>): Point[] {
  const lengths = points.slice(1).map((point, index) => {
    return getPointDistance(points[index], point);
  });
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  return lengths.reduce<{ part: Point[]; left: number }>(
    ({ part, left }, length, index) => {
      if (left <= 0) {
        return { part, left };
      }
      const [from, to] = [points[index], points[index + 1]];
      const along = length === 0 ? 1 : Math.min(1, left / length);
      const point = {
        x: from.x + (to.x - from.x) * along,
        y: from.y + (to.y - from.y) * along,
      };
      return { part: [...part, point], left: left - length };
    },
    { part: [points[0]], left: total * share },
  ).part;
}
