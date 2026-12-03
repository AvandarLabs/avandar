import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DetourCheckedLabel } from "./DetourCheckedLabel";
import type { ReactNode } from "react";
/**
 * The normal destination and path label occupy the side opposite the detour.
 */
export function StandardOutcome(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <g data-standard-outcome="true">
        <DetourCheckedLabel slotId="rule.outcome" />
      </g>
      <DetourCheckedLabel
        slotId="pathLabels.standard"
        color={tokens.color.textMuted}
      />
    </>
  );
}
