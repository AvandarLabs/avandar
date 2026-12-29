import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import { getCardPlace } from "../getCardPlace";
import { LANDING_STEP, SUPPRESSION_CUES } from "../suppressionCues.constants";
import { CARD, CARD_ROOMS, NUM_COLUMNS } from "../suppressionPlaces.constants";
import type { RoutePoint } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import type { PublicCell } from "../makePublicCellsFromInput";

/** Where a released count is, and whether it has landed. */
export type ReleasePlace = { x: number; middleY: number; hasLanded: boolean };

type ReleaseOptions = {
  /** The cells whose counts are released, in the order of the input. */
  released: readonly PublicCell[];
  /** Which of them it is. */
  order: number;
  frame: number;
  easing: (progress: number) => number;
  /** From the baseline of a card's count up to the middle of its figures. */
  restRise: number;
};

/** From the upper edge of a row to the middle of the lane under its cards. */
const LANE_Y = 89.75;
/** The least from the middle of one count to the next in the same lane. */
const LEAST_GAP = 72;
/** The cue frame itself already shows a count on its way. */
const LEAD = 0.25;
/** Routes are measured in shares of the stage. */
const STAGE = { width: 960, height: 600 };

/** From the gate down into the lane, along it, and up into the public card. */
function _getRoute({
  index,
  restRise,
}: Readonly<{ index: number; restRise: number }>): RoutePoint[] {
  const from = getCardPlace({ index, side: "local" });
  const to = getCardPlace({ index, side: "public" });
  return [
    { x: from.middle, y: from.y + CARD.height },
    { x: from.middle, y: from.y + LANE_Y },
    { x: to.middle, y: to.y + LANE_Y },
    { x: to.middle, y: to.y + CARD_ROOMS.countY - restRise },
  ];
}

function _getLength(route: readonly RoutePoint[]): number {
  return route.slice(1).reduce((sum, { x, y }, index) => {
    return sum + Math.hypot(x - route[index].x, y - route[index].y);
  }, 0);
}

/**
 * How far a count is on its way. The count ahead in the same lane started one
 * column behind and lands first. Under a steep curve it would run into this
 * one, which therefore never lets it come too close.
 */
function _getProgress({
  released,
  order,
  frame,
  easing,
  restRise,
}: Readonly<ReleaseOptions>): number {
  const { release, landing } = SUPPRESSION_CUES;
  const getOwn = (at: number): number => {
    return getSteadyProgress({
      ...{ frame, easing },
      from: release - LEAD,
      to: landing + at * LANDING_STEP,
    });
  };
  const own = getOwn(order);
  const [{ index }, before] = [released[order], released[order - 1]];
  const isBehind =
    before !== undefined &&
    before.index === index - 1 &&
    index % NUM_COLUMNS === NUM_COLUMNS - 1;
  const length = _getLength(_getRoute({ index, restRise }));
  const lead = (CARD.columnStep - LEAST_GAP) / length;
  return isBehind ? Math.max(own, getOwn(order - 1) - lead) : own;
}

/** Where a released count is on a frame. It lands exactly on its cue. */
export function getReleasePlace(
  options: Readonly<ReleaseOptions>,
): ReleasePlace {
  const { released, order, restRise, frame } = options;
  const route = _getRoute({ index: released[order].index, restRise });
  const hasLanded = frame >= SUPPRESSION_CUES.landing + order * LANDING_STEP;
  const end = route[route.length - 1];
  if (hasLanded) {
    return { x: end.x, middleY: end.y, hasLanded };
  }
  const { x, y } = getRoutePointFromProgress({
    points: route.map((point) => {
      return { x: point.x / STAGE.width, y: point.y / STAGE.height };
    }),
    progress: _getProgress(options),
  });
  return { x: x * STAGE.width, middleY: y * STAGE.height, hasLanded };
}
