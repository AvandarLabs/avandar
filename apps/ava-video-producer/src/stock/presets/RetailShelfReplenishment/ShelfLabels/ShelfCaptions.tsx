import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getCaptionsFromInput } from "./getCaptionsFromInput";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ReactNode } from "react";

type Props = { input: Input; layout: ShopLayout };

/** Who and what stands in the shop, and what is true for all of it. */
export function ShelfCaptions(props: Readonly<Props>): ReactNode {
  return getCaptionsFromInput(props).map(({ fieldPath, label }) => {
    const slotId = fieldPath.join(".");
    return (
      <LabelInRoom
        key={slotId}
        {...label}
        fit={{ slotId, fieldPath, bounds: STOCK_TEXT_CANVAS }}
      />
    );
  });
}
