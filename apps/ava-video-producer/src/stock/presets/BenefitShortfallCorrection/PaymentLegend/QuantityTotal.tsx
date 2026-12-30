import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PaymentTotals } from "../getPaymentScene";
import type { ReactNode } from "react";

type Props = {
  quantity: keyof PaymentTotals;
  index: number;
  total: number;
  x: number;
  /** Where the labels over the amounts end. */
  top: number;
};

/** Where the room for the amounts ends, over the first payment. */
const BOTTOM = 205;
/** The height of figures as a share of their size. */
const FIGURE_HEIGHT = 0.74;
const GAP = 7;

/**
 * The amount of one mark so far, under its label. It keeps the theme's size
 * unless that is taller than the room between the labels and the payments.
 */
export function QuantityTotal({
  quantity,
  index,
  total,
  x,
  top,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { body } = tokens.text.graphic;
  const largest = (BOTTOM - top - GAP) / FIGURE_HEIGHT;
  const fontSize = Math.min(body.fontSize, largest);
  return (
    <MeasuredSvgText
      role="body"
      fit={{ slotId: `totals.${quantity}`, fieldPath: ["payments"] }}
    >
      <text
        data-quantity-total={index}
        x={x}
        y={top + GAP + FIGURE_HEIGHT * fontSize}
        fill={tokens.color.text}
        fontFamily={body.fontFamily}
        fontWeight={body.fontWeight}
        fontSize={fontSize}
      >
        {total}
      </text>
    </MeasuredSvgText>
  );
}
