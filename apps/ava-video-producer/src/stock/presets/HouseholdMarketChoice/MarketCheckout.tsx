import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketBalance } from "./MarketBalance";
import { MarketBasketPrice } from "./MarketBasketPrice";
import { MarketCheckoutTotal } from "./MarketCheckoutTotal/MarketCheckoutTotal";
import { MarketCheckoutUnitLabel } from "./MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MARKET_LABEL_SIZE } from "./marketLabels.constants";
import { MarketTender } from "./MarketTender/MarketTender";
import type { getMarketPayment, getMarketPicks } from "./getMarketSchedule";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  picks: ReturnType<typeof getMarketPicks>;
  payment: ReturnType<typeof getMarketPayment>;
};

/** Keeps the household balance, basket price and tender in their own groups. */
export function MarketCheckout({
  input,
  frame,
  accent,
  picks,
  payment,
}: Readonly<Props>): ReactNode {
  let sum = 0;
  const totals = [
    0,
    ...picks.map(({ price }) => {
      sum += price;
      return sum;
    }),
  ];
  const settledTotal = totals.at(-1)!;
  const basketTotal =
    totals[
      picks.filter(({ dock }) => {
        return frame >= dock;
      }).length
    ];
  const paid = frame >= payment.dock;
  return (
    <g>
      <MarketBalance {...{ input, paid, settledTotal }} />
      <MarketBasketPrice {...{ input, totals, total: basketTotal }} />
      {frame >= payment.offer ? (
        <MarketTender
          {...{ input, frame, accent, payment }}
          total={settledTotal}
        />
      ) : null}
    </g>
  );
}
