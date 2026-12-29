import { DuplicateCandidate } from "./DuplicateCandidate";
import { DuplicateGroup } from "./DuplicateGroup";
import { DuplicateGroupMarks } from "./DuplicateGroupMarks";
import { DuplicateRoles } from "./DuplicateRoles";
import { ReviewHeadings } from "./ReviewHeadings";
import { useDuplicateReview } from "./useDuplicateReview";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";

/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};

/**
 * Candidate records are compared as equals. Then the authored outcome shows:
 * the alternatives of a retained record close in behind it, or the cards of
 * the pair view get their roles and come into a level row. A group of a stack
 * without a choice stays open.
 */
export function DuplicateReviewStack(props: Readonly<Props>): ReactNode {
  const { input } = props;
  const review = useDuplicateReview(props);
  const { cards } = review;
  return (
    <g>
      {input.groups.map(({ id }, index) => {
        return <DuplicateGroup key={id} groupIndex={index} review={review} />;
      })}
      <DuplicateRoles review={review} />
      {cards.map((card, index) => {
        return (
          <DuplicateCandidate
            key={card.record.id}
            card={card}
            review={review}
            covers={cards.slice(index + 1)}
          />
        );
      })}
      {input.groups.map(({ id }, index) => {
        return (
          <DuplicateGroupMarks key={id} groupIndex={index} review={review} />
        );
      })}
      <ReviewHeadings input={input} opacity={review.entered[0]} />
    </g>
  );
}
