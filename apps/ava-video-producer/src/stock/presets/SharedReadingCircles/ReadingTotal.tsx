import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReadingType } from "./useReadingType";
import type { ReactNode } from "react";

type Props = { input: Input; of: "books" | "learners"; type: ReadingType };

const PLACES = {
  books: { label: "books", x: 40 },
  learners: { label: "class", x: 500 },
} as const;
const BASELINE = 32;
const LABEL_X = 34;

/** How many books or learners there are, and the word for it. */
export function ReadingTotal({
  input,
  of,
  type: { heading, total },
}: Readonly<Props>): ReactNode {
  const { label, x } = PLACES[of];
  return (
    <>
      {input.showGroupCounts ? (
        <LabelInRoom
          {...{ x, y: BASELINE + total.drop, width: 30, bottom: 44 }}
          text={String(input[of].length)}
          fontSize={total.fontSize}
          maxLines={1}
          fit={{ slotId: of, fieldPath: [of] }}
        />
      ) : undefined}
      <LabelInRoom
        {...{ x: x + LABEL_X, y: BASELINE + heading.drop }}
        {...{ width: 380, bottom: 56, maxLines: 2 }}
        text={input.labels[label]}
        fontSize={heading.fontSize}
        fit={{ slotId: `labels.${label}`, fieldPath: ["labels", label] }}
      />
    </>
  );
}
