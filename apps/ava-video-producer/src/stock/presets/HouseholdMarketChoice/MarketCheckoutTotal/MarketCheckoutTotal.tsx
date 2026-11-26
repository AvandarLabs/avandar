import { MarketCheckedRawText } from "../MarketCheckedRawText";
import type { ReactNode } from "react";

type Props = {
  total: number;
  accent: string;
};

/** Renders the checked checkout total with authored geometry. */
export function MarketCheckoutTotal({
  total,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <MarketCheckedRawText
      slotId="checkout.total"
      fill={accent}
      dataTotal={total}
    />
  );
}
