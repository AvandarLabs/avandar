import { FitText } from "../../../primitives/FitText/FitText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  unit: string;
  y: number;
  lane: readonly ["source"] | readonly ["outputs", number];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the unit label with authored geometry. */
export function RehearsalRulerUnitLabel({
  unit,
  y,
  lane,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={unit}
      fit={{
        slotId: [...lane, "unit"].join("."),
        fieldPath: [...lane, "unit"],
      }}
      x={716}
      y={y - 14}
      width={180}
      fontSize={12}
      maxLines={2}
      breakLongWords
      normalizeWhitespace
      color={tokens.color.textMuted}
    />
  );
}
