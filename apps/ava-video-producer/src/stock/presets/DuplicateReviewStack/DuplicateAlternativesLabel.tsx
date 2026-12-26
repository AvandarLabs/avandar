import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateDecisionLabel } from "./DuplicateDecisionLabel/DuplicateDecisionLabel";
import { useAlternativesPlace } from "./useAlternativesPlace";
import type { Input } from "./DuplicateReviewStack.schema";
import type { DuplicateCard } from "./getDuplicateCardsFromProgress";
import type { ReactNode } from "react";

type Props = {
  labels: Input["labels"];
  /** One group's cards from the back to the front. */
  cards: readonly DuplicateCard[];
  opacity: number;
};

/**
 * Names the closed alternatives on the first edge in sight under the retained
 * card. A name that is too long for that edge stands right under the stack,
 * and a short line joins it to the edge.
 */
export function DuplicateAlternativesLabel({
  labels,
  cards,
  opacity,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { isOnTab, ...place } = useAlternativesPlace({
    cards,
    text: labels.alternatives,
  });
  const front = cards[cards.length - 1];
  const first = cards[cards.length - 2];
  const edgeY = (front.y + front.height + first.y + first.height) / 2;
  return (
    <g data-alternatives-of={front.group.id}>
      {opacity > 0 && !isOnTab ? (
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${front.x + 4} ${place.y - 12}V${edgeY}H${first.x}`,
          }}
          profile={sketch.shape}
          stroke={color.textMuted}
          opacity={opacity}
        />
      ) : undefined}
      <DuplicateDecisionLabel
        {...place}
        slotId={`groups.${front.groupIndex}.decision.alternatives`}
        status="alternatives"
        labels={labels}
        opacity={opacity}
      />
    </g>
  );
}
