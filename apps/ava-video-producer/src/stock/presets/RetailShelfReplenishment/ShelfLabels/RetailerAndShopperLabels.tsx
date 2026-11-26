import { ShelfCheckedLabel } from "../ShelfCheckedLabel";
import type { ReactNode } from "react";

/** Renders the retailer and shopper labels in authored paint order. */
export function RetailerAndShopperLabels(): ReactNode {
  return (
    <>
      <ShelfCheckedLabel slotId="labels.retailer" />
      <ShelfCheckedLabel slotId="labels.shopper" />
    </>
  );
}
