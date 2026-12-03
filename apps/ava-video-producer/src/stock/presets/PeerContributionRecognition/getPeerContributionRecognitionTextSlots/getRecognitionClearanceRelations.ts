import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PeerContributionRecognition.schema";

/**
 * Builds transitive directional text-to-text clearance chains across every
 * coexisting `peer-contribution-recognition` slot.
 */
export function getRecognitionClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const captionIds = input.contributions.map((_item, index) => {
    return `contributions.${index}.label`;
  });
  const authorIds = input.contributions.flatMap((item, index) => {
    return input.showAuthorshipTab || item.id === input.focusedContributionId
      ? [`contributions.${index}.author`]
      : [];
  });
  const lowerRow = ["people.contributor", ...authorIds, "people.colleague"];
  const captionRelations: StockTextNeighbors[] = captionIds.map(
    (slotId, index) => {
      return {
        slotId,
        above: ["acknowledgment.text"],
        left: captionIds.slice(0, index),
        right: captionIds.slice(index + 1),
        below: [...authorIds, "exampleLabel"],
      };
    },
  );
  const lowerRelations: StockTextNeighbors[] = lowerRow.map((slotId, index) => {
    return {
      slotId,
      above: ["acknowledgment.text", ...captionIds],
      left: lowerRow.slice(0, index),
      right: lowerRow.slice(index + 1),
      below: ["exampleLabel"],
    };
  });
  return [
    {
      slotId: "acknowledgment.text",
      below: [...captionIds, ...lowerRow, "exampleLabel"],
    },
    ...captionRelations,
    ...lowerRelations,
    {
      slotId: "exampleLabel",
      above: ["acknowledgment.text", ...captionIds, ...lowerRow],
    },
  ];
}
