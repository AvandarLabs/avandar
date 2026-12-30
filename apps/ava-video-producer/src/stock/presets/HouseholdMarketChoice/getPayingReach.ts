import {
  getMarketTravel,
  type getMarketPayment,
} from "./marketScheduleHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** How long the hand takes to reach the tender and to let go of it. */
const REACH_FRAMES = 4;

/**
 * How far the shopper's free arm is on its way to the tender: 0 at the side, 1
 * with the hand on it. `MarketShopper` draws `PayingArm` while it is above 0.
 */
export function getPayingReach({
  payment: { shopperReady, departure },
  frame,
  motion,
}: Readonly<{
  payment: ReturnType<typeof getMarketPayment>;
  frame: number;
  motion: VideoMotion;
}>): number {
  return (
    getMarketTravel({
      frame,
      from: shopperReady,
      to: shopperReady + REACH_FRAMES,
      easing: motion.entrance.easing,
    }) -
    getMarketTravel({
      frame,
      from: departure,
      to: departure + REACH_FRAMES,
      easing: motion.depart.easing,
    })
  );
}
