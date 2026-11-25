import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScopeCheckedText } from "./ScopeCheckedText";
import type { Props } from "./ScopeAperture";
import type { ReactNode } from "react";
/** The broad subject stays visible until the focused question replaces it. */
export function ScopeHeading({ frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g
        opacity={
          motion.reveal(frame, 12) *
          (1 - motion.ramp(frame, 72, motion.scale(24)))
        }
      >
        <ScopeCheckedText slotId="broadTopic" />
      </g>
    </>
  );
}
