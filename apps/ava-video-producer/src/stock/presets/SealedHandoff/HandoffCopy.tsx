import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SealedHandoffCheckedLabel } from "./SealedHandoffCheckedLabel";
import type { Input } from "./SealedHandoff.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
/**
 * State copy follows closure, arrival and the separately authored recipient
 * reveal.
 */
export function HandoffCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  const state =
    frame < 66
      ? "contents"
      : frame < 108
        ? "covered"
        : input.revealRule === "recipient" && frame >= 120
          ? "opened"
          : "received";
  return (
    <g>
      <SealedHandoffCheckedLabel
        slotId="copy.contents"
        overrideText={input.copy[state]}
      />
      <SealedHandoffCheckedLabel
        slotId="copy.example"
        color={tokens.color.textMuted}
      />
    </g>
  );
}
