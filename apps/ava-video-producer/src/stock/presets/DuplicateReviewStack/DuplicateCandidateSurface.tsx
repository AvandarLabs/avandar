import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DuplicateCard } from "./getDuplicateCardsFromProgress";
import type { ReactNode } from "react";

type Props = {
  card: DuplicateCard;
  /** Whether the card has reached its last place. */
  isSettled: boolean;
  accent: string;
  /** How visible the outcome is. */
  decided: number;
  radius: number;
};

/**
 * The card behind one record. All cards look the same until the retained one
 * takes the accent.
 */
export function DuplicateCandidateSurface({
  card: { x, y, width, height, group, record, isRetained },
  isSettled,
  accent,
  decided,
  radius,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const box = { x, y, width, height, rx: radius };
  return (
    <>
      <SteadyRect
        data-candidate-id={record.id}
        data-group-id={group.id}
        data-retained-id={isRetained && isSettled ? record.id : undefined}
        {...box}
        fill={color.surface}
        stroke={color.line}
      />
      {isRetained ? (
        <SteadyRect {...box} fill="none" stroke={accent} opacity={decided} />
      ) : undefined}
    </>
  );
}
