import { getLaneY } from "../experimentPlaces.constants";
import { getDecimalDifference } from "../getDecimalDifference";
import { LearnerName } from "./LearnerName";
import { PredictionDifference } from "./PredictionDifference";
import { PredictionValue } from "./PredictionValue";
import type { Input } from "../SharedExperimentPredictions.schema";
import type { ExperimentType } from "../useExperimentType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  input: Input;
  type: ExperimentType;
  hasStopped: boolean;
};

/** Who a flag belongs to: its number, its learner and what they expect. */
export function PredictionRow({
  accent,
  index,
  input,
  type,
  hasStopped,
}: Readonly<Props>): ReactNode {
  const { learners, observationDistance, track } = input;
  const { label, predictionDistance } = learners[index];
  const lane = getLaneY(index);
  return (
    <g data-prediction-labels="true">
      <LearnerName {...{ accent, index, label, lane }} type={type.name} />
      {input.showPredictionValues ? (
        <PredictionValue
          {...{ index, lane }}
          type={type.value}
          text={`${predictionDistance} ${track.unit}`}
        />
      ) : undefined}
      {input.showDistanceDifferences && hasStopped ? (
        <PredictionDifference
          {...{ index, lane }}
          type={type.value}
          text={`${getDecimalDifference(predictionDistance, observationDistance)} ${track.unit}`}
        />
      ) : undefined}
    </g>
  );
}
