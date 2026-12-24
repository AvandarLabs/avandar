import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VALUE_ROW, type DuplicateCard } from "./getDuplicateCardsFromProgress";
import type { ReactNode } from "react";

type Props = { card: DuplicateCard; opacity: number; accent: string };

/** Lights up the compared value of a card, the same way in every card. */
export function DuplicateValueBand({
  card: { x, y, width, group },
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const { tint } = GraphicThemeHooks.useGraphicTokens().alpha;
  return (
    <rect
      data-comparison-ruler={group.id}
      x={x + 1}
      y={y + VALUE_ROW.top}
      width={width - 2}
      height={VALUE_ROW.height}
      fill={accent}
      opacity={opacity * wash(tint)}
    />
  );
}
