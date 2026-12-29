import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketAmount } from "./MarketAmount";
import { MARKET_LABEL_SIZE } from "./marketLabels.constants";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { product: Input["products"][number]; index: number };

const PRICE_TOP = 184;
const PRICE_BASELINE = 216;
const PRICE_MAX_SIZE = PRICE_BASELINE - PRICE_TOP - 3.5;
const PRICE_BOUNDS = { y: PRICE_TOP, width: 88, height: 46 };

function _getProductFit({
  index,
  field,
}: Readonly<{ index: number; field: "label" | "price" }>) {
  return {
    slotId: `products.${index}.${field}`,
    fieldPath: ["products", index, field],
  };
}

/** Names and prices one product above its shelf position. */
export function MarketProductLabel({
  product,
  index,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <LabelInRoom
        text={product.label}
        fit={_getProductFit({ index, field: "label" })}
        x={42 + index * 176}
        y={119}
        bottom={186}
        width={156}
        fontSize={MARKET_LABEL_SIZE}
        maxLines={4}
      />
      <MarketAmount
        role="secondary"
        localBounds={{ ...PRICE_BOUNDS, x: 76 + index * 176 }}
        fit={_getProductFit({ index, field: "price" })}
      >
        <text
          x={120 + index * 176}
          y={PRICE_BASELINE}
          textAnchor="middle"
          fill={tokens.color.text}
          fontFamily={tokens.text.graphic.secondary.fontFamily}
          fontWeight={tokens.text.graphic.secondary.fontWeight}
          fontSize={Math.min(
            tokens.text.graphic.secondary.fontSize,
            PRICE_MAX_SIZE,
          )}
        >
          {product.price}
        </text>
      </MarketAmount>
    </g>
  );
}
