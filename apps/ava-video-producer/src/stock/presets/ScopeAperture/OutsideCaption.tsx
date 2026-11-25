import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScopeCheckedText } from "./ScopeCheckedText";
import type { Props } from "./ScopeAperture";
import type { ReactNode } from "react";
/** An authored caption qualifies the topics outside the current explanation. */
export function OutsideCaption({ frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g data-outside-caption="true" opacity={motion.reveal(frame, 108)}>
        <ScopeCheckedText
          slotId="outsideLabel"
          color={tokens.color.textMuted}
        />
      </g>
    </>
  );
}
