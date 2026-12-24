import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./HouseholdMarketChoice.schema";

type MarketPick = {
  index: number;
  price: number;
  ordinal: number;
  reach: number;
  carry: number;
  dock: number;
  release: number;
};

/** Opening cue shared by the market scenery, actors and checkout. */
export const MARKET_OPEN = 12;

/** Shelf picks reserve a separate window for reach, carry, and release. */
export function getMarketPicks(input: Input): MarketPick[] {
  return input.products
    .flatMap((product, index) => {
      return product.chosen ? [{ index, price: product.price }] : [];
    })
    .map((pick, ordinal) => {
      const reach = 33 + ordinal * 18;
      return {
        ...pick,
        ordinal,
        reach,
        carry: reach + 4,
        dock: reach + 14,
        release: reach + 17,
      };
    });
}

/** Contacts drive the running total and the single tender's custody. */
export function getMarketPayment(picks: ReturnType<typeof getMarketPicks>): {
  offer: number;
  shopperReady: number;
  departure: number;
  dock: number;
} {
  const last = picks.at(-1)!;
  const offer = Math.max(87, last.release + 1);
  const departure = offer + 25;
  // A late last pick still leaves the shopper time to walk to the till.
  const shopperReady = Math.max(offer, last.dock + 14);
  return { offer, shopperReady, departure, dock: departure + 20 };
}

/** Samples a themed leg with its physical landing at the scheduled contact. */
export function getMarketTravel({
  frame,
  from,
  to,
  easing,
}: Readonly<{
  frame: number;
  from: number;
  to: number;
  easing: VideoMotion["travel"]["easing"];
}>): number {
  if (frame <= from) {
    return 0;
  }
  if (frame >= to) {
    return 1;
  }
  return getSteadyProgress({
    frame,
    from,
    to,
    easing: getLandingEasingFromCurve(easing),
  });
}
