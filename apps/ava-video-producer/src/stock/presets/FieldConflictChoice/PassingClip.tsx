import { CARD } from "./getConflictCandidateStateFromField";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The card that is passed over. */
  x: number;
  /** The chosen card in front of it. */
  frontX: number;
  top: number;
};

/** The space kept free around the front card's border. */
const MARGIN = 2;

/**
 * Leaves of a card only what the chosen one does not cover, so nothing shows
 * through a theme's clear surface while the two pass each other.
 */
export function PassingClip({
  id,
  x,
  frontX,
  top,
}: Readonly<Props>): ReactNode {
  const isLeft = x < frontX;
  const start = isLeft ? x : frontX + CARD.width;
  const end = isLeft ? frontX : x + CARD.width;
  return (
    <clipPath id={id}>
      <rect
        x={start + (isLeft ? -MARGIN : MARGIN)}
        y={top - MARGIN}
        width={Math.max(0, Math.min(end - start, CARD.width))}
        height={CARD.height + 2 * MARGIN}
      />
    </clipPath>
  );
}
