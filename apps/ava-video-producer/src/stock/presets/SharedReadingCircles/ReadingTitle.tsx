import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { BookKey } from "./ReadingBook/BookKey";
import { TITLE_KEY_ROOM } from "./useReadingType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  book: Input["books"][number];
  bookIndex: number;
  groupIndex: number;
  type: RoomyType;
  width: number;
  /** The middle of the table. */
  x: number;
};

const TITLE = { y: 481, bottom: 521, maxLines: 3 };
/** The middle of the number, from the start and the baseline of the title. */
const KEY = { x: TITLE_KEY_ROOM / 2 + 2, y: 5 };

/** The title of a book, with the number of the book right beside it. */
export function ReadingTitle({
  accent,
  book,
  bookIndex,
  groupIndex,
  type,
  width,
  x,
}: Readonly<Props>): ReactNode {
  const titleX = x + TITLE_KEY_ROOM / 2;
  const y = TITLE.y + type.drop;
  const title = useLabelInRoom({
    ...{ ...TITLE, y, x: titleX, width: width - TITLE_KEY_ROOM },
    text: book.label,
    fontSize: type.fontSize,
    anchor: "middle",
    fit: {
      slotId: `books.${bookIndex}.label`,
      fieldPath: ["books", bookIndex, "label"],
    },
  });
  const titleWidth = title ? getPaintedWidthFromLayout(title) : 0;
  const key = { x: titleX - titleWidth / 2 - KEY.x, y: y - KEY.y };
  return (
    <>
      <g
        data-book-caption-key={book.id}
        transform={`translate(${key.x} ${key.y})`}
      >
        <BookKey
          {...{ accent, groupIndex, canvasOffset: key }}
          slotName="railNumber"
        />
      </g>
      <PaintedFitText fitted={title} />
    </>
  );
}
