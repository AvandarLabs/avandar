import { match } from "ts-pattern";
import { getPointOnPath, type Point } from "./getPointOnPath";
import {
  getTravelProgress,
  SHELF_CUES,
  type Transfer,
} from "./shelfScheduleHelpers";
import { getLoadPath, getPickPath } from "./transferPathHelpers";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ShelfUnitCustody } from "../getShelfUnitsFromInputAndFrame";
import type { ShopLayout } from "../shopLayout/getShopLayout";

type Options = {
  unit: ShelfUnitCustody;
  layout: ShopLayout;
  frame: number;
  motion: VideoMotion;
};

/** How far to the right of its dock the carrier still is. */
export function getCarrierOffset({
  layout,
  frame,
  motion,
}: Omit<Options, "unit">): number {
  const arrived = getTravelProgress({
    frame,
    from: SHELF_CUES.carrierLeaves,
    to: SHELF_CUES.carrierDocked,
    motion,
  });
  return layout.carrier.away * (1 - arrived);
}

/** Where the middle of a unit is, at whoever has it. */
export function getShelfUnitPose({
  unit: { owner, load, pick, goodIndex, unitIndex },
  layout,
  frame,
  motion,
}: Readonly<Options>): Point {
  const getCarried = ({
    points,
    transfer: { lift, land },
  }: Readonly<{ points: Point[]; transfer: Transfer }>): Point => {
    const progress = getTravelProgress({ frame, from: lift, to: land, motion });
    return getPointOnPath({ points, progress });
  };
  return match(owner)
    .with("trolley", () => {
      const { x, y } = layout.carrier.units[load!.ordinal];
      return { x: x + getCarrierOffset({ layout, frame, motion }), y };
    })
    .with("retailer-hand", () => {
      return getCarried({
        points: getLoadPath({ layout, load: load! }),
        transfer: load!,
      });
    })
    .with("shelf", () => {
      return layout.slots[goodIndex][unitIndex];
    })
    .with("shopper-hand", () => {
      return getCarried({
        points: getPickPath({ layout, pick: pick! }),
        transfer: pick!,
      });
    })
    .with("basket", () => {
      return layout.basket.units[pick!.ordinal];
    })
    .exhaustive();
}
