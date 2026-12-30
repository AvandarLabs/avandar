import { MarketAmount } from "../MarketAmount";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  total: number;
  totals: readonly number[];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Prints the cumulative landed price beside the basket's unit label. */
export function MarketCheckoutTotal({
  total,
  totals,
  tokens,
}: Readonly<Props>): ReactNode {
  const role = tokens.text.graphic.secondary;
  const baseline = 494;
  const top = 467;
  return (
    <MarketAmount
      role="secondary"
      fit={{
        slotId: "checkout.total",
        fieldPath: ["products"],
        envelopeTexts: totals.map(String),
      }}
      localBounds={{ x: 499, y: top, width: 61, height: 35 }}
    >
      <text
        data-total={total}
        x={530}
        y={baseline}
        textAnchor="middle"
        fill={tokens.color.text}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fontSize={Math.min(role.fontSize, baseline - top - 1.5)}
      >
        {total}
      </text>
    </MarketAmount>
  );
}
