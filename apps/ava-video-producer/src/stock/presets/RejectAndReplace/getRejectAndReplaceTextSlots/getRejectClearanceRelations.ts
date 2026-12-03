import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

function _buildColumnRelations(ids: readonly string[]): StockTextNeighbors[] {
  return ids.map((slotId, index) => {
    return {
      slotId,
      above: ids.slice(0, index),
      below: ids.slice(index + 1),
    };
  });
}

/**
 * Returns symmetric transitive vertical clearance relations inside the
 * rejected and replacement option columns of `reject-and-replace`.
 */
export function getRejectClearanceRelations(): StockTextNeighbors[] {
  return [
    ..._buildColumnRelations([
      "decisionLabels.rejected",
      "rejected.label",
      "rejected.reason",
    ]),
    ..._buildColumnRelations([
      "decisionLabels.selected",
      "replacement.label",
      "replacement.reason",
    ]),
  ];
}
