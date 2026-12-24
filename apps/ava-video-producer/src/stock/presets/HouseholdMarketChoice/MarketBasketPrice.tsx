import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketCheckoutTotal } from "./MarketCheckoutTotal/MarketCheckoutTotal";
import { MarketCheckoutUnitLabel } from "./MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MARKET_LABEL_SIZE } from "./marketLabels.constants";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";
/** Groups the running price with the basket label and currency unit. */
export function MarketBasketPrice({
  input,
  totals,
  total,
}: Readonly<{
  input: Input;
  totals: readonly number[];
  total: number;
}>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-basket-price>
      <LabelInRoom
        text={input.labels.total}
        fit={{ slotId: "labels.total", fieldPath: ["labels", "total"] }}
        x={302}
        y={480}
        width={172}
        bottom={516}
        fontSize={MARKET_LABEL_SIZE}
        maxLines={3}
      />
      <MarketCheckoutTotal total={total} totals={totals} tokens={tokens} />
      <MarketCheckoutUnitLabel
        input={input}
        lane="basket"
        x={550}
        y={480}
        width={156}
        bottom={516}
      />
    </g>
  );
}
