import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PlannerBox } from "./plannerPlaces";
import type { ReactNode } from "react";

type Props = {
  id: string;
  box: PlannerBox;
  /** The radius of its corners. */
  rx: number;
  isProposal: boolean;
};

/**
 * What stands behind a card, and for a proposal the color of the board. A
 * theme may let its cards shine through. Nothing behind this one may: no line
 * of the calendar runs through the name of a visit on its way.
 */
export function CardFace({
  id,
  box,
  rx,
  isProposal,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <rect data-card-face={id} {...{ ...box, rx }} fill={color.ground} />
      {isProposal ? (
        <rect data-card-face={id} {...{ ...box, rx }} fill={color.surface} />
      ) : undefined}
    </g>
  );
}
