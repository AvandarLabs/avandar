import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import { FlagOrdinal } from "./FlagOrdinal";
import type { Input } from "../SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  learner: Input["learners"][number];
  flagX: number;
  y: number;
};

const { depth, foot, top, width } = EXPERIMENT_PLACES.flag;

/** A flag with its learner's number. */
export function PredictionFlag({
  accent,
  index,
  learner,
  flagX,
  y,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g
      data-prediction-id={learner.id}
      data-prediction-distance={learner.predictionDistance}
      transform={`translate(${flagX} ${y})`}
    >
      <SteadyShape
        shape={{ kind: "path", d: `M0 ${top} V${foot}` }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={useCappedStroke("default")}
      />
      <SteadyRect
        {...{ x: 0, y: top, width, height: depth }}
        fill={color.surface}
        stroke={accent}
        strokeWidth={useCappedStroke("hairline")}
      />
      <FlagOrdinal index={index} canvasOffset={{ x: flagX, y }} />
    </g>
  );
}
