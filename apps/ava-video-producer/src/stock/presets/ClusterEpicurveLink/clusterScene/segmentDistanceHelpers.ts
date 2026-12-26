import type { Point } from "../../../graphics-common/graphicCommon.types";

/** A straight line between two points. */
export type Segment = readonly [Point, Point];

/** How far apart two points are. */
export function getPointDistance(first: Point, second: Point): number {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

/** How near a straight line comes to a point. */
export function getDistanceToSegment({
  point,
  segment: [from, to],
}: Readonly<{ point: Point; segment: Segment }>): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const square = dx * dx + dy * dy;
  const along =
    square === 0
      ? 0
      : ((point.x - from.x) * dx + (point.y - from.y) * dy) / square;
  const share = Math.max(0, Math.min(1, along));
  return Math.hypot(
    point.x - from.x - share * dx,
    point.y - from.y - share * dy,
  );
}

/** On which side of a line a point is: above 0, below 0, or 0 on it. */
function _getSide({
  segment: [from, to],
  point,
}: Readonly<{ segment: Segment; point: Point }>): number {
  return Math.sign(
    (to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x),
  );
}

/** Whether the ends of the second line are on two sides of the first one. */
function _isDividing({
  segment,
  ends: [from, to],
}: Readonly<{ segment: Segment; ends: Segment }>): boolean {
  return (
    _getSide({ segment, point: from }) * _getSide({ segment, point: to }) < 0
  );
}

/** Whether two lines cross. Lines that only share an end do not. */
export function isCrossing(first: Segment, second: Segment): boolean {
  return (
    _isDividing({ segment: first, ends: second }) &&
    _isDividing({ segment: second, ends: first })
  );
}

/** How near two straight lines come to each other. 0 when they cross. */
export function getSegmentDistance(first: Segment, second: Segment): number {
  return isCrossing(first, second)
    ? 0
    : Math.min(
        getDistanceToSegment({ point: first[0], segment: second }),
        getDistanceToSegment({ point: first[1], segment: second }),
        getDistanceToSegment({ point: second[0], segment: first }),
        getDistanceToSegment({ point: second[1], segment: first }),
      );
}

/** The straight parts of a line with corners. */
export function getSegmentsFromPoints(points: readonly Point[]): Segment[] {
  return points.slice(1).map((to, index) => {
    return [points[index], to];
  });
}
