import { CarbonCheckedOperatorMark } from "../CarbonCheckedOperatorMark";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the value label with authored geometry. */
export function CarbonNetSubtractionMark({
  tokens: _tokens,
}: Readonly<Props>): ReactNode {
  return <CarbonCheckedOperatorMark slotId="net.subtractionMark" />;
}
