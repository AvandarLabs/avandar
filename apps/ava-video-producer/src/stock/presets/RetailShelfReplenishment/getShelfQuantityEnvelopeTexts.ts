import { getShelfQuantitiesFromUnits } from "./getShelfQuantitiesFromUnits";
import { getShelfUnitsFromInputAndFrame } from "./getShelfUnitsFromInputAndFrame";
import {
  getPicksFromGoods,
  getLoadsFromGoods,
} from "./shopMotion/shelfScheduleHelpers";
import type { Input } from "./RetailShelfReplenishment.schema";

/**
 * Lists the counts each good's row shows in the course of the graphic, in the
 * order they first appear. The measured text has to have room for all of
 * them. A count only changes when a unit lands on the shelf or leaves it.
 */
export function getShelfQuantityEnvelopeTexts(input: Input): string[][] {
  const contacts = [
    0,
    ...getLoadsFromGoods(input.goods).map(({ land }) => {
      return land;
    }),
    ...getPicksFromGoods(input.goods).map(({ lift }) => {
      return lift;
    }),
  ];
  const quantities = contacts.map((frame) => {
    return getShelfQuantitiesFromUnits(
      input.goods,
      getShelfUnitsFromInputAndFrame({ input, frame }),
    );
  });
  return input.goods.map((_, index) => {
    return [
      ...new Set(
        quantities.map((counts) => {
          return String(counts[index]);
        }),
      ),
    ];
  });
}
