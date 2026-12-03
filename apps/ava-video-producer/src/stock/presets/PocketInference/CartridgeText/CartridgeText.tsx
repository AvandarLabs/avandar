import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PocketCheckedLabel } from "../PocketCheckedLabel";
import { CartridgePlaceholder } from "./CartridgePlaceholder";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input; y: number };
/** Model identity and optional detail sit on the resident cartridge face. */
export function CartridgeText({ input, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return <CartridgePlaceholder y={y} />;
  }
  return (
    <g>
      <PocketCheckedLabel
        slotId="model.label"
        y={y + 24}
        color={tokens.color.text}
      />
      <PocketCheckedLabel
        slotId="model.detail"
        y={y + 18}
        color={tokens.color.textMuted}
      />
    </g>
  );
}
