import { FitText } from "../../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GoodQuantity } from "./GoodQuantity";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = {
  good: Input["goods"][number];
  index: number;
  quantity: number;
  envelopeTexts?: readonly string[];
};

/** Renders the good quantity label in authored paint order. */
export function GoodQuantityLabel({
  good,
  index,
  quantity,
  envelopeTexts,
}: Readonly<Props>): ReactNode {
  return (
    <g key={good.id}>
      <FitText
        text={good.label}
        fit={{
          slotId: `goods.${index}.label`,
          fieldPath: ["goods", index, "label"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        x={42}
        y={170 + index * 105}
        width={108}
        fontSize={12}
        maxLines={5}
        breakLongWords
        normalizeWhitespace
      />
      {envelopeTexts ? (
        <GoodQuantity
          goodId={good.id}
          index={index}
          quantity={quantity}
          envelopeTexts={envelopeTexts}
        />
      ) : undefined}
    </g>
  );
}
