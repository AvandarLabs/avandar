import { propEq } from "@avandar/utils";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { ReadingGroupLine } from "./ReadingGroupLine";
import { getColumnWidth } from "./readingPlaces.constants";
import { ReadingTitle } from "./ReadingTitle";
import type { Input } from "./SharedReadingCircles.schema";
import type { TableState } from "./useReadingState";
import type { ReadingType } from "./useReadingType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  groupIndex: number;
  input: Input;
  table: TableState;
  type: ReadingType;
};

const PASSAGE = { y: 537, bottom: 574, maxLines: 3 };

/** The title of a table's book, who reads it, and the passage they are at. */
export function ReadingTableLabels({
  accent,
  groupIndex,
  input,
  table: { bookId, isOpen, isPassageShown, x },
  type,
}: Readonly<Props>): ReactNode {
  const { books, startingShelf: shelf } = input;
  const bookIndex = books.findIndex(propEq("id", bookId));
  const book = books[bookIndex];
  const width = getColumnWidth({ shelf, numTables: books.length });
  return (
    <>
      {isOpen ? (
        <ReadingGroupLine {...{ groupIndex, input, type, x }} />
      ) : undefined}
      <ReadingTitle
        {...{ accent, book, bookIndex, groupIndex, width, x }}
        type={type.heading}
      />
      {isPassageShown ? (
        <LabelInRoom
          {...{ ...PASSAGE, y: PASSAGE.y + type.note.drop, x, width }}
          text={book.pageLabel}
          fontSize={type.note.fontSize}
          anchor="middle"
          fit={{
            slotId: `books.${bookIndex}.pageLabel`,
            fieldPath: ["books", bookIndex, "pageLabel"],
          }}
        />
      ) : undefined}
    </>
  );
}
