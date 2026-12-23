import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketAmount } from "./MarketAmount";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { product: Input["products"][number]; index: number };

/** Names and prices one product above its shelf position. */
export function MarketProductLabel({
  product,
  index,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <FitText
        text={product.label}
        fit={{
          slotId: `products.${index}.label`,
          fieldPath: ["products", index, "label"],
        }}
        x={42 + index * 176}
        y={128}
        width={156}
        fontSize={14}
        maxLines={4}
        normalizeWhitespace
        breakLongWords
      />
      <MarketAmount
        role="secondary"
        fit={{
          slotId: `products.${index}.price`,
          fieldPath: ["products", index, "price"],
        }}
      >
        <text
          x={120 + index * 176}
          y={216}
          textAnchor="middle"
          fill={tokens.color.textMuted}
          fontFamily={tokens.text.graphic.secondary.fontFamily}
          fontWeight={tokens.text.graphic.secondary.fontWeight}
          fontSize={tokens.text.graphic.secondary.fontSize}
        >
          {product.price}
        </text>
      </MarketAmount>
    </g>
  );
}
