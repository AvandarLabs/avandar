import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PreviewLiteralValue } from "./PreviewLiteralValue";
import type { ReactNode } from "react";

type Props = {
  label: string;
  value: string;
  isOutput: boolean;
  accent: string;
};
/** One literal value occupies a single bounded whitespace-preserving lane. */
export function PreviewValue({
  label,
  value,
  isOutput,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const y = isOutput ? 516 : 441;
  const color = isOutput ? accent : tokens.text.graphic.value.color;
  const labelSlot = useStockWrappedTextSlot(
    isOutput ? "preview.outputLabel" : "preview.inputLabel",
  );
  return (
    <g>
      <FitText
        slotContext={labelSlot}
        text={label}
        x={88}
        y={y}
        width={784}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
        color={isOutput ? accent : tokens.color.textMuted}
      />
      <PreviewLiteralValue
        value={value}
        isOutput={isOutput}
        y={y + 27}
        color={color}
      />
    </g>
  );
}
