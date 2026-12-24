import { DuplicateCandidateCopy } from "./DuplicateCandidateCopy";
import { DuplicateCandidateSurface } from "./DuplicateCandidateSurface";
import { DuplicateValueBand } from "./DuplicateValueBand";
import { UncoveredPart } from "./UncoveredPart";
import type {
  DuplicateBox,
  DuplicateCard,
} from "./getDuplicateCardsFromProgress";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  card: DuplicateCard;
  review: DuplicateReview;
  /** Every card in front of it. */
  covers: readonly DuplicateBox[];
};

/** One record: its card, the band of its value and its words. */
export function DuplicateCandidate({
  card,
  review,
  covers,
}: Readonly<Props>): ReactNode {
  const { id, accent, radius, compared } = review;
  const { groupIndex, index } = card;
  return (
    <g opacity={review.entered[index]}>
      <UncoveredPart
        id={`${id}-card-${groupIndex}-${index}`}
        bounds={card}
        covers={covers}
        radius={radius}
      >
        <DuplicateCandidateSurface
          card={card}
          isSettled={review.folded === 1}
          accent={accent}
          decided={review.decided}
          radius={radius}
        />
        {compared > 0 ? (
          <DuplicateValueBand card={card} opacity={compared} accent={accent} />
        ) : undefined}
        <DuplicateCandidateCopy card={card} review={review} />
      </UncoveredPart>
    </g>
  );
}
