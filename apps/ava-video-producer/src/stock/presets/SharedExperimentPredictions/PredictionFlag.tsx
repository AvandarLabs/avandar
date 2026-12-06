import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FlagOrdinal } from "./FlagOrdinal";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = {
  learner: Input["learners"][number];
  frame: number;
  index: number;
  flagX: number;
  y: number;
  accent: string;
};
/** Prediction Flag for the authored scene. */
export function PredictionFlag(props: Readonly<Props>): ReactNode {
  const { learner, frame, index, flagX, y, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return frame >= 36 + index * 6 ? (
    <g
      data-prediction-id={learner.id}
      data-prediction-distance={learner.predictionDistance}
      transform={`translate(${flagX} ${y})`}
    >
      <SketchedShape
        shape={{ kind: "path", d: "M0 -24 V24" }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M0 -24 H26 V-3 H0 Z" }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <FlagOrdinal index={index} canvasOffset={{ x: flagX, y }} />
    </g>
  ) : undefined;
}
