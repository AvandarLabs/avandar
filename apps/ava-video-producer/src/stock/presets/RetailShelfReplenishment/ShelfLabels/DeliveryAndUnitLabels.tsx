import { ShelfCheckedLabel } from "../ShelfCheckedLabel";
import type { ReactNode } from "react";

/** Renders the delivery and unit labels in authored paint order. */
export function DeliveryAndUnitLabels(): ReactNode {
  return (
    <>
      <ShelfCheckedLabel slotId="labels.delivery" />
      <ShelfCheckedLabel slotId="labels.unit" />
    </>
  );
}
