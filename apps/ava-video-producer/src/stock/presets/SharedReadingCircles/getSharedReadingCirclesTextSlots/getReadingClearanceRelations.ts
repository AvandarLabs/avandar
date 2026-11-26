import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SharedReadingCircles.schema";

type ReadingRowIds = Readonly<{
  topCountIds: readonly string[];
  rosterRow0Ids: readonly string[];
  rosterRow1Ids: readonly string[];
  groupCountIds: readonly string[];
  bookLabelRowIds: readonly string[];
  pageLabelIds: readonly string[];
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

function _getRowIds(input: Readonly<Input>): ReadingRowIds {
  const rosterIds = input.learners.flatMap((_learner, index) => {
    return [`learners.${index}.number`, `learners.${index}.label`];
  });
  return {
    topCountIds: input.showGroupCounts
      ? ["counts.books", "counts.learners"]
      : [],
    rosterRow0Ids: rosterIds.slice(0, 8),
    rosterRow1Ids: rosterIds.slice(8),
    groupCountIds: input.showGroupCounts
      ? input.readingGroups.map((_group, index) => {
          return `readingGroups.${index}.groupCount`;
        })
      : [],
    bookLabelRowIds: input.readingGroups.flatMap((_group, index) => {
      return [
        `readingGroups.${index}.number`,
        `readingGroups.${index}.bookLabel`,
      ];
    }),
    pageLabelIds: input.readingGroups.map((_group, index) => {
      return `readingGroups.${index}.pageLabel`;
    }),
  };
}

function _getVerticalBands(
  input: Readonly<Input>,
): ReadonlyArray<readonly string[]> {
  const rows = _getRowIds(input);
  return [
    ["labels.books", "labels.class"],
    rows.topCountIds,
    ["labels.readers"],
    rows.rosterRow0Ids,
    rows.rosterRow1Ids,
    rows.groupCountIds,
    rows.bookLabelRowIds,
    rows.pageLabelIds,
    ["caption"],
  ].filter((band) => {
    return band.length > 0;
  });
}

/**
 * Declares symmetric transitive horizontal and vertical text-to-text clearance
 * relations across headings, roster rows, group counts, books, and caption.
 */
export function getReadingClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const bands = _getVerticalBands(input);
  return bands.flatMap((rowIds, bandIndex) => {
    const above = bands.slice(0, bandIndex).flat();
    const below = bands.slice(bandIndex + 1).flat();
    return _buildRowRelations(rowIds, above, below);
  });
}
