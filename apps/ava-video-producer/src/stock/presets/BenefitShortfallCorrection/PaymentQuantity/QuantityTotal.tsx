import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  quantity: "stated" | "received" | "correction" | "unresolved";
  index: number;
  total: number;
};

/**
 * Prints an independently counted payment quantity below its key for
 * `PaymentQuantity`.
 */
export function QuantityTotal({
  quantity,
  index,
  total,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="body"
      fit={{ slotId: `totals.${quantity}`, fieldPath: ["payments"] }}
    >
      <text
        data-quantity-total={index}
        x={76 + index * 224}
        y={258}
        fill={tokens.color.text}
        fontFamily={tokens.text.graphic.body.fontFamily}
        fontWeight={tokens.text.graphic.body.fontWeight}
        fontSize={tokens.text.graphic.body.fontSize}
      >
        {total}
      </text>
    </MeasuredSvgText>
  );
}
