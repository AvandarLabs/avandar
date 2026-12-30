import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "./feedbackCard.constants";
import type { FeedbackCard } from "./getFeedbackCardFromSchedule";
import type { ReactNode } from "react";

type Props = { card: FeedbackCard; accent: string; radius: number };

/** How far the mark of new copy stays inside the card. */
const MARK_INSET = 6;

/** The card itself, with new copy marked in the accent for a moment. */
export function CardShape({
  card: { x, freshness },
  accent,
  radius,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { opacity } = GraphicThemeHooks.useGraphicTheme().atomic;
  return (
    <>
      <SteadyRect
        x={x}
        y={CARD.top}
        width={CARD.width}
        height={CARD.height}
        rx={radius}
        fill={color.surface}
        stroke={accent}
      />
      {freshness > 0 ? (
        <rect
          data-fresh-copy
          x={x + MARK_INSET}
          y={CARD.top + MARK_INSET}
          width={CARD.width - 2 * MARK_INSET}
          height={CARD.height - 2 * MARK_INSET}
          rx={Math.max(0, radius - MARK_INSET)}
          fill={accent}
          opacity={opacity["20"] * freshness}
        />
      ) : undefined}
    </>
  );
}
