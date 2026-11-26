import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

/**
 * Declares symmetric directional neighbors among all fourteen Contour Sediment
 * Retention labels, including transitive vertical pairs across optional copy.
 */
export function getContourClearanceRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "boundary.slopeLabel",
      right: ["boundary.periodLabel"],
      below: ["decision.actorLabel"],
    },
    {
      slotId: "boundary.periodLabel",
      left: ["boundary.slopeLabel"],
      below: ["decision.actionLabel"],
    },
    {
      slotId: "decision.actorLabel",
      above: ["boundary.slopeLabel"],
      right: ["decision.actionLabel"],
    },
    {
      slotId: "decision.actionLabel",
      above: ["boundary.periodLabel"],
      left: ["decision.actorLabel"],
      below: ["copy.boundary"],
    },
    {
      slotId: "copy.boundary",
      above: ["decision.actionLabel"],
    },
    {
      slotId: "intervention.label",
      below: [
        "copy.retained",
        "copy.exported",
        "sediment.retainedValue",
        "sediment.exportedValue",
      ],
    },
    {
      slotId: "copy.mobilized",
      right: ["copy.retained"],
      below: ["sediment.mobilizedValue", "sediment.balance"],
    },
    {
      slotId: "copy.retained",
      above: ["intervention.label"],
      left: ["copy.mobilized"],
      right: ["copy.exported"],
      below: ["sediment.retainedValue", "sediment.balance"],
    },
    {
      slotId: "copy.exported",
      above: ["intervention.label"],
      left: ["copy.retained"],
      below: ["sediment.exportedValue", "sediment.balance"],
    },
    {
      slotId: "sediment.mobilizedValue",
      above: ["copy.mobilized"],
      right: ["sediment.retainedValue"],
      below: ["sediment.balance", "copy.disclaimer"],
    },
    {
      slotId: "sediment.retainedValue",
      above: ["copy.retained", "intervention.label"],
      left: ["sediment.mobilizedValue"],
      right: ["sediment.exportedValue"],
      below: ["sediment.balance", "copy.disclaimer"],
    },
    {
      slotId: "sediment.exportedValue",
      above: ["copy.exported", "intervention.label"],
      left: ["sediment.retainedValue"],
      below: ["sediment.balance", "copy.disclaimer"],
    },
    {
      slotId: "sediment.balance",
      above: [
        "sediment.mobilizedValue",
        "sediment.retainedValue",
        "sediment.exportedValue",
        "copy.mobilized",
        "copy.retained",
        "copy.exported",
      ],
      below: ["copy.disclaimer"],
    },
    {
      slotId: "copy.disclaimer",
      above: [
        "sediment.balance",
        "sediment.mobilizedValue",
        "sediment.retainedValue",
        "sediment.exportedValue",
      ],
    },
  ];
}
