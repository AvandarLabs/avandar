import { FitText } from "../../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = { labels: Input["labels"] };

/** Renders the delivery and unit labels in authored paint order. */
export function DeliveryAndUnitLabels({ labels }: Readonly<Props>): ReactNode {
  return (
    <>
      <FitText
        text={labels.delivery}
        fit={{
          slotId: "labels.delivery",
          fieldPath: ["labels", "delivery"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        x={42}
        y={116}
        width={470}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        text={labels.unit}
        fit={{
          slotId: "labels.unit",
          fieldPath: ["labels", "unit"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        x={42}
        y={512}
        width={470}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
