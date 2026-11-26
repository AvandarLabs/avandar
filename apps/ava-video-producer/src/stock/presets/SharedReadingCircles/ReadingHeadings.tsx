import { ReadingCheckedLabel } from "./ReadingCheckedLabel";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Draws the scene's ReadingHeadings group with fixed authored geometry. */
export function ReadingHeadings({ input }: Readonly<Props>): ReactNode {
  return (
    <>
      <ReadingCheckedLabel slotId="labels.books" />
      <ReadingCheckedLabel slotId="labels.class" />
      {input.showGroupCounts ? (
        <g>
          <ReadingCheckedLabel slotId="counts.books" />
          <ReadingCheckedLabel slotId="counts.learners" />
        </g>
      ) : undefined}
      <ReadingCheckedLabel slotId="labels.readers" />
    </>
  );
}
