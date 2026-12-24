import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPayingReach } from "./getPayingReach";
import { getShopperPoseFromInputAndFrame } from "./getShopperPoseFromInputAndFrame";
import { PayingArm } from "./PayingArm";
import type { getMarketPayment, getMarketPicks } from "./getMarketSchedule";
import type { ReactNode } from "react";

type Props = {
  picks: ReturnType<typeof getMarketPicks>;
  payment: ReturnType<typeof getMarketPayment>;
  frame: number;
  accent: string;
};
/** A connected arm and hand make product selection and release physical. */
export function MarketShopper({
  picks,
  payment,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, handX, handY } = getShopperPoseFromInputAndFrame({
    motion,
    picks,
    payment,
    frame,
  });
  const payingReach = getPayingReach({ payment, frame, motion });
  const isPaying = payingReach > 0;
  return (
    <g>
      <PersonGlyph
        x={x}
        y={y}
        size={32}
        color={accent}
        omittedArms={isPaying ? "both" : "left"}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${y} L${x - 12} ${handY + 8} L${handX} ${handY}`,
        }}
        profile={tokens.sketch.shape}
        data-market-arm
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
        strokeLinecap="round"
      />
      {isPaying ? (
        <PayingArm reach={payingReach} {...{ accent, x, y }} />
      ) : null}
      <circle data-market-hand cx={handX} cy={handY} r={3.5} fill={accent} />
    </g>
  );
}
