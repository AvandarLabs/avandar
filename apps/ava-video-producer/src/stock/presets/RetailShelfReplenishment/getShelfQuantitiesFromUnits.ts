import type { getShelfUnitsFromInputAndFrame } from "./getShelfUnitsFromInputAndFrame";
import type { Input } from "./RetailShelfReplenishment.schema";

/** Counts the units held by the shelf for each good, in authored order. */
export function getShelfQuantitiesFromUnits(
  goods: ReadonlyArray<Input["goods"][number]>,
  units: ReturnType<typeof getShelfUnitsFromInputAndFrame>,
): number[] {
  return goods.map((good) => {
    return units.filter((unit) => {
      return unit.good.id === good.id && unit.owner === "shelf";
    }).length;
  });
}
