import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEmphasisOpacity } from "./offlineLedgerSchedule";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  isVisible: boolean;
};

/** The stored drawer's brief emphasis after the last save, then stillness. */
export function LedgerEmphasis({
  frame,
  accent,
  isVisible,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  return (
    <g
      data-ledger-emphasis="true"
      opacity={isVisible ? getEmphasisOpacity(frame) : 0}
    >
      <StockRect
        x={194}
        y={434}
        width={572}
        height={48}
        fill={accent}
        fillOpacity={atomic.opacity["14"]}
        stroke={accent}
      />
    </g>
  );
}
