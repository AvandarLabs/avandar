import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../RevisionRestore.schema";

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
 * Returns symmetric transitive vertical clearance relations for headings,
 * working document lines, and every saved history card of `revision-restore`.
 */
export function getRevisionClearanceRelations(
  input: Readonly<Input>,
  numCurrentLines: number,
): StockTextNeighbors[] {
  const currentIds = Array.from(
    { length: numCurrentLines },
    (_unused, index) => {
      return `current.content.${index}`;
    },
  );
  const historyRelations = input.revisions.flatMap(
    (revision, revisionIndex) => {
      const cardIds = [
        ...(input.showVersionLabels
          ? [`revisions.${revisionIndex}.label`]
          : []),
        ...revision.content.map((_line, lineIndex) => {
          return `revisions.${revisionIndex}.content.${lineIndex}`;
        }),
      ];
      return _buildVerticalChain(cardIds);
    },
  );
  return [
    { slotId: "artifactLabel", below: ["statusLabels.current"] },
    { slotId: "statusLabels.current", above: ["artifactLabel"] },
    ..._buildVerticalChain(currentIds),
    ...historyRelations,
  ];
}
