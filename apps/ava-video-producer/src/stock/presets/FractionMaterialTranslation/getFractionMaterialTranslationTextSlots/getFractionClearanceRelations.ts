import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../FractionMaterialTranslation.schema";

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

/**
 * Declares symmetric transitive horizontal and vertical text-to-text clearance
 * relations across headings, learners, materials, notations, and caption.
 */
export function getFractionClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const learnerIds = input.representations.map((_rep, index) => {
    return `representations.${index}.learnerLabel`;
  });
  const materialIds = input.representations.map((_rep, index) => {
    return `representations.${index}.materialLabel`;
  });
  const notationIds = input.showFractionNotation
    ? input.representations.map((_rep, index) => {
        return `representations.${index}.fractionNotation`;
      })
    : [];
  const bands: ReadonlyArray<readonly string[]> = [
    ["lessonLabel"],
    ...(input.showFractionNotation ? [["fractionNotation"]] : []),
    learnerIds,
    materialIds,
    ...(notationIds.length > 0 ? [notationIds] : []),
    ["caption"],
  ];
  return bands.flatMap((rowIds, bandIndex) => {
    const above = bands.slice(0, bandIndex).flat();
    const below = bands.slice(bandIndex + 1).flat();
    return _buildRowRelations(rowIds, above, below);
  });
}
