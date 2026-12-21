import { FitText } from "../../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = { labels: Input["labels"] };

/** Renders the retailer and shopper labels in authored paint order. */
export function RetailerAndShopperLabels({
  labels,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <FitText
        text={labels.retailer}
        fit={{
          slotId: "labels.retailer",
          fieldPath: ["labels", "retailer"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        x={570}
        y={70}
        width={340}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        text={labels.shopper}
        fit={{
          slotId: "labels.shopper",
          fieldPath: ["labels", "shopper"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        x={570}
        y={520}
        width={340}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
