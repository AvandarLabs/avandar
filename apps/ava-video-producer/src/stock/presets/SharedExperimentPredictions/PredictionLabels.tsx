import { ExperimentCheckedLabel } from "./ExperimentCheckedLabel";
import { PredictionDifference } from "./PredictionDifference";
import { PredictionValues } from "./PredictionValues";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  learner: Input["learners"][number];
  index: number;
  y: number;
  frame: number;
  difference: number;
};
/** Prediction Labels for the authored scene. */
export function PredictionLabels({
  input,
  index,
  y,
  frame,
  difference,
}: Readonly<Props>): ReactNode {
  return (
    <g data-prediction-labels="true">
      <ExperimentCheckedLabel slotId={`learners.${index}.label`} />
      <ExperimentCheckedLabel slotId={`learners.${index}.index`} />
      <PredictionValues input={input} index={index} />
      <PredictionDifference
        input={input}
        index={index}
        frame={frame}
        difference={difference}
        y={y}
      />
    </g>
  );
}
