import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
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
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g
      data-ledger-emphasis="true"
      opacity={isVisible ? getEmphasisOpacity(frame) : 0}
    >
      <SteadyRect
        x={194}
        y={434}
        width={572}
        height={48}
        fill={accent}
        fillOpacity={atomic.opacity["14"]}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </g>
  );
}
