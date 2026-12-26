import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRecipientPoseFromInputAndFrame } from "./getRecipientPoseFromInputAndFrame";
import type { getHandoverSchedule } from "./handoverScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  selections: ReturnType<typeof getHandoverSchedule>;
  frame: number;
  accent: string;
};
/**
 * A recipient-controlled hand remains attached throughout each counted pull.
 */
export function HandoverRecipient({
  selections,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, handX, handY } = getRecipientPoseFromInputAndFrame({
    selections,
    frame,
    motion,
  });
  return (
    <g data-recipient-body={x}>
      <PersonGlyph x={x} y={y} size={36} color={accent} omittedArms="left" />
      <g data-recipient-arm>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${x} ${y} L${(x + handX) / 2} ${(y + handY) / 2 + 6} L${handX} ${handY}`,
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={Math.min(5, scales.stroke(tokens.stroke.default))}
          strokeLinecap="round"
        />
      </g>
      <circle data-recipient-hand cx={handX} cy={handY} r={3} fill={accent} />
    </g>
  );
}
