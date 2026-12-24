import { Motion } from "../../../motion";
import { getMarketProductPositionFromInputAndFrame } from "./getMarketProductPositionFromInputAndFrame";
import { getMarketTravel, type getMarketPicks } from "./getMarketSchedule";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

type GetShopperProgressOptions = {
  frame: number;
  motion: VideoMotion;
  pick: ReturnType<typeof getMarketPicks>[number];
  picks: ReturnType<typeof getMarketPicks>;
  offer: number;
};

function _getShopperProgress({
  frame,
  motion,
  pick,
  picks,
  offer,
}: Readonly<GetShopperProgressOptions>): {
  approach: number;
  release: number;
  retreat: number;
} {
  const approach = getMarketTravel({
    frame,
    from: pick.reach,
    to: pick.carry,
    easing: motion.entrance.easing,
  });
  const release = getMarketTravel({
    frame,
    from: pick.dock,
    to: pick.release,
    easing: motion.depart.easing,
  });
  const retreat = getMarketTravel({
    frame,
    from: picks.at(-1)!.dock,
    to: offer,
    easing: motion.entrance.easing,
  });
  return { approach, release, retreat };
}

function _getShoulder({
  previous,
  product,
  approach,
}: Readonly<{
  previous: ReturnType<typeof getMarketPicks>[number] | undefined;
  product: ReturnType<typeof getMarketProductPositionFromInputAndFrame>;
  approach: number;
}>): { bodyX: number; bodyY: number } {
  const bodyX = Motion.mix({
    t: Math.max(0, 2 * approach - 1),
    from: previous ? 385 + previous.ordinal * 89 : product.x + 50,
    to: product.x + 50,
  });
  const bodyY = Motion.mix({
    t: Math.min(1, 2 * approach),
    from: previous ? 369 : 294,
    to: product.bodyY,
  });
  return { bodyX, bodyY };
}

/** Samples the shopper's approach, grip, release and return to checkout. */
export function getShopperPoseFromInputAndFrame({
  frame,
  motion,
  picks,
  offer,
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  picks: ReturnType<typeof getMarketPicks>;
  offer: number;
}>): { x: number; y: number; handX: number; handY: number } {
  const started = picks.filter((entry) => {
    return entry.reach <= frame;
  });
  const pick = started.at(-1) ?? picks[0];
  const product = getMarketProductPositionFromInputAndFrame({
    motion,
    frame,
    index: pick.index,
    pick,
  });
  const previous = picks[pick.ordinal - 1];
  const { approach, release, retreat } = _getShopperProgress({
    frame,
    motion,
    pick,
    picks,
    offer,
  });
  const { bodyX, bodyY } = _getShoulder({ previous, product, approach });
  const x = Motion.mix({
    t: Math.max(0, 2 * retreat - 1),
    from: bodyX,
    to: 175,
  });
  const y = Motion.mix({ t: Math.min(1, 2 * retreat), from: bodyY, to: 420 });
  const grip = approach * (1 - release) * (1 - retreat);
  return {
    x,
    y,
    handX: Motion.mix({ t: grip, from: x - 12, to: product.x + 23 }),
    handY: Motion.mix({ t: grip, from: y + 10, to: product.y }),
  };
}
