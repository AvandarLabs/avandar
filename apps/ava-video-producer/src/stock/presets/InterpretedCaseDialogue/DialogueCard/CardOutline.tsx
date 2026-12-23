import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { CardPlace, WordingRole } from "../getDialogueLayout";
import type { ReactNode } from "react";

type Props = {
  role: WordingRole;
  place: CardPlace;
  turnId: string;
  accent: string;
};

/** The card itself. An interpretation has a finer outline than its source. */
export function CardOutline({
  role,
  place: { left, top, width, height },
  turnId,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isOriginal = role === "original";
  return (
    <SteadyRect
      data-bubble={turnId}
      {...{ width, height }}
      x={left}
      y={top}
      rx={scales.corner(corner.card)}
      fill={color.surface}
      stroke={isOriginal ? accent : color.accentAlt}
      strokeWidth={scales.stroke(isOriginal ? stroke.default : stroke.hairline)}
    />
  );
}
