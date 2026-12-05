import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = {
  good: Input["goods"][number];
  index: number;
  quantity: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Paints the current shelf count and checks its possible animation states. */
export function GoodQuantity({
  good,
  index,
  quantity,
  tokens,
}: Readonly<Props>): ReactNode {
  const available = good.openingUnits + good.incomingUnits;
  const minimum = Math.max(0, good.openingUnits - good.selectedUnits);
  const envelopeTexts = Array.from(
    { length: available - minimum + 1 },
    (_, offset) => {
      return String(minimum + offset);
    },
  );
  const role = tokens.text.graphic.secondary;
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{
        slotId: `goods.${index}.quantity`,
        fieldPath: ["goods", index],
        envelopeTexts,
        bounds: STOCK_TEXT_CANVAS,
      }}
    >
      <text
        data-quantity={good.id}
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
