import { propEq } from "@avandar/utils";
import { ReadingCheckedLabel } from "./ReadingCheckedLabel";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  frame: number;
  accent: string;
};
/** Draws the scene's ReadingBookLabels group with fixed authored geometry. */
export function ReadingBookLabels({
  input,
  groupIndex,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const group = input.readingGroups[groupIndex];
  const book = input.books.find(propEq("id", group.bookId));
  if (!book) {
    throw new Error(`Missing reading book ${group.bookId}`);
  }
  return (
    <>
      {input.showGroupCounts &&
      (input.startingShelf === "front" || frame >= 118) ? (
        <ReadingCheckedLabel
          slotId={`readingGroups.${groupIndex}.groupCount`}
        />
      ) : undefined}
      <g data-book-caption-key={book.id}>
        <ReadingCheckedLabel
          slotId={`readingGroups.${groupIndex}.number`}
          color={accent}
        />
      </g>
      <ReadingCheckedLabel slotId={`readingGroups.${groupIndex}.bookLabel`} />
      {frame >= (input.startingShelf === "side" ? 118 : 108) ? (
        <ReadingCheckedLabel slotId={`readingGroups.${groupIndex}.pageLabel`} />
      ) : undefined}
    </>
  );
}
