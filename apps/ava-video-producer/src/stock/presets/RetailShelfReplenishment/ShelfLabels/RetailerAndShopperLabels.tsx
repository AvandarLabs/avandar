import { ShelfCheckedLabel } from "../ShelfCheckedLabel";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Renders the retailer and shopper labels in authored paint order. */
export function RetailerAndShopperLabels({
  input,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ShelfCheckedLabel
        slotId="labels.retailer"
        text={input.labels.retailer}
      />
      <ShelfCheckedLabel slotId="labels.shopper" text={input.labels.shopper} />
    </>
  );
}
