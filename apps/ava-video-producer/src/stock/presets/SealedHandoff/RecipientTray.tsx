import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LANDING } from "./envelopeGeometryHelpers";
import { useEnvelopeLineWidth } from "./useEnvelopeLineWidth";
import type { ReactNode } from "react";

/** How far the landing mark's corners reach up and along the tray. */
const MARK_REACH = 18;

/** The recipient's tray, which never moves, and the place marked on it. */
export function RecipientTray(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useEnvelopeLineWidth();
  const { left, right, y } = LANDING;
  const profile = tokens.sketch.shape;
  return (
    <>
      <g data-recipient-tray="arrival">
        <SteadyShape
          shape={{ kind: "path", d: `M322 ${y} h572 l14 16 h-600 z` }}
          profile={profile}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
          strokeWidth={strokeWidth}
        />
      </g>
      <g data-landing-mark="corners">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${left} ${y - MARK_REACH} V${y} h${MARK_REACH} M${right} ${y - MARK_REACH} V${y} h${-MARK_REACH}`,
          }}
          profile={profile}
          stroke={tokens.color.textMuted}
          strokeWidth={strokeWidth}
        />
      </g>
    </>
  );
}
