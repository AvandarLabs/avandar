import { DuplicateCandidateRole } from "./DuplicateCandidateRole";
import { getDuplicateRoleLabelFromCard } from "./getDuplicateRoleLabelFromCard";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = { review: DuplicateReview };

/** The role under every resolved card of the pair view. */
export function DuplicateRoles({ review }: Readonly<Props>): ReactNode {
  const { input, cards, accent, decided } = review;
  return input.finalView === "comparison-pair"
    ? cards
        .filter(({ group }) => {
          return group.retainedId !== null;
        })
        .map((card) => {
          const { labels } = input;
          const label = getDuplicateRoleLabelFromCard({ card, labels });
          return (
            <DuplicateCandidateRole
              key={label.fit.slotId}
              label={label}
              accent={accent}
              opacity={decided}
            />
          );
        })
    : undefined;
}
