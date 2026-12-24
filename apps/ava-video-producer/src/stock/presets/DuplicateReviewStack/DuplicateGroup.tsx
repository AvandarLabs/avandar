import { DuplicateAlternativesLabel } from "./DuplicateAlternativesLabel";
import { DuplicateComparisonBracket } from "./DuplicateComparisonBracket";
import { DuplicateGroupHeading } from "./DuplicateGroupHeading";
import type { DuplicateCard } from "./getDuplicateCardsFromProgress";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  review: DuplicateReview;
};

/** Everything of a group except its records: names, frame and bracket. */
export function DuplicateGroup({
  groupIndex,
  review,
}: Readonly<Props>): ReactNode {
  const { input, entered, compared } = review;
  const { id, retainedId } = input.groups[groupIndex];
  const isStack = input.finalView === "offset-stack" && retainedId !== null;
  const getOwn = (cards: readonly DuplicateCard[]): DuplicateCard[] => {
    return cards.filter((card) => {
      return card.groupIndex === groupIndex;
    });
  };
  return (
    <g
      data-unresolved-group={retainedId === null ? id : undefined}
      opacity={entered[0]}
    >
      {compared > 0 ? (
        <DuplicateComparisonBracket
          cards={getOwn(review.comparedCards)}
          reached={review.reached}
          opacity={compared}
          accent={review.accent}
        />
      ) : undefined}
      <DuplicateGroupHeading groupIndex={groupIndex} review={review} />
      {isStack ? (
        <DuplicateAlternativesLabel
          labels={input.labels}
          cards={getOwn(review.cards)}
          opacity={review.named}
        />
      ) : undefined}
    </g>
  );
}
