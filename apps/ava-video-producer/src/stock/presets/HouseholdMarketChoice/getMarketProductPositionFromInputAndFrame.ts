import { Motion } from "../../../motion";
import { getMarketTravel, type getMarketPicks } from "./marketScheduleHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Samples a shelf product and its shopper's shoulder along a pick. */
export function getMarketProductPositionFromInputAndFrame({
  frame,
  index,
  pick,
  motion,
}: Readonly<{
  frame: number;
  index: number;
  pick: ReturnType<typeof getMarketPicks>[number] | undefined;
  motion: VideoMotion;
}>): { x: number; y: number; bodyY: number; travel: number } {
  const shelfX = 120 + index * 176;
  if (!pick) {
    return { x: shelfX, y: 260, bodyY: 318, travel: 0 };
  }
  const travel = getMarketTravel({
    frame,
    from: pick.carry,
    to: pick.dock,
    easing: motion.travel.easing,
  });
  const lift = Math.min(1, travel / 0.23);
  const reach = Math.max(0, Math.min(1, (travel - 0.23) / 0.46));
  const lower = Math.max(0, (travel - 0.69) / 0.31);
  return {
    x: Motion.mix({ t: reach, from: shelfX, to: 354 + pick.ordinal * 89 }),
    y: Motion.mix({
      t: lower,
      from: Motion.mix({ t: lift, from: 260, to: 321 }),
      to: 428,
    }),
    bodyY: Motion.mix({ t: lower, from: 318, to: 364 }),
    travel,
  };
}
