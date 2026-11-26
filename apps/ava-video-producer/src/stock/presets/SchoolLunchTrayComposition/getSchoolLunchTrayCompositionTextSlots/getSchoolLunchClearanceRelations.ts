import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SchoolLunchTrayComposition.schema";

function _getRowRelations(
  ids: readonly string[],
  above: readonly string[],
  below: readonly string[],
): StockTextNeighbors[] {
  return ids.map((slotId, index) => {
    return {
      slotId,
      above,
      below,
      left: ids.slice(0, index),
      right: ids.slice(index + 1),
    };
  });
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * for `school-lunch-tray-composition` plan, legend, learner, tally, and
 * caption slots.
 */
export function getSchoolLunchClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const legendIds = input.plannedComponents.flatMap((_component, index) => {
    return [
      `plannedComponents.${index}.index`,
      `plannedComponents.${index}.label`,
    ];
  });
  const learnerIds = input.learners.map((_learner, index) => {
    return `learners.${index}.label`;
  });
  const tallyIds = [
    "tally.count",
    "labels.matchesPlan",
    "labels.plannedTrays",
    ...(input.emphasizeMissingComponents ? ["labels.missing"] : []),
  ];
  return [
    { slotId: "labels.plan", below: [...legendIds, ...learnerIds] },
    ..._getRowRelations(legendIds, ["labels.plan"], learnerIds),
    ..._getRowRelations(learnerIds, ["labels.plan", ...legendIds], []),
    ..._getRowRelations(tallyIds, [], ["caption"]),
    { slotId: "caption", above: tallyIds },
  ];
}
