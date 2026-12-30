import { getPointOnTrack } from "./getPointOnTrack";
import { SHELF_CUES } from "./shelfScheduleHelpers";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { Point } from "./getPointOnPath";

/** How far the retailer pushes the order slip along the counter. */
export const SLIP_WAY = 14;

/** Where the slip's top left corner is. It moves while a hand is on it. */
export function getSlipPose({
  layout,
  frame,
  motion,
}: Readonly<{
  layout: ShopLayout;
  frame: number;
  motion: VideoMotion;
}>): Point {
  const start = layout.counter.slip;
  return getPointOnTrack({
    start,
    legs: [
      {
        from: SHELF_CUES.slipGrip,
        to: SHELF_CUES.slipPlaced,
        points: [start, { x: start.x + SLIP_WAY, y: start.y }],
      },
    ],
    frame,
    motion,
  });
}
