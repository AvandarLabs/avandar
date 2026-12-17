import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketAmount } from "./MarketAmount";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; balance: number; total: number; accent: string };
function _getBalanceFit({
  availableCredits,
  total,
}: Readonly<{ availableCredits: number; total: number }>) {
  return {
    slotId: "balance.value",
    fieldPath: ["availableCredits"],
    envelopeTexts: [String(availableCredits), String(availableCredits - total)],
  };
}

/** The household keeps the exact unspent demo credits beside its label. */
export function MarketBalance(props: Readonly<Props>): ReactNode {
  const { input, balance, total, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showRemainingBalance) {
    return null;
  }
  return (
    <g data-balance={balance}>
      <FitText
        text={input.labels.remaining}
        fit={{ slotId: "labels.remaining", fieldPath: ["labels", "remaining"] }}
        x={40}
        y={521}
        width={190}
        fontSize={12}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <MarketAmount
        role="secondary"
        fit={_getBalanceFit({
          availableCredits: input.availableCredits,
          total,
        })}
      >
        <text
          data-retained-credits={balance}
          x={265}
          y={521}
          textAnchor="end"
          fill={accent}
          fontFamily={tokens.text.graphic.secondary.fontFamily}
          fontWeight={tokens.text.graphic.secondary.fontWeight}
          fontSize={tokens.text.graphic.secondary.fontSize}
        >
          {balance}
        </text>
      </MarketAmount>
    </g>
  );
}
