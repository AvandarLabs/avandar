import { propEq } from "@avandar/utils";
import { SceneText } from "./SceneText";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  frame: number;
  accent: string;
  tableX: number;
};
/** Draws the scene's ReadingBookLabels group with fixed authored geometry. */
export function ReadingBookLabels(props: Readonly<Props>): ReactNode {
  const { input, groupIndex, frame, accent, tableX } = props;
  const { group, book, bookIndex, captionX } = _getLabelPlacement(
    input,
    groupIndex,
  );
  const showCount =
    input.showGroupCounts && (input.startingShelf === "front" || frame >= 118);
  return (
    <>
      {showCount ? (
        <SceneText
          text={`${group.learnerIds.length} / ${input.learners.length}`}
          fieldPath={["readingGroups", groupIndex, "learnerIds"]}
          anchor="middle"
          slot={[tableX, 416, 80, 14, 1]}
        />
      ) : undefined}
      <g data-book-caption-key={book.id}>
        <SceneText
          text={String(groupIndex + 1)}
          fieldPath={["readingGroups", groupIndex]}
          slotId={`readingGroups.${groupIndex}.railNumber`}
          color={accent}
          slot={[captionX - 107, 450, 20, 14, 1]}
        />
      </g>
      <SceneText
        text={book.label}
        fieldPath={["books", bookIndex, "label"]}
        anchor="middle"
        slot={[captionX + 12, 450, 190, 14, 3]}
      />
      {frame >= (input.startingShelf === "side" ? 118 : 108) ? (
        <SceneText
          text={book.pageLabel}
          fieldPath={["books", bookIndex, "pageLabel"]}
          anchor="middle"
          slot={[captionX, 513, 210, 12, 3]}
        />
      ) : undefined}
    </>
  );
}

function _getLabelPlacement(input: Input, groupIndex: number) {
  const group = input.readingGroups[groupIndex];
  const bookIndex = input.books.findIndex(propEq("id", group.bookId));
  const lastBookIndex = input.books.length - 1;
  return {
    group,
    book: input.books[bookIndex],
    bookIndex,
    captionX: lastBookIndex ? 130 + (groupIndex * 705) / lastBookIndex : 480,
  };
}
