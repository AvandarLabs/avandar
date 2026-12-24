import { DuplicateAlternativesLabel } from "./DuplicateAlternativesLabel";
import { DuplicateValueRail } from "./DuplicateValueRail";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  review: DuplicateReview;
};

/**
 * What stands on a group's cards: the rail under the compared values of a
 * row, or the name of the alternatives that closed in.
 */
export function DuplicateGroupMarks({
  groupIndex,
  review,
}: Readonly<Props>): ReactNode {
  const { input, compared, accent, reached } = review;
  const cards = review.cards.filter((card) => {
    return card.groupIndex === groupIndex;
  });
  if (input.finalView === "comparison-pair") {
    return compared > 0 ? (
      <DuplicateValueRail
        cards={review.comparedCards.filter((card) => {
          return card.groupIndex === groupIndex;
        })}
        reached={reached}
        opacity={compared}
        accent={accent}
      />
    ) : undefined;
  }
  return input.groups[groupIndex].retainedId === null ? undefined : (
    <DuplicateAlternativesLabel
      labels={input.labels}
      cards={cards}
      opacity={review.named}
    />
  );
}
