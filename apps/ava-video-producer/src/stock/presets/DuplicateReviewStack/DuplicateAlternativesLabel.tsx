import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateDecisionLabel } from "./DuplicateDecisionLabel";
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
 * Names the closed alternatives under their stack. A short line joins the name
 * to the first edge that is in sight under the retained card.
 */
export function DuplicateAlternativesLabel({
  labels,
  cards,
  opacity,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const front = cards[cards.length - 1];
  const first = cards[cards.length - 2];
  const bottom = Math.max(
    ...cards.map(({ y, height }) => {
      return y + height;
    }),
  );
  const edgeY = (front.y + front.height + first.y + first.height) / 2;
  return (
    <>
      {opacity > 0 ? (
        <g data-alternatives-of={front.group.id} opacity={opacity}>
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${front.x + 4} ${bottom + 5}V${edgeY}H${first.x}`,
            }}
            profile={sketch.shape}
            stroke={color.textMuted}
          />
        </g>
      ) : undefined}
      <DuplicateDecisionLabel
        slotId={`groups.${front.groupIndex}.decision.alternatives`}
        status="alternatives"
        labels={labels}
        x={front.x}
        y={bottom + 18}
        opacity={opacity}
      />
    </>
  );
}
