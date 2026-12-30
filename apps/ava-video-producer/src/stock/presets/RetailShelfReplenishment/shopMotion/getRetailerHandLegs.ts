import { CARRY, GATE, GRIP } from "../shopLayout/shopLayout.constants";
import { SLIP_WAY } from "./getSlipPose";
import { getLoadsFromGoods, SHELF_CUES } from "./shelfScheduleHelpers";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { Point } from "./getPointOnPath";
import type { TrackLeg } from "./getPointOnTrack";

/** The hand on the slip, seen from the slip's top left corner. */
const SLIP_GRIP = { x: 8, y: 12 } as const;
/**
 * How high the empty hand passes the retailer on its way from one side to the
 * other. Any higher, and the arm would hide their face.
 */
const CHEST = CARRY + 14;

/** A place on the shelf as a hand gets to it: over the open end, then in. */
type Reach = { slot: Point; gate: Point };

/** The hand at the right edge of a unit. */
function _getHandAt(unit: Readonly<Point>): Point {
  return { x: unit.x + GRIP, y: unit.y };
}

/** Points at the first gap and then goes back to the retailer's side. */
function _getPointingLegs({
  gap,
  rest,
  showOrderSlip,
}: Readonly<{ gap: Reach; rest: Point; showOrderSlip: boolean }>): TrackLeg[] {
  const { point, pointed, turn, slipGrip } = SHELF_CUES;
  return [
    { from: point, to: pointed, points: [rest, gap.gate, gap.slot] },
    ...(showOrderSlip
      ? []
      : [{ from: turn, to: slipGrip, points: [gap.slot, gap.gate, rest] }]),
  ];
}

/** The hand's way over the counter: to the slip, along with it, and back. */
function _getOrderLegs({
  gap,
  rest,
  layout,
}: Readonly<{ gap: Reach; rest: Point; layout: ShopLayout }>): TrackLeg[] {
  const { slip } = layout.counter;
  const { turn, slipGrip, slipPlaced, slipRelease, slipLeft } = SHELF_CUES;
  const taken = { x: slip.x + SLIP_GRIP.x, y: slip.y + SLIP_GRIP.y };
  const placed = { x: taken.x + SLIP_WAY, y: taken.y };
  const chest = { x: layout.retailer.atShelf + 30, y: CHEST };
  return [
    {
      from: turn,
      to: slipGrip,
      points: [gap.slot, gap.gate, { x: gap.gate.x, y: CHEST }, chest, taken],
    },
    { from: slipGrip, to: slipPlaced, points: [taken, placed] },
    { from: slipRelease, to: slipLeft, points: [placed, chest, rest] },
  ];
}

/**
 * Every move of the retailer's empty hand, in order. In between it holds on
 * to a unit. `rest` is where the hand hangs at their side.
 */
export function getRetailerHandLegs({
  input: { goods, showOrderSlip },
  layout,
  rest,
}: Readonly<{ input: Input; layout: ShopLayout; rest: Point }>): TrackLeg[] {
  const loads = getLoadsFromGoods(goods);
  const reaches = loads.map(({ goodIndex, unitIndex }): Reach => {
    const slot = _getHandAt(layout.slots[goodIndex][unitIndex]);
    return { slot, gate: { x: layout.shelf.right + GATE, y: slot.y } };
  });
  const gap = reaches[0];
  return [
    ..._getPointingLegs({ gap, rest, showOrderSlip }),
    ...(showOrderSlip ? _getOrderLegs({ gap, rest, layout }) : []),
    {
      from: SHELF_CUES.reachCarrier,
      to: loads[0].grip,
      points: [rest, _getHandAt(layout.carrier.units[0])],
    },
    ...loads.map(({ release, nextGrip }, index): TrackLeg => {
      const { slot, gate } = reaches[index];
      const target = layout.carrier.units.at(index + 1);
      const points = target
        ? [slot, gate, { x: gate.x, y: CHEST }, _getHandAt(target)]
        : [slot, gate, rest];
      return { from: release, to: nextGrip, points };
    }),
  ];
}
