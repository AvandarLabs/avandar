import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ScheduleBuffer.schema";

function _buildVerticalChain(ids: readonly string[]): StockTextNeighbors[] {
  return ids.map((slotId, index) => {
    return {
      slotId,
      above: ids.slice(0, index),
      below: ids.slice(index + 1),
    };
  });
}

/**
 * Returns symmetric transitive vertical clearance relations for top backdrop
 * headings and every external label slot card of `schedule-buffer`.
 */
export function getScheduleClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const topRelations: StockTextNeighbors[] = [
    { slotId: "resultLabel", below: ["scheduleLabels.deadline"] },
    { slotId: "scheduleLabels.deadline", above: ["resultLabel"] },
  ];
  if (!input.showValues) {
    return topRelations;
  }
  const taskCardRelations = input.tasks.flatMap((_task, index) => {
    return _buildVerticalChain([
      `tasks.${index}.label`,
      `tasks.${index}.duration`,
      `tasks.${index}.unitLabel`,
    ]);
  });
  return [
    ...topRelations,
    ...taskCardRelations,
    ..._buildVerticalChain([
      "scheduleLabels.reserve",
      "reserve.remaining",
      "reserve.unitLabel",
    ]),
    ..._buildVerticalChain([
      "interruption.label",
      "interruption.duration",
      "interruption.unitLabel",
    ]),
  ];
}
