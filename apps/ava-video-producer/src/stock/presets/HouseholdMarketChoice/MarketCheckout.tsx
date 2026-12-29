import { MarketBalance } from "./MarketBalance";
import { MarketBasketPrice } from "./MarketBasketPrice";
import { MarketTender } from "./MarketTender/MarketTender";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { getMarketPayment, getMarketPicks } from "./marketScheduleHelpers";
import type { ReactNode } from "react";
import { propLte } from "@avandar/utils";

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
      picks.filter(propLte("dock", frame)).length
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
