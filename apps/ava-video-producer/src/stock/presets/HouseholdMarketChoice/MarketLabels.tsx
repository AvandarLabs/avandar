import { MarketCaptionSlots } from "./MarketCaptionSlots/MarketCaptionSlots";
import { MarketProductLabel } from "./MarketProductLabel";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Shelf and role labels leave a clear physical selection corridor. */
export function MarketLabels({ input }: Readonly<Props>): ReactNode {
  const labels: Array<[string, number, number, number, FitTextSize]> = [
    [input.scenarioCaption, 40, 36, 880, 16],
    [input.labels.shopper, 40, 340, 230, 14],
    [input.labels.retailer, 710, 340, 210, 14],
  ];
  return (
    <g>
      <MarketCaptionSlots
        labels={labels}
        fits={[
          { slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] },
          { slotId: "labels.shopper", fieldPath: ["labels", "shopper"] },
          { slotId: "labels.retailer", fieldPath: ["labels", "retailer"] },
        ]}
      />
      {input.products.map((product, index) => {
        return (
          <MarketProductLabel
            key={product.id}
            product={product}
            index={index}
          />
        );
      })}
    </g>
  );
}
