import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../RecipientConfirmedHandover.schema";

function _getVerticalChainRelations(
  orderedSlotIds: readonly string[],
): StockTextNeighbors[] {
  return orderedSlotIds.map((slotId, index) => {
    return {
      slotId,
      above: orderedSlotIds.slice(0, index),
      below: orderedSlotIds.slice(index + 1),
    };
  });
}

function _mergeRelations(
  relations: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const grouped = new Map<string, StockTextNeighbors>();
  relations.forEach((relation) => {
    const existing = grouped.get(relation.slotId);
    grouped.set(relation.slotId, {
      slotId: relation.slotId,
      above: [...(existing?.above ?? []), ...(relation.above ?? [])],
      below: [...(existing?.below ?? []), ...(relation.below ?? [])],
      left: [...(existing?.left ?? []), ...(relation.left ?? [])],
      right: [...(existing?.right ?? []), ...(relation.right ?? [])],
    });
  });
  return [...grouped.values()];
}

const HORIZONTAL_PAIRS: readonly StockTextNeighbors[] = [
  {
    slotId: "participantLabels.deliveryTeam",
    right: ["participantLabels.recipient"],
  },
  {
    slotId: "participantLabels.recipient",
    left: ["participantLabels.deliveryTeam"],
  },
  { slotId: "receiptLabels.offered", right: ["receiptLabels.selected"] },
  { slotId: "receiptLabels.selected", left: ["receiptLabels.offered"] },
  { slotId: "receiptLabels.retained", right: ["receiptLabels.recipientCopy"] },
  { slotId: "receiptLabels.teamCopy", right: ["receiptLabels.recipientCopy"] },
  {
    slotId: "receiptLabels.recipientCopy",
    left: ["receiptLabels.retained", "receiptLabels.teamCopy"],
  },
];

/**
 * Returns symmetric transitive text-to-text clearance relations across left
 * goods/copy rails, top/bottom participant rails, and receipt card rows.
 */
export function getHandoverClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const leftColumn = [
    "scenarioCaption",
    "participantLabels.deliveryTeam",
    "receiptLabels.offered",
    ...input.contents.flatMap((_content, index) => {
      return [
        `contents.${index}.label`,
        ...(input.showQuantityList ? [`contents.${index}.quantity`] : []),
      ];
    }),
    "receiptLabels.retained",
    "receiptLabels.teamCopy",
  ];
  const rightColumn = [
    "scenarioCaption",
    "participantLabels.recipient",
    "receiptLabels.selected",
    "receiptLabels.recipientCopy",
  ];
  const receiptColumn = [
    "receiptLabels.heading",
    ...input.contents.flatMap((_content, index) => {
      return [`receipt.rows.${index}.label`, `receipt.rows.${index}.received`];
    }),
    "receiptLabels.acknowledgement",
    ...(input.acknowledgementMark === "initials" ? ["initialsText"] : []),
  ];
  return _mergeRelations([
    ..._getVerticalChainRelations(leftColumn),
    ..._getVerticalChainRelations(rightColumn),
    ..._getVerticalChainRelations(receiptColumn),
    ...HORIZONTAL_PAIRS,
  ]);
}
