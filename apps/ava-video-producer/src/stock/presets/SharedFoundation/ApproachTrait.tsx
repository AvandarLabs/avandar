import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FoundationCheckedLabel } from "./FoundationCheckedLabel";
import type { ReactNode } from "react";
/** Inputs for ApproachTrait. */
type Props = {
  frame: number;
  index: number;
  showTrait: boolean;
};
/** A distinguishing trait stays attached to its approach during the reveal. */
export function ApproachTrait({
  frame,
  index,
  showTrait,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const traitMarker = { [`data-trait-${index}`]: true };
  return (
    <g
      {...traitMarker}
      opacity={showTrait ? 1 : 1 - motion.ramp(frame, 96, motion.scale(24))}
    >
      <FoundationCheckedLabel
        slotId={`approaches.${index}.distinction`}
        color={tokens.color.textMuted}
      />
    </g>
  );
}
