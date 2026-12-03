import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * across every caption and worker slot of `serviceable-panel-swap`.
 */
export function getServicePanelClearanceRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.whole",
      right: ["labels.changed", "labels.retained"],
      below: ["workerLabel", "labels.removed", "labels.example"],
    },
    {
      slotId: "labels.changed",
      left: ["labels.whole"],
      right: ["labels.retained"],
      below: ["labels.removed", "labels.example"],
    },
    {
      slotId: "labels.retained",
      left: ["labels.changed", "labels.whole"],
      below: ["labels.removed", "labels.example"],
    },
    {
      slotId: "workerLabel",
      above: ["labels.whole"],
      below: ["labels.removed", "labels.example"],
    },
    {
      slotId: "labels.removed",
      above: [
        "labels.whole",
        "labels.changed",
        "labels.retained",
        "workerLabel",
      ],
      below: ["labels.example"],
    },
    {
      slotId: "labels.example",
      above: [
        "labels.whole",
        "labels.changed",
        "labels.retained",
        "workerLabel",
        "labels.removed",
      ],
    },
  ];
}
