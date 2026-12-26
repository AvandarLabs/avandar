import { Motion } from "../../../motion";
import { getMarketProductPositionFromInputAndFrame } from "./getMarketProductPositionFromInputAndFrame";
import {
  getMarketTravel,
  type getMarketPayment,
  type getMarketPicks,
} from "./marketScheduleHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

type Pick = ReturnType<typeof getMarketPicks>[number];
type Point = { x: number; y: number };
type PoseOptions = {
  frame: number;
  motion: VideoMotion;
  picks: readonly Pick[];
  payment: ReturnType<typeof getMarketPayment>;
};

/** Where the shopper pays: beside the basket, over the tender. */
const TILL = { x: 288, y: 418 } as const;
/** Share of a walk that goes up from the basket or down to the till. */
const VERTICAL_SHARE = 0.3;
/** How far right of a good's middle the shopper stands to hold it. */
const HOLDING_DISTANCE = 50;
/** Nearer than this, the elbow would lie over the good. */
const CLEAR_DISTANCE = 35;

/** The shopper's shoulder while they hold or have just placed a product. */
function _getShoulder({
  frame,
  motion,
  pick,
}: Readonly<{ frame: number; motion: VideoMotion; pick: Pick }>): Point {
  const product = getMarketProductPositionFromInputAndFrame({
    frame,
    motion,
    index: pick.index,
    pick,
  });
  return { x: product.x + HOLDING_DISTANCE, y: product.bodyY };
}

/** Walks along the shelf front and never through the basket. */
function _getBody({
  frame,
  motion,
  picks,
  payment,
}: Readonly<PoseOptions>): Point {
  const nextPick = picks.find(({ dock }) => {
    return frame <= dock;
  });
  const lastPick = picks[(nextPick?.ordinal ?? picks.length) - 1];
  const to = nextPick ? _getShoulder({ frame, motion, pick: nextPick }) : TILL;
  if (!lastPick) {
    return to;
  }
  const from = _getShoulder({ frame, motion, pick: lastPick });
  const walked = getMarketTravel({
    frame,
    from: lastPick.dock,
    to: nextPick ? nextPick.carry : payment.shopperReady,
    easing: motion.travel.easing,
  });
  // Up before across on the way to the shelf, across before down to the till.
  const acrossShare = 1 - VERTICAL_SHARE;
  const across = (nextPick ? walked - VERTICAL_SHARE : walked) / acrossShare;
  const vertical = (nextPick ? walked : walked - acrossShare) / VERTICAL_SHARE;
  return {
    x: Motion.mix({
      t: Math.max(0, Math.min(1, across)),
      from: from.x,
      to: to.x,
    }),
    y: Motion.mix({
      t: Math.max(0, Math.min(1, vertical)),
      from: from.y,
      to: to.y,
    }),
  };
}

/** 0 with the hand at the side, 1 with the hand on the good. */
function _getGrip({
  frame,
  motion,
  pick,
  distance,
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  pick: Pick;
  /** How far right of the good's middle the shopper is. */
  distance: number;
}>): number {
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
  // The hand reaches out only beside the good, never across its face: it waits
  // for the shopper to pass the good, and is back before they pass it again.
  const beside = Math.max(
    0,
    Math.min(
      1,
      (distance - CLEAR_DISTANCE) / (HOLDING_DISTANCE - CLEAR_DISTANCE),
    ),
  );
  return Math.min(approach * (1 - release), beside);
}

/** Samples the shopper's walk, grip and release, up to the till. */
export function getShopperPoseFromInputAndFrame({
  frame,
  motion,
  picks,
  payment,
}: Readonly<PoseOptions>): Point & { handX: number; handY: number } {
  const pick =
    picks
      .filter((entry) => {
        return entry.reach <= frame;
      })
      .at(-1) ?? picks[0];
  const product = getMarketProductPositionFromInputAndFrame({
    motion,
    frame,
    index: pick.index,
    pick,
  });
  const { x, y } = _getBody({ frame, motion, picks, payment });
  const grip = _getGrip({ frame, motion, pick, distance: x - product.x });
  return {
    x,
    y,
    handX: Motion.mix({ t: grip, from: x - 12, to: product.x + 23 }),
    handY: Motion.mix({ t: grip, from: y + 10, to: product.y }),
  };
}
