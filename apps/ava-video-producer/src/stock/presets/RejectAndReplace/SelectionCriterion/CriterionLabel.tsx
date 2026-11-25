import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RejectCheckedLabel } from "../RejectCheckedLabel";
import type { ReactNode } from "react";

type Props = { criterion: string; frame: number };

/** The stated criterion, fading in above the selection slot. */
export function CriterionLabel({
  criterion,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.ramp(frame, 12, motion.hero)} aria-label={criterion}>
      <RejectCheckedLabel slotId="criterion" />
    </g>
  );
}
