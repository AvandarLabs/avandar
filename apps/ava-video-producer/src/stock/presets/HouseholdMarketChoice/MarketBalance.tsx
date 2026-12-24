import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BalanceAmount } from "./BalanceAmount";
import { DEFAULT_INPUT } from "./HouseholdMarketChoice.fixtures";
import { MarketAmount } from "./MarketAmount";
import { MarketCheckoutUnitLabel } from "./MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MARKET_LABEL_SIZE } from "./marketLabels.constants";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; paid: boolean; settledTotal: number };

function _getBalanceLabel({
  label,
  paid,
}: Readonly<{ label: string; paid: boolean }>): string {
  if (label !== DEFAULT_INPUT.labels.remaining) {
    return label;
  }
  return paid ? "Credits kept for later" : "Available credits";
}

/** Keeps the available and retained credits next to the household. */
export function MarketBalance({
  input,
  paid,
  settledTotal,
}: Readonly<Props>): ReactNode {
  if (!input.showRemainingBalance) {
    return null;
  }
  const retained = input.availableCredits - settledTotal;
  const balance = paid ? retained : input.availableCredits;
  return (
    <g data-balance={balance}>
      <LabelInRoom
        text={_getBalanceLabel({ label: input.labels.remaining, paid })}
        fit={{ slotId: "labels.remaining", fieldPath: ["labels", "remaining"] }}
        x={40}
        y={449}
        width={222}
        bottom={469}
        fontSize={MARKET_LABEL_SIZE}
        maxLines={3}
      />
      <BalanceAmount
        {...{
          paid,
          balance,
          retained,
          availableCredits: input.availableCredits,
        }}
      />
      <MarketCheckoutUnitLabel
        input={input}
        lane="household"
        x={108}
        y={501}
        width={158}
        bottom={521}
      />
    </g>
  );
}
