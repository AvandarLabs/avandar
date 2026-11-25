import { RehearsalCheckedLabel } from "./RehearsalCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: Readonly<GraphicProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the rehearsal context in authored paint order. */
export function RehearsalContext(options: Readonly<Props>): ReactNode {
  const phaseSlotId =
    options.frame < 84
      ? "phaseLabels.baseline"
      : options.frame < 144
        ? "phaseLabels.trial"
        : "phaseLabels.restored";
  return (
    <>
      <RehearsalCheckedLabel
        slotId="contextLabel"
        color={options.tokens.color.textMuted}
      />
      <RehearsalCheckedLabel slotId={phaseSlotId} color={options.accent} />
    </>
  );
}
