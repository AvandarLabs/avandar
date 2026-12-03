import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExperimentCheckedLabel } from "./ExperimentCheckedLabel";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  difference: number;
  y: number;
};
/** Prediction Difference for the authored scene. */
export function PredictionDifference({
  input,
  index,
  frame,
  difference,
  y,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return input.showDistanceDifferences && frame >= 108 ? (
    <g aria-label={`↔ ${difference} ${input.track.unit}`}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M192 ${y + 26} H204 M195 ${y + 23} L192 ${y + 26} L195 ${y + 29} M201 ${y + 23} L204 ${y + 26} L201 ${y + 29}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        fill="none"
      />
      <ExperimentCheckedLabel slotId={`learners.${index}.difference`} />
    </g>
  ) : undefined;
}
