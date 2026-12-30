import { CARRY, GATE } from "../shopLayout/shopLayout.constants";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { Point } from "./getPointOnPath";
import type { Transfer } from "./shelfScheduleHelpers";

/** The way of an arriving unit: past the retailer, in at the right end. */
export function getLoadPath({
  layout: { carrier, shelf, slots },
  load,
}: Readonly<{ layout: ShopLayout; load: Transfer }>): Point[] {
  const from = carrier.units[load.ordinal];
  const to = slots[load.goodIndex][load.unitIndex];
  return [
    from,
    { x: carrier.left - 15, y: from.y },
    { x: carrier.left - 15, y: CARRY },
    { x: shelf.right + GATE, y: CARRY },
    { x: shelf.right + GATE, y: to.y },
    to,
  ];
}

/** The way of a chosen unit: out at the left end, past the shopper. */
export function getPickPath({
  layout: { basket, shelf, slots },
  pick,
}: Readonly<{ layout: ShopLayout; pick: Transfer }>): Point[] {
  const from = slots[pick.goodIndex][pick.unitIndex];
  const to = basket.units[pick.ordinal];
  return [
    from,
    { x: shelf.left - GATE, y: from.y },
    { x: shelf.left - GATE, y: CARRY },
    { x: to.x, y: CARRY },
    to,
  ];
}
