import { RehearsalCheckedLabel } from "../RehearsalCheckedLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the ruler maximum tick slot with checked geometry. */
export function RehearsalRulerMaximum({
  slotId,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <RehearsalCheckedLabel slotId={slotId} color={tokens.color.textMuted} />
  );
}
