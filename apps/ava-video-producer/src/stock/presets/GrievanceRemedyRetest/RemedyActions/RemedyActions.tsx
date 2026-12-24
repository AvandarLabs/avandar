import { Motion } from "../../../../motion";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ComplaintPlacement } from "../ComplaintPlacement";
import { getRemedyHandsFromInputAndFrame } from "../getRemedyHandsFromInputAndFrame";
import { WorkerRepairHand } from "./WorkerRepairHand";
import type { Input } from "../GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
};
/** The participant operates and reports; the worker only replaces the part. */
export function RemedyActions({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { isInitialTest, isRetest, isRepairing } =
    getRemedyHandsFromInputAndFrame({ input, frame });
  const reach = isRetest
    ? motion.ramp(frame, 88, motion.whip)
    : motion.ramp(frame, 10, motion.scale(10));
  return (
    <g>
      {isInitialTest || isRetest ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M200 310 L${Motion.mix({ t: reach, from: 220, to: 560 })} ${Motion.mix({ t: reach, from: 325, to: 330 })}`,
          }}
          profile={tokens.sketch.shape}
          data-operation={isRetest ? "retest" : "initial-test"}
          data-actor="participant"
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(5)}
          strokeLinecap="round"
        />
      ) : undefined}
      {isRepairing ? <WorkerRepairHand frame={frame} /> : undefined}
      <ComplaintPlacement {...{ frame, input, accent }} />
    </g>
  );
}
