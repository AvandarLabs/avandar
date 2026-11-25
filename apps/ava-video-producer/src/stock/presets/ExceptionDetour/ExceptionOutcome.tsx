import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DetourCheckedLabel } from "./DetourCheckedLabel";
import type { ReactNode } from "react";
/** Inputs for ExceptionOutcome. */
type Props = { targetY: number; accent: string };
/** A separate destination contains the authored exceptional outcome. */
export function ExceptionOutcome({
  targetY,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <StockRect
        x={690}
        y={targetY - 46}
        width={220}
        height={112}
        rx={scales.corner(tokens.corner.card)}
        stroke={accent}
        fill={tokens.color.surface}
      />
      <g data-exception-outcome="true">
        <DetourCheckedLabel slotId="exception.outcome" />
      </g>
    </>
  );
}
