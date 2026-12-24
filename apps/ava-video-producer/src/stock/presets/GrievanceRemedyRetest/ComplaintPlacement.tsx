import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRemedyHandsFromInputAndFrame } from "./getRemedyHandsFromInputAndFrame";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";
/** Inputs for ComplaintPlacement. */
type Props = {
  frame: number;
  input: Input;
  accent: string;
};
/** The participant places an optional persistent complaint marker. */
export function ComplaintPlacement({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const complaint = motion.ramp(frame, 32, motion.scale(10));
  const markerX = Motion.mix({ t: complaint, from: 220, to: 320 });
  const markerY = Motion.mix({ t: complaint, from: 325, to: 415 });
  const { isPlacingComplaint } = getRemedyHandsFromInputAndFrame({
    input,
    frame,
  });
  return (
    <g>
      {" "}
      {input.showComplaintMarker && frame >= 32 ? (
        <g>
          <SketchedShape
            shape={{ kind: "circle", cx: markerX, cy: markerY, r: 14 }}
            profile={tokens.sketch.shape}
            data-complaint-marker="retained"
            fill={tokens.color.surface}
            stroke={tokens.color.highlight}
            strokeWidth={scales.stroke(tokens.stroke.emphasis)}
          />
          {isPlacingComplaint ? (
            <SketchedShape
              shape={{ kind: "path", d: `M200 310 L${markerX} ${markerY}` }}
              profile={tokens.sketch.shape}
              data-complaint-hand="participant"
              fill="none"
              stroke={accent}
              strokeWidth={scales.stroke(tokens.stroke.heavy)}
            />
          ) : undefined}
        </g>
      ) : undefined}
    </g>
  );
}
