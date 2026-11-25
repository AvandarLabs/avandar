import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../UncertaintyUnfold.schema";

/**
 * Returns symmetric transitive vertical and horizontal clearance relations
 * across every mounted label row of `uncertainty-unfold`.
 */
export function getUncertaintyClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const rows: ReadonlyArray<readonly string[]> = [
    ["contextLabel"],
    ["estimate.label"],
    ...(input.reference ? [["reference.label"]] : []),
    ["axis.min", "axis.max"],
    ...(input.showValues
      ? [["estimate.lower", "estimate.point", "estimate.upper"]]
      : []),
    ["axis.unit"],
    ["interval.label"],
    ["interpretation"],
  ];
  return rows.flatMap((row, rowIndex) => {
    const above = rows.slice(0, rowIndex).flat();
    const below = rows.slice(rowIndex + 1).flat();
    return row.map((slotId, columnIndex) => {
      return {
        slotId,
        above,
        below,
        left: row.slice(0, columnIndex),
        right: row.slice(columnIndex + 1),
      };
    });
  });
}
