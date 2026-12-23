import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { index: number; count: number; total: number };

/** Paints one OverlapLedger bucket's count over the full record total. */
export function OverlapCount({
  index,
  count,
  total,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const body = tokens.text.graphic.body;
  return (
    <MeasuredSvgText
      role="body"
      fit={{
        slotId: `ledger.${index}.count`,
        fieldPath: ["records"],
        bounds: STOCK_TEXT_CANVAS,
        // The native Classic fraction has no authored width budget.
        classicValidation: { policy: "target", text: "" },
      }}
    >
      <text
        data-overlap-count={index}
        x={32 + index * 305}
        y={490}
        fill={tokens.color.text}
        fontFamily={body.fontFamily}
        fontWeight={body.fontWeight}
        fontSize={body.fontSize}
      >
        {count}/{total}
      </text>
    </MeasuredSvgText>
  );
}
