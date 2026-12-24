import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketCheckoutTotal } from "./MarketCheckoutTotal/MarketCheckoutTotal";
import { MarketCheckoutUnitLabel } from "./MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MARKET_LABEL_SIZE } from "./marketLabels.constants";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

/** Shared by the name, the price and the unit. */
const BASELINE = 494;
const BOTTOM = 520;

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
        x={493}
        y={BASELINE}
        width={172}
        bottom={BOTTOM}
        anchor="end"
        fontSize={MARKET_LABEL_SIZE}
        maxLines={3}
      />
      <MarketCheckoutTotal total={total} totals={totals} tokens={tokens} />
      <MarketCheckoutUnitLabel
        input={input}
        lane="basket"
        x={567}
        y={BASELINE}
        width={156}
        bottom={BOTTOM}
      />
    </g>
  );
}
