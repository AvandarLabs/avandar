import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PriorityInsertion.schema";

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * for `priority-insertion` headings and queue position indices.
 */
export function getPriorityClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const positionIds = Array.from(
    { length: input.queue.length + 1 },
    (_unused, index) => {
      return `positions.${index}`;
    },
  );
  const positionRelations: StockTextNeighbors[] = positionIds.map(
    (slotId, index) => {
      return {
        slotId,
        above: positionIds.slice(0, index),
        below: positionIds.slice(index + 1),
      };
    },
  );
  return [
    { slotId: "serviceLabel", right: ["priorityLabel"] },
    { slotId: "priorityLabel", left: ["serviceLabel"] },
    ...positionRelations,
  ];
}
