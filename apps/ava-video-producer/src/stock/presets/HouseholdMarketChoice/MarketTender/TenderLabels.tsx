import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { MarketCheckoutUnitLabel } from "../MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MARKET_LABEL_SIZE } from "../marketLabels.constants";
import type { Input } from "../HouseholdMarketChoice.schema";
import type { ReactNode } from "react";
/** Moves the authored tender label and its unit with the payment. */
export function TenderLabels({
  input,
  x,
}: Readonly<{ input: Input; x: number }>): ReactNode {
  return (
    <>
      <LabelInRoom
        text={input.labels.tender}
        fit={{ slotId: "labels.tender", fieldPath: ["labels", "tender"] }}
        x={x - 54}
        y={539}
        width={129}
        bottom={596}
        fontSize={MARKET_LABEL_SIZE}
        maxLines={5}
        anchor="end"
      />
      <MarketCheckoutUnitLabel
        input={input}
        lane="tender"
        x={x + 54}
        y={539}
        width={129}
        bottom={596}
      />
    </>
  );
}
