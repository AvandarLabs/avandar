import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../JournalReceipts.schema";
import type { JournalReceiptSchedule } from "../JournalReceiptsTextGeometry";

const COPY_RELATIONS: readonly StockTextNeighbors[] = [
  {
    slotId: "copy.journal",
    below: [
      "copy.disconnected",
      "copy.reconnected",
      "copy.pending",
      "copy.acknowledged",
      "copy.receiptPocket",
      "copy.example",
    ],
  },
  {
    slotId: "copy.disconnected",
    above: ["copy.journal"],
    below: [
      "copy.pending",
      "copy.acknowledged",
      "copy.receiptPocket",
      "copy.example",
    ],
  },
  {
    slotId: "copy.reconnected",
    above: ["copy.journal"],
    below: [
      "copy.pending",
      "copy.acknowledged",
      "copy.receiptPocket",
      "copy.example",
    ],
  },
  {
    slotId: "copy.pending",
    above: ["copy.journal", "copy.disconnected", "copy.reconnected"],
    right: ["copy.acknowledged"],
    below: ["copy.receiptPocket", "copy.example"],
  },
  {
    slotId: "copy.acknowledged",
    above: ["copy.journal", "copy.disconnected", "copy.reconnected"],
    left: ["copy.pending"],
    below: ["copy.receiptPocket", "copy.example"],
  },
  {
    slotId: "copy.receiptPocket",
    above: [
      "copy.journal",
      "copy.disconnected",
      "copy.reconnected",
      "copy.pending",
      "copy.acknowledged",
    ],
    below: ["copy.example"],
  },
  {
    slotId: "copy.example",
    above: [
      "copy.journal",
      "copy.disconnected",
      "copy.reconnected",
      "copy.pending",
      "copy.acknowledged",
      "copy.receiptPocket",
    ],
  },
];

function _getEntryRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showIdentifiers) {
    return [];
  }
  const isHorizontal = input.foldDirection === "horizontal";
  return input.entries.flatMap<StockTextNeighbors>((_entry, index) => {
    const labelId = `entries.${index}.label`;
    const identifierId = `entries.${index}.id`;
    return isHorizontal
      ? [
          { slotId: labelId, below: [identifierId] },
          { slotId: identifierId, above: [labelId] },
        ]
      : [
          { slotId: labelId, right: [identifierId] },
          { slotId: identifierId, left: [labelId] },
        ];
  });
}

function _getReceiptRelations(
  input: Readonly<Input>,
  schedule: readonly JournalReceiptSchedule[],
): StockTextNeighbors[] {
  if (!input.showIdentifiers) {
    return [];
  }
  return schedule
    .filter((item) => {
      return item.isMountedInLoop;
    })
    .flatMap((item) => {
      const labelId = `receipts.${item.receiptIndex}.label`;
      const entryIdSlot = `receipts.${item.receiptIndex}.entryId`;
      return [
        { slotId: labelId, below: [entryIdSlot] },
        { slotId: entryIdSlot, above: [labelId] },
      ];
    });
}

/**
 * Returns symmetric transitive clearance relations across captions, entry
 * pairs, and mounted receipt pairs for `journal-receipts`.
 */
export function getJournalClearanceRelations(
  input: Readonly<Input>,
  schedule: readonly JournalReceiptSchedule[],
): StockTextNeighbors[] {
  return [
    ...COPY_RELATIONS,
    ..._getEntryRelations(input),
    ..._getReceiptRelations(input, schedule),
  ];
}
