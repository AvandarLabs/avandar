import { valGte } from "@avandar/utils";
import { Motion } from "../../../../motion";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import {
  CANVAS_LEFT,
  CONTACT_FRAME,
  FIRST_TRAVEL_TO,
  SECOND_TRAVEL_FROM,
  TRAVEL_FROM,
} from "../DecisionFork.constants";

/** One point on a branch rail, in canvas units. */
export type DecisionRoutePoint = { x: number; y: number };

/** The junction every branch rail leaves from. */
export const JUNCTION: Readonly<DecisionRoutePoint> = {
  /** The center of the stage. */
  x: 480,

  /** Below the decision. */
  y: 235,
};
/** Baseline row of the condition cards the rails run beside. */
const CONDITION_CENTER_Y = 338;
/** The common line every unused gate closes on, above the outcomes. */
export const GATE_Y = 386;
/** Canvas units kept between the marker's edge and painted ink. */
export const MARKER_CLEARANCE = 10;

function _getSegmentLengths(points: readonly DecisionRoutePoint[]): number[] {
  return points.slice(1).map((point, index) => {
    return Math.hypot(point.x - points[index].x, point.y - points[index].y);
  });
}

/**
 * The rail a branch travels down: the outer boundary of its column.
 *
 * A boundary sits exactly midway between neighbouring condition texts,
 * which is the only line that keeps the marker clear of both at four
 * branches. Left-hand branches take their left boundary and right-hand
 * branches their right, so every rail is distinct.
 */
export function getRailXFromBranch({
  index,
  branchCount,
  branchSpacing,
}: Readonly<{
  index: number;
  branchCount: number;
  branchSpacing: number;
}>): number {
  return index * 2 < branchCount
    ? CANVAS_LEFT + branchSpacing * index
    : CANVAS_LEFT + branchSpacing * (index + 1);
}

/**
 * The orthogonal rail from the junction to one branch's exterior port.
 *
 * `DecisionBranch` draws it as the faint base rail and the accent trace,
 * and `DecisionMarker` travels it, so all three share one geometry.
 */
export function makeRoutePointsFromRail({
  columnX,
  railX,
  portY,
}: Readonly<{
  columnX: number;
  railX: number;
  portY: number;
}>): DecisionRoutePoint[] {
  return [
    JUNCTION,
    { x: railX, y: JUNCTION.y },
    { x: railX, y: portY },
    { x: columnX, y: portY },
  ];
}

/** Total arc length of a rail, used to size its travel and truncation. */
export function getRouteLengthFromPoints(
  points: readonly DecisionRoutePoint[],
): number {
  return _getSegmentLengths(points).reduce((total, length) => {
    return total + length;
  }, 0);
}

/** Arc length at which the marker rests beside its chosen condition. */
export function getDwellDistanceFromRoute(
  points: readonly DecisionRoutePoint[],
): number {
  return _getSegmentLengths(points)[0] + (CONDITION_CENTER_Y - JUNCTION.y);
}

/** Arc length at which a closed gate cuts its branch rail. */
export function getGateDistanceFromRoute(
  points: readonly DecisionRoutePoint[],
): number {
  return _getSegmentLengths(points)[0] + (GATE_Y - JUNCTION.y);
}

/**
 * The point at one arc length along a rail.
 *
 * The marker and the trace tip both read it, which keeps them on the
 * same point of the rail on every frame.
 */
export function getPointAtDistanceFromRoute({
  points,
  distance,
}: Readonly<{
  points: readonly DecisionRoutePoint[];
  distance: number;
}>): DecisionRoutePoint {
  if (distance >= getRouteLengthFromPoints(points)) {
    return points[points.length - 1];
  }
  const lengths = _getSegmentLengths(points);
  const target = Math.max(0, distance);
  const ends = lengths.map((_, index) => {
    return lengths.slice(0, index + 1).reduce((total, length) => {
      return total + length;
    }, 0);
  });
  const found = ends.findIndex(valGte(target));
  const segmentIndex = found === -1 ? lengths.length - 1 : found;
  const segmentStart = segmentIndex === 0 ? 0 : ends[segmentIndex - 1];
  const length = lengths[segmentIndex];
  const t = length === 0 ? 0 : Math.min(1, (target - segmentStart) / length);
  return {
    x: Motion.mix({
      t,
      from: points[segmentIndex].x,
      to: points[segmentIndex + 1].x,
    }),
    y: Motion.mix({
      t,
      from: points[segmentIndex].y,
      to: points[segmentIndex + 1].y,
    }),
  };
}

/** The rail's path up to one arc length, ending exactly at its tip. */
export function getSubpathFromRoute({
  points,
  distance,
}: Readonly<{
  points: readonly DecisionRoutePoint[];
  distance: number;
}>): string {
  const lengths = _getSegmentLengths(points);
  const walked: DecisionRoutePoint[] = [points[0]];
  let remaining = Math.max(0, distance);
  lengths.forEach((length, index) => {
    if (remaining > length) {
      walked.push(points[index + 1]);
      remaining -= length;
    } else if (remaining > 0) {
      walked.push(getPointAtDistanceFromRoute({ points, distance }));
      remaining = 0;
    }
  });
  return walked
    .map((point, index) => {
      return `${index === 0 ? "M" : "L"}${point.x} ${point.y}`;
    })
    .join(" ");
}

/**
 * How far along its rail the marker stands on one frame.
 *
 * Travel runs to a dwell beside the chosen condition, rests there, then
 * continues to the port at the contact frame. Both legs read the theme's
 * travel curve through forward progress, so the marker never runs back.
 */
export function getMarkerDistanceFromFrame({
  frame,
  totalLength,
  dwellDistance,
  easing,
}: Readonly<{
  frame: number;
  totalLength: number;
  dwellDistance: number;
  easing: (progress: number) => number;
}>): number {
  if (frame <= FIRST_TRAVEL_TO) {
    return (
      getForwardProgress({
        frame,
        from: TRAVEL_FROM,
        to: FIRST_TRAVEL_TO,
        easing,
      }) * dwellDistance
    );
  }
  if (frame <= SECOND_TRAVEL_FROM) {
    return dwellDistance;
  }
  const progress = getForwardProgress({
    frame,
    from: SECOND_TRAVEL_FROM,
    to: CONTACT_FRAME,
    easing,
  });
  return Motion.mix({ t: progress, from: dwellDistance, to: totalLength });
}
