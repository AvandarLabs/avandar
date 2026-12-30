import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "../RetailShelfReplenishment.schema";

/**
 * The frames of the shop's shared steps, the same under every theme. A theme
 * shapes how something moves between two of them, never when it arrives.
 */
export const SHELF_CUES = {
  /** The shop starts to fade in. */
  open: 12,
  /** The whole shop is there at the latest. */
  opened: 24,
  /** The rim around the first empty place shows up. */
  gap: 16,
  /** The rim is there at the latest. */
  gapShown: 20,
  /** The retailer's hand sets out for that place. */
  point: 18,
  /** The hand rests on it. */
  pointed: 22,
  /** The hand turns to the counter, or back without a slip. */
  turn: 24,
  /** The hand takes the slip. */
  slipGrip: 28,
  /** The slip is in place. */
  slipPlaced: 31,
  /** The hand lets go of the slip. */
  slipRelease: 36,
  /** The hand is back at the retailer's side. */
  slipLeft: 41,
  /** The carrier sets out. */
  carrierLeaves: 32,
  /** The carrier stands at its dock. */
  carrierDocked: 52,
  /** The retailer turns to the carrier. */
  reachCarrier: 47,
  /** The shopper sets out for the shelf. */
  approach: 85,
} as const;

/** One unit's way from one place to the next, in one hand. */
export type Transfer = {
  goodIndex: number;
  unitIndex: number;
  /** Its place in the order of all transfers of its kind. */
  ordinal: number;
  /** The hand is on the unit. */
  grip: number;
  /** The unit leaves its place and belongs to the hand. */
  lift: number;
  /** The unit stands in its new place and belongs to it. */
  land: number;
  /** The hand lets go. */
  release: number;
  /** The hand is at its next unit, or back at the person's side. */
  nextGrip: number;
};

type UnitKey = Pick<Transfer, "goodIndex" | "unitIndex">;

/** The arriving units, each from the carrier to its own place, in order. */
export function getLoadsFromGoods(goods: Input["goods"]): Transfer[] {
  return goods
    .flatMap((good, goodIndex) => {
      return Array.from({ length: good.incomingUnits }, (_, index): UnitKey => {
        return { goodIndex, unitIndex: good.openingUnits + index };
      });
    })
    .map((unit, ordinal, loads) => {
      const grip = 53 + ordinal * 5;
      return {
        ...unit,
        ordinal,
        grip,
        lift: grip,
        land: grip + 3,
        release: grip + 4,
        // The last hand has a frame more, because no unit waits for it.
        nextGrip: grip + (ordinal === loads.length - 1 ? 6 : 5),
      };
    });
}

/** The chosen units, each from its place to the basket, in order. */
export function getPicksFromGoods(goods: Input["goods"]): Transfer[] {
  return goods
    .flatMap((good, goodIndex) => {
      return Array.from({ length: good.selectedUnits }, (_, unitIndex) => {
        return { goodIndex, unitIndex };
      });
    })
    .map((unit: UnitKey, ordinal) => {
      const grip = 91 + ordinal * 8;
      return {
        ...unit,
        ordinal,
        grip,
        lift: grip + 1,
        land: grip + 5,
        release: grip + 6,
        nextGrip: grip + 8,
      };
    });
}

/**
 * How far a move has come, from 0 on its first frame to 1 on its last. It
 * follows the theme's travel curve, but always gets on and never arrives
 * early, so whatever waits at the end is met on its own frame.
 */
export function getTravelProgress({
  frame,
  from,
  to,
  motion,
}: Readonly<{
  frame: number;
  from: number;
  to: number;
  motion: VideoMotion;
}>): number {
  return getSteadyProgress({
    frame,
    from,
    to,
    easing: getLandingEasingFromCurve(motion.travel.easing),
  });
}
