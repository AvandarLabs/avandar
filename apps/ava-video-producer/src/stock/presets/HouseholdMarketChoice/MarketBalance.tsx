import { MarketCheckedLabel } from "./MarketCheckedLabel";
import { MarketCheckedRawText } from "./MarketCheckedRawText";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; balance: number; accent: string };
/** The household keeps the exact unspent demo credits beside its label. */
export function MarketBalance({
  input,
  balance,
  accent,
}: Readonly<Props>): ReactNode {
  if (!input.showRemainingBalance) {
    return null;
  }
  return (
    <g data-balance={balance}>
      <MarketCheckedLabel slotId="labels.remaining" />
      <MarketCheckedRawText
        slotId="balance.value"
        text={String(balance)}
        fill={accent}
        dataRetainedCredits={balance}
      />
    </g>
  );
}
