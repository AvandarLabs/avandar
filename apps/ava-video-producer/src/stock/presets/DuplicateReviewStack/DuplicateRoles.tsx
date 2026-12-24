import { DuplicateCandidateRole } from "./DuplicateCandidateRole";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = { review: DuplicateReview };

/** The role under every resolved card once the cards go side by side. */
export function DuplicateRoles({ review }: Readonly<Props>): ReactNode {
  const { roles, cards } = review;
  return roles.map(({ label }, index) => {
    const inFront = roles.slice(index + 1).flatMap(({ box }) => {
      return box ?? [];
    });
    const { slotId } = label.fit;
    return (
      <DuplicateCandidateRole
        key={slotId}
        id={`${review.id}-${slotId}`}
        label={label}
        review={review}
        covers={[...inFront, ...cards]}
      />
    );
  });
}
