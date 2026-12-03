import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DetourCheckedLabel } from "./DetourCheckedLabel";
import type { ReactNode } from "react";
/** The condition and path label explicitly identify the exceptional branch. */
export function ExceptionCondition(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <DetourCheckedLabel
        slotId="pathLabels.exception"
        color={tokens.color.highlight}
      />
      <DetourCheckedLabel
        slotId="exception.condition"
        color={tokens.color.highlight}
      />
    </>
  );
}
