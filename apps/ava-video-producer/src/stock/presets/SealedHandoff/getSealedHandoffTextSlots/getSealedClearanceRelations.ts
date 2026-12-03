import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SealedHandoff.schema";

/**
 * Returns symmetric transitive vertical clearance relations for brief lines,
 * exterior address rows, and top-to-bottom handoff copy in `sealed-handoff`.
 */
export function getSealedClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const briefIds = input.brief.map((_item, index) => {
    return `brief.${index}.line`;
  });
  const addressIds = [
    "address.sender",
    "address.recipient",
    ...(input.showExteriorReference ? ["address.reference"] : []),
  ];
  const briefRelations: StockTextNeighbors[] = briefIds.map((slotId, index) => {
    return {
      slotId,
      above: briefIds.slice(0, index),
      below: briefIds.slice(index + 1),
    };
  });
  const addressRelations: StockTextNeighbors[] = addressIds.map(
    (slotId, index) => {
      return {
        slotId,
        above: addressIds.slice(0, index),
        below: addressIds.slice(index + 1),
      };
    },
  );
  return [
    ...briefRelations,
    ...addressRelations,
    { slotId: "copy.contents", below: ["copy.example"] },
    { slotId: "copy.example", above: ["copy.contents"] },
  ];
}
