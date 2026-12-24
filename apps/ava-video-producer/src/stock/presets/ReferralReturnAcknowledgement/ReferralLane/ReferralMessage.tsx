import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REFERRAL_MESSAGE } from "./referralMessage.constants";
import type { LanePaint } from "./useLanePaints";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** Its left edge. */
  x: number;
  /** Its center, on the return track. */
  y: number;
  paint: LanePaint;
};

/** The acknowledgement on its way back, a sealed letter and never a person. */
export function ReferralMessage({
  id,
  x,
  y,
  paint,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { width, height } = REFERRAL_MESSAGE;
  const top = y - height / 2;
  return (
    <g data-message={id} opacity={paint.opacity}>
      <rect
        data-return-id={id}
        x={x}
        y={top}
        width={width}
        height={height}
        rx={Math.min(scales.corner(2), height / 2)}
        fill={paint.color}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x + 4} ${top + 4} L${x + width / 2} ${top + height - 5} L${x + width - 4} ${top + 4}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.ground}
        strokeWidth={Math.min(scales.stroke(tokens.stroke.guide), 2.5)}
      />
    </g>
  );
}
