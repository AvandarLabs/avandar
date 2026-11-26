import { prop } from "@avandar/utils";
import { MarketBalance } from "./MarketBalance";
import { MarketCheckedLabel } from "./MarketCheckedLabel";
import { MarketCheckoutTotal } from "./MarketCheckoutTotal/MarketCheckoutTotal";
import { MarketCheckoutUnitLabel } from "./MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MarketTender } from "./MarketTender/MarketTender";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/**
 * Tender passes to the retailer while the exact residual remains with shopper.
 */
export function MarketCheckout({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const total = input.products.filter(prop("chosen")).reduce((sum, product) => {
    return sum + product.price;
  }, 0);
  const paid = frame >= 126 ? total : 0;
  const balance = input.availableCredits - paid;
  return (
    <g>
      <MarketTender input={input} frame={frame} accent={accent} />
      <MarketCheckoutUnitLabel />
      <MarketCheckedLabel slotId="labels.total" />
      <MarketCheckoutTotal total={total} accent={accent} />
      <MarketBalance input={input} balance={balance} accent={accent} />
      <MarketCheckedLabel slotId="labels.tender" />
    </g>
  );
}
