import { DuplicateComparisonBracket } from "./DuplicateComparisonBracket";
import { DuplicateGroupHeading } from "./DuplicateGroupHeading";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  review: DuplicateReview;
};

/** What stands behind a group's records: its heading and a column's bracket. */
export function DuplicateGroup({
  groupIndex,
  review,
}: Readonly<Props>): ReactNode {
  const { input, entered, compared } = review;
  const { id, retainedId } = input.groups[groupIndex];
  const isColumn = input.finalView === "offset-stack";
  return (
    <g
      data-unresolved-group={retainedId === null ? id : undefined}
      opacity={entered[0]}
    >
      {isColumn && compared > 0 ? (
        <DuplicateComparisonBracket
          cards={review.comparedCards.filter((card) => {
            return card.groupIndex === groupIndex;
          })}
          reached={review.reached}
          opacity={compared}
          accent={review.accent}
        />
      ) : undefined}
      <DuplicateGroupHeading groupIndex={groupIndex} review={review} />
    </g>
  );
}
