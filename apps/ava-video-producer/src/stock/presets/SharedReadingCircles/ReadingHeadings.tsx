import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getTableX } from "./readingPlaces.constants";
import { ReadingTotal } from "./ReadingTotal";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReadingType } from "./useReadingType";
import type { ReactNode } from "react";

type Props = { input: Input; type: ReadingType };

const HEADINGS = ["books", "learners"] as const;
const LINE = { x: 40, width: 820, maxLines: 1 };

/**
 * How many books and learners there are, what the numbers at the tables count,
 * and the note at the bottom.
 */
export function ReadingHeadings({ input, type }: Readonly<Props>): ReactNode {
  const { caption, heading } = type;
  const { books, startingShelf: shelf } = input;
  const numTables = books.length;
  const [first, last] = [0, numTables - 1].map((groupIndex) => {
    return getTableX({ shelf, numTables, groupIndex });
  });
  const middle = (first + last) / 2;
  return (
    <>
      {HEADINGS.map((of) => {
        return <ReadingTotal key={of} {...{ input, of, type }} />;
      })}
      <LabelInRoom
        {...{ ...LINE, x: middle, y: 434 + heading.drop, bottom: 440 }}
        text={input.labels.readers}
        fontSize={heading.fontSize}
        anchor="middle"
        fit={{ slotId: "labels.readers", fieldPath: ["labels", "readers"] }}
      />
      <LabelInRoom
        {...{ ...LINE, y: 588 + caption.drop, bottom: 598 }}
        text={input.caption}
        fontSize={caption.fontSize}
        fit={{ slotId: "caption", fieldPath: ["caption"] }}
      />
    </>
  );
}
