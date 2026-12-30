import { ExperimentLabels } from "./ExperimentLabels";
import { ExperimentTrack } from "./ExperimentTrack/ExperimentTrack";
import { PredictionLane } from "./PredictionLane/PredictionLane";
import { PredictionRow } from "./PredictionRow/PredictionRow";
import { useExperimentState } from "./useExperimentState";
import { useExperimentType } from "./useExperimentType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

/** Inputs for SharedExperimentPredictions. */
type Props = GraphicProps & { input: Input };

/**
 * Learners set their predictions on one ruler. Then a ball rolls along it, and
 * where it stops is the answer.
 */
export function SharedExperimentPredictions({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const state = useExperimentState({ frame, input });
  const type = useExperimentType(input);
  return (
    <g>
      <ExperimentTrack {...{ input, state, type }} />
      {input.learners.map(({ id }, index) => {
        return (
          <g key={id} data-prediction-participant={id}>
            <PredictionRow
              {...{ accent, index, input, type }}
              hasStopped={state.hasStopped}
            />
            <PredictionLane {...{ accent, index, input, state }} />
          </g>
        );
      })}
      <ExperimentLabels {...{ input, type }} />
    </g>
  );
}
