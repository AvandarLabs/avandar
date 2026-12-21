import { FitText } from "../../../primitives/FitText/FitText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  max: number;
  y: number;
  lane: readonly ["source"] | readonly ["outputs", number];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the string label with authored geometry. */
export function RehearsalRulerMaximum({
  max,
  y,
  lane,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={String(max)}
      fit={{ slotId: [...lane, "max"].join("."), fieldPath: [...lane, "max"] }}
      x={650}
      y={y + 24}
      width={128}
      fontSize={12}
      maxLines={2}
      anchor="end"
      breakLongWords
      normalizeWhitespace
      color={tokens.color.textMuted}
    />
  );
}
