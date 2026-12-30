import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getReaderNumbers } from "./getReaderNumbers";
import { getGroupLine } from "./readingPlaces.constants";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReadingType } from "./useReadingType";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  input: Input;
  type: ReadingType;
  /** The middle of the table. */
  x: number;
};

const LINE = { y: 456, bottom: 464, maxLines: 1 };

/** How many of the class read this book, and their numbers. */
export function ReadingGroupLine({
  groupIndex,
  input: { learners, readingGroups, showGroupCounts, startingShelf: shelf },
  type,
  x,
}: Readonly<Props>): ReactNode {
  const { bookId, learnerIds } = readingGroups[groupIndex];
  const fieldPath = ["readingGroups", groupIndex, "learnerIds"];
  const { count, readers } = getGroupLine({
    shelf,
    numTables: readingGroups.length,
  });
  return (
    <>
      {showGroupCounts ? (
        <g data-group-count={bookId}>
          <LabelInRoom
            {...{ ...LINE, x: x + count.x, width: count.width }}
            y={LINE.y + type.count.drop}
            fontSize={type.count.fontSize}
            text={`${learnerIds.length} / ${learners.length}`}
            anchor="end"
            fit={{ slotId: fieldPath.join("."), fieldPath }}
          />
        </g>
      ) : undefined}
      <g data-group-readers={bookId}>
        <LabelInRoom
          {...{ ...LINE, x: x + readers.x, width: readers.width }}
          y={LINE.y + type.readers.drop}
          fontSize={type.readers.fontSize}
          text={getReaderNumbers({ learnerIds, learners })}
          fit={{ slotId: `${fieldPath.join(".")}.numbers`, fieldPath }}
        />
      </g>
    </>
  );
}
