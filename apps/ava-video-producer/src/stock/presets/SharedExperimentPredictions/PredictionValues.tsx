import { ExperimentCheckedLabel } from "./ExperimentCheckedLabel";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number };
/** Prediction Values for the authored scene. */
export function PredictionValues({ input, index }: Readonly<Props>): ReactNode {
  return input.showPredictionValues ? (
    <ExperimentCheckedLabel slotId={`learners.${index}.value`} />
  ) : undefined;
}
