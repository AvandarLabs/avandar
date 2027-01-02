import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots";
import type { EmptySpot } from "$/models/DataPage/reader/EmptySpots/EmptySpots";

type BlockSpot = Extract<EmptySpot, { place: "block" }>;

/** Finds the omitted blocks PagePreviewNotice can take an author back to. */
export function getViewSpots(
  document: Readonly<DataPageDocument.T>,
): BlockSpot[] {
  return DataPageDocument.getBlocksInReadingOrder(document).flatMap(
    (block): BlockSpot[] => {
      if (
        block.type === "unknown" ||
        EmptySpots.getBlockOmission(block) === undefined
      ) {
        return [];
      }
      return [{ place: "block", blockId: block.id }];
    },
  );
}
