import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { WeaveCheckedLabel } from "./WeaveCheckedLabel";
import type { ReactNode } from "react";

/** Result copy remains independent from each contribution's band label. */
export function WeaveCaptions(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <WeaveCheckedLabel slotId="copy.result" />
      <WeaveCheckedLabel slotId="copy.example" color={tokens.color.textMuted} />
    </g>
  );
}
