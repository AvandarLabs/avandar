import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketAmount } from "../MarketAmount";
import type { Input } from "../HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = {
  total: number;
  accent: string;
  offset: { x: number; y: number };
  tender: Input["tender"];
};

/** Prints the payment total on the banknote or voucher for `MarketTender`. */
export function TenderTotal({
  total,
  accent,
  offset,
  tender,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  // The banknote has an inset outline. The voucher narrows at its notches.
  const halfWidth = tender === "cash" ? 26.5 : 27;
  const halfHeight = tender === "cash" ? 9.5 : 14.5;
  return (
    <MarketAmount
      role="value"
      fit={{
        slotId: "tender.total",
        fieldPath: ["products"],
        bounds: {
          x: -halfWidth,
          y: -halfHeight,
          width: 2 * halfWidth,
          height: 2 * halfHeight,
        },
      }}
      offset={offset}
    >
      <text
        x={0}
        y={5}
        fontFamily={tokens.text.graphic.value.fontFamily}
        fontWeight={tokens.text.graphic.value.fontWeight}
        fontSize={tokens.text.graphic.value.fontSize}
        fill={accent}
        textAnchor="middle"
      >
        {total}
      </text>
    </MarketAmount>
  );
}
