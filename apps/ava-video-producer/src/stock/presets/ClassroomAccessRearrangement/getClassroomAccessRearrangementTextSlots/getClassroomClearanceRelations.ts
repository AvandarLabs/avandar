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

const HEADING_IDS = [
  "activity.label",
  "phaseLabels.before",
  "phaseLabels.after",
] as const;

function _buildFooterRelations(
  adaptationIds: readonly string[],
  flatRosterIds: readonly string[],
): StockTextNeighbors[] {
  const aboveFooter = [...HEADING_IDS, ...flatRosterIds];
  const adaptationRelations = adaptationIds.map((slotId, index) => {
    return {
      slotId,
      above: aboveFooter,
      below: ["caption"],
      left: adaptationIds.slice(0, index),
      right: adaptationIds.slice(index + 1),
    };
  });
  return [
    ...adaptationRelations,
    { slotId: "caption", above: [...aboveFooter, ...adaptationIds] },
  ];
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
  const belowHeadings = [...flatRosterIds, ...adaptationIds, "caption"];
  return [
    {
      slotId: "activity.label",
      below: ["phaseLabels.before", "phaseLabels.after", ...belowHeadings],
    },
    {
      slotId: "phaseLabels.before",
      above: ["activity.label"],
      below: belowHeadings,
    },
    {
      slotId: "phaseLabels.after",
      above: ["activity.label"],
      below: belowHeadings,
    },
    ..._buildRosterRelations(rosterRows, adaptationIds),
    ..._buildFooterRelations(adaptationIds, flatRosterIds),
  ];
}
