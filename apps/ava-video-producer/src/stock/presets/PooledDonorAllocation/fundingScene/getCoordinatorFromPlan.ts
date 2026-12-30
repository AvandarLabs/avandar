import { Motion } from "../../../../motion";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import {
  getLevelRoute,
  type BatchRoute,
} from "../fundingPlan/batchRouteHelpers";
import {
  getPointOnRoute,
  type FundingRoute,
  type Point,
} from "../fundingRouteHelpers";
import { BRACKET, STATION } from "../fundingStage.constants";
import type { FundingPlan } from "../fundingPlan/getFundingPlan";
import type { FundingSpan } from "../getFundingScheduleFromMotion";

/** The coordinator with the bracket, on one frame. */
export type CoordinatorPose = {
  body: Point;
  /** The hand at the lower right corner of the bracket. */
  hand: Point;
  /** How far the bracket is open. Nothing of it is drawn at a width of 0. */
  width: number;
  height: number;
};

type Easing = (progress: number) => number;
type Options = { plan: FundingPlan; frame: number; easing: Easing };

/** The share of a way along after which the empty bracket starts to open. */
const OPENING = 0.4;

/** How much of its way from the station the coordinator has come down. */
function _getOutside({ y }: Readonly<Point>): number {
  const { hand } = STATION;
  return Math.max(0, Math.min(1, (y - hand.y) / (BRACKET.levelY - hand.y)));
}

/** The body next to the hand, between the pool and the envelopes at work. */
function _getBody({
  hand,
  outside,
}: Readonly<{ hand: Point; outside: number }>): Point {
  const { waiting, working, highest, lowest } = STATION;
  const y = hand.y + Motion.mix({ t: outside, from: waiting.y, to: working.y });
  const least = Motion.mix({
    t: outside,
    from: STATION.hand.y + waiting.y,
    to: highest,
  });
  return {
    x: hand.x + Motion.mix({ t: outside, from: waiting.x, to: working.x }),
    y: Math.min(lowest, Math.max(least, y)),
  };
}

function _getHandOnWay({
  route,
  span,
  options: { frame, easing },
}: Readonly<{
  route: FundingRoute;
  span: FundingSpan;
  options: Options;
}>): Point {
  const progress = getSteadyProgress({ frame, ...span, easing });
  return getPointOnRoute({ route, progress });
}

/** The empty bracket on its way to a batch, opening as it comes nearer. */
function _getApproach({
  hand,
  from,
  batch: { pickup, width, height },
  outside,
}: Readonly<{
  hand: Point;
  /** Where the hand started from. */
  from: Point;
  batch: BatchRoute;
  outside: number;
}>): CoordinatorPose {
  const along = (hand.x - from.x) / (pickup.x - from.x);
  const open = Math.max(0, (along - OPENING) / (1 - OPENING));
  return {
    body: _getBody({ hand, outside }),
    hand,
    width: open * width,
    height: open * height,
  };
}

/** Before the first batch: at the station, or on the way from there. */
function _getStart(options: Readonly<Options>): CoordinatorPose {
  const { batches, schedule } = options.plan;
  const [batch] = batches;
  const from = STATION.hand;
  const route = getLevelRoute({
    from,
    to: { x: batch.pickup.x, y: BRACKET.levelY },
  });
  const hand = _getHandOnWay({ route, span: schedule.walk, options });
  return _getApproach({ hand, from, batch, outside: _getOutside(hand) });
}

/** The arms of the empty bracket go down first, and then the bar goes in. */
function _getFolded({
  batch: { drop, width, height },
  progress,
}: Readonly<{ batch: BatchRoute; progress: number }>): CoordinatorPose {
  return {
    body: _getBody({ hand: drop, outside: 1 }),
    hand: drop,
    width: width * Math.min(1, 2 - 2 * progress),
    height: height * Math.max(0, 1 - 2 * progress),
  };
}

/** From an envelope to the next batch, or back to the station. */
function _getLeaving({
  index,
  options,
}: Readonly<{ index: number; options: Options }>): CoordinatorPose {
  const { batches, schedule } = options.plan;
  const [{ drop }, nextBatch] = batches.slice(index);
  const to = nextBatch?.pickup ?? STATION.hand;
  const route = getLevelRoute({ from: drop, to });
  const span = schedule.batches[index].leave;
  const hand = _getHandOnWay({ route, span, options });
  if (nextBatch) {
    return _getApproach({ hand, from: drop, batch: nextBatch, outside: 1 });
  }
  const body = _getBody({ hand, outside: _getOutside(hand) });
  return { body, hand, width: 0, height: 0 };
}

/**
 * Where the coordinator and the bracket are on a frame. One bracket is open
 * at a time. It opens and folds up while it is empty, and in between its
 * lower right corner takes the batch along.
 */
export function getCoordinatorFromPlan(
  options: Readonly<Options>,
): CoordinatorPose {
  const { plan, frame, easing } = options;
  const { batches, schedule } = plan;
  const index =
    schedule.batches.filter(({ lift: { from, to } }, position) => {
      // The way to every later batch ends with its pickup.
      return frame > (position === 0 ? from : to);
    }).length - 1;
  if (index === -1) {
    return _getStart(options);
  }
  const batch = batches[index];
  const { lift, carry, fold } = schedule.batches[index];
  if (frame <= carry.to) {
    const under = { x: batch.pickup.x, y: BRACKET.levelY };
    const up = getLevelRoute({ from: under, to: batch.pickup });
    const hand =
      frame <= lift.to
        ? _getHandOnWay({ route: up, span: lift, options })
        : _getHandOnWay({ route: batch.carry, span: carry, options });
    const { width, height } = batch;
    return { body: _getBody({ hand, outside: 1 }), hand, width, height };
  }
  if (frame <= fold.to) {
    const progress = getSteadyProgress({ frame, ...fold, easing });
    return _getFolded({ batch, progress });
  }
  return _getLeaving({ index, options });
}
