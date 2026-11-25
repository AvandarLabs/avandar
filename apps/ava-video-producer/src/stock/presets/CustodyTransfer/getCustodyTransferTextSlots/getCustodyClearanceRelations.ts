import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../CustodyTransfer.schema";

function _getDetailRelations(
  statusIds: readonly string[],
  detailIds: readonly string[],
): StockTextNeighbors[] {
  return detailIds.map((slotId, index) => {
    return {
      slotId,
      above: [
        ...statusIds,
        "object.label",
        "holders.recipient",
        ...detailIds.slice(0, index),
      ],
      below: [
        ...detailIds.slice(index + 1),
        "copy.responsible",
        "copy.example",
      ],
    };
  });
}

function _getFooterRelations(
  statusIds: readonly string[],
  detailIds: readonly string[],
): StockTextNeighbors[] {
  const upperAll = [
    ...statusIds,
    "object.label",
    "holders.sender",
    "holders.recipient",
    ...detailIds,
  ];
  return [
    { slotId: "copy.responsible", above: upperAll, below: ["copy.example"] },
    { slotId: "copy.example", above: [...upperAll, "copy.responsible"] },
  ];
}

/**
 * Builds symmetric transitive text-to-text clearance relations across every
 * coexisting `custody-transfer` caption, holder, object, and detail slot.
 */
export function getCustodyClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const finalStatusId =
    input.outcome === "accepted" ? "copy.accepted" : "copy.waiting";
  const statusIds = ["copy.offered", finalStatusId];
  const detailIds = input.object.details.map((_detail, index) => {
    return `object.details.${index}`;
  });
  const lowerAll = [
    "holders.sender",
    "holders.recipient",
    ...detailIds,
    "copy.responsible",
    "copy.example",
  ];
  return [
    { slotId: "copy.offered", below: ["object.label", ...lowerAll] },
    { slotId: finalStatusId, below: ["object.label", ...lowerAll] },
    { slotId: "object.label", above: statusIds, below: lowerAll },
    {
      slotId: "holders.sender",
      above: [...statusIds, "object.label"],
      right: ["holders.recipient"],
      below: ["copy.responsible", "copy.example"],
    },
    {
      slotId: "holders.recipient",
      above: [...statusIds, "object.label"],
      left: ["holders.sender"],
      below: [...detailIds, "copy.responsible", "copy.example"],
    },
    ..._getDetailRelations(statusIds, detailIds),
    ..._getFooterRelations(statusIds, detailIds),
  ];
}
