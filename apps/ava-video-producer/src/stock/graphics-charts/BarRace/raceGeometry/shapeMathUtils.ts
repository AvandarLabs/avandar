import { isDefined } from "@avandar/utils";
import type { RacePoint, RaceSegment, RaceShape } from "./raceGeometry.types";

/** A part of a segment, as shares of its length. */
type SegmentPart = { from: number; to: number };

/** The straight pieces of a line, in order. */
function _getSegmentsFromPoints(points: readonly RacePoint[]): RaceSegment[] {
  return points.slice(1).map((to, index) => {
    return { from: points[index], to };
  });
}

function _getPointOnSegment({
  from,
  to,
  share,
}: Readonly<RaceSegment & Readonly<{ share: number }>>): RacePoint {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/** How far to the inner side of an edge a point lies, times the length. */
function _getSide({
  edge: { from, to },
  point,
}: Readonly<{ edge: RaceSegment; point: RacePoint }>): number {
  return (
    (to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x)
  );
}

/**
 * The room around a line, one strip per straight piece. Each one reaches
 * `margin` past the middle of the line and past both of its ends.
 */
export function getStripsFromPoints({
  points,
  margin,
}: Readonly<{ points: readonly RacePoint[]; margin: number }>): RaceShape[] {
  return _getSegmentsFromPoints(points).flatMap(({ from, to }) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) {
      return [];
    }
    const along = {
      x: ((to.x - from.x) / length) * margin,
      y: ((to.y - from.y) / length) * margin,
    };
    return [
      [
        { x: from.x - along.x - along.y, y: from.y - along.y + along.x },
        { x: from.x - along.x + along.y, y: from.y - along.y - along.x },
        { x: to.x + along.x + along.y, y: to.y + along.y - along.x },
        { x: to.x + along.x - along.y, y: to.y + along.y + along.x },
      ],
    ];
  });
}

/** The part of a segment inside a convex shape, if there is one. */
function _getPartInside({
  segment,
  shape,
}: Readonly<{ segment: RaceSegment; shape: RaceShape }>):
  | SegmentPart
  | undefined {
  const part = shape.reduce<SegmentPart>(
    ({ from, to }, corner, index) => {
      const edge = { from: corner, to: shape[(index + 1) % shape.length] };
      const start = _getSide({ edge, point: segment.from });
      const end = _getSide({ edge, point: segment.to });
      if (start < 0 && end < 0) {
        return { from: 1, to: 0 };
      }
      const crossing = start / (start - end);
      return {
        from: start < 0 ? Math.max(from, crossing) : from,
        to: end < 0 ? Math.min(to, crossing) : to,
      };
    },
    { from: 0, to: 1 },
  );
  return part.from < part.to ? part : undefined;
}

/** What is left of a line without its parts inside some convex shapes. */
export function getSegmentsOutsideShapes({
  points,
  shapes,
}: Readonly<{
  points: readonly RacePoint[];
  shapes: readonly RaceShape[];
}>): RaceSegment[] {
  return _getSegmentsFromPoints(points).flatMap((segment) => {
    const hidden = shapes
      .map((shape) => {
        return _getPartInside({ segment, shape });
      })
      .filter(isDefined)
      .sort((first, second) => {
        return first.from - second.from;
      });
    const { parts, at } = hidden.reduce<{ parts: SegmentPart[]; at: number }>(
      (seen, { from, to }) => {
        return {
          parts:
            from > seen.at
              ? [...seen.parts, { from: seen.at, to: from }]
              : seen.parts,
          at: Math.max(seen.at, to),
        };
      },
      { parts: [], at: 0 },
    );
    return (at < 1 ? [...parts, { from: at, to: 1 }] : parts).map((part) => {
      return {
        from: _getPointOnSegment({ ...segment, share: part.from }),
        to: _getPointOnSegment({ ...segment, share: part.to }),
      };
    });
  });
}
