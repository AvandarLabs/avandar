import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketAmount } from "../MarketAmount";
import type { ReactNode } from "react";

type Props = {
  total: number;
  ink: string;
  canvasOffset: { x: number; y: number };
};

/** Prints the payment total on the banknote or voucher for `MarketTender`. */
export function TenderTotal({
  total,
  ink,
  canvasOffset,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  // The banknote has an inset outline. The voucher narrows at its notches.
  const halfWidth = 33;
  const halfHeight = 11;
  const baseline = 5;
  return (
    <MarketAmount
      role="value"
      fit={{
        slotId: "tender.total",
        fieldPath: ["products"],
      }}
      localBounds={{
        x: -halfWidth,
        y: -halfHeight,
        width: 2 * halfWidth,
        height: 2 * halfHeight,
      }}
      canvasOffset={canvasOffset}
    >
      <text
        data-tender-total={total}
        x={0}
        y={baseline}
        fontFamily={tokens.text.graphic.value.fontFamily}
        fontWeight={tokens.text.graphic.value.fontWeight}
        fontSize={Math.min(
          tokens.text.graphic.value.fontSize,
          baseline + halfHeight - 0.5,
        )}
        fill={ink}
        textAnchor="middle"
      >
        {total}
      </text>
    </MarketAmount>
  );
}
