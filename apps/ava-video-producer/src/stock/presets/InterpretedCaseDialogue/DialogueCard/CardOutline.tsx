import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDialogueLine } from "../useDialogueLine";
import { useCardRadius } from "./useCardRadius";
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
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const line = useDialogueLine(role);
  const radius = useCardRadius();
  return (
    <SteadyRect
      data-bubble={turnId}
      {...{ width, height }}
      x={left}
      y={top}
      rx={radius}
      fill={color.surface}
      stroke={role === "original" ? accent : color.accentAlt}
      strokeWidth={line}
    />
  );
}
