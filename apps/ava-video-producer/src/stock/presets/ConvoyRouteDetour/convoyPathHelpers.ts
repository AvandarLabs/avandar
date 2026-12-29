import { valGte } from "@avandar/utils";
import { Motion } from "../../../motion";

/** A place on the stage. */
export type ConvoyPoint = { x: number; y: number };

/** How a vehicle stands on its way, with its wheels always under it. */
export type ConvoyPose = {
  /** 1 to face right and -1 to face left. In between it is turning round. */
  facing: number;
  /** How far it leans clockwise, in radians, never past upright. */
  tilt: number;
};

/** A way along straight roads, measured in stage units. */
export type ConvoyPath = {
  length: number;
  /** How far along the way each authored point is. */
  arcs: number[];
  getPoint: (distance: number) => ConvoyPoint;
  getPose: (distance: number) => ConvoyPose;
};

type Leg = { from: number; to: number; pose: ConvoyPose };

/** Where a turn starts and ends, and what it adds to the pose. */
type Turn = { from: number; to: number; change: ConvoyPose };

/** A vehicle starts to turn this long before a corner and ends as far past. */
const TURN_REACH = 30;

/** The authored map area on the stage. */
export function getStagePoint({ x, y }: Readonly<ConvoyPoint>): ConvoyPoint {
  return { x: 80 + x * 800, y: 180 + y * 280 };
}

/** The pose a straight road asks for. */
function _getLegPose({
  start,
  end,
  before,
}: Readonly<{
  start: ConvoyPoint;
  end: ConvoyPoint;
  before: ConvoyPose;
}>): ConvoyPose {
  const [x, y] = [end.x - start.x, end.y - start.y];
  const facing = x === 0 ? Math.sign(before.facing) || 1 : Math.sign(x);
  return { facing, tilt: Math.atan2(y * facing, Math.abs(x)) };
}

function _getLegs({
  points,
  arcs,
  initial,
}: Readonly<{
  points: readonly ConvoyPoint[];
  arcs: readonly number[];
  initial: ConvoyPose;
}>): Leg[] {
  return points.slice(1).reduce<Leg[]>((legs, end, index) => {
    const [from, to] = [arcs[index], arcs[index + 1]];
    const before = legs[legs.length - 1]?.pose ?? initial;
    // A repeated point is no road and asks for no pose.
    return to > from
      ? [
          ...legs,
          {
            from,
            to,
            pose: _getLegPose({ start: points[index], end, before }),
          },
        ]
      : legs;
  }, []);
}

function _getChange({
  from,
  to,
}: Readonly<{ from: ConvoyPose; to: ConvoyPose }>): ConvoyPose {
  return { facing: to.facing - from.facing, tilt: to.tilt - from.tilt };
}

/** The turn at the start of a way, at each corner, and at its end. */
function _getTurns({
  legs,
  initial,
  isParking,
}: Readonly<{
  legs: readonly Leg[];
  initial: ConvoyPose;
  isParking: boolean;
}>): Turn[] {
  const reaches = legs.map(({ from, to }) => {
    return Math.min(TURN_REACH, (to - from) / 2);
  });
  const turns = legs.map(({ from, pose }, index) => {
    const reach = Math.min(reaches[index], reaches[index - 1] ?? Infinity);
    return index === 0
      ? {
          from,
          to: from + 2 * reach,
          change: _getChange({ from: initial, to: pose }),
        }
      : {
          from: from - reach,
          to: from + reach,
          change: _getChange({ from: legs[index - 1].pose, to: pose }),
        };
  });
  const last = legs[legs.length - 1];
  return last && isParking
    ? [
        ...turns,
        {
          from: last.to - 2 * reaches[legs.length - 1],
          to: last.to,
          change: { facing: 0, tilt: -last.pose.tilt },
        },
      ]
    : turns;
}

/** How far along the way each authored point is. */
function _getArcs(points: readonly ConvoyPoint[]): number[] {
  return points.slice(1).reduce(
    (arcs, { x, y }, index) => {
      const before = points[index];
      return [...arcs, arcs[index] + Math.hypot(x - before.x, y - before.y)];
    },
    [0],
  );
}

function _getPointAt({
  points,
  arcs,
  distance,
}: Readonly<{
  points: readonly ConvoyPoint[];
  arcs: readonly number[];
  distance: number;
}>): ConvoyPoint {
  const endIndex = arcs.findIndex(valGte(distance));
  if (endIndex <= 0) {
    return points[endIndex === 0 ? 0 : points.length - 1];
  }
  const [start, end] = [points[endIndex - 1], points[endIndex]];
  const [from, to] = [arcs[endIndex - 1], arcs[endIndex]];
  const t = (distance - from) / (to - from);
  // An authored point is reached exactly, without a rounding error.
  return t === 1
    ? end
    : {
        x: Motion.mix({ t, from: start.x, to: end.x }),
        y: Motion.mix({ t, from: start.y, to: end.y }),
      };
}

function _getPoseAt({
  first,
  turns,
  distance,
}: Readonly<{
  first: ConvoyPose;
  turns: readonly Turn[];
  distance: number;
}>): ConvoyPose {
  return turns.reduce((pose, { from, to, change }) => {
    const share = Math.min(1, Math.max(0, (distance - from) / (to - from)));
    const eased = share * share * (3 - 2 * share);
    return {
      facing: pose.facing + change.facing * eased,
      tilt: pose.tilt + change.tilt * eased,
    };
  }, first);
}

/**
 * Measures a way through authored points. A point and a pose only depend on
 * the distance traveled, so a vehicle that stands still never turns, and one
 * that goes back along its way backs up. Read by
 * `getConvoyJourneyFromInputAndFrame`.
 */
export function getConvoyPath({
  points,
  initial,
  isParking = false,
}: Readonly<{
  points: readonly ConvoyPoint[];
  /** The pose before the way starts. By default the one of its first road. */
  initial?: ConvoyPose;
  /** Whether the vehicle stands level at the end. */
  isParking?: boolean;
}>): ConvoyPath {
  const arcs = _getArcs(points);
  const neutral = initial ?? { facing: 1, tilt: 0 };
  const legs = _getLegs({ points, arcs, initial: neutral });
  const first = initial ?? legs[0]?.pose ?? neutral;
  const turns = _getTurns({ legs, initial: first, isParking });
  return {
    length: arcs[arcs.length - 1],
    arcs,
    getPoint: (distance) => {
      return _getPointAt({ points, arcs, distance });
    },
    getPose: (distance) => {
      return _getPoseAt({ first, turns, distance });
    },
  };
}
