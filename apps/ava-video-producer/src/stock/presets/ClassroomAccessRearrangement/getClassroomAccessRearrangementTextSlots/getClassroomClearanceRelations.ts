import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ClassroomAccessRearrangement.schema";

function _buildRosterRelations(
  rosterRows: ReadonlyArray<readonly [string, string]>,
  adaptationIds: readonly string[],
): StockTextNeighbors[] {
  return rosterRows.flatMap(([indexId, labelId], index) => {
    const above = [
      "activity.label",
      "phaseLabels.before",
      "phaseLabels.after",
      ...rosterRows.slice(0, index).flat(),
    ];
    const below = [
      ...rosterRows.slice(index + 1).flat(),
      ...adaptationIds,
      "caption",
    ];
    return [
      { slotId: indexId, above, below, right: [labelId] },
      { slotId: labelId, above, below, left: [indexId] },
    ];
  });
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * for `classroom-access-rearrangement` headings, adaptations, roster, and
 * caption slots.
 */
export function getClassroomClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const adaptationIds = input.adaptations.map((_adaptation, index) => {
    return `adaptations.${index}.label`;
  });
  const rosterRows = input.learners.map((_learner, index) => {
    return [`roster.${index}.index`, `roster.${index}.label`] as const;
  });
  const flatRosterIds = rosterRows.flat();
  const adaptationRelations = adaptationIds.map((slotId, index) => {
    return {
      slotId,
      above: flatRosterIds,
      below: ["caption"],
      left: adaptationIds.slice(0, index),
      right: adaptationIds.slice(index + 1),
    };
  });
  return [
    {
      slotId: "activity.label",
      below: ["phaseLabels.before", "phaseLabels.after", ...flatRosterIds],
    },
    {
      slotId: "phaseLabels.before",
      above: ["activity.label"],
      below: flatRosterIds,
    },
    {
      slotId: "phaseLabels.after",
      above: ["activity.label"],
      below: flatRosterIds,
    },
    ..._buildRosterRelations(rosterRows, adaptationIds),
    ...adaptationRelations,
    { slotId: "caption", above: [...flatRosterIds, ...adaptationIds] },
  ];
}
