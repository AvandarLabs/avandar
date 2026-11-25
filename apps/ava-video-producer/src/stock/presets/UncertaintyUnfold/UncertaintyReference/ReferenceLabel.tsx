import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { UncertaintyCheckedLabel } from "../UncertaintyCheckedLabel";
import type { ReactNode } from "react";

/** Names the highlighted comparison reference for `UncertaintyReference`. */
export function ReferenceLabel(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <UncertaintyCheckedLabel
      slotId="reference.label"
      color={tokens.color.highlight}
    />
  );
}
