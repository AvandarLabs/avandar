import { getShelfQuantityEnvelopeTexts } from "../getShelfQuantityEnvelopeTexts";
import { GoodName } from "./GoodName";
import { GoodQuantity } from "./GoodQuantity";
import { ShelfCaptions } from "./ShelfCaptions";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: ShopLayout;
  shelfQuantities: number[];
  color: string;
};

/** Names and counts over their rows, and the captions around the shop. */
export function ShelfLabels({
  input,
  layout,
  shelfQuantities,
  color,
}: Readonly<Props>): ReactNode {
  const envelopes = input.showQuantityLabels
    ? getShelfQuantityEnvelopeTexts(input)
    : undefined;
  return (
    <g>
      {input.goods.map(({ id, label }, index) => {
        return (
          <g key={id}>
            <GoodName text={label} index={index} room={layout.names[index]} />
            {envelopes ? (
              <GoodQuantity
                goodId={id}
                index={index}
                quantity={shelfQuantities[index]}
                envelopeTexts={envelopes[index]}
                at={layout.counts[index]}
                color={color}
              />
            ) : undefined}
          </g>
        );
      })}
      <ShelfCaptions input={input} layout={layout} />
    </g>
  );
}
