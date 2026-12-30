import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketAmount } from "./MarketAmount";
import type { ReactNode } from "react";
/** Prints the resident balance with a stable budget and remainder envelope. */
export function BalanceAmount({
  paid,
  balance,
  retained,
  availableCredits,
}: Readonly<{
  paid: boolean;
  balance: number;
  retained: number;
  availableCredits: number;
}>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic.secondary;
  const baseline = 501;
  const top = 474;
  return (
    <MarketAmount
      role="secondary"
      fit={{
        slotId: "balance.value",
        fieldPath: ["availableCredits"],
        envelopeTexts: [String(availableCredits), String(retained)],
      }}
      localBounds={{ x: 37, y: top, width: 61, height: 34 }}
    >
      <text
        data-retained-credits={paid ? retained : undefined}
        x={93}
        y={baseline}
        textAnchor="end"
        fill={tokens.color.text}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fontSize={Math.min(role.fontSize, baseline - top - 1.5)}
      >
        {balance}
      </text>
    </MarketAmount>
  );
}
