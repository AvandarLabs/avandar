import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RevenueCheckedSlot } from "../RevenueCheckedSlot";
import { getRevenueTermOrigin } from "../RevenueShareTextGeometry";
import { RevenueOutletTurn } from "./RevenueOutletTurn";
import type { Input } from "../TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
};

/** The authored boundary turns and closes only the distribution outlet. */
export function RevenueTerm({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const turning = motion.ramp(
    frame,
    66,
    motion.scale(29),
    motion.travel.easing,
  );
  const { x, y } = getRevenueTermOrigin(input.arrangementLayout);
  return (
    <g>
      <RevenueOutletTurn
        tokens={tokens}
        scales={scales}
        turning={turning}
        x={x}
        y={y}
      />
      <RevenueCheckedSlot slotId="arrangement.termBoundaryLabel" />
    </g>
  );
}
