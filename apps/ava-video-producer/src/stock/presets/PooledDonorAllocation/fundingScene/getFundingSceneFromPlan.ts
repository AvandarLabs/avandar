import { propEq } from "@avandar/utils";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { POUR_FRAMES, type PourFlight } from "../creditPour/getPourPlan";
import { getPlaceOnTray } from "../creditPour/getPourRouteFromSeat";
import { getBracketCorner } from "../fundingPlan/getBatchRoutes";
import { getPointOnRoute, type Point } from "../fundingRoute/fundingRoute";
import { getAnsweringProgress } from "../getAnsweringProgress";
import {
  getCoordinatorFromPlan,
  type CoordinatorPose,
} from "./getCoordinatorFromPlan";
import type { CreditSeat } from "../fundingPlan/getCreditSeatsFromInput";
import type { FundingMotion, FundingPlan } from "../fundingPlan/getFundingPlan";

/** Who has a credit. Nobody else has it at the same time. */
export type CreditOwner = "donor" | "pool" | "coordinator" | "request";

/** One credit on one frame. */
export type CreditPose = Point & {
  identity: CreditSeat["identity"];
  owner: CreditOwner;
};

/** Everything that moves, on one frame. */
export type FundingScene = {
  /** From level at 0 to tipped at 1, for all trays. */
  tip: number;
  credits: CreditPose[];
  coordinator: CoordinatorPose;
  /** How far the envelope of each request has closed, by its ID. */
  closed: ReadonlyMap<string, number>;
};

type Options = {
  plan: FundingPlan;
  frame: number;
  motion: FundingMotion;
};

/** The frame of the pour that a theme's tempo shows on this one. */
function _getPourFrame({ plan, frame }: Readonly<Options>): number {
  const { from, pace } = plan.schedule.pour;
  return Math.max(0, (frame - from) / pace);
}

/** A credit on its tray, on its way into the pool, or at rest there. */
function _getPouredCredit({
  seat: { identity, cell },
  flight: { route, contact, slot, from, to },
  tip,
  options,
}: Readonly<{
  seat: CreditSeat;
  flight: PourFlight;
  tip: number;
  options: Options;
}>): CreditPose {
  const frame = _getPourFrame(options);
  if (frame <= from) {
    const column = options.plan.columns[identity.donorIndex];
    const place = getPlaceOnTray({ column, slot, tip });
    return { ...place, identity, owner: "donor" };
  }
  const { easing } = options.motion.travel;
  const progress = getSteadyProgress({ frame, from, to, easing });
  const place = progress === 1 ? cell : getPointOnRoute({ route, progress });
  return { ...place, identity, owner: progress < contact ? "donor" : "pool" };
}

/** A credit after its pickup. It keeps its place in the bracket. */
function _getCarriedCredit({
  seat: { identity, cell, landing },
  hand,
  batchIndex,
  options: { plan, frame },
}: Readonly<{
  seat: CreditSeat;
  hand: Point;
  batchIndex: number;
  options: Options;
}>): CreditPose {
  const { carry } = plan.schedule.batches[batchIndex];
  if (frame >= carry.to && landing) {
    return { ...landing, identity, owner: "request" };
  }
  const { pickup } = plan.batches[batchIndex];
  const x = cell.x + hand.x - pickup.x;
  const y = cell.y + hand.y - pickup.y;
  return { x, y, identity, owner: "coordinator" };
}

/** How far each funded envelope has closed since its batch arrived. */
function _getClosed({
  plan: { batches, schedule },
  frame,
  motion,
}: Readonly<Options>): ReadonlyMap<string, number> {
  const { easing } = motion.entrance;
  return new Map(
    batches.map(({ requestId }, index) => {
      const { close } = schedule.batches[index];
      const progress = getSteadyProgress({ frame, ...close, easing });
      return [requestId, progress];
    }),
  );
}

/**
 * Where everything is on a frame. The owner of a credit follows from where
 * it is: past the opening it is in the pool, from the pickup on it is with
 * the coordinator, and on arrival it belongs to its request. All counts are
 * made from the owners.
 */
export function getFundingSceneFromPlan(
  options: Readonly<Options>,
): FundingScene {
  const { plan, frame, motion } = options;
  const tip = getAnsweringProgress({
    frame: _getPourFrame(options),
    from: 0,
    to: POUR_FRAMES.tip,
    easing: motion.entrance.easing,
  });
  const { easing } = motion.travel;
  const coordinator = getCoordinatorFromPlan({ plan, frame, easing });
  const { hand } = coordinator;
  const credits = plan.seats.map((seat, index) => {
    const batchIndex = plan.batches.findIndex(({ requestId }) => {
      return requestId === seat.identity.requestId;
    });
    const pickup = plan.schedule.batches[batchIndex]?.lift.to;
    const flight = plan.flights[index];
    return pickup !== undefined && frame >= pickup
      ? _getCarriedCredit({ seat, hand, batchIndex, options })
      : _getPouredCredit({ seat, flight, tip, options });
  });
  const carried = credits.filter(propEq("owner", "coordinator"));
  return {
    tip,
    credits,
    // The bracket is right around what it holds, to the last digit.
    coordinator:
      carried.length > 0
        ? { ...coordinator, hand: getBracketCorner(carried) }
        : coordinator,
    closed: _getClosed(options),
  };
}
