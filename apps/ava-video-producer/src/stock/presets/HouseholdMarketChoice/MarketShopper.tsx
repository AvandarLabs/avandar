import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShopperPoseFromInputAndFrame } from "./getShopperPoseFromInputAndFrame";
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
    offer: payment.offer,
    frame,
  });
  return (
    <g>
      <PersonGlyph x={x} y={y} size={32} color={accent} />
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
      {frame >= payment.offer && frame <= payment.departure ? (
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${y} L285 443 L282 513 L245 524` }}
          profile={tokens.sketch.shape}
          data-tender-arm
          fill="none"
          stroke={accent}
          strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
        />
      ) : undefined}
      <circle data-market-hand cx={handX} cy={handY} r={3.5} fill={accent} />
    </g>
  );
}
