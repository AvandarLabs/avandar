import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../MinimumCountMapSuppression.schema";

function _getCellClearancePairs(input: Readonly<Input>): StockTextNeighbors[] {
  return makePublicCellsFromInput(input).flatMap((cell) => {
    const rawCell = input.cells[cell.index];
    const localPair: StockTextNeighbors[] =
      input.showLocalCounts && rawCell.count !== null
        ? [
            {
              slotId: `cells.${cell.index}.local.label`,
              below: [`cells.${cell.index}.local.count`],
            },
            {
              slotId: `cells.${cell.index}.local.count`,
              above: [`cells.${cell.index}.local.label`],
            },
          ]
        : [];
    const publicPair: StockTextNeighbors[] =
      cell.value !== undefined
        ? [
            {
              slotId: `cells.${cell.index}.public.label`,
              below: [`cells.${cell.index}.public.count`],
            },
            {
              slotId: `cells.${cell.index}.public.count`,
              above: [`cells.${cell.index}.public.label`],
            },
          ]
        : [];
    return [...localPair, ...publicPair];
  });
}

/**
 * Returns symmetric directional text-to-text clearance relations for
 * `getMinimumCountTextSlots`.
 */
export function getMinimumCountClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    {
      slotId: "copy.before",
      above: ["copy.context"],
      below: ["labels.local"],
      right: ["copy.after"],
    },
    {
      slotId: "copy.after",
      above: ["copy.context"],
      below: ["labels.public"],
      left: ["copy.before"],
    },
    {
      slotId: "labels.local",
      above: ["copy.before"],
      right: ["labels.public"],
    },
    {
      slotId: "labels.public",
      above: ["copy.after"],
      left: ["labels.local"],
    },
    { slotId: "labels.suppressed", right: ["labels.zero"] },
    {
      slotId: "labels.zero",
      left: ["labels.suppressed"],
      right: ["labels.missing"],
    },
    { slotId: "labels.missing", left: ["labels.zero"] },
    ..._getCellClearancePairs(input),
  ];
}
