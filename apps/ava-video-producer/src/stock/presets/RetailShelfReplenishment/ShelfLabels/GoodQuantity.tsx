import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  goodId: string;
  index: number;
  quantity: number;
  envelopeTexts: readonly string[];
};

/** Paints the measured animated count for GoodQuantityLabel. */
export function GoodQuantity({
  goodId,
  index,
  quantity,
  envelopeTexts,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.secondary;
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{
        slotId: `goods.${index}.quantity`,
        fieldPath: ["goods", index],
        envelopeTexts,
        bounds: STOCK_TEXT_CANVAS,
        classicValidation: { policy: "target", text: "" },
      }}
    >
      <text
        data-quantity={goodId}
        x={42}
        y={252 + index * 105}
        fontSize={role.fontSize}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fill="currentColor"
      >
        {quantity}
      </text>
    </MeasuredSvgText>
  );
}
