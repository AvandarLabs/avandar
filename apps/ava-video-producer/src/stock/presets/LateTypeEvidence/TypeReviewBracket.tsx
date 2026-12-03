import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceGeometry } from "./EvidenceGeometry";
import { LATE_CUE, RESOLVED_CUE, TRANSFER_CUE } from "./evidenceTiming";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};
/** The source review bracket stays outside the active transfer interval. */
export function TypeReviewBracket({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  // The bracket has drawn the frame before values transfer.
  const progress = Motion.ramp({
    frame,
    at: LATE_CUE,
    dur: TRANSFER_CUE - 1 - LATE_CUE,
    easing: motion.reveal.easing,
  });
  return frame >= TRANSFER_CUE && frame < RESOLVED_CUE ? undefined : (
    <g data-review-bracket="">
      <SketchedShape
        shape={{
          kind: "path",
          d: EvidenceGeometry.bracketPath(input, progress),
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        opacity={progress}
      />
    </g>
  );
}
