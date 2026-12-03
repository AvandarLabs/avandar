import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../WorkDecomposition.schema";

function _getPieceRelations(
  input: Readonly<Input>,
  itemLabelIds: readonly string[],
  itemEffortIds: readonly string[],
): StockTextNeighbors[] {
  const labelRelations: StockTextNeighbors[] = itemLabelIds.map(
    (slotId, index) => {
      return {
        slotId,
        above: ["groupingLabel", ...itemLabelIds.slice(0, index)],
        below: itemLabelIds.slice(index + 1),
        left: [
          "parentLabel",
          ...(input.showEffortValues ? [`workItems.${index}.effort`] : []),
        ],
      };
    },
  );
  const effortRelations: StockTextNeighbors[] = itemEffortIds.map(
    (slotId, index) => {
      return {
        slotId,
        above: itemEffortIds.slice(0, index),
        below: itemEffortIds.slice(index + 1),
        left: ["parentLabel"],
        right: [`workItems.${index}.label`],
      };
    },
  );
  return [...labelRelations, ...effortRelations];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * across parent, grouping, piece, effort, and unit labels in
 * `work-decomposition`.
 */
export function getWorkClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const itemLabelIds = input.workItems.map((_item, index) => {
    return `workItems.${index}.label`;
  });
  const itemEffortIds = input.showEffortValues
    ? input.workItems.map((_item, index) => {
        return `workItems.${index}.effort`;
      })
    : [];
  const bottomIds = [
    "unitLabel",
    ...(input.showEffortValues ? ["totalEffort"] : []),
  ];
  return [
    {
      slotId: "parentLabel",
      right: ["groupingLabel", ...itemLabelIds, ...itemEffortIds],
      below: bottomIds,
    },
    {
      slotId: "groupingLabel",
      left: ["parentLabel"],
      below: itemLabelIds,
    },
    ..._getPieceRelations(input, itemLabelIds, itemEffortIds),
    {
      slotId: "unitLabel",
      above: ["parentLabel"],
      left: input.showEffortValues ? ["totalEffort"] : [],
    },
    ...(input.showEffortValues
      ? [
          {
            slotId: "totalEffort",
            above: ["parentLabel"],
            right: ["unitLabel"],
          },
        ]
      : []),
  ];
}
