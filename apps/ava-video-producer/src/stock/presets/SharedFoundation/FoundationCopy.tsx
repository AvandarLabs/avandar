import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FoundationCheckedLabel } from "./FoundationCheckedLabel";
import type { ReactNode } from "react";

/** One shared phrase remains intact as the foundation sections are exposed. */
export function FoundationCopy(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <FoundationCheckedLabel
        slotId="foundationLabel"
        color={tokens.color.positive}
      />
      <g data-shared-principle="true">
        <FoundationCheckedLabel slotId="sharedPrinciple" />
      </g>
    </>
  );
}
