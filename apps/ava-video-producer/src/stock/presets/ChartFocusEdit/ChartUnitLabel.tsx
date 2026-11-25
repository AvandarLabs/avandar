import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  unitLabel: string;
};

/** Paints the centered bottom unit label for `ChartFocusEdit`. */
export function ChartUnitLabel({ unitLabel }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const unitSlot = useStockWrappedTextSlot("unitLabel");
  return (
    <FitText
      slotContext={unitSlot}
      text={unitLabel}
      x={544}
      y={582}
      width={600}
      fontSize={14}
      maxLines={1}
      breakLongWords
      normalizeWhitespace
      anchor="middle"
      color={tokens.color.textMuted}
    />
  );
}
