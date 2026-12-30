import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Point } from "../shopMotion/getPointOnPath";
import type { ReactNode } from "react";

type Props = {
  goodId: string;
  index: number;
  quantity: number;
  envelopeTexts: readonly string[];
  /** The right end of its baseline. */
  at: Point;
  color: string;
};

/** How many units of a good stand on the shelf, at the end of its row. */
export function GoodQuantity({
  goodId,
  index,
  quantity,
  envelopeTexts,
  at,
  color,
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
        x={at.x}
        y={at.y}
        textAnchor="end"
        fontSize={role.fontSize}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fill={color}
      >
        {quantity}
      </text>
    </MeasuredSvgText>
  );
}
