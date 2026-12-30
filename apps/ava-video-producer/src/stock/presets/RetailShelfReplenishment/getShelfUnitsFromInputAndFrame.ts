import {
  getLoadsFromGoods,
  getPicksFromGoods,
  type Transfer,
} from "./shopMotion/shelfScheduleHelpers";
import type { Input } from "./RetailShelfReplenishment.schema";

/** Who has a unit: a place in the shop, or one of the two hands. */
export type ShelfUnitOwner =
  | "trolley"
  | "retailer-hand"
  | "shelf"
  | "shopper-hand"
  | "basket";

/** One authored unit, whoever has it, and the transfers it takes part in. */
export type ShelfUnitCustody = {
  good: Input["goods"][number];
  goodIndex: number;
  unitIndex: number;
  owner: ShelfUnitOwner;
  /** How it arrives. Undefined for opening stock. */
  load: Transfer | undefined;
  /** How it leaves. Undefined for a unit nobody chooses. */
  pick: Transfer | undefined;
};

function _getOwner({
  frame,
  load,
  pick,
}: Readonly<
  Pick<ShelfUnitCustody, "load" | "pick"> & { frame: number }
>): ShelfUnitOwner {
  if (pick && frame >= pick.lift) {
    return frame >= pick.land ? "basket" : "shopper-hand";
  }
  if (load && frame < load.land) {
    return frame >= load.lift ? "retailer-hand" : "trolley";
  }
  return "shelf";
}

/**
 * Every authored unit once, with its one owner at a frame. The owner changes
 * only when a unit is lifted and when it lands. The drawing places each unit
 * by it, and the printed counts are taken from it.
 */
export function getShelfUnitsFromInputAndFrame({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ShelfUnitCustody[] {
  const loads = getLoadsFromGoods(input.goods);
  const picks = getPicksFromGoods(input.goods);
  return input.goods.flatMap((good, goodIndex) => {
    return Array.from(
      { length: good.openingUnits + good.incomingUnits },
      (_, unitIndex) => {
        const isOwn = (transfer: Transfer): boolean => {
          return (
            transfer.goodIndex === goodIndex && transfer.unitIndex === unitIndex
          );
        };
        const [load, pick] = [loads.find(isOwn), picks.find(isOwn)];
        const owner = _getOwner({ frame, load, pick });
        return { good, goodIndex, unitIndex, owner, load, pick };
      },
    );
  });
}
