import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** Paints the full presence-record count for OverlapSetting. */
export function RecordsCount({
  count,
}: Readonly<{ count: number }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="label"
      fit={{
        slotId: "records.count",
        fieldPath: ["records"],
        bounds: STOCK_TEXT_CANVAS,
        classicValidation: { policy: "target", text: "" },
      }}
    >
      <text
        x={32}
        y={140}
        fill={tokens.color.text}
        fontFamily={tokens.text.graphic.label.fontFamily}
        fontWeight={tokens.text.graphic.label.fontWeight}
        fontSize={tokens.text.graphic.label.fontSize}
      >
        {count}
      </text>
    </MeasuredSvgText>
  );
}
