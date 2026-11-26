import { ShelfCheckedLabel } from "../ShelfCheckedLabel";
import { DeliveryAndUnitLabels } from "./DeliveryAndUnitLabels";
import { GoodQuantityLabel } from "./GoodQuantityLabel";
import { RetailerAndShopperLabels } from "./RetailerAndShopperLabels";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = { input: Input; shelfQuantities: number[] };

/** Fixed copy rails remain clear of all product and hand travel. */
export function ShelfLabels({
  input,
  shelfQuantities,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.goods.map((good, index) => {
        return (
          <GoodQuantityLabel
            key={good.id}
            input={input}
            shelfQuantities={shelfQuantities}
            good={good}
            index={index}
          />
        );
      })}
      <RetailerAndShopperLabels input={input} />
      <DeliveryAndUnitLabels input={input} />
      <ShelfCheckedLabel
        slotId="scenarioCaption"
        text={input.scenarioCaption}
      />
    </g>
  );
}
