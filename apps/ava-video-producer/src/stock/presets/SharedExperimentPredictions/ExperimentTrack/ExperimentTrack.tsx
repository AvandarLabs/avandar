import { Motion } from "../../../../motion";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBallPlace } from "../ballPlaceHelpers";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import { ObservedStop } from "./ObservedStop";
import { Ruler } from "./Ruler";
import { RulerLabels } from "./RulerLabels";
import type { Input } from "../SharedExperimentPredictions.schema";
import type { ExperimentState } from "../useExperimentState";
import type { ExperimentType } from "../useExperimentType";
import type { ReactNode } from "react";

type Props = { input: Input; state: ExperimentState; type: ExperimentType };

const { ballRadius, ruler } = EXPERIMENT_PLACES;

/** The ramp, the ruler and the ball that rolls from one along the other. */
export function ExperimentTrack({
  input,
  state: { descent, roll, observedX, hasStopped },
  type,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const lineWidth = useCappedStroke("default");
  const ball = getBallPlace({
    descent,
    lineWidth,
    rolledX: Motion.mix({ t: roll, from: ruler.x, to: observedX }),
  });
  return (
    <>
      <Ruler maximum={input.track.maximum} />
      <circle
        data-ball-distance={roll * input.observationDistance}
        cx={ball.x}
        cy={ball.y}
        r={ballRadius}
        fill={color.highlight}
      />
      <RulerLabels {...{ input, type }} />
      {hasStopped ? (
        <ObservedStop {...{ input, observedX, type }} />
      ) : undefined}
    </>
  );
}
