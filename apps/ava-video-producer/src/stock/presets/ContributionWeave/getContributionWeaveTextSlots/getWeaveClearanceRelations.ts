import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ContributionWeave.schema";

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * across warp labels, weft labels, and bottom captions of `contribution-weave`.
 */
export function getWeaveClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const warpIds = input.warp.map((_item, index) => {
    return `warp.${index}.label`;
  });
  const weftIds = input.weft.map((_item, index) => {
    return `weft.${index}.label`;
  });
  const warpRelations: StockTextNeighbors[] = warpIds.map((slotId, index) => {
    return {
      slotId,
      left: warpIds.slice(0, index),
      right: warpIds.slice(index + 1),
      below: ["copy.result", "copy.example"],
    };
  });
  const weftRelations: StockTextNeighbors[] = weftIds.map((slotId, index) => {
    return {
      slotId,
      above: weftIds.slice(0, index),
      below: [...weftIds.slice(index + 1), "copy.result", "copy.example"],
    };
  });
  return [
    ...warpRelations,
    ...weftRelations,
    {
      slotId: "copy.result",
      above: [...warpIds, ...weftIds],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: [...warpIds, ...weftIds, "copy.result"],
    },
  ];
}
