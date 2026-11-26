import { MarketCheckedRawText } from "../MarketCheckedRawText";
import type { ReactNode } from "react";

type Props = { accent: string };

/** Prints the payment total on the banknote or voucher for `MarketTender`. */
export function TenderTotal({ accent }: Readonly<Props>): ReactNode {
  return (
    <MarketCheckedRawText
      slotId="tender.total"
      x={0}
      y={5}
      fill={accent}
      classicOrder="tender"
    />
  );
}
