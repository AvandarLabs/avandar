import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ReturningLearnerWorktable.schema";

type RowGroups = Readonly<{
  priorRowIds: readonly string[];
  portfolioRowIds: readonly string[];
  paperIds: readonly string[];
  activityRowIds: readonly string[];
  kindRowIds: readonly string[];
}>;

function _getRowNeighborMap(
  orderedIds: readonly string[],
): ReadonlyMap<string, { left: string[]; right: string[] }> {
  return new Map(
    orderedIds.map((slotId, index) => {
      return [
        slotId,
        {
          left: orderedIds.slice(0, index),
          right: orderedIds.slice(index + 1),
        },
      ];
    }),
  );
}

function _buildRowRelations(
  rowIds: readonly string[],
  above: readonly string[],
  below: readonly string[],
): StockTextNeighbors[] {
  const neighborMap = _getRowNeighborMap(rowIds);
  return rowIds.map((slotId) => {
    return {
      slotId,
      ...(above.length > 0 ? { above } : {}),
      ...(below.length > 0 ? { below } : {}),
      ...neighborMap.get(slotId),
    };
  });
}

function _getRowGroups(
  input: Readonly<Input>,
  mountedActivityIndices: readonly number[],
): RowGroups {
  return {
    priorRowIds: input.priorWork.flatMap((_work, index) => {
      return [`priorWork.${index}.number`, `priorWork.${index}.label`];
    }),
    portfolioRowIds: [
      "people.learner",
      ...input.priorWork.map((_work, index) => {
        return `priorWork.${index}.sampleNumber`;
      }),
    ],
    paperIds: input.returnActivities.map((_activity, index) => {
      return `returnActivities.${index}.paperNumber`;
    }),
    activityRowIds: mountedActivityIndices.flatMap((index) => {
      return [
        `returnActivities.${index}.number`,
        `returnActivities.${index}.label`,
      ];
    }),
    kindRowIds: mountedActivityIndices.map((index) => {
      return `returnActivities.${index}.kindLabel`;
    }),
  };
}

function _getLowerRowRelations(rows: RowGroups): StockTextNeighbors[] {
  const { paperIds, activityRowIds, kindRowIds } = rows;
  return [
    {
      slotId: "people.teacher",
      above: paperIds,
      below: [...activityRowIds, ...kindRowIds, "caption"],
    },
    ..._buildRowRelations(
      activityRowIds,
      ["people.teacher"],
      [...kindRowIds, "caption"],
    ),
    ..._buildRowRelations(
      kindRowIds,
      ["people.teacher", ...activityRowIds],
      ["caption"],
    ),
    {
      slotId: "caption",
      above: ["people.teacher", ...activityRowIds, ...kindRowIds],
    },
  ];
}

/**
 * Declares symmetric transitive horizontal and vertical text-to-text clearance
 * relations across all mounted slots in `returning-learner-worktable`.
 */
export function getReturningLearnerWorktableClearanceRelations(
  input: Readonly<Input>,
  mountedActivityIndices: readonly number[],
): StockTextNeighbors[] {
  const rows = _getRowGroups(input, mountedActivityIndices);
  const { priorRowIds, portfolioRowIds, paperIds } = rows;
  return [
    {
      slotId: "periodLabels",
      below: ["activityLabels.retained", ...priorRowIds],
    },
    {
      slotId: "activityLabels.retained",
      above: ["periodLabels"],
      below: priorRowIds,
    },
    ..._buildRowRelations(
      priorRowIds,
      ["periodLabels", "activityLabels.retained"],
      portfolioRowIds,
    ),
    ..._buildRowRelations(portfolioRowIds, priorRowIds, paperIds),
    ...paperIds.map((slotId) => {
      return { slotId, above: portfolioRowIds, below: ["people.teacher"] };
    }),
    ..._getLowerRowRelations(rows),
  ];
}
