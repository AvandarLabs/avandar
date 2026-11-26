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
  const headerIds = input.showFractionNotation
    ? ["lessonLabel", "fractionNotation"]
    : ["lessonLabel"];
  return [
    {
      slotId: "lessonLabel",
      below: input.showFractionNotation
        ? ["fractionNotation", ...learnerIds]
        : learnerIds,
    },
    ...(input.showFractionNotation
      ? [
          {
            slotId: "fractionNotation",
            above: ["lessonLabel"],
            below: learnerIds,
          },
        ]
      : []),
    ..._buildRowRelations(learnerIds, headerIds, materialIds),
    ..._buildRowRelations(materialIds, learnerIds, [...notationIds, "caption"]),
    ..._buildRowRelations(notationIds, materialIds, ["caption"]),
    {
      slotId: "caption",
      above: [...materialIds, ...notationIds],
    },
  ];
}
