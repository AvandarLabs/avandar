import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GlobeCheckedLabel } from "./GlobeCheckedLabel";
import type { ReactNode } from "react";

/**
 * The qualifier, symbol meaning and authored total stay present through
 * rotation.
 */
export function GlobeCopy(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <GlobeCheckedLabel slotId="scenarioCaption" />
      <GlobeCheckedLabel slotId="markerMeaning" />
      <GlobeCheckedLabel
        slotId="incidents.count"
        color={tokens.color.textMuted}
      />
    </g>
  );
}
