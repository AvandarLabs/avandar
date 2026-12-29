import { LEADER_GAP } from "../BarRace.constants";
import {
  getSegmentsOutsideShapes,
  getStripsFromPoints,
} from "./shapeMathUtils";
import type { RacePoint, RaceSegment, RaceShape } from "./raceGeometry.types";
import { propGte } from "@avandar/utils";

/** The points a leader turns at, from its bar's end to its callout. */
export type LeaderPath = readonly RacePoint[];

/** The least of the ground between two leaders that a gap leaves. */
const GAP_ROOM = 0.5;
/** The least of a leader that shows at its bar before a gap. */
const LEAST_START = 8;

function _getHeightAt({
  path,
  x,
}: Readonly<{ path: LeaderPath; x: number }>): number {
  const place = path.findIndex(propGte("x", x));
  const [from, to] = [path[Math.max(0, place - 1)], path[Math.max(0, place)]];
  return to.x === from.x
    ? to.y
    : from.y + ((x - from.x) / (to.x - from.x)) * (to.y - from.y);
}

/**
 * The room one leader needs where another one passes under it. It never
 * reaches as far as the place where the two of them start side by side.
 */
function _getRoomAround({
  over,
  under,
  width,
}: Readonly<{
  over: LeaderPath;
  under: LeaderPath;
  width: number;
}>): RaceShape[] {
  const x = Math.max(over[0].x, under[0].x);
  const apart = Math.abs(
    _getHeightAt({ path: over, x }) - _getHeightAt({ path: under, x }),
  );
  return getStripsFromPoints({
    points: over,
    margin: Math.min(LEADER_GAP + width, Math.max(0, apart - GAP_ROOM)),
  });
}

/** How much of a leader is drawn from its bar up to the first gap. */
function _getStartLength(pieces: readonly RaceSegment[]): number {
  const gap = pieces.findIndex(({ from }, place) => {
    const before = pieces[place - 1]?.to;
    return before !== undefined && (from.x !== before.x || from.y !== before.y);
  });
  return pieces
    .slice(0, gap < 0 ? pieces.length : gap)
    .reduce((length, { from, to }) => {
      return length + Math.hypot(to.x - from.x, to.y - from.y);
    }, 0);
}

/**
 * The room that one leader has to leave to another one. The one with the
 * lower callout leaves the gap, unless that would part it from its bar.
 */
function _getRoomForOther({
  own,
  other,
  width,
}: Readonly<{
  own: LeaderPath;
  other: LeaderPath;
  width: number;
}>): RaceShape[] {
  const getStart = (options: { points: LeaderPath; over: LeaderPath }) => {
    const { points, over } = options;
    const shapes = _getRoomAround({ over, under: points, width });
    const pieces = getSegmentsOutsideShapes({ points, shapes });
    return pieces[0]?.from.x === points[0].x ? _getStartLength(pieces) : 0;
  };
  const isLower = own[own.length - 1].y > other[other.length - 1].y;
  const [lower, upper] = isLower ? [own, other] : [other, own];
  const lowerStart = getStart({ points: lower, over: upper });
  const isLowerCut =
    lowerStart >= LEAST_START ||
    lowerStart >= getStart({ points: upper, over: lower });
  return isLower === isLowerCut
    ? _getRoomAround({ over: other, under: own, width })
    : [];
}

/**
 * The drawn pieces of every leader, with a gap in one of the two wherever two
 * of them cross. Read by `getRaceDrawing`.
 */
export function getLeadersFromPaths({
  paths,
  width,
}: Readonly<{
  paths: readonly LeaderPath[];
  width: number;
}>): RaceSegment[][] {
  return paths.map((own, index) => {
    return getSegmentsOutsideShapes({
      points: own,
      shapes: paths.flatMap((other, place) => {
        return place === index ? [] : _getRoomForOther({ own, other, width });
      }),
    });
  });
}
