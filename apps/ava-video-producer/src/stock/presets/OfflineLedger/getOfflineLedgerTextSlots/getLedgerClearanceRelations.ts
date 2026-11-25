import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../OfflineLedger.schema";

function _getEntryRowRelations(
  input: Readonly<Input>,
  aboveHeaderIds: readonly string[],
  belowFooterIds: readonly string[],
): StockTextNeighbors[] {
  const rows = input.entries.map((_entry, index) => {
    return [`entries.${index}.label`, `entries.${index}.value`];
  });
  return rows.flatMap(([labelId, valueId], index) => {
    const above = [...aboveHeaderIds, ...rows.slice(0, index).flat()];
    const below = [...rows.slice(index + 1).flat(), ...belowFooterIds];
    return [
      { slotId: labelId, above, below, right: [valueId] },
      { slotId: valueId, above, below, left: [labelId] },
    ];
  });
}

/**
 * Returns symmetric transitive vertical and horizontal clearance relations
 * across status captions, surface label, entry rows, and footer captions.
 */
export function getLedgerClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const entryIds = input.entries.flatMap((_entry, index) => {
    return [`entries.${index}.label`, `entries.${index}.value`];
  });
  const topIds = ["copy.connected", "copy.offline"];
  const footerIds = ["copy.storage", "copy.retained", "copy.example"];
  return [
    {
      slotId: "copy.connected",
      below: ["surfaceLabel", ...entryIds, ...footerIds],
    },
    {
      slotId: "copy.offline",
      below: ["surfaceLabel", ...entryIds, ...footerIds],
    },
    {
      slotId: "surfaceLabel",
      above: topIds,
      below: [...entryIds, ...footerIds],
    },
    ..._getEntryRowRelations(input, [...topIds, "surfaceLabel"], footerIds),
    {
      slotId: "copy.storage",
      above: [...topIds, "surfaceLabel", ...entryIds],
      below: ["copy.retained", "copy.example"],
    },
    {
      slotId: "copy.retained",
      above: [...topIds, "surfaceLabel", ...entryIds, "copy.storage"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: [
        ...topIds,
        "surfaceLabel",
        ...entryIds,
        "copy.storage",
        "copy.retained",
      ],
    },
  ];
}
