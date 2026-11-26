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

function _getLowerRelations(rows: ReadingRowIds): StockTextNeighbors[] {
  const { groupCountIds, bookLabelRowIds, pageLabelIds } = rows;
  return [
    ..._buildRowRelations(groupCountIds, [], [...bookLabelRowIds, "caption"]),
    ..._buildRowRelations(bookLabelRowIds, groupCountIds, [
      ...pageLabelIds,
      "caption",
    ]),
    ..._buildRowRelations(
      pageLabelIds,
      [...groupCountIds, ...bookLabelRowIds],
      ["caption"],
    ),
    {
      slotId: "caption",
      above: [...groupCountIds, ...bookLabelRowIds, ...pageLabelIds],
    },
  ];
}

/**
 * Declares symmetric transitive horizontal and vertical text-to-text clearance
 * relations across headings, roster rows, group counts, books, and caption.
 */
export function getReadingClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const rows = _getRowIds(input);
  const { topCountIds, rosterRow0Ids, rosterRow1Ids } = rows;
  const headerIds = ["labels.books", "labels.class"];
  return [
    ..._buildRowRelations(headerIds, [], [...topCountIds, "labels.readers"]),
    ..._buildRowRelations(topCountIds, headerIds, ["labels.readers"]),
    {
      slotId: "labels.readers",
      above: [...headerIds, ...topCountIds],
      below: [...rosterRow0Ids, ...rosterRow1Ids],
    },
    ..._buildRowRelations(rosterRow0Ids, ["labels.readers"], rosterRow1Ids),
    ..._buildRowRelations(
      rosterRow1Ids,
      ["labels.readers", ...rosterRow0Ids],
      [],
    ),
    ..._getLowerRelations(rows),
  ];
}
