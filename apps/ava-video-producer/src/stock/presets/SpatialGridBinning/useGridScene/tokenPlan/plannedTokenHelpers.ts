import { GRID_CUES } from "../../gridCues.constants";
import { getTokenRoute } from "../getTokenRoute";
import type { RoutePoint } from "../../../../primitives/RoutePath/getRoutePointFromProgress";
import type { TokenWay } from "./getTokenWays";
import type { Approach } from "./makeApproach";

/** How one token goes its way. */
export type PlannedToken = TokenWay & {
  approach: Approach;
  /** How much faster than the others it goes. */
  pace: number;
  /** The frame it leaves its true place on. */
  leaving: number;
  route: readonly RoutePoint[];
  /** How far along the route each of its points is. */
  distances: readonly number[];
};

/** A way around another token, to one side of the straight line. */
export type Detour = {
  /** How far along the line, from 0 to 1. */
  at: number;
  /** How far to the side. */
  side: number;
};

/** Between plot and boxes, where every token turns into its row. */
const ENTRY_X = 424;
/** The frames a token takes to get going. */
const HEAD_START = 6;

/** A point beside the straight line from one place to another. */
function _getPointBeside({
  from,
  to,
  detour: { at, side },
}: Readonly<{ from: RoutePoint; to: RoutePoint; detour: Detour }>): RoutePoint {
  const [width, height] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(width, height);
  return {
    x: from.x + width * at - (height / length) * side,
    y: from.y + height * at + (width / length) * side,
  };
}

/** The way from the plot to the seat, and how far along each point is. */
export function getRouteFromWay({
  way: { source, seat, laneY },
  detour,
}: Readonly<{ way: TokenWay; detour?: Detour }>): Pick<
  PlannedToken,
  "route" | "distances"
> {
  const entry = { x: ENTRY_X, y: laneY };
  const beside = detour
    ? [_getPointBeside({ from: source, to: entry, detour })]
    : [];
  const route = getTokenRoute([
    source,
    ...beside,
    entry,
    { x: seat.x, y: laneY },
    seat,
  ]);
  const distances = route.reduce<number[]>((sums, { x, y }, index) => {
    const before = route[index - 1];
    return before
      ? [...sums, sums[index - 1] + Math.hypot(x - before.x, y - before.y)]
      : [0];
  }, []);
  return { route, distances };
}

/** One token on its way, with the frame it has to leave on. */
export function makePlannedToken({
  way,
  approach,
  pace = 1,
  detour,
}: Readonly<{
  way: TokenWay;
  approach: Approach;
  pace?: number;
  detour?: Detour;
}>): PlannedToken {
  const { index, landing } = way;
  const { route, distances } = getRouteFromWay({ way, detour });
  const { leaving, lastLeaving } = GRID_CUES;
  const frames = Array.from({ length: lastLeaving - leaving }, (_, step) => {
    return leaving + step;
  });
  const isUnderWay = (frame: number): boolean => {
    const framesLeft = (landing - frame - HEAD_START) * pace;
    return approach(framesLeft) <= distances[distances.length - 1];
  };
  return {
    ...{ ...way, approach, pace, route, distances },
    // The first point always leaves on the cue.
    leaving: index === 0 ? leaving : (frames.find(isUnderWay) ?? lastLeaving),
  };
}
