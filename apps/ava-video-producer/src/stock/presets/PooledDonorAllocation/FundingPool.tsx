import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AllocationCheckedRawText } from "./AllocationCheckedRawText";
import type { getAllocationTokensFromInputAndFrame } from "./getAllocationTokensFromInputAndFrame";
import type { Input } from "./PooledDonorAllocation.schema";
import type { ReactNode } from "react";
/** The funding pool's tint, before the theme's tint strength. */
const POOL_TINT = 0.025;
type Props = {
  input: Input;
  tokens: ReturnType<typeof getAllocationTokensFromInputAndFrame>;
  accent: string;
};
/** The transparent pool counts only physically present, unallocated credits. */
export function FundingPool({
  input,
  tokens,
  accent,
}: Readonly<Props>): ReactNode {
  const graphicTokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const remaining = tokens.filter(({ owner }) => {
    return owner === "pool";
  }).length;
  return (
    <g>
      <StockRect
        x={248}
        y={232}
        width={655}
        height={104}
        rx={scales.corner(graphicTokens.corner.card)}
        fill={accent}
        fillOpacity={scales.wash(POOL_TINT)}
        stroke={graphicTokens.color.inactive}
      />
      {input.showAllocationTotals ? (
        <AllocationCheckedRawText
          slotId="pool.remaining"
          text={String(remaining)}
          fill={accent}
          poolBalance={remaining}
        />
      ) : undefined}
    </g>
  );
}
