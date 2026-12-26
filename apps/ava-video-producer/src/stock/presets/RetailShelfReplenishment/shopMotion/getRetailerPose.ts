import { getPersonAnchors } from "../shopLayout/getPersonAnchors";
import { GRIP } from "../shopLayout/shopLayout.constants";
import { getPointOnTrack, type TrackLeg } from "./getPointOnTrack";
import { getRetailerHandLegs } from "./getRetailerHandLegs";
import { getLoadsFromGoods, SHELF_CUES } from "./shelfScheduleHelpers";
import { getShelfUnitPose } from "./shelfUnitPoseHelpers";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ShelfUnitCustody } from "../getShelfUnitsFromInputAndFrame";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { Point } from "./getPointOnPath";

/** One frame of the shop, as far as it moves a person. */
export type PoseOptions = {
  input: Input;
  units: readonly ShelfUnitCustody[];
  layout: ShopLayout;
  frame: number;
  motion: VideoMotion;
};

/** Where a person stands and what their working hand does. */
export type PersonPose = { x: number; hand: Point; isHolding: boolean };

/** Steps to the carrier for each unit and back to the shelf with it. */
function _getBodyLegs({
  goods,
  shelf,
  carrier,
}: Readonly<{
  goods: Input["goods"];
  shelf: Point;
  carrier: Point;
}>): TrackLeg[] {
  const loads = getLoadsFromGoods(goods);
  return [
    {
      from: SHELF_CUES.reachCarrier,
      to: loads[0].grip,
      points: [shelf, carrier],
    },
    ...loads.flatMap(({ lift, land, nextGrip }, index): TrackLeg[] => {
      const isLast = index === loads.length - 1;
      return [
        { from: lift, to: land, points: [carrier, shelf] },
        ...(isLast
          ? []
          : [{ from: land, to: nextGrip, points: [shelf, carrier] }]),
      ];
    }),
  ];
}

/**
 * The retailer at a frame. They point at the first empty place, push the
 * order slip along the counter, and then take each arriving unit from the
 * carrier to its place.
 */
export function getRetailerPose({
  input,
  units,
  layout,
  frame,
  motion,
}: Readonly<PoseOptions>): PersonPose {
  const shelf = { x: layout.retailer.atShelf, y: 0 };
  const carrier = { x: layout.retailer.atCarrier, y: 0 };
  const { x } = getPointOnTrack({
    start: shelf,
    legs: _getBodyLegs({ goods: input.goods, shelf, carrier }),
    frame,
    motion,
  });
  const held = units.find(({ load }) => {
    return load && frame >= load.lift && frame <= load.release;
  });
  if (held) {
    const unit = getShelfUnitPose({ unit: held, layout, frame, motion });
    return { x, hand: { x: unit.x + GRIP, y: unit.y }, isHolding: true };
  }
  const rest = getPersonAnchors(x).leftHand;
  const legs = getRetailerHandLegs({ input, layout, rest });
  const hand = getPointOnTrack({ start: rest, legs, frame, motion });
  return { x, hand, isHolding: false };
}
