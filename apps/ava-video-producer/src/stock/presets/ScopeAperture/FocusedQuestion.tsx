import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScopeCheckedText } from "./ScopeCheckedText";
import type { Props } from "./ScopeAperture";
import type { ReactNode } from "react";
/**
 * The narrower question and boundary label appear within the final aperture.
 */
export function FocusedQuestion({ frame, accent }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g
        data-focused-question="true"
        opacity={motion.ramp(frame, 84, motion.scale(24))}
      >
        <ScopeCheckedText slotId="focusedQuestion" />
      </g>
      <g opacity={motion.reveal(frame, 96)}>
        <ScopeCheckedText slotId="insideLabel" color={accent} />
      </g>
    </>
  );
}
