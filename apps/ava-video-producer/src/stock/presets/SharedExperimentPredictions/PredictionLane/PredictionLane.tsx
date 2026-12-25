import { getLaneY } from "../experimentPlaces.constants";
import { DistanceBracket } from "./DistanceBracket";
import { PredictionActor } from "./PredictionActor";
import { PredictionDrop } from "./PredictionDrop";
import { PredictionFlag } from "./PredictionFlag";
import type { Input } from "../SharedExperimentPredictions.schema";
import type { ExperimentState } from "../useExperimentState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  input: Input;
  state: ExperimentState;
};

/** A learner who carries their flag to where they expect the ball to stop. */
export function PredictionLane({
  accent,
  index,
  input: { learners, showDistanceDifferences },
  state: { hasStopped, observedX, walks },
}: Readonly<Props>): ReactNode {
  const learner = learners[index];
  const { x, targetX, isWalking, hasLanded } = walks[index];
  const y = getLaneY(index);
  return (
    <>
      {hasLanded ? (
        <PredictionDrop {...{ accent, index, walks }} id={learner.id} />
      ) : undefined}
      <PredictionActor
        {...{ accent, isWalking, y }}
        id={learner.id}
        flagX={x}
      />
      <PredictionFlag {...{ accent, index, learner, y }} flagX={x} />
      {showDistanceDifferences && hasStopped ? (
        <DistanceBracket {...{ observedX, targetX, y }} id={learner.id} />
      ) : undefined}
    </>
  );
}
