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

function _getVerticalBands(
  input: Readonly<Input>,
  mountedActivityIndices: readonly number[],
): ReadonlyArray<readonly string[]> {
  const rows = _getRowGroups(input, mountedActivityIndices);
  return [
    ["periodLabels"],
    ["activityLabels.retained"],
    rows.priorRowIds,
    rows.portfolioRowIds,
    rows.paperIds,
    ["people.teacher"],
    rows.activityRowIds,
    rows.kindRowIds,
    ["caption"],
  ].filter((band) => {
    return band.length > 0;
  });
}

/**
 * Declares symmetric transitive horizontal and vertical text-to-text clearance
 * relations across all mounted slots in `returning-learner-worktable`.
 */
export function getReturningLearnerWorktableClearanceRelations(
  input: Readonly<Input>,
  mountedActivityIndices: readonly number[],
): StockTextNeighbors[] {
  const bands = _getVerticalBands(input, mountedActivityIndices);
  return bands.flatMap((rowIds, bandIndex) => {
    const above = bands.slice(0, bandIndex).flat();
    const below = bands.slice(bandIndex + 1).flat();
    return _buildRowRelations(rowIds, above, below);
  });
}
