import { getPersonAnchors } from "../shopLayout/getPersonAnchors";
import { CARRY, GATE, GRIP } from "../shopLayout/shopLayout.constants";
import { getPointOnTrack, type TrackLeg } from "./getPointOnTrack";
import { getPicksFromGoods, SHELF_CUES } from "./shelfScheduleHelpers";
import { getShelfUnitPose } from "./shelfUnitPoseHelpers";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { Point } from "./getPointOnPath";
import type { PersonPose, PoseOptions } from "./getRetailerPose";

/** Every move of the shopper's empty hand, between shelf and basket. */
function _getHandLegs({
  goods,
  layout,
  rest,
}: Readonly<{
  goods: Input["goods"];
  layout: ShopLayout;
  rest: Point;
}>): TrackLeg[] {
  const picks = getPicksFromGoods(goods);
  const reaches = picks.map(({ goodIndex, unitIndex }) => {
    const { x, y } = layout.slots[goodIndex][unitIndex];
    return [
      { x: layout.shelf.left - GATE, y },
      { x: x + GRIP, y },
    ];
  });
  return [
    {
      from: SHELF_CUES.approach,
      to: picks[0].grip,
      points: [rest, ...reaches[0]],
    },
    ...picks.map(({ release, nextGrip, ordinal }): TrackLeg => {
      const unit = layout.basket.units[ordinal];
      const from = { x: unit.x + GRIP, y: unit.y };
      const target = reaches.at(ordinal + 1) ?? [rest];
      // Up out of the basket, and past the shopper below their face.
      const wayBack = [
        { x: from.x, y: CARRY },
        { x: target[0].x, y: CARRY },
      ];
      return {
        from: release,
        to: nextGrip,
        points: [from, ...wayBack, ...target],
      };
    }),
  ];
}

/**
 * The shopper at a frame. They come to the shelf with an empty basket and put
 * each chosen unit into it.
 */
export function getShopperPose({
  input: { goods },
  units,
  layout,
  frame,
  motion,
}: Readonly<PoseOptions>): PersonPose {
  const station = { x: layout.shopper.atStation, y: 0 };
  const shelf = { x: layout.shopper.atShelf, y: 0 };
  const { x } = getPointOnTrack({
    start: station,
    legs: [
      {
        from: SHELF_CUES.approach,
        to: getPicksFromGoods(goods)[0].grip,
        points: [station, shelf],
      },
    ],
    frame,
    motion,
  });
  const held = units.find(({ pick }) => {
    return pick && frame >= pick.grip && frame <= pick.release;
  });
  if (held) {
    const unit = getShelfUnitPose({ unit: held, layout, frame, motion });
    return { x, hand: { x: unit.x + GRIP, y: unit.y }, isHolding: true };
  }
  const rest = getPersonAnchors(x).rightHand;
  const legs = _getHandLegs({ goods, layout, rest });
  const hand = getPointOnTrack({ start: rest, legs, frame, motion });
  return { x, hand, isHolding: false };
}
