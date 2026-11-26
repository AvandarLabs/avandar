import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

const PRACTICE_RELATIONS: readonly StockTextNeighbors[] = [
  {
    slotId: "task.instruction",
    below: [
      "settingLabels.practice",
      "settingLabels.application",
      "learnerLabel",
    ],
  },
  {
    slotId: "settingLabels.practice",
    above: ["task.instruction"],
    right: ["settingLabels.application"],
    below: ["learnerLabel"],
  },
  {
    slotId: "settingLabels.application",
    above: ["task.instruction"],
    left: ["settingLabels.practice"],
    below: ["learnerLabel"],
  },
  {
    slotId: "learnerLabel",
    above: [
      "task.instruction",
      "settingLabels.practice",
      "settingLabels.application",
    ],
    below: [
      "workpieces.practiceLabel",
      "workpieces.applicationLabel",
      "caption",
    ],
  },
  {
    slotId: "workpieces.practiceLabel",
    above: ["learnerLabel"],
    right: ["workpieces.applicationLabel"],
    below: ["caption"],
  },
  {
    slotId: "workpieces.applicationLabel",
    above: ["learnerLabel"],
    left: ["workpieces.practiceLabel"],
    below: ["caption"],
  },
  {
    slotId: "caption",
    above: [
      "learnerLabel",
      "workpieces.practiceLabel",
      "workpieces.applicationLabel",
    ],
  },
];

/**
 * Returns symmetric transitive text-to-text clearance relations across the
 * instruction header, setting columns, moving learner label, workpiece
 * captions, and footer caption.
 */
export function getPracticeClearanceRelations(): StockTextNeighbors[] {
  return [...PRACTICE_RELATIONS];
}
