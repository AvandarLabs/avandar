import { ShelfCheckedLabel } from "../ShelfCheckedLabel";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Renders the delivery and unit labels in authored paint order. */
export function DeliveryAndUnitLabels({ input }: Readonly<Props>): ReactNode {
  return (
    <>
      <ShelfCheckedLabel
        slotId="labels.delivery"
        text={input.labels.delivery}
      />
      <ShelfCheckedLabel slotId="labels.unit" text={input.labels.unit} />
    </>
  );
}
