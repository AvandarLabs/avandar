import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCarrierSide, READING_PLACES } from "../readingPlaces.constants";
import { BookKey } from "./BookKey";
import { BookPages } from "./BookPages";
import type { Input } from "../SharedReadingCircles.schema";
import type { TableState } from "../useReadingState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  groupIndex: number;
  shelf: Input["startingShelf"];
  table: TableState;
};

const { closed, height, open } = READING_PLACES.book;
/** The spine, from the edge that the reader holds. */
const SPINE = 5;
/** How far the pages of an open book fall to its middle. */
const FOLD = 5;

/** The outline of a book whose pages fall to the middle by `fold`. */
function _getCoverPath({
  half,
  fold,
}: Readonly<{ half: number; fold: number }>): string {
  return [
    `M${-half} ${-height} L0 ${fold - height} L${half} ${-height}`,
    `V${height} L0 ${height + fold} L${-half} ${height} Z`,
  ].join(" ");
}

/** One copy of a book: on the shelf, in a hand, and open on its table. */
export function ReadingBook({
  accent,
  groupIndex,
  shelf,
  table: {
    book: { opening, pageTurn, x, y },
    bookId,
  },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), 3);
  const fill = useCopyFill();
  const half = closed + (open - closed) * opening;
  const spineX = getCarrierSide(shelf) * (closed - SPINE);
  const line = { profile: sketch.shape, stroke: accent };
  return (
    <g data-book-id={bookId} transform={`translate(${x} ${y})`}>
      <g data-book-cover={bookId}>
        <SteadyShape
          shape={{
            kind: "path",
            d: _getCoverPath({ half, fold: FOLD * opening }),
          }}
          {...{ ...line, fill, strokeWidth }}
        />
      </g>
      {opening === 0 ? (
        <SteadyShape
          shape={{ kind: "path", d: `M${spineX} ${-height} V${height}` }}
          {...{ ...line, strokeWidth: strokeWidth / 2 }}
        />
      ) : (
        <BookPages {...{ accent, bookId, half, opening, pageTurn }} />
      )}
      <g data-book-key={bookId}>
        <BookKey
          {...{ accent, groupIndex, canvasOffset: { x, y } }}
          slotName="bookNumber"
        />
      </g>
    </g>
  );
}
