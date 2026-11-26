import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExperimentLabels } from "./ExperimentLabels";
import { ExperimentTrack } from "./ExperimentTrack/ExperimentTrack";
import { getSharedExperimentPredictionsTextSlots } from "./getSharedExperimentPredictionsTextSlots/getSharedExperimentPredictionsTextSlots";
import { PredictionParticipant } from "./PredictionParticipant";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";
/** Inputs for SharedExperimentPredictions. */
type Props = GraphicProps & { input: Input };

/**
 * Participants place separate predictions before one authored tabletop roll.
 */
export function SharedExperimentPredictions({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getSharedExperimentPredictionsTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ExperimentTrack input={input} frame={frame} accent={accent} />
        {input.learners.map((learner, index) => {
          return (
            <PredictionParticipant
              key={learner.id}
              input={input}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <ExperimentLabels input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
